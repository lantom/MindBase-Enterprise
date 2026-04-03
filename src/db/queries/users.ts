import { getPool } from '../connection.js'
import type { User } from '../../types.js'

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: row.id as string,
    platformId: row.platform_id as string,
    platform: row.platform as User['platform'],
    role: row.role as User['role'],
    displayName: row.display_name as string,
    language: row.language as string,
    voiceMode: row.voice_mode as boolean,
    createdAt: row.created_at as Date,
    lastActiveAt: row.last_active_at as Date,
  }
}

export async function getByPlatformId(platformId: string, platform: string): Promise<User | null> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM users WHERE platform_id = $1 AND platform = $2',
    [platformId, platform]
  )
  return rows[0] ? rowToUser(rows[0]) : null
}

export async function upsert(user: Partial<User> & { platformId: string; platform: string }): Promise<string> {
  const pool = getPool()
  const { rows } = await pool.query(
    `INSERT INTO users (platform_id, platform, role, display_name, language, voice_mode)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (platform_id, platform) DO UPDATE
       SET display_name = EXCLUDED.display_name,
           last_active_at = NOW()
     RETURNING id`,
    [user.platformId, user.platform, user.role ?? 'user', user.displayName ?? '', user.language ?? 'en', user.voiceMode ?? false]
  )
  return rows[0].id as string
}
