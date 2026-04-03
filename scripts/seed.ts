#!/usr/bin/env tsx
// Seed initial data: default admin user, sample protocol, sample agent
import 'dotenv/config'
import { Pool } from 'pg'
import { readFile } from 'fs/promises'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://mindbase:mindbase@localhost:5432/mindbase'

const pool = new Pool({ connectionString: databaseUrl })

async function seed() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // Default admin user (platform: webhook for local/system use)
    await client.query(`
      INSERT INTO users (platform_id, platform, display_name, role)
      VALUES ('admin', 'webhook', 'Admin', 'admin')
      ON CONFLICT (platform_id, platform) DO NOTHING
    `)
    console.log('✓ Admin user seeded')

    // Default agent
    await client.query(`
      INSERT INTO agent_registry (agent_id, version, name, description, execution_mode, system_prompt, skills, tools, llm_model, status)
      VALUES (
        'general-assistant',
        '1.0.0',
        'General Assistant',
        'Default general-purpose AI assistant',
        'react',
        'You are a helpful AI assistant. Answer questions accurately and concisely.',
        '[]',
        '["search_documents","get_process_status","create_process","list_processes"]',
        'claude-opus-4-6',
        'active'
      )
      ON CONFLICT (agent_id, version) DO NOTHING
    `)
    console.log('✓ Default agent seeded')

    // Sample protocol from file
    const sampleProtocolPath = join(__dirname, '..', 'protocols', 'sample-process.json')
    try {
      const raw = await readFile(sampleProtocolPath, 'utf-8')
      const tpl = JSON.parse(raw)
      await client.query(`
        INSERT INTO protocol_templates (name, version, description, trigger_description, config, input_schema, nodes, status, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', 'seed')
        ON CONFLICT DO NOTHING
      `, [
        tpl.name ?? tpl.protocolId,
        tpl.version ?? '1.0.0',
        tpl.description ?? '',
        tpl.triggerDescription ?? '',
        JSON.stringify(tpl.config ?? {}),
        JSON.stringify(tpl.inputSchema ?? {}),
        JSON.stringify(tpl.nodes ?? []),
      ])
      console.log('✓ Sample protocol seeded')
    } catch {
      console.log('  (skipping sample protocol — file not found or invalid)')
    }

    await client.query('COMMIT')
    console.log('Seed complete.')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

try {
  await seed()
} catch (err) {
  console.error('Seed failed:', err)
  process.exit(1)
} finally {
  await pool.end()
}
