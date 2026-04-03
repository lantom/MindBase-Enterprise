#!/usr/bin/env tsx
// Run database migrations
import 'dotenv/config'
import { Pool } from 'pg'
import { runMigrations } from '../src/db/connection.js'

const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://mindbase:mindbase@localhost:5432/mindbase'

const pool = new Pool({ connectionString: databaseUrl })

try {
  console.log('Running migrations...')
  await runMigrations(pool)
  console.log('All migrations applied successfully.')
} catch (err) {
  console.error('Migration failed:', err)
  process.exit(1)
} finally {
  await pool.end()
}
