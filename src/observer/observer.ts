import type { DatabaseQueries } from '../types.js'
import type { AgentExecutor } from '../agent/executor.js'
import type { AppConfig } from '../config.js'
import type { ProcessAnalyzer } from './analyzer.js'
import type { AgentLifecycleManager } from './agent-lifecycle.js'
import type { ObserverActions } from './actions.js'
import { logger } from '../logger.js'

export class Observer {
  private interval: ReturnType<typeof setInterval> | null = null

  constructor(
    private db: DatabaseQueries,
    private agentExecutor: AgentExecutor,
    private config: AppConfig,
    private analyzer?: ProcessAnalyzer,
    private lifecycle?: AgentLifecycleManager,
    private actions?: ObserverActions
  ) {}

  async recordTaskMetrics(task: unknown, execution: unknown): Promise<void> {
    const t = task as { id?: string; process_id?: string; task_path?: string; agent?: string }
    const e = execution as { tokenUsage?: { promptTokens: number; completionTokens: number }; durationMs?: number }

    await this.db.observer.record({
      process_id: t.process_id,
      task_id: t.id,
      metric_type: 'task_execution',
      value: {
        taskPath: t.task_path,
        agent: t.agent,
        tokens: e.tokenUsage,
        durationMs: e.durationMs,
      },
      agent: t.agent,
    }).catch(err => logger.debug({ err }, 'Failed to record task metrics'))
  }

  async recordHitlMetrics(request: unknown): Promise<void> {
    const r = request as { process_id?: string; id?: string; type?: string }
    await this.db.observer.record({
      process_id: r.process_id,
      task_id: r.id,
      metric_type: 'hitl_created',
      value: { type: r.type },
    }).catch(() => {})
  }

  async recordProcessMetrics(process: unknown): Promise<void> {
    const p = process as { id?: string; status?: string; protocol_id?: string }
    await this.db.observer.record({
      process_id: p.id,
      metric_type: 'process_status',
      value: { status: p.status, protocolId: p.protocol_id },
    }).catch(() => {})
  }

  async recordCheckpointMetrics(checkpoint: unknown, result: unknown): Promise<void> {
    const c = checkpoint as { id?: string; process_id?: string }
    const r = result as { passed?: boolean; diagnostics?: string }
    await this.db.observer.record({
      process_id: c.process_id,
      metric_type: 'checkpoint_evaluation',
      value: { checkpointId: c.id, passed: r.passed, diagnostics: r.diagnostics },
    }).catch(() => {})
  }

  async autoRetryFailedTask(taskId: string, _modifiedParams?: unknown): Promise<void> {
    if (!this.config.observerAutoRetry) return
    await this.db.tasks.update(taskId, { status: 'ready', attempt: 0 })
    logger.info({ taskId }, 'Observer auto-retried failed task')
  }

  async autoFallbackModel(agentId: string, fallbackModel: string): Promise<void> {
    if (!this.config.observerAutoFallback) return
    const agent = await this.db.agents.get(agentId) as Record<string, unknown>
    if (!agent) return
    await this.db.agents.save({ ...agent, llm_model: fallbackModel })
    logger.info({ agentId, fallbackModel }, 'Observer auto-switched to fallback model')
  }

  async runAnalysisCycle(): Promise<void> {
    logger.debug('Observer analysis cycle starting')
    try {
      if (this.lifecycle) {
        const proposals = await this.lifecycle.evaluateAgents()
        logger.info({ proposalCount: proposals.length }, 'Observer generated proposals')
      }
      if (this.actions) {
        await this.actions.checkThresholds()
      }
    } catch (err) {
      logger.error({ err }, 'Observer analysis cycle error')
    }
  }

  async checkActions(): Promise<void> {
    if (this.actions) await this.actions.checkThresholds()
  }

  start(): void {
    const intervalMs = this.config.observerIntervalMinutes * 60 * 1000
    this.interval = setInterval(() => this.runAnalysisCycle(), intervalMs)
    logger.info({ intervalMinutes: this.config.observerIntervalMinutes }, 'Observer started')
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval)
      this.interval = null
    }
  }
}
