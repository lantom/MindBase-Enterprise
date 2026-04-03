import { getPool } from '../connection.js'

export async function record(data: unknown): Promise<void> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  await pool.query(
    `INSERT INTO observations (process_id, task_id, metric_type, value, agent)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      d.processId ?? null,
      d.taskId ?? null,
      d.metricType,
      JSON.stringify(d.value),
      d.agent ?? null,
    ]
  )
}

export async function createNote(data: unknown): Promise<void> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  await pool.query(
    `INSERT INTO observer_notes (scope, scope_ref, category, content, severity, evidence)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      d.scope,
      d.scopeRef ?? null,
      d.category,
      d.content,
      d.severity ?? 'info',
      JSON.stringify(d.evidence ?? {}),
    ]
  )
}

export async function getNotes(scope?: string, severity?: string): Promise<unknown[]> {
  const pool = getPool()
  const conditions: string[] = []
  const values: unknown[] = []
  let idx = 1

  if (scope) {
    conditions.push(`scope = $${idx++}`)
    values.push(scope)
  }
  if (severity) {
    conditions.push(`severity = $${idx++}`)
    values.push(severity)
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  const { rows } = await pool.query(
    `SELECT * FROM observer_notes ${where} ORDER BY created_at DESC`,
    values
  )
  return rows
}

export async function getActions(): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM observer_actions WHERE enabled = true ORDER BY name'
  )
  return rows
}

export async function createProposal(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO observer_proposals (type, agent_id, description, evidence, proposed_change, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      d.type,
      d.agentId ?? null,
      d.description,
      JSON.stringify(d.evidence ?? {}),
      JSON.stringify(d.proposedChange ?? {}),
      d.status ?? 'pending',
    ]
  )
  return rows[0].id as string
}

export async function getProposal(id: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM observer_proposals WHERE id = $1',
    [id]
  )
  return rows[0] ?? null
}

export async function updateProposal(id: string, status: string, approvedBy?: string): Promise<void> {
  const pool = getPool()
  if (status === 'applied') {
    await pool.query(
      `UPDATE observer_proposals
       SET status = $2, approved_by = $3, applied_at = NOW()
       WHERE id = $1`,
      [id, status, approvedBy ?? null]
    )
  } else {
    await pool.query(
      `UPDATE observer_proposals
       SET status = $2, approved_by = $3
       WHERE id = $1`,
      [id, status, approvedBy ?? null]
    )
  }
}

export async function getPendingProposals(): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT * FROM observer_proposals WHERE status = 'pending' ORDER BY created_at DESC`
  )
  return rows
}

export async function getProcessKpi(processId: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT
       p.id AS process_id,
       pt.name AS protocol_name,
       COUNT(te.id) AS total_runs,
       AVG(te.duration_ms) AS avg_duration_ms,
       SUM(CASE WHEN te.status = 'success' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(te.id), 0) AS success_rate,
       AVG(te.cost_usd) AS avg_cost_usd
     FROM processes p
     LEFT JOIN protocol_templates pt ON pt.id = p.protocol_id
     LEFT JOIN task_executions te ON te.process_id = p.id
     WHERE p.id = $1
     GROUP BY p.id, pt.name`,
    [processId]
  )
  return rows[0] ?? null
}

export async function getAgentKpi(agentId: string, period = '30 days'): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT
       t.agent AS agent_id,
       COUNT(te.id) AS total_executions,
       AVG(te.duration_ms) AS avg_duration_ms,
       AVG((te.token_usage->>'totalTokens')::float) AS avg_tokens,
       AVG(te.cost_usd) AS avg_cost_usd,
       SUM(CASE WHEN te.status = 'success' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(te.id), 0) AS success_rate
     FROM task_executions te
     JOIN tasks t ON t.id = te.task_id
     WHERE t.agent = $1
       AND te.timestamp >= NOW() - ($2::text)::interval
     GROUP BY t.agent`,
    [agentId, period]
  )
  return rows[0] ?? null
}
