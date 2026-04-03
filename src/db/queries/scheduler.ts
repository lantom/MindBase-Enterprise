import { getPool } from '../connection.js'

export async function getDue(): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT * FROM scheduled_tasks
     WHERE status = 'active' AND next_run <= NOW()
     ORDER BY next_run ASC`
  )
  return rows
}

export async function updateNextRun(taskId: string, nextRun: Date): Promise<void> {
  const pool = getPool()
  await pool.query(
    `UPDATE scheduled_tasks SET next_run = $2, last_run = NOW() WHERE id = $1`,
    [taskId, nextRun]
  )
}
