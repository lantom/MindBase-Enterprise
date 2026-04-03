import { getPool } from '../connection.js'

export async function get(agentId: string, version?: string): Promise<unknown> {
  const pool = getPool()
  if (version) {
    const { rows } = await pool.query(
      'SELECT * FROM agent_registry WHERE agent_id = $1 AND version = $2',
      [agentId, version]
    )
    return rows[0] ?? null
  }
  // Return latest active version
  const { rows } = await pool.query(
    `SELECT * FROM agent_registry WHERE agent_id = $1 AND status = 'active'
     ORDER BY version DESC LIMIT 1`,
    [agentId]
  )
  return rows[0] ?? null
}

export async function getLatestVersion(agentId: string): Promise<string> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT version FROM agent_registry WHERE agent_id = $1
     ORDER BY version DESC LIMIT 1`,
    [agentId]
  )
  if (!rows[0]) throw new Error(`Agent not found: ${agentId}`)
  return rows[0].version as string
}

export async function list(): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM agent_registry ORDER BY agent_id, version DESC'
  )
  return rows
}

export async function save(agent: unknown): Promise<void> {
  const pool = getPool()
  const a = agent as Record<string, unknown>
  await pool.query(
    `INSERT INTO agent_registry
       (agent_id, version, name, description, execution_mode, config,
        system_prompt, skills, tools, llm_provider, llm_model,
        max_tokens, temperature, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (agent_id, version) DO UPDATE
       SET name = EXCLUDED.name,
           description = EXCLUDED.description,
           execution_mode = EXCLUDED.execution_mode,
           config = EXCLUDED.config,
           system_prompt = EXCLUDED.system_prompt,
           skills = EXCLUDED.skills,
           tools = EXCLUDED.tools,
           llm_provider = EXCLUDED.llm_provider,
           llm_model = EXCLUDED.llm_model,
           max_tokens = EXCLUDED.max_tokens,
           temperature = EXCLUDED.temperature,
           status = EXCLUDED.status`,
    [
      a.agentId,
      a.version,
      a.name ?? '',
      a.description ?? null,
      a.executionMode ?? 'react',
      JSON.stringify(a.config ?? {}),
      a.systemPrompt ?? '',
      JSON.stringify(a.skills ?? []),
      JSON.stringify(a.tools ?? []),
      a.llmProvider ?? null,
      a.llmModel ?? null,
      a.maxTokens ?? 4096,
      a.temperature ?? 0.7,
      a.status ?? 'active',
    ]
  )
}

export async function updateStatus(agentId: string, version: string, status: string): Promise<void> {
  const pool = getPool()
  await pool.query(
    'UPDATE agent_registry SET status = $3 WHERE agent_id = $1 AND version = $2',
    [agentId, version, status]
  )
}
