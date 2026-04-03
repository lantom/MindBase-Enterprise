import type { WorkerResult } from '../types.js'
import { logger } from '../logger.js'

export interface WorkerTask {
  taskId: string
  processId: string
  execute: () => Promise<unknown>
}

export class WorkerPool {
  private activeCount = 0
  private queue: Array<{ task: WorkerTask; resolve: (r: WorkerResult) => void; reject: (e: unknown) => void }> = []

  constructor(private maxConcurrency: number = 3) {}

  async dispatch(tasks: WorkerTask[]): Promise<WorkerResult[]> {
    return Promise.all(tasks.map(t => this.dispatchOne(t)))
  }

  async dispatchOne(task: WorkerTask): Promise<WorkerResult> {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject })
      this.drain()
    })
  }

  private drain(): void {
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const item = this.queue.shift()!
      this.activeCount++
      this.run(item.task)
        .then(result => {
          item.resolve(result)
        })
        .catch(err => {
          item.reject(err)
        })
        .finally(() => {
          this.activeCount--
          this.drain()
        })
    }
  }

  private async run(task: WorkerTask): Promise<WorkerResult> {
    const start = Date.now()
    try {
      const output = await task.execute()
      return { taskId: task.taskId, success: true, output, durationMs: Date.now() - start }
    } catch (err) {
      logger.error({ err, taskId: task.taskId }, 'Worker task failed')
      return {
        taskId: task.taskId, success: false,
        error: err instanceof Error ? err.message : String(err),
        durationMs: Date.now() - start,
      }
    }
  }

  getActiveTasks(): number {
    return this.activeCount
  }
}
