import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AppConfig } from '../../config.js'
import { logger } from '../../logger.js'

export function createAuthMiddleware(config: AppConfig) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const apiKey = request.headers['x-api-key']
    if (!apiKey || apiKey !== config.apiKey) {
      reply.code(401).send({ error: 'Unauthorized' })
      return
    }
  }
}
