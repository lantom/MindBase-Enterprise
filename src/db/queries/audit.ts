import { getPool } from '../connection.js'

export async function logExecution(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO task_executions
       (task_id, process_id, attempt, context, constructed_prompt,
        agent_response_raw, parsed_output, validation_result,
        token_usage, duration_ms, cost_usd, status, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    [
      d.taskId ?? null,
      d.processId,
      d.attempt ?? 1,
      d.context ? JSON.stringify(d.context) : null,
      d.constructedPrompt ?? null,
      d.agentResponseRaw ?? null,
      d.parsedOutput ? JSON.stringify(d.parsedOutput) : null,
      d.validationResult ? JSON.stringify(d.validationResult) : null,
      d.tokenUsage ? JSON.stringify(d.tokenUsage) : null,
      d.durationMs ?? null,
      d.costUsd ?? null,
      d.status ?? 'success',
      d.error ?? null,
    ]
  )
  return rows[0].id as string
}

export async function logEvent(data: unknown): Promise<void> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  await pool.query(
    `INSERT INTO execution_logs (task_id, process_id, event_type, agent, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      d.taskId ?? null,
      d.processId ?? null,
      d.eventType,
      d.agent ?? null,
      JSON.stringify(d.details ?? {}),
    ]
  )
}
