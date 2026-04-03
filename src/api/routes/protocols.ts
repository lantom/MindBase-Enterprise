import type { FastifyInstance } from 'fastify'
import type { DatabaseQueries } from '../../types.js'
import type { ProtocolAuthoringService } from '../../protocol/authoring.js'

export function createProtocolRoutes(db: DatabaseQueries, authoring: ProtocolAuthoringService) {
  return async function protocolRoutes(app: FastifyInstance): Promise<void> {
    app.get('/protocols', async () => db.protocols.list())

    app.post('/protocol/author', async (req, reply) => {
      const body = req.body as { input: string; inputType?: string }
      try {
        const template = await authoring.authorFromText(body.input)
        return reply.code(201).send(template)
      } catch (err) {
        return reply.code(400).send({ error: String(err) })
      }
    })

    app.post('/protocol/import', async (req, reply) => {
      const body = req.body as { template: unknown }
      try {
        await db.protocols.save(body.template)
        return reply.code(201).send({ ok: true })
      } catch (err) {
        return reply.code(400).send({ error: String(err) })
      }
    })
  }
}
