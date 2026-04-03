import type { RawDocument, DocumentChange, ListOptions } from '../../types.js'

export interface RagConnector {
  readonly sourceType: string
  listDocuments(options?: ListOptions): AsyncIterable<RawDocument>
  getDocument(sourceId: string): Promise<RawDocument | null>
  watchChanges?(callback: (change: DocumentChange) => void): void
}
