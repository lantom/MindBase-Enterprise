import type { Client } from 'pg'
import type { DatabaseQueries, HitlManager, ProcessState, HitlConfig } from '../types.js'
import type { AgentExecutor } from '../agent/executor.js'
import type { CorridorEngine } from './corridor.js'
import type { SlaTracker } from './sla.js'
import type { WorkerPool } from './worker-pool.js'
import type { ProtocolTemplate, TaskNode, GateNode, LoopNode, CheckpointNode } from './types.js'
import { ProtocolLoader } from './loader.js'
import { InputResolver } from './resolver.js'
import { buildAgentPrompt } from './prompt-builder.js'
import { evaluateExpression } from './expressions.js'
import { validateSchema } from './validator.js'
import { RollbackManager } from './rollback.js'
import { StallDetector } from './stall-detector.js'
import { logger } from '../logger.js'

const MAX_SUBPROCESS_DEPTH = 5
const TICK_INTERVAL_MS = 30_000

export class ProtocolEngine {
  private loader: ProtocolLoader
  private resolver: InputResolver
  private rollback: RollbackManager
  private stallDetector: StallDetector
  private tickInterval: ReturnType<typeof setInterval> | null = null
  private subprocessDepth = 0

  constructor(
    private db: DatabaseQueries,
    private agentExecutor: AgentExecutor,
    private corridorEngine: CorridorEngine,
    private hitlManager: HitlManager,
    private observer: { recordTaskMetrics: (task: unknown, execution: unknown) => Promise<void> },
    private slaTracker: SlaTracker,
    private workerPool: WorkerPool,
    private notifyClient: Client
  ) {
    this.loader = new ProtocolLoader(db)
    this.resolver = new InputResolver()
    this.rollback = new RollbackManager(db)
    this.stallDetector = new StallDetector(db)
  }

  async startProcess(templateName: string, inputs: Record<string, unknown>, startedBy: string): Promise<string> {
    // Load and validate template
    const template = await this.loader.loadFromDb(templateName)
    const expanded = this.loader.expandFragments(template)
    this.loader.validateDag(expanded.nodes)

    // Validate inputs (skip if no schema defined)
    const inputSchema = template.inputs
    if (inputSchema && typeof inputSchema === 'object' && Object.keys(inputSchema).length > 0) {
      const inputValidation = validateSchema(inputs, inputSchema as Record<string, unknown>)
      if (!inputValidation.valid) {
        throw new Error(`Invalid process inputs: ${inputValidation.errors.join(', ')}`)
      }
    }

    // Create process record
    const processId = await this.db.processes.create({
      protocolId: template.protocolId,
      protocolVersion: template.version,
      name: template.name,
      inputs,
      status: 'running',
      startedBy,
    })

    // Create task records for each node
    const taskIdMap = new Map<string, string>() // nodeId → taskId

    for (const node of expanded.nodes) {
      const taskNode = node as TaskNode
      const taskId = await this.db.tasks.create({
        processId,
        taskPath: node.id,
        nodeType: node.type,
        name: node.name,
        agent: 'agent' in node ? (node as TaskNode).agent : undefined,
        promptTemplate: 'promptTemplate' in node ? (node as TaskNode).promptTemplate : undefined,
        inputMapping: 'inputMapping' in node ? (node as TaskNode).inputMapping : {},
        outputSchema: 'outputSchema' in node ? (node as TaskNode).outputSchema : {},
        status: node.dependsOn.length === 0 ? 'ready' : 'pending',
        enabled: node.enabled !== false,
        maxRetries: template.config.maxRetries,
        hitlConfig: taskNode.hitl ?? undefined,
        gateCondition: node.type === 'gate' ? (node as GateNode).condition : undefined,
        loopConfig: node.type === 'loop' ? {
          iterateOver: (node as LoopNode).iterateOver,
          as: (node as LoopNode).as,
          taskTemplate: (node as LoopNode).taskTemplate,
          errorPolicy: (node as LoopNode).errorPolicy,
        } : undefined,
        checkpointPolicy: node.type === 'checkpoint' ? (node as CheckpointNode).checkpoint.policy : undefined,
        checkpointCriteria: node.type === 'checkpoint' ? (node as CheckpointNode).checkpoint.criteria : undefined,
      })
      taskIdMap.set(node.id, taskId)
    }

    // Create dependency edges
    for (const node of expanded.nodes) {
      const toTaskId = taskIdMap.get(node.id)!
      for (const dep of node.dependsOn) {
        const deps = dep.split('|').map(d => d.trim()).filter(Boolean)
        for (const d of deps) {
          const fromTaskId = taskIdMap.get(d)
          if (fromTaskId) {
            await this.db.dependencies.create(fromTaskId, toTaskId, processId)
          }
        }
      }
    }

    // Compute SLA deadlines
    await this.slaTracker.computeDeadlines(processId, template)

    logger.info({ processId, template: template.name }, 'Process started')

    // Advance immediately
    await this.advanceProcess(processId)

    return processId
  }

