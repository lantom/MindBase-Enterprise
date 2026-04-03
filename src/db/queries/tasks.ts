import { getPool } from '../connection.js'

export async function create(data: unknown): Promise<string> {
  const pool = getPool()
  const d = data as Record<string, unknown>
  const { rows } = await pool.query(
    `INSERT INTO tasks
       (process_id, task_path, node_type, name, agent, agent_version, prompt_template,
        input_mapping, output_schema, status, enabled, max_retries,
        checkpoint_policy, checkpoint_criteria, hitl_config,
        gate_condition, loop_config, subprocess_config, sla_deadline)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     RETURNING id`,
    [
      d.processId,
      d.taskPath,
      d.nodeType ?? 'task',
      d.name ?? '',
      d.agent ?? null,
      d.agentVersion ?? null,
      d.promptTemplate ?? null,
      JSON.stringify(d.inputMapping ?? {}),
      d.outputSchema ? JSON.stringify(d.outputSchema) : null,
      d.status ?? 'pending',
      d.enabled !== false,
      d.maxRetries ?? 3,
      d.checkpointPolicy ?? null,
      d.checkpointCriteria ? JSON.stringify(d.checkpointCriteria) : null,
      d.hitlConfig ? JSON.stringify(d.hitlConfig) : null,
      d.gateCondition ? JSON.stringify(d.gateCondition) : null,
      d.loopConfig ? JSON.stringify(d.loopConfig) : null,
      d.subprocessConfig ? JSON.stringify(d.subprocessConfig) : null,
      d.slaDeadline ?? null,
    ]
  )
  return rows[0].id as string
}

export async function get(id: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query('SELECT * FROM tasks WHERE id = $1', [id])
  return rows[0] ?? null
}

export async function getByPath(processId: string, path: string): Promise<unknown> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM tasks WHERE process_id = $1 AND task_path = $2',
    [processId, path]
  )
  return rows[0] ?? null
}

export async function update(id: string, updates: unknown): Promise<void> {
  const pool = getPool()
  const u = updates as Record<string, unknown>
  const setClauses: string[] = []
  const values: unknown[] = [id]
  let idx = 2

  const fieldMap: Record<string, string> = {
    status: 'status',
    output: 'output',
    error: 'error',
    attempt: 'attempt',
    resolvedInputs: 'resolved_inputs',
    startedAt: 'started_at',
    completedAt: 'completed_at',
    durationMs: 'duration_ms',
    slaWarningSent: 'sla_warning_sent',
    enabled: 'enabled',
  }

  for (const [key, col] of Object.entries(fieldMap)) {
    if (key in u) {
      const val = u[key]
      if (key === 'output' || key === 'resolvedInputs') {
        setClauses.push(`${col} = $${idx}`)
        values.push(val !== null ? JSON.stringify(val) : null)
      } else {
        setClauses.push(`${col} = $${idx}`)
        values.push(val)
      }
      idx++
    }
  }

  if (setClauses.length === 0) return

  await pool.query(
    `UPDATE tasks SET ${setClauses.join(', ')} WHERE id = $1`,
    values
  )
}

export async function getReady(processId: string): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    `SELECT * FROM tasks WHERE process_id = $1 AND status = 'ready' ORDER BY task_path`,
    [processId]
  )
  return rows
}

export async function getByProcess(processId: string): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    'SELECT * FROM tasks WHERE process_id = $1 ORDER BY task_path',
    [processId]
  )
  return rows
}

/**
 * Returns groups of tasks that can be executed in parallel.
 * Uses a simple approach: get all ready tasks, then group them by checking
 * which have no dependency relations between each other.
 */
export async function getIndependentReady(processId: string): Promise<unknown[][]> {
  const pool = getPool()

  // Get all ready tasks
  const { rows: readyTasks } = await pool.query(
    `SELECT * FROM tasks WHERE process_id = $1 AND status = 'ready' ORDER BY task_path`,
    [processId]
  )

  if (readyTasks.length === 0) return []

  // Get all dependency pairs among ready tasks
  const taskIds = readyTasks.map(t => t.id as string)
  const { rows: deps } = await pool.query(
    `SELECT from_task_id, to_task_id FROM task_dependencies
     WHERE process_id = $1
       AND from_task_id = ANY($2::uuid[])
       AND to_task_id = ANY($2::uuid[])`,
    [processId, taskIds]
  )

  // Build a set of dependency pairs for quick lookup
  const depPairs = new Set(deps.map(d => `${d.from_task_id}:${d.to_task_id}`))

  // Group tasks: tasks are independent if no dep relation exists between them in either direction
  const groups: unknown[][] = []
  const assigned = new Set<string>()

  for (const task of readyTasks) {
    if (assigned.has(task.id as string)) continue

    const group: unknown[] = [task]
    assigned.add(task.id as string)

    for (const other of readyTasks) {
      if (assigned.has(other.id as string)) continue
      const hasLink =
        depPairs.has(`${task.id}:${other.id}`) ||
        depPairs.has(`${other.id}:${task.id}`)
      if (!hasLink) {
        group.push(other)
        assigned.add(other.id as string)
      }
    }

    groups.push(group)
  }

  return groups
}

export async function createDependency(fromId: string, toId: string, processId: string): Promise<void> {
  const pool = getPool()
  await pool.query(
    `INSERT INTO task_dependencies (from_task_id, to_task_id, process_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (from_task_id, to_task_id) DO NOTHING`,
    [fromId, toId, processId]
  )
}

export async function areAllDependenciesMet(taskId: string): Promise<boolean> {
  const pool = getPool()
  // A dependency is met when the from_task is completed
  const { rows } = await pool.query(
    `SELECT COUNT(*) AS unmet
     FROM task_dependencies td
     JOIN tasks t ON t.id = td.from_task_id
     WHERE td.to_task_id = $1 AND t.status != 'completed'`,
    [taskId]
  )
  return parseInt(rows[0].unmet as string, 10) === 0
}

export async function enqueue(taskId: string, processId: string, priority = 0): Promise<void> {
  const pool = getPool()
  await pool.query(
    `INSERT INTO task_queue (task_id, process_id, priority)
     VALUES ($1, $2, $3)
     ON CONFLICT (task_id) DO UPDATE SET priority = EXCLUDED.priority`,
    [taskId, processId, priority]
  )
}

export async function dequeue(): Promise<unknown | null> {
  const pool = getPool()
  const { rows } = await pool.query(
    `DELETE FROM task_queue
     WHERE id = (
       SELECT id FROM task_queue
       ORDER BY priority DESC, enqueued_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING task_id, process_id, priority, enqueued_at`
  )
  return rows[0] ?? null
}

export async function dequeueBatch(limit: number): Promise<unknown[]> {
  const pool = getPool()
  const { rows } = await pool.query(
    `DELETE FROM task_queue
     WHERE id IN (
       SELECT id FROM task_queue
       ORDER BY priority DESC, enqueued_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING task_id, process_id, priority, enqueued_at`,
    [limit]
  )
  return rows
}
