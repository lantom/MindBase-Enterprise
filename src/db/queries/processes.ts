import { getPool } from '../connection.js'

export async function getProtocol(name: string, version?: string): Promise<unknown> {
  const pool = getPool()
  if (version) {
    const { rows } = await pool.query(
      'SELECT * FROM protocol_templates WHERE name = $1 AND version = $2',
      [name, version]
    )
    return rows[0] ?? null
  }
  // Return latest by created_at if no version specified
  const { rows } = await pool.query(
    `SELECT * FROM protocol_templates WHERE name = $1
     ORDER BY created_at DESC LIMIT 1`,
    [name]
  )
  return rows[0] ?? null
}

export async function listProtocols(status?: string): Promise<unknown[]> {
  const pool = getPool()
  if (status) {
    const { rows } = await pool.query(
      'SELECT * FROM protocol_templates WHERE status = $1 ORDER BY name, version',
      [status]
    )
    return rows
  }
  const { rows } = await pool.query(
    'SELECT * FROM protocol_templates ORDER BY name, version'
  )
  return rows
}

export async function saveProtocol(template: unknown): Promise<void> {
  const pool = getPool()
  const t = template as Record<string, unknown>
  await pool.query(
    `INSERT INTO protocol_templates
       (name, version, description, trigger_description, config, input_schema, nodes,
        fragments, definitions, output_assembly, migration_from, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (name, version) DO UPDATE
       SET description = EXCLUDED.description,
           trigger_description = EXCLUDED.trigger_description,
           config = EXCLUDED.config,
           input_schema = EXCLUDED.input_schema,
           nodes = EXCLUDED.nodes,
           fragments = EXCLUDED.fragments,
           definitions = EXCLUDED.definitions,
           output_assembly = EXCLUDED.output_assembly,
           migration_from = EXCLUDED.migration_from,
           status = EXCLUDED.status`,
    [
      t.name,
      t.version,
      t.description ?? null,
      t.triggerDescription ?? null,
      JSON.stringify(t.config ?? {}),
      JSON.stringify(t.inputSchema ?? {}),
      JSON.stringify(t.nodes ?? []),
      t.fragments ? JSON.stringify(t.fragments) : null,
      t.definitions ? JSON.stringify(t.definitions) : null,
      t.outputAssembly ? JSON.stringify(t.outputAssembly) : null,
      t.migrationFrom ? JSON.stringify(t.migrationFrom) : null,
      t.status ?? 'active',
      t.createdBy ?? null,
    ]
  )
}

export async function create(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO processes (protocol_id, protocol_version, name, inputs, status, started_by, priority)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      d.protocolId,
      d.protocolVersion ?? '1.0',
      d.name ?? '',
      JSON.stringify(d.inputs ?? {}),
      d.status ?? 'pending',
      d.startedBy ?? 'system',
      d.priority ?? 0,
    ]
  )
  return rows[0].id as string
}

export async function get(id: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query('SELECT * FROM processes WHERE id = $1', [id])
  return rows[0] ?? null
}

export async function updateStatus(id: string, status: string, error?: string): Promise<void> {
  const pool = getPool()
  if (status === 'completed' || status === 'failed' || status === 'cancelled') {
    await pool.query(
      `UPDATE processes SET status = $2, error = $3, completed_at = NOW() WHERE id = $1`,
      [id, status, error ?? null]
    )
  } else {
    await pool.query(
      `UPDATE processes SET status = $2, error = $3 WHERE id = $1`,
      [id, status, error ?? null]
    )
  }
}

export async function list(status?: string): Promise<unknown[]> {
  const pool = getPool()
  if (status) {
    const { rows } = await pool.query(
      'SELECT * FROM processes WHERE status = $1 ORDER BY started_at DESC',
      [status]
    )
    return rows
  }
  const { rows } = await pool.query('SELECT * FROM processes ORDER BY started_at DESC')
  return rows
}

export async function getSlaStatus(id: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT p.id AS process_id, p.status AS process_status,
            se.event_type, se.task_id, se.deadline, se.actual, se.created_at AS event_at
     FROM processes p
     LEFT JOIN sla_events se ON se.process_id = p.id
     WHERE p.id = $1
     ORDER BY se.created_at DESC`,
    [id]
  )
  return rows
}