  async advanceProcess(processId: string): Promise<void> {
    // Get groups of parallelizable ready tasks
    const readyGroups = await this.db.tasks.getIndependentReady(processId) as unknown[][]

    if (readyGroups.length === 0) {
      await this.checkProcessCompletion(processId)
      return
    }

    // Dispatch all ready tasks to worker pool
    const allReadyTasks = readyGroups.flat() as Array<{ id: string; task_path: string; node_type: string }>
    const workerTasks = allReadyTasks.map(task => ({
      taskId: task.id,
      processId,
      execute: () => this.executeTask(task.id, processId),
    }))

    await this.workerPool.dispatch(workerTasks)
    await this.checkProcessCompletion(processId)
  }

  private async executeTask(taskId: string, processId: string): Promise<unknown> {
    const task = await this.db.tasks.get(taskId) as {
      id: string; task_path: string; node_type: string; agent?: string; prompt_template?: string
      input_mapping: Record<string, string>; output_schema?: Record<string, unknown>
      hitl_config?: unknown; gate_condition?: unknown; checkpoint_criteria?: unknown
      checkpoint_policy?: string; loop_config?: unknown; subprocess_config?: unknown
      attempt: number; max_retries: number
    }

    await this.db.tasks.update(taskId, { status: 'running', started_at: new Date() })

    try {
      const processState = await this.buildProcessState(processId)
      let output: unknown

      switch (task.node_type) {
        case 'task':
          output = await this.executeAgentTask(task, processState)
          break
        case 'gate':
          output = await this.executeGate(task, processState)
          break
        case 'checkpoint':
          output = await this.executeCheckpoint(task, processState)
          break
        case 'hitl':
          output = await this.executeHitl(task, processId)
          break
        case 'loop':
          output = await this.executeLoop(task, processId, processState)
          break
        case 'subprocess':
          output = await this.executeSubprocess(task, processId, processState)
          break
        default:
          throw new Error(`Unknown node type: ${task.node_type}`)
      }

      await this.db.tasks.update(taskId, {
        status: 'completed',
        output,
        completed_at: new Date(),
        duration_ms: 0,
      })

      // Check SLA
      await this.slaTracker.recordEvent(processId, taskId, 'met').catch(() => {})

      // Advance process after this task completes
      await this.onTaskCompleted(taskId, processId)
      return output

    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      const task2 = await this.db.tasks.get(taskId) as { attempt: number; max_retries: number }

      if (task2.attempt < task2.max_retries) {
        await this.db.tasks.update(taskId, { status: 'ready', attempt: task2.attempt + 1, error: errMsg })
      } else {
        await this.db.tasks.update(taskId, { status: 'failed', error: errMsg })
        await this.onTaskFailed(taskId, processId)
      }
      throw err
    }
  }

