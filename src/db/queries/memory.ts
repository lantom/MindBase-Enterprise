import { getPool } from '../connection.js'
import type { Memory, Turn, MemoryStore } from '../../types.js'

function embeddingToString(embedding: number[]): string {
  return '[' + embedding.join(',') + ']'
}

export const memoryStore: MemoryStore = {
  async saveTurn(userId: string, role: string, content: string): Promise<void> {
    const pool = getPool()
    await pool.query(
      'INSERT INTO turns (user_id, role, content) VALUES ($1, $2, $3)',
      [userId, role, content]
    )
  },

  async getRecentTurns(userId: string, limit = 10): Promise<Turn[]> {
    const pool = getPool()
    const { rows } = await pool.query(
      'SELECT * FROM turns WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit]
    )
    return rows.reverse().map(r => ({
      id: r.id as string,
      userId: r.user_id as string,
      role: r.role as Turn['role'],
      content: r.content as string,
      createdAt: r.created_at as Date,
    }))
  },

  async saveMemory(userId: string, content: string, embedding: number[], sector: 'semantic' | 'episodic'): Promise<void> {
    const pool = getPool()
    await pool.query(
      `INSERT INTO memories (user_id, content, embedding, sector)
       VALUES ($1, $2, $3::vector, $4)
       ON CONFLICT DO NOTHING`,
      [userId, content, embeddingToString(embedding), sector]
    )
  },

  async searchMemories(userId: string, embedding: number[], limit = 5): Promise<Memory[]> {
    const pool = getPool()
    const { rows } = await pool.query(
      `SELECT *, 1 - (embedding <=> $2::vector) as score
       FROM memories
       WHERE user_id = $1 AND embedding IS NOT NULL
       ORDER BY embedding <=> $2::vector
       LIMIT $3`,
      [userId, embeddingToString(embedding), limit]
    )
    if (rows.length > 0) {
      const ids = rows.map(r => r.id)
      await pool.query(
        `UPDATE memories SET accessed_at = NOW(), salience = 1.0 WHERE id = ANY($1::uuid[])`,
        [ids]
      )
    }
    return rows.map(r => ({
      id: r.id as string,
      userId: r.user_id as string,
      content: r.content as string,
      embedding: [],
      sector: r.sector as Memory['sector'],
      salience: r.salience as number,
      topicKey: r.topic_key as string | undefined,
      createdAt: r.created_at as Date,
      accessedAt: r.accessed_at as Date,
    }))
  },

  async decayMemories(): Promise<void> {
    const pool = getPool()
    await pool.query(
      `UPDATE memories SET salience = salience * 0.98
       WHERE created_at < NOW() - INTERVAL '1 day'`
    )
    await pool.query(`DELETE FROM memories WHERE salience < 0.1`)
  },
}
