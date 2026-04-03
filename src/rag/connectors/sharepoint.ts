import { ClientSecretCredential } from '@azure/identity'
import type { RagConnector } from './connector.js'
import type { RawDocument, ListOptions } from '../../types.js'
import { logger } from '../../logger.js'

export interface SharePointConfig {
  tenantId: string
  clientId: string
  clientSecret: string
  siteIds: string[]  // SharePoint site IDs to index
}

export class SharePointConnector implements RagConnector {
  readonly sourceType = 'sharepoint'
  private credential: ClientSecretCredential
  private deltaTokens = new Map<string, string>()

  constructor(private config: SharePointConfig) {
    this.credential = new ClientSecretCredential(config.tenantId, config.clientId, config.clientSecret)
  }

  private async getAccessToken(): Promise<string> {
    const token = await this.credential.getToken('https://graph.microsoft.com/.default')
    return token?.token ?? ''
  }

  private async graphGet(path: string): Promise<unknown> {
    const token = await this.getAccessToken()
    const url = `https://graph.microsoft.com/v1.0${path}`
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!response.ok) {
      throw new Error(`Graph API error ${response.status} for ${path}: ${await response.text()}`)
    }
    return response.json()
  }

  async *listDocuments(options?: ListOptions): AsyncIterable<RawDocument> {
    for (const siteId of this.config.siteIds) {
      try {
        // List document libraries
        const drivesResult = await this.graphGet(`/sites/${siteId}/drives`) as { value: Array<{ id: string; name: string }> }
        for (const drive of drivesResult.value) {
          yield* this.listDriveFiles(siteId, drive.id, drive.name, options)
        }
      } catch (err) {
        logger.error({ err, siteId }, 'Error listing SharePoint site')
      }
    }
  }

  private async *listDriveFiles(siteId: string, driveId: string, _driveName: string, options?: ListOptions): AsyncIterable<RawDocument> {
    const url = `/drives/${driveId}/root/children`
    const items = await this.graphGet(url) as { value: Array<{ id: string; name: string; file?: { mimeType: string }; lastModifiedDateTime: string; size: number }> }

    for (const item of items.value) {
      if (!item.file) continue // skip folders
      const lastModified = new Date(item.lastModifiedDateTime)
      if (options?.modifiedSince && lastModified < options.modifiedSince) continue

      try {
        const doc = await this.getDocument(`${driveId}:${item.id}`)
        if (doc) yield doc
      } catch (err) {
        logger.warn({ err, itemId: item.id }, 'Error fetching SharePoint document')
      }
    }
  }

  async getDocument(sourceId: string): Promise<RawDocument | null> {
    const [driveId, itemId] = sourceId.split(':')
    if (!driveId || !itemId) return null

    try {
      const meta = await this.graphGet(`/drives/${driveId}/items/${itemId}`) as {
        name: string; file?: { mimeType: string }; lastModifiedDateTime: string
        '@microsoft.graph.downloadUrl'?: string
      }

      if (!meta.file || !meta['@microsoft.graph.downloadUrl']) return null

      const contentResponse = await fetch(meta['@microsoft.graph.downloadUrl'])
      const content = await contentResponse.text()

      return {
        sourceId,
        title: meta.name,
        content,
        mimeType: meta.file.mimeType,
        metadata: { driveId, itemId, siteSource: 'sharepoint' },
        lastModified: new Date(meta.lastModifiedDateTime),
      }
    } catch (err) {
      logger.error({ err, sourceId }, 'Error fetching SharePoint document')
      return null
    }
  }
}