  private async executeAgentTask(task: {
    agent?: string; prompt_template?: string; input_mapping: Record<string, string>
    output_schema?: Record<string, unknown>; attempt: number; id: string
  }, processState: ProcessState): Promise<unknown> {
    const resolvedInputs = this.resolver.resolve(task.input_mapping, processState)
    const agentRecord = task.agent ? await this.db.agents.get(task.agent) as { system_prompt: string } | null : null

    const promptCtx = {
      agentSystemPrompt: agentRecord?.system_prompt ?? 'You are a helpful AI assistant.',
      processId: processState.processId,
      processName: processState.protocolId,
      taskPath: task.id,
      taskName: task.id,
      taskObjective: task.prompt_template ?? '',
      resolvedInputs,
      outputSchema: task.output_schema ?? {},
      previousAttempts: task.attempt > 0 ? [{ attempt: task.attempt, error: 'Previous attempt failed' }] : [],
    }

    const fullPrompt = buildAgentPrompt(promptCtx)
    const result = await this.agentExecutor.execute(fullPrompt, {
      systemPrompt: agentRecord?.system_prompt ?? 'You are a helpful AI assistant.',
      maxTurns: 10,
    })

    // Parse JSON output
    if (!result.text) throw new Error('Agent returned no output')
    const clean = result.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()

    let output: unknown
    try {
      output = JSON.parse(clean)
    } catch {
      output = { text: result.text }
    }

    // Validate output schema
    if (task.output_schema && Object.keys(task.output_schema).length > 0) {
      const validation = validateSchema(output, task.output_schema)
      if (!validation.valid) {
        throw new Error(`Output validation failed: ${validation.errors.join(', ')}`)
      }
    }

    // Record execution metrics
    await this.observer.recordTaskMetrics(task, result).catch(() => {})

    return output
  }

  private async executeGate(task: { gate_condition?: unknown; id: string }, processState: ProcessState): Promise<unknown> {
    const condition = task.gate_condition as {
      evaluate?: string
      rules?: Array<{ when: unknown; then: { action: string; nodes?: string[]; reason?: string } }>
      computed?: Record<string, string>
    }
    if (!condition) return {}

    const context: Record<string, unknown> = {
      inputs: processState.inputs,
      nodes: processState.nodes,
    }

    // Compute derived values
    if (condition.computed) {
      for (const [key, expr] of Object.entries(condition.computed)) {
        context[key] = evaluateExpression(expr, context)
      }
    }

    let chosenRoute: { action: string; nodes?: string[]; reason?: string } | null = null

    if (condition.evaluate) {
      const result = evaluateExpression(condition.evaluate, context)
      chosenRoute = { action: 'continue', reason: String(result) }
    } else if (condition.rules) {
      for (const rule of condition.rules) {
        if ('default' in (rule.when as Record<string, unknown>)) {
          chosenRoute = rule.then
          break
        }
        const matches = Object.entries(rule.when as Record<string, unknown>).every(([k, v]) => context[k] === v)
        if (matches) {
          chosenRoute = rule.then
          break
        }
      }
    }

    if (chosenRoute?.action === 'enable' && chosenRoute.nodes) {
      for (const nodeId of chosenRoute.nodes) {
        const nodeTask = await this.db.tasks.getByPath(processState.processId, nodeId)
        if (nodeTask) await this.db.tasks.update((nodeTask as { id: string }).id, { enabled: true, status: 'ready' })
      }
    }

    if (chosenRoute?.action === 'fail') {
      throw new Error(`Gate ${task.id} failed: ${chosenRoute.reason}`)
    }

    return { route: chosenRoute?.action, reason: chosenRoute?.reason }
  }

  private async executeCheckpoint(task: {
    id: string; checkpoint_criteria?: unknown; checkpoint_policy?: string
  }, processState: ProcessState): Promise<unknown> {
    // Find the preceding task's output
    const tasks = await this.db.tasks.getByProcess(processState.processId) as Array<{
      id: string; task_path: string; output: unknown; status: string
    }>
    const completedTasks = tasks.filter(t => t.status === 'completed')
    const lastTask = completedTasks[completedTasks.length - 1]
    const taskOutput = lastTask?.output

    const checkpointDef = {
      id: task.id,
      name: task.id,
      type: 'validation' as const,
      policy: (task.checkpoint_policy ?? 'strict') as 'strict' | 'retry' | 'auto_approve' | 'skip_with_audit',
      criteria: (task.checkpoint_criteria as Record<string, unknown>) ?? {},
    }

    const result = await this.corridorEngine.evaluateCheckpoint(checkpointDef, taskOutput, processState)
    if (!result.passed) {
      const action = await this.corridorEngine.handleFailure(task.id, checkpointDef, result, 0)
      if (action.type === 'block') throw new Error(`Checkpoint failed: ${action.reason}`)
      if (action.type === 'retry') throw new Error(`Checkpoint retry: ${action.feedback}`)
    }

    return { passed: result.passed, diagnostics: result.diagnostics }
  }

