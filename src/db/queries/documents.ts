import { getPool } from '../connection.js'
import type { DocumentStore, RetrievedChunk } from '../../types.js'

function embeddingToString(embedding: number[]): string {
  return '[' + embedding.join(',') + ']'
}

export const documentStore: DocumentStore = {
  async upsertChunk(doc: {
    sourceType: string
    sourceId: string
    title: string
    content: string
    embedding: number[]
    hash: string
    chunkIndex: number
    metadata?: Record<string, unknown>
  }): Promise<string> {
    const pool = getPool()
    const { rows } = await pool.query(
      `INSERT INTO documents (source_type, source_id, title, content, embedding, hash, chunk_index, metadata)
       VALUES ($1, $2, $3, $4, $5::vector, $6, $7, $8)
       ON CONFLICT (hash) DO UPDATE
         SET title = EXCLUDED.title,
             content = EXCLUDED.content,
             embedding = EXCLUDED.embedding,
             metadata = EXCLUDED.metadata,
             updated_at = NOW()
       RETURNING id`,
      [
        doc.sourceType,
        doc.sourceId,
        doc.title,
        doc.content,
        embeddingToString(doc.embedding),
        doc.hash,
        doc.chunkIndex,
        JSON.stringify(doc.metadata ?? {}),
      ]
    )
    return rows[0].id as string
  },

  async removeBySource(sourceType: string, sourceId: string): Promise<void> {
    const pool = getPool()
    await pool.query(
      'DELETE FROM documents WHERE source_type = $1 AND source_id = $2',
      [sourceType, sourceId]
    )
  },

  async searchByEmbedding(
    embedding: number[],
    options?: { topK?: number; scoreThreshold?: number; sourceTypes?: string[] }
  ): Promise<RetrievedChunk[]> {
    const pool = getPool()
    const topK = options?.topK ?? 5
    const scoreThreshold = options?.scoreThreshold ?? 0
    const embStr = embeddingToString(embedding)

    let query: string
    let params: unknown[]

    if (options?.sourceTypes && options.sourceTypes.length > 0) {
      query = `
        SELECT id, title, content, source_type, metadata,
               1 - (embedding <=> $1::vector) AS score
        FROM documents
        WHERE embedding IS NOT NULL
          AND source_type = ANY($4::text[])
          AND 1 - (embedding <=> $1::vector) >= $3
        ORDER BY embedding <=> $1::vector
        LIMIT $2`
      params = [embStr, topK, scoreThreshold, options.sourceTypes]
    } else {
      query = `
        SELECT id, title, content, source_type, metadata,
               1 - (embedding <=> $1::vector) AS score
        FROM documents
        WHERE embedding IS NOT NULL
          AND 1 - (embedding <=> $1::vector) >= $3
        ORDER BY embedding <=> $1::vector
        LIMIT $2`
      params = [embStr, topK, scoreThreshold]
    }

    const { rows } = await pool.query(query, params)
    return rows.map(r => ({
      documentId: r.id as string,
      title: r.title as string,
      content: r.content as string,
      score: r.score as number,
      sourceType: r.source_type as string,
      metadata: (r.metadata ?? {}) as Record<string, unknown>,
    }))
  },

  async getByHash(hash: string): Promise<{ id: string } | null> {
    const pool = getPool()
    const { rows } = await pool.query('SELECT id FROM documents WHERE hash = $1', [hash])
    return rows[0] ? { id: rows[0].id as string } : null
  },
}
