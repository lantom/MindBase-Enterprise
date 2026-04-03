import { Pool, Client } from 'pg'
import { logger } from '../logger.js'
import { readdir, readFile } from 'fs/promises'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

let pool: Pool
let notifyClient: Client

export async function connectDatabase(databaseUrl: string): Promise<Pool> {
  pool = new Pool({ connectionString: databaseUrl })
  const client = await pool.connect()
  await client.query('SELECT 1')
  client.release()
  logger.info('Database connected')
  return pool
}

export function getPool(): Pool {
  if (!pool) throw new Error('Database not initialized. Call connectDatabase() first.')
  return pool
}

export async function getNotifyClient(databaseUrl: string): Promise<Client> {
  notifyClient = new Client({ connectionString: databaseUrl })
  await notifyClient.connect()
  return notifyClient
}

export async function runMigrations(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT UNIQUE NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const migrationsDir = join(__dirname, 'migrations')
  const files = (await readdir(migrationsDir)).filter(f => f.endsWith('.sql')).sort()

  for (const file of files) {
    const { rows } = await pool.query('SELECT 1 FROM _migrations WHERE filename = $1', [file])
    if (rows.length > 0) continue

    const sql = await readFile(join(migrationsDir, file), 'utf-8')
    logger.info({ migration: file }, 'Applying migration')
    await pool.query(sql)
    await pool.query('INSERT INTO _migrations (filename) VALUES ($1)', [file])
    logger.info({ migration: file }, 'Migration applied')
  }
}