  private async executeHitl(task: { id: string; hitl_config?: unknown }, processId: string): Promise<unknown> {
    const config = task.hitl_config as HitlConfig
    if (!config) throw new Error('HITL task missing config')

    const ticketRef = await this.hitlManager.createRequest({ id: task.id, processId }, config)
    // Task stays in 'running' — will be resumed when HITL responds
    return { ticketRef, status: 'waiting_for_human' }
  }

  private async executeLoop(task: { id: string; loop_config?: unknown }, processId: string, processState: ProcessState): Promise<unknown> {
    const config = task.loop_config as {
      iterateOver: string; as: string; taskTemplate: unknown; errorPolicy: string
    }
    if (!config) return []

    const items = this.resolver.resolveValue(config.iterateOver, processState)
    if (!Array.isArray(items)) throw new Error(`Loop iterateOver "${config.iterateOver}" did not resolve to an array`)

    const results: unknown[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const loopState: ProcessState = {
        ...processState,
        computed: { ...processState.computed, [config.as]: item },
      }
      try {
        const result = await this.executeAgentTask(
          {
            ...(config.taskTemplate as object),
            id: `${task.id}_${i}`,
            attempt: 0,
            input_mapping: (config.taskTemplate as { input_mapping?: Record<string, string> }).input_mapping ?? {},
          },
          loopState
        )
        results.push(result)
      } catch (err) {
        if (config.errorPolicy === 'fail_fast') throw err
        results.push({ error: String(err) })
      }
    }
    return results
  }

  private async executeSubprocess(task: { subprocess_config?: unknown }, processId: string, processState: ProcessState): Promise<unknown> {
    if (this.subprocessDepth >= MAX_SUBPROCESS_DEPTH) {
      throw new Error(`Maximum subprocess nesting depth (${MAX_SUBPROCESS_DEPTH}) reached`)
    }
    const config = task.subprocess_config as {
      protocolRef: string; inputMapping: Record<string, string>; outputMapping: Record<string, string>
    }
    if (!config) return {}

    const subInputs = this.resolver.resolve(config.inputMapping, processState)
    this.subprocessDepth++
    try {
      const subProcessId = await this.startProcess(config.protocolRef, subInputs, 'subprocess')
      return { subProcessId }
    } finally {
      this.subprocessDepth--
    }
  }

  private async buildProcessState(processId: string): Promise<ProcessState> {
    const process = await this.db.processes.get(processId) as {
      protocol_id: string; protocol_version: string; status: string
      inputs: Record<string, unknown>; started_at: Date
    }
    const tasks = await this.db.tasks.getByProcess(processId) as Array<{
      task_path: string; output: unknown; status: string
    }>

    return {
      processId,
      protocolId: process.protocol_id,
      protocolVersion: process.protocol_version,
      status: process.status as ProcessState['status'],
      inputs: process.inputs,
      nodes: Object.fromEntries(tasks.map(t => [t.task_path, { output: t.output, status: t.status }])),
      computed: {},
      createdAt: process.started_at,
    }
  }

  async onTaskCompleted(taskId: string, processId: string): Promise<void> {
    // Mark dependent tasks as ready if all deps are met
    const allTasks = await this.db.tasks.getByProcess(processId) as Array<{
      id: string; status: string; task_path: string
    }>

    for (const task of allTasks) {
      if (task.status !== 'pending') continue
      const allMet = await this.db.dependencies.areAllMet(task.id)
      if (allMet) {
        await this.db.tasks.update(task.id, { status: 'ready' })
      }
    }

    await this.advanceProcess(processId)
  }

  async onTaskFailed(taskId: string, processId: string): Promise<void> {
    const stall = await this.stallDetector.detectStall(processId)
    if (stall.isStalled) {
      await this.db.health.updateProcess(processId, {
        status: 'stalled',
        stall_code: stall.stallCode,
        stall_reason: stall.reason,
        resolution_options: stall.options,
      })
      await this.db.processes.updateStatus(processId, 'paused', stall.reason)
    }
  }

