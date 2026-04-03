import type { FastifyInstance } from 'fastify'
import type { DatabaseQueries } from '../../types.js'

export function createAgentRoutes(db: DatabaseQueries) {
  return async function agentRoutes(app: FastifyInstance): Promise<void> {
    app.get('/agents', async () => db.agents.list())

    app.put('/agents/:id', async (req, reply) => {
      const { id } = req.params as { id: string }
      const body = req.body as Record<string, unknown>
      await db.agents.save({ ...body, agent_id: id })
      return reply.send({ ok: true })
    })
  }
}
