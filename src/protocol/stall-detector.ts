import type { DatabaseQueries } from '../types.js'
import type { ResolutionOption } from './types.js'
import { logger } from '../logger.js'

export class StallDetector {
  constructor(private db: DatabaseQueries) {}

  async detectStall(processId: string): Promise<{ isStalled: boolean; stallCode?: string; reason?: string; options?: ResolutionOption[] }> {
    const tasks = await this.db.tasks.getByProcess(processId) as Array<{
      id: string; task_path: string; status: string; attempt: number; max_retries: number; error?: string
    }>

    const runningTasks = tasks.filter(t => t.status === 'running')
    const failedTasks = tasks.filter(t => t.status === 'failed')
    const pendingTasks = tasks.filter(t => t.status === 'pending' || t.status === 'ready')

    // Stall: no running tasks but still pending tasks
    if (runningTasks.length === 0 && pendingTasks.length > 0 && failedTasks.length > 0) {
      const failedTask = failedTasks[0]
      const options: ResolutionOption[] = [
        { action: 'retry_with_hint', description: 'Retry the failed task with additional guidance', hint: 'Check logs for details' },
        { action: 'manual_output', description: 'Provide the output manually', outputSchema: {} },
        { action: 'skip_with_default', description: 'Skip the task with a default output', defaultOutput: {} },
        { action: 'revert', description: 'Revert to a previous task and re-run from there' },
        { action: 'abort_branch', description: 'Abort this branch and continue other branches' },
        { action: 'abort_process', description: 'Abort the entire process' },
      ]
      return {
        isStalled: true,
        stallCode: 'TASK_FAILED',
        reason: `Task ${failedTask.task_path} failed after ${failedTask.attempt} attempts: ${failedTask.error ?? 'unknown error'}`,
        options,
      }
    }

    logger.debug({ processId }, 'No stall detected')
    return { isStalled: false }
  }
}
