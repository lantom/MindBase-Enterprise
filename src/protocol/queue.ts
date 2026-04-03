import type { DatabaseQueries } from '../types.js'

// This is a thin wrapper - actual implementation is in db/queries/tasks.ts
// Priority: process.priority * 1000 + taskDepthInGraph

export class TaskQueue {
  constructor(private db: DatabaseQueries) {}

  async enqueue(taskId: string, processId: string, priority = 0): Promise<void> {
    await this.db.queue.enqueue(taskId, processId, priority)
  }

  async dequeue(): Promise<{ taskId: string; processId: string } | null> {
    return this.db.queue.dequeue() as Promise<{ taskId: string; processId: string } | null>
  }

  async dequeueBatch(limit: number): Promise<Array<{ taskId: string; processId: string }>> {
    return this.db.queue.dequeueBatch(limit) as Promise<Array<{ taskId: string; processId: string }>>
  }
}
