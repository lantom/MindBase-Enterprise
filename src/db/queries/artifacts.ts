import { getPool } from '../connection.js'

export async function save(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO artifacts (name, mime_type, size_bytes, hash, storage_path, process_id, task_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      d.name,
      d.mimeType ?? 'application/octet-stream',
      d.sizeBytes ?? null,
      d.hash ?? null,
      d.storagePath,
      d.processId ?? null,
      d.taskId ?? null,
      d.createdBy ?? null,
    ]
  )
  return rows[0].id as string
}

export async function get(id: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query('SELECT * FROM artifacts WHERE id = $1', [id])
  return rows[0] ?? null
}
