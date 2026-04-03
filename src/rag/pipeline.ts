import { createHash } from 'crypto'
import type { RagConnector } from './connectors/connector.js'
import type { DocumentChunker } from './types.js'
import type { EmbeddingProvider, DocumentStore, IngestResult, SyncResult, RawDocument } from '../types.js'
import { logger } from '../logger.js'

export class IngestionPipeline {
  constructor(
    private chunker: DocumentChunker,
    private embedder: EmbeddingProvider,
    private store: DocumentStore
  ) {}

  async ingest(connector: RagConnector): Promise<IngestResult> {
    const result: IngestResult = { documentsProcessed: 0, chunksCreated: 0, chunksUpdated: 0, chunksDeleted: 0, errors: [] }
    for await (const doc of connector.listDocuments()) {
      try {
        await this.ingestDocument(doc, connector.sourceType, result)
        result.documentsProcessed++
      } catch (err) {
        result.errors.push(`${doc.sourceId}: ${err}`)
        logger.error({ err, sourceId: doc.sourceId }, 'Ingestion error')
      }
    }
    return result
  }

  async ingestDocument(doc: RawDocument, sourceType?: string, result?: IngestResult): Promise<void> {
    const chunks = this.chunker.chunk(doc.content)

    for (let i = 0; i < chunks.length; i++) {
      const chunkContent = chunks[i]
      const hash = createHash('sha256').update(doc.sourceId + ':' + i + ':' + chunkContent).digest('hex')

      // Check if already exists
      const existing = await this.store.getByHash(hash)
      if (existing) {
        if (result) result.chunksUpdated++
        continue
      }

      const embedding = await this.embedder.embed(chunkContent)
      await this.store.upsertChunk({
        sourceType: sourceType ?? 'unknown',
        sourceId: doc.sourceId,
        title: doc.title,
        content: chunkContent,
        embedding,
        hash,
        chunkIndex: i,
        metadata: doc.metadata,
      })
      if (result) result.chunksCreated++
    }
  }

  async removeDocument(sourceType: string, sourceId: string): Promise<void> {
    await this.store.removeBySource(sourceType, sourceId)
  }

  async syncConnector(connector: RagConnector): Promise<SyncResult> {
    const ingestResult = await this.ingest(connector)
    return { ...ingestResult, documentsSkipped: 0 }
  }
}
