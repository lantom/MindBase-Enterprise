import type { RagConnector } from './connector.js'
import type { RawDocument, ListOptions } from '../../types.js'

// Generic MCP adapter wrapping any MCP server as a RagConnector
// MCP servers expose resources via list_resources + read_resource protocol
export interface McpAdapterConfig {
  sourceType: string
  serverUrl: string
  apiKey?: string
}

export class McpAdapter implements RagConnector {
  readonly sourceType: string

  constructor(private config: McpAdapterConfig) {
    this.sourceType = config.sourceType
  }

  private async mcpRequest(method: string, params: unknown): Promise<unknown> {
    const response = await fetch(this.config.serverUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    })
    const data = await response.json() as { result?: unknown; error?: { message: string } }
    if (data.error) throw new Error(`MCP error: ${data.error.message}`)
    return data.result
  }

  async *listDocuments(_options?: ListOptions): AsyncIterable<RawDocument> {
    const result = await this.mcpRequest('resources/list', {}) as { resources: Array<{ uri: string; name: string; mimeType: string }> }
    for (const resource of result.resources) {
      const doc = await this.getDocument(resource.uri)
      if (doc) yield doc
    }
  }

  async getDocument(sourceId: string): Promise<RawDocument | null> {
    try {
      const result = await this.mcpRequest('resources/read', { uri: sourceId }) as {
        contents: Array<{ text?: string; uri: string; mimeType?: string }>
      }
      const content = result.contents.map(c => c.text ?? '').join('\n')
      return {
        sourceId,
        title: sourceId.split('/').pop() ?? sourceId,
        content,
        mimeType: result.contents[0]?.mimeType ?? 'text/plain',
        metadata: { source: 'mcp', serverUrl: this.config.serverUrl },
        lastModified: new Date(),
      }
    } catch {
      return null
    }
  }
}
