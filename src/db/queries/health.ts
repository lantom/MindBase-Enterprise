import { getPool } from '../connection.js'

export async function getProcess(processId: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM process_health WHERE process_id = $1',
    [processId]
  )
  return rows[0] ?? null
}

export async function updateProcess(processId: string, health: unknown): Promise<void> {
  const pool = getPool()
  const h = health as Record<string, unknown>
  await pool.query(
    `INSERT INTO process_health
       (process_id, status, stall_code, stall_reason, blocked_nodes,
        resolution_proposal, resolution_options, last_checked)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (process_id) DO UPDATE
       SET status = EXCLUDED.status,
           stall_code = EXCLUDED.stall_code,
           stall_reason = EXCLUDED.stall_reason,
           blocked_nodes = EXCLUDED.blocked_nodes,
           resolution_proposal = EXCLUDED.resolution_proposal,
           resolution_options = EXCLUDED.resolution_options,
           last_checked = NOW()`,
    [
      processId,
      h.status,
      h.stallCode ?? null,
      h.stallReason ?? null,
      h.blockedNodes ? JSON.stringify(h.blockedNodes) : null,
      h.resolutionProposal ?? null,
      h.resolutionOptions ? JSON.stringify(h.resolutionOptions) : null,
    ]
  )
}
