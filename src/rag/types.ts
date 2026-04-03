// RAG-specific types (most are in src/types.ts, this file has RAG internals)
export interface ChunkOptions {
  targetTokens?: number
  overlapTokens?: number
  language?: 'en' | 'cs' | 'auto'
}

export interface DocumentChunker {
  chunk(text: string, options?: ChunkOptions): string[]
}
