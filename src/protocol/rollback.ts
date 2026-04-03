import type { DatabaseQueries } from '../types.js'
import { getPool } from '../db/connection.js'
import { logger } from '../logger.js'

export class RollbackManager {
  constructor(private db: DatabaseQueries) {}

  async rollbackTask(taskId: string, processId: string): Promise<void> {
    const pool = getPool()

    // Use recursive CTE to find all downstream tasks
    const { rows: downstreamTasks } = await pool.query(
      `WITH RECURSIVE downstream AS (
        SELECT t.id, t.task_path, t.status
        FROM tasks t
        WHERE t.id = $1
        UNION ALL
        SELECT t.id, t.task_path, t.status
        FROM tasks t
        JOIN task_dependencies td ON td.to_task_id = t.id
        JOIN downstream d ON td.from_task_id = d.id
        WHERE t.process_id = $2
      )
      SELECT * FROM downstream`,
      [taskId, processId]
    )

    // Mark all downstream tasks as reverted/blocked
    for (const task of downstreamTasks) {
      if (task.id === taskId) {
        await this.db.tasks.update(task.id, { status: 'reverted', output: null })
      } else {
        await this.db.tasks.update(task.id, { status: 'blocked' })
      }
    }

    logger.info({ taskId, processId, downstreamCount: downstreamTasks.length }, 'Task rolled back')
  }
}
