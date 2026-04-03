import type { FastifyInstance } from 'fastify'
import type { HitlManager } from '../../types.js'

export function createHitlRoutes(hitlManager: HitlManager) {
  return async function hitlRoutes(app: FastifyInstance): Promise<void> {
    app.post('/hitl/:ticket_ref', async (req, reply) => {
      const { ticket_ref } = req.params as { ticket_ref: string }
      const body = req.body as { action: string; response?: unknown; respondedBy: string }
      try {
        await hitlManager.handleResponse(ticket_ref, { action: body.action, data: body.response }, body.respondedBy)
        return reply.send({ ok: true })
      } catch (err) {
        return reply.code(400).send({ error: String(err) })
      }
    })
  }
}
