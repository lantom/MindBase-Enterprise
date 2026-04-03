import type { FastifyInstance } from 'fastify'
import fastifyStatic from '@fastify/static'
import { fileURLToPath } from 'url'
import { join, dirname } from 'path'
import { existsSync } from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FRONTEND_DIST = join(__dirname, '../../../frontend/dist')

export async function registerStaticRoutes(app: FastifyInstance): Promise<void> {
  if (!existsSync(FRONTEND_DIST)) {
    // Frontend not built yet — skip static serving (API-only mode)
    app.log.info('Frontend dist not found, skipping static file serving')
    return
  }

  await app.register(fastifyStatic, {
    root: FRONTEND_DIST,
    prefix: '/',
    index: 'index.html',
  })

  // SPA fallback — serve index.html for all non-API routes
  app.setNotFoundHandler(async (_req, reply) => {
    return reply.sendFile('index.html')
  })

  app.log.info({ root: FRONTEND_DIST }, 'Serving frontend static files')
}
