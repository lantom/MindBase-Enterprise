import type { FastifyInstance } from 'fastify'
import type { DatabaseQueries } from '../../types.js'
import type { ProtocolEngine } from '../../protocol/engine.js'

export function createProcessRoutes(db: DatabaseQueries, engine: ProtocolEngine) {
  return async function processRoutes(app: FastifyInstance): Promise<void> {
    app.post('/process/start', async (req, reply) => {
      const body = req.body as { protocolName: string; version?: string; inputs?: Record<string, unknown>; startedBy?: string }
      try {
        const processId = await engine.startProcess(body.protocolName, body.inputs ?? {}, body.startedBy ?? 'api')
        return reply.code(201).send({ processId })
      } catch (err) {
        return reply.code(400).send({ error: String(err) })
      }
    })

    app.get('/process/:id', async (req, reply) => {
      const { id } = req.params as { id: string }
      const process = await db.processes.get(id)
      if (!process) return reply.code(404).send({ error: 'Process not found' })
      const slaStatus = await db.processes.getSlaStatus(id)
      return { process, slaStatus }
    })

    app.get('/process/:id/tasks', async (req, _reply) => {
      const { id } = req.params as { id: string }
      return db.tasks.getByProcess(id)
    })

    app.post('/process/:id/cancel', async (req, reply) => {
      const { id } = req.params as { id: string }
      await engine.cancelProcess(id)
      return reply.send({ ok: true })
    })

    app.post('/process/:id/pause', async (req, reply) => {
      const { id } = req.params as { id: string }
      await engine.pauseProcess(id)
      return reply.send({ ok: true })
    })

    app.post('/process/:id/resume', async (req, reply) => {
      const { id } = req.params as { id: string }
      await engine.resumeProcess(id)
      return reply.send({ ok: true })
    })
  }
}