  async onHitlResponded(hitlId: string, processId: string, status: string): Promise<void> {
    if (status === 'approved') {
      await this.advanceProcess(processId)
    } else if (status === 'rejected') {
      await this.db.processes.updateStatus(processId, 'paused', 'HITL rejected')
    }
  }

  private async checkProcessCompletion(processId: string): Promise<void> {
    const tasks = await this.db.tasks.getByProcess(processId) as Array<{ status: string }>
    const allDone = tasks.every(t => ['completed', 'skipped', 'reverted'].includes(t.status))
    const anyFailed = tasks.some(t => t.status === 'failed')
    const anyRunning = tasks.some(t => t.status === 'running')

    if (anyRunning) return
    if (allDone && !anyFailed) {
      await this.db.processes.updateStatus(processId, 'completed')
      logger.info({ processId }, 'Process completed')
    }
  }

  async startListening(): Promise<void> {
    await this.notifyClient.query('LISTEN task_status_changed')
    await this.notifyClient.query('LISTEN hitl_status_changed')
    await this.notifyClient.query('LISTEN proposal_status_changed')

    this.notifyClient.on('notification', async (msg) => {
      try {
        const payload = JSON.parse(msg.payload ?? '{}') as {
          taskId?: string; processId?: string; newStatus?: string; hitlId?: string
        }
        if (msg.channel === 'task_status_changed' && payload.newStatus === 'completed') {
          await this.onTaskCompleted(payload.taskId!, payload.processId!)
        } else if (msg.channel === 'hitl_status_changed') {
          await this.onHitlResponded(payload.hitlId!, payload.processId!, payload.newStatus!)
        }
      } catch (err) {
        logger.error({ err }, 'Error handling PG notification')
      }
    })

    logger.info('Protocol Engine started listening for PG notifications')
  }

  async tick(): Promise<void> {
    // Poll for stuck processes (30s fallback)
    const running = await this.db.processes.list('running') as Array<{ id: string }>
    for (const process of running) {
      const readyTasks = await this.db.tasks.getReady(process.id)
      if (readyTasks.length > 0) {
        await this.advanceProcess(process.id).catch(err =>
          logger.error({ err, processId: process.id }, 'Tick advance error')
        )
      }
    }
    await this.slaTracker.checkDeadlines().catch(err => logger.error({ err }, 'SLA check error'))
  }

  async startTick(): Promise<void> {
    this.tickInterval = setInterval(() => this.tick(), TICK_INTERVAL_MS)
  }

  stopTick(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval)
      this.tickInterval = null
    }
  }

  async resolveStall(taskId: string, action: string, data?: unknown): Promise<void> {
    const task = await this.db.tasks.get(taskId) as { id: string; process_id: string }
    switch (action) {
      case 'retry_with_hint':
        await this.db.tasks.update(taskId, { status: 'ready', attempt: 0 })
        await this.advanceProcess(task.process_id)
        break
      case 'manual_output':
        await this.db.tasks.update(taskId, { status: 'completed', output: data })
        await this.onTaskCompleted(taskId, task.process_id)
        break
      case 'skip_with_default':
        await this.db.tasks.update(taskId, { status: 'skipped', output: data ?? {} })
        await this.onTaskCompleted(taskId, task.process_id)
        break
      case 'revert':
        await this.rollback.rollbackTask(taskId, task.process_id)
        break
      case 'abort_process':
        await this.db.processes.updateStatus(task.process_id, 'cancelled', 'Manually aborted')
        break
    }
  }

  async cancelProcess(processId: string): Promise<void> {
    await this.db.processes.updateStatus(processId, 'cancelled', 'User cancelled')
  }

  async pauseProcess(processId: string): Promise<void> {
    await this.db.processes.updateStatus(processId, 'paused')
  }

  async resumeProcess(processId: string): Promise<void> {
    await this.db.processes.updateStatus(processId, 'running')
    await this.advanceProcess(processId)
  }
}
