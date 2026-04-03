import { getPool } from '../connection.js'
import type { Session } from '../../types.js'

export async function get(userId: string): Promise<Session | null> {
  const pool = getPool()
  const { rows } = await pool.query('SELECT * FROM sessions WHERE user_id = $1', [userId])
  if (!rows[0]) return null
  const r = rows[0]
  return {
    id: r.id as string,
    userId: r.user_id as string,
    agentSessionId: r.agent_session_id as string,
    updatedAt: r.updated_at as Date,
  }
}

export async function upsert(userId: string, agentSessionId: string): Promise<void> {
  const pool = getPool()
  await pool.query(
    `INSERT INTO sessions (user_id, agent_session_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET agent_session_id = $2, updated_at = NOW()`,
    [userId, agentSessionId]
  )
}

export async function deleteSession(userId: string): Promise<void> {
  const pool = getPool()
  await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId])
}
