import type { DatabaseQueries, SlaStatus } from '../types.js'
import type { ProtocolTemplate, SlaDefinition } from './types.js'
import { evaluateExpression } from './expressions.js'
import { getPool } from '../db/connection.js'
import { logger } from '../logger.js'

export class SlaTracker {
  constructor(
    private db: DatabaseQueries,
    private notifier: (channels: string[], message: string) => Promise<void>
  ) {}

  async computeDeadlines(processId: string, template: ProtocolTemplate): Promise<void> {
    if (!template.sla || template.sla.length === 0) return

    const process = await this.db.processes.get(processId) as { started_at: Date; id: string }
    const tasks = await this.db.tasks.getByProcess(processId) as Array<{ id: string; task_path: string }>

    for (const slaDef of template.sla) {
      const context: Record<string, unknown> = {
        process: { startedAt: process.started_at.toISOString() },
        now: new Date().toISOString(),
      }

      let deadline: Date
      try {
        const result = evaluateExpression(slaDef.deadlineExpression, context)
        deadline = new Date(result as string)
      } catch (err) {
        logger.error({ err, expression: slaDef.deadlineExpression }, 'Failed to compute SLA deadline')
        continue
      }

      if (slaDef.taskPath === '*') {
        // Process-level SLA — apply to all tasks
        for (const task of tasks) {
          await this.db.tasks.update(task.id, { sla_deadline: deadline })
        }
      } else {
        const task = tasks.find(t => t.task_path === slaDef.taskPath)
        if (task) await this.db.tasks.update(task.id, { sla_deadline: deadline })
      }
    }
  }

  async checkDeadlines(): Promise<void> {
    const pool = getPool()
    const warningThreshold = 0.8 // 80% elapsed

    // Find tasks with SLA deadlines
    const { rows: tasks } = await pool.query(
      `SELECT t.*, p.started_at as process_started_at
       FROM tasks t
       JOIN processes p ON p.id = t.process_id
       WHERE t.sla_deadline IS NOT NULL
         AND t.status NOT IN ('completed', 'failed', 'skipped', 'cancelled')
         AND t.sla_warning_sent = false`
    )

    for (const task of tasks) {
      const now = Date.now()
      const start = new Date(task.process_started_at as string).getTime()
      const deadline = new Date(task.sla_deadline as string).getTime()
      const total = deadline - start
      const elapsed = now - start
      const ratio = elapsed / total

      if (ratio >= 1.0) {
        // Breached
        await this.recordEvent(task.process_id as string, task.id as string, 'breach')
        await this.db.tasks.update(task.id as string, { sla_warning_sent: true })
        logger.warn({ taskPath: task.task_path, processId: task.process_id }, 'SLA breached')
      } else if (ratio >= warningThreshold) {
        // Warning
        await this.recordEvent(task.process_id as string, task.id as string, 'warning')
        await this.db.tasks.update(task.id as string, { sla_warning_sent: true })
        logger.warn({ taskPath: task.task_path, ratio }, 'SLA warning threshold reached')
        await this.notifier([], `⚠️ SLA Warning: Task ${task.task_path as string} is at ${Math.round(ratio * 100)}% of deadline`)
      }
    }
  }

  async recordEvent(processId: string, taskId: string, type: 'warning' | 'breach' | 'met'): Promise<void> {
    const pool = getPool()
    await pool.query(
      `INSERT INTO sla_events (process_id, task_id, event_type, deadline, actual)
       VALUES ($1, $2, $3, NOW(), NOW())`,
      [processId, taskId, type]
    )
  }

  async getSlaStatus(processId: string): Promise<SlaStatus> {
    const tasks = await this.db.tasks.getByProcess(processId) as Array<{
      task_path: string; sla_deadline?: Date; status: string
    }>

    const taskStatuses = tasks.filter(t => t.sla_deadline).map(t => {
      const now = Date.now()
      const deadline = new Date(t.sla_deadline!).getTime()
      const remainingMs = deadline - now
      const status: 'on_track' | 'warning' | 'breached' | 'met' =
        t.status === 'completed' ? 'met'
        : remainingMs < 0 ? 'breached'
        : remainingMs < (deadline * 0.2) ? 'warning'
        : 'on_track'
      return { taskPath: t.task_path, deadline: new Date(deadline), status, remainingMs }
    })

    const overallStatus: SlaStatus['overallStatus'] =
      taskStatuses.some(t => t.status === 'breached') ? 'breached'
      : taskStatuses.some(t => t.status === 'warning') ? 'at_risk'
      : 'on_track'

    const metCount = taskStatuses.filter(t => t.status === 'met').length
    const complianceRate = taskStatuses.length > 0 ? metCount / taskStatuses.length : 1.0

    return { processId, overallStatus, taskStatuses, complianceRate }
  }
}
