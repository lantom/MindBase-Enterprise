import type { DatabaseQueries } from '../types.js'
import type { AgentExecutor } from '../agent/executor.js'
import type { MessagingGateway } from '../gateway/gateway.js'
import cronParser from 'cron-parser'
const { parseExpression } = cronParser as unknown as { parseExpression: (expr: string) => { next(): { toDate(): Date } } }
import { logger } from '../logger.js'

export interface ScheduledTask {
  id: string
  userId: string
  prompt: string
  schedule: string
  nextRun: Date
  lastRun?: Date
  lastResult?: string
  status: 'active' | 'paused' | 'deleted'
}

export class TaskScheduler {
  private pollInterval: ReturnType<typeof setInterval> | null = null
  private running = false

  constructor(
    private db: DatabaseQueries,
    private agentExecutor: AgentExecutor,
    private gateway: MessagingGateway,
    private systemPrompt: string = 'You are a helpful assistant executing a scheduled task.'
  ) {}

  start(pollIntervalMs = 60_000): void {
    if (this.pollInterval) return
    this.pollInterval = setInterval(() => this.tick(), pollIntervalMs)
    logger.info({ pollIntervalMs }, 'Scheduler started')
  }

  stop(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval)
      this.pollInterval = null
    }
  }

  private async tick(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      const dueTasks = await this.db.scheduler.getDue() as ScheduledTask[]
      for (const task of dueTasks) {
        await this.executeTask(task)
      }
    } catch (err) {
      logger.error({ err }, 'Scheduler tick error')
    } finally {
      this.running = false
    }
  }

  private async executeTask(task: ScheduledTask): Promise<void> {
    logger.info({ taskId: task.id }, 'Executing scheduled task')
    try {
      const result = await this.agentExecutor.execute(task.prompt, {
        systemPrompt: this.systemPrompt,
        maxTurns: 5,
      })

      const responseText = result.text ?? '(no response)'

      // Send result via gateway to user's chat
      await this.gateway.sendMessage({ chatId: task.userId, text: `Scheduled task result:\n${responseText}` })

      // Compute next run
      const nextRun = this.computeNextRun(task.schedule)
      await this.db.scheduler.updateNextRun(task.id, nextRun)
      logger.info({ taskId: task.id, nextRun }, 'Scheduled task completed')
    } catch (err) {
      logger.error({ err, taskId: task.id }, 'Scheduled task failed')
      const nextRun = this.computeNextRun(task.schedule)
      await this.db.scheduler.updateNextRun(task.id, nextRun)
    }
  }

  private computeNextRun(cronExpression: string): Date {
    try {
      const interval = parseExpression(cronExpression)
      return interval.next().toDate()
    } catch {
      // Default: run again in 1 hour if cron is invalid
      return new Date(Date.now() + 60 * 60 * 1000)
    }
  }
}
