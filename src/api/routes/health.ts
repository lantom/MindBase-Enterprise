import type { FastifyInstance } from 'fastify'
import { getPool } from '../../db/connection.js'

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async (_req, _reply) => {
    try {
      await getPool().query('SELECT 1')
      return { status: 'ok', timestamp: new Date().toISOString(), version: '5.0.0' }
    } catch {
      return { status: 'error', timestamp: new Date().toISOString() }
    }
  })

  app.get('/metrics', async (_req, reply) => {
    reply.type('text/plain')
    return [
      '# HELP mindbase_up Application is up',
      '# TYPE mindbase_up gauge',
      'mindbase_up 1',
    ].join('\n')
  })
}
