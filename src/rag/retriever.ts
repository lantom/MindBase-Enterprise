import type { EmbeddingProvider, DocumentStore, RetrievedChunk } from '../types.js'

export class Retriever {
  constructor(
    private embedder: EmbeddingProvider,
    private store: DocumentStore
  ) {}

  async retrieve(
    query: string,
    options?: { topK?: number; scoreThreshold?: number; sourceTypes?: string[] }
  ): Promise<RetrievedChunk[]> {
    const embedding = await this.embedder.embed(query)
    return this.store.searchByEmbedding(embedding, {
      topK: options?.topK ?? 10,
      scoreThreshold: options?.scoreThreshold ?? 0.0,
      sourceTypes: options?.sourceTypes,
    })
  }
}
