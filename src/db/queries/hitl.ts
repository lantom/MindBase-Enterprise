import { getPool } from '../connection.js'

export async function create(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO hitl_requests
       (task_id, process_id, ticket_ref, type, channels, message,
        required_role, min_approvals, editable_fields, present_data,
        input_schema, task_output_snapshot, timeout_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    [
      d.taskId ?? null,
      d.processId,
      d.ticketRef,
      d.type,
      JSON.stringify(d.channels ?? []),
      d.message ?? '',
      d.requiredRole ?? null,
      d.minApprovals ?? 1,
      d.editableFields ? JSON.stringify(d.editableFields) : null,
      d.presentData ? JSON.stringify(d.presentData) : null,
      d.inputSchema ? JSON.stringify(d.inputSchema) : null,
      d.taskOutputSnapshot ? JSON.stringify(d.taskOutputSnapshot) : null,
      d.timeoutAt ?? null,
    ]
  )
  return rows[0].id as string
}

export async function getByTicket(ticketRef: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM hitl_requests WHERE ticket_ref = $1',
    [ticketRef]
  )
  return rows[0] ?? null
}

export async function updateResponse(
  requestId: string,
  response: unknown,
  status: string,
  respondedBy: string
): Promise<void> {
  const pool = getPool()
  await pool.query(
    `UPDATE hitl_requests
     SET human_response = $2,
         status = $3,
         responded_by = $4,
         responded_at = NOW(),
         responses = responses || jsonb_build_array($2)
     WHERE id = $1`,
    [requestId, JSON.stringify(response), status, respondedBy]
  )
}

export async function getTimedOut(): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT * FROM hitl_requests
     WHERE status = 'pending' AND timeout_at IS NOT NULL AND timeout_at <= NOW()`
  )
  return rows
}

export async function generateTicketRef(): Promise<string> {
  const pool = getPool()
  const { rows } = await pool.query('SELECT generate_hitl_ticket_ref() AS ref')
  return rows[0].ref as string
}
