import Fastify from 'fastify'
import type { DatabaseQueries, HitlManager, EmbeddingProvider } from '../types.js'
import type { AppConfig } from '../config.js'
import type { ProtocolEngine } from '../protocol/engine.js'
import type { ProtocolAuthoringService } from '../protocol/authoring.js'
import type { ProcessAnalyzer } from '../observer/analyzer.js'
import type { AgentLifecycleManager } from '../observer/agent-lifecycle.js'
import type { RagContextBuilder } from '../rag/context-builder.js'
import { createAuthMiddleware } from './middleware/auth.js'
import { createEntraAuthMiddleware } from './middleware/entra-auth.js'
import { healthRoutes } from './routes/health.js'
import { createProcessRoutes } from './routes/processes.js'
import { createHitlRoutes } from './routes/hitl.js'
import { createProtocolRoutes } from './routes/protocols.js'
import { createDocumentRoutes } from './routes/documents.js'
import { createAgentRoutes } from './routes/agents.js'
import { createObserverRoutes } from './routes/observer.js'
import { createChatRoutes } from './routes/chat.js'
import { registerStaticRoutes } from './routes/static.js'
import { logger } from '../logger.js'

export interface ApiServerDeps {
  config: AppConfig
  db: DatabaseQueries
  engine: ProtocolEngine
  hitlManager: HitlManager
  authoring: ProtocolAuthoringService
  analyzer: ProcessAnalyzer
  lifecycle: AgentLifecycleManager
  embedder: EmbeddingProvider
  ragContextBuilder: RagContextBuilder
}

export async function createApiServer(deps: ApiServerDeps) {
  const app = Fastify({ logger: false })

  const auth = createAuthMiddleware(deps.config)
  const entraAuth = createEntraAuthMiddleware(deps.config)

  // Health routes (no auth)
  await app.register(healthRoutes, { prefix: '/api/v1' })

  // Protected routes
  app.addHook('onRequest', async (req, reply) => {
    if (req.url.startsWith('/api/v1/health') || req.url.startsWith('/api/v1/metrics')) return
    if (req.url.startsWith('/webhook')) return
    if (req.url === '/' || req.url.startsWith('/assets') || req.url.startsWith('/fonts')) return
    await entraAuth(req, reply)
    if (reply.sent) return
    await auth(req, reply)
  })

  await app.register(createProcessRoutes(deps.db, deps.engine), { prefix: '/api/v1' })
  await app.register(createHitlRoutes(deps.hitlManager), { prefix: '/api/v1' })
  await app.register(createProtocolRoutes(deps.db, deps.authoring), { prefix: '/api/v1' })
  await app.register(createDocumentRoutes(deps.db, deps.embedder), { prefix: '/api/v1' })
  await app.register(createAgentRoutes(deps.db), { prefix: '/api/v1' })
  await app.register(createObserverRoutes(deps.db, deps.analyzer, deps.lifecycle), { prefix: '/api/v1' })
  await app.register(createChatRoutes({ config: deps.config, db: deps.db, ragContextBuilder: deps.ragContextBuilder }), { prefix: '/api/v1' })

  await registerStaticRoutes(app)

  return app
}
