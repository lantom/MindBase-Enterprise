import { ClientSecretCredential } from '@azure/identity'
import type { RagConnector } from './connector.js'
import type { RawDocument, ListOptions } from '../../types.js'
import { logger } from '../../logger.js'

export interface OneDriveConfig {
  tenantId: string
  clientId: string
  clientSecret: string
  userPrincipalNames: string[]  // UPNs to index, e.g. ['user@company.com']
}

export class OneDriveConnector implements RagConnector {
  readonly sourceType = 'onedrive'
  private credential: ClientSecretCredential

  constructor(private config: OneDriveConfig) {
    this.credential = new ClientSecretCredential(config.tenantId, config.clientId, config.clientSecret)
  }

  private async getAccessToken(): Promise<string> {
    const token = await this.credential.getToken('https://graph.microsoft.com/.default')
    return token?.token ?? ''
  }

  private async graphGet(path: string): Promise<unknown> {
    const token = await this.getAccessToken()
    const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!response.ok) throw new Error(`Graph API error ${response.status}: ${await response.text()}`)
    return response.json()
  }

  async *listDocuments(options?: ListOptions): AsyncIterable<RawDocument> {
    for (const upn of this.config.userPrincipalNames) {
      try {
        const driveResult = await this.graphGet(`/users/${upn}/drive`) as { id: string }
        yield* this.listDriveFiles(driveResult.id, upn, options)
      } catch (err) {
        logger.error({ err, upn }, 'Error listing OneDrive for user')
      }
    }
  }

  private async *listDriveFiles(driveId: string, _upn: string, options?: ListOptions): AsyncIterable<RawDocument> {
    const result = await this.graphGet(`/drives/${driveId}/root/children`) as {
      value: Array<{ id: string; name: string; file?: { mimeType: string }; lastModifiedDateTime: string }>
    }
    for (const item of result.value) {
      if (!item.file) continue
      const lastModified = new Date(item.lastModifiedDateTime)
      if (options?.modifiedSince && lastModified < options.modifiedSince) continue
      const doc = await this.getDocument(`${driveId}:${item.id}`)
      if (doc) yield doc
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
      const content = await (await fetch(meta['@microsoft.graph.downloadUrl'])).text()
      return {
        sourceId, title: meta.name, content,
        mimeType: meta.file.mimeType,
        metadata: { driveId, itemId, source: 'onedrive' },
        lastModified: new Date(meta.lastModifiedDateTime),
      }
    } catch (err) {
      logger.error({ err, sourceId }, 'Error fetching OneDrive document')
      return null
    }
  }
}
