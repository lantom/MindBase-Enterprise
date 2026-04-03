import type { FastifyInstance } from 'fastify'
import type { DatabaseQueries } from '../../types.js'
import type { ProcessAnalyzer } from '../../observer/analyzer.js'
import type { AgentLifecycleManager } from '../../observer/agent-lifecycle.js'

export function createObserverRoutes(db: DatabaseQueries, analyzer: ProcessAnalyzer, lifecycle: AgentLifecycleManager) {
  return async function observerRoutes(app: FastifyInstance): Promise<void> {
    app.get('/observer/kpi/:protocol', async (req, _reply) => {
      const { protocol } = req.params as { protocol: string }
      return analyzer.getProcessKpi(protocol)
    })

    app.get('/observer/proposals', async () => db.observer.getPendingProposals())

    app.post('/observer/proposals/:id', async (req, reply) => {
      const { id } = req.params as { id: string }
      const body = req.body as { action: 'approve' | 'reject'; reason?: string }
      if (body.action === 'approve') {
        await db.observer.updateProposal(id, 'approved', 'api')
        await lifecycle.applyProposal(id).catch(() => {})
      } else {
        await db.observer.updateProposal(id, 'rejected')
      }
      return reply.send({ ok: true })
    })
  }
}
