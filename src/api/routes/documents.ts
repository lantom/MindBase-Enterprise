import type { FastifyInstance } from 'fastify'
import type { DatabaseQueries, EmbeddingProvider } from '../../types.js'

export function createDocumentRoutes(db: DatabaseQueries, embedder: EmbeddingProvider) {
  return async function documentRoutes(app: FastifyInstance): Promise<void> {
    app.post('/documents/ingest', async (req, reply) => {
      const body = req.body as { connectorType: string; config: unknown }
      return reply.code(202).send({ status: 'accepted', connectorType: body.connectorType })
    })

    app.get('/documents/search', async (req, _reply) => {
      const query = req.query as { query: string; topK?: string; sourceTypes?: string }
      const embedding = await embedder.embed(query.query)
      return db.documents.searchByEmbedding(embedding, {
        topK: query.topK ? parseInt(query.topK) : 10,
        sourceTypes: query.sourceTypes?.split(','),
      })
    })
  }
}
