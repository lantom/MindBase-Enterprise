import type { HitlConfig } from '../types.js'

export interface ProtocolTemplate {
  protocolId: string
  version: string
  name: string
  description?: string
  triggerDescription?: string
  config: ProtocolConfig
  inputs: JsonSchema
  definitions?: Record<string, JsonSchema>
  fragments?: Record<string, FragmentDefinition>
  nodes: ProtocolNode[]
  outputAssembly?: OutputAssembly
  migrationFrom?: MigrationSpec
  sla?: SlaDefinition[]
}

export interface ProtocolConfig {
  maxRetries: number
  retryStrategy: 'feedback_loop' | 'simple_retry'
  timeoutPerTaskSeconds: number
  parallelExecution: boolean
  maxParallelTasks?: number
  onFailure: 'block_branch' | 'fail_process'
}

export interface SlaDefinition {
  taskPath: string
  deadlineExpression: string
  warningThresholdPercent: number
  escalationChannels: string[]
  escalationRole?: string
}

export type ProtocolNode = TaskNode | GateNode | LoopNode | SubProcessNode | HitlNode | CheckpointNode | FragmentRefNode

interface BaseNode {
  id: string
  name: string
  dependsOn: string[]
  enabled?: boolean
}

export interface TaskNode extends BaseNode {
  type: 'task'
  agent: string
  promptTemplate: string
  inputMapping: Record<string, string>
  outputSchema: JsonSchema
  hitl?: HitlConfig | null
  maxRetries?: number
}

export interface CheckpointNode extends BaseNode {
  type: 'checkpoint'
  checkpoint: CheckpointDefinition
}

export interface GateNode extends BaseNode {
  type: 'gate'
  condition: GateCondition
}

export interface LoopNode extends BaseNode {
  type: 'loop'
  iterateOver: string
  as: string
  taskTemplate: Omit<TaskNode, 'id' | 'dependsOn' | 'type'>
  errorPolicy: 'fail_fast' | 'continue_on_error'
}

export interface SubProcessNode extends BaseNode {
  type: 'subprocess'
  protocolRef: string
  protocolVersion?: string
  inputMapping: Record<string, string>
  outputMapping: Record<string, string>
}

export interface HitlNode extends BaseNode {
  type: 'hitl'
  hitlConfig: HitlConfig
}

export interface FragmentRefNode extends BaseNode {
  type: 'fragment_ref'
  fragment: string
  prefix: string
  inputs: Record<string, string>
}

export interface CheckpointDefinition {
  id: string
  name: string
  type: 'quality_gate' | 'compliance_check' | 'approval' | 'validation'
  policy: 'strict' | 'retry' | 'auto_approve' | 'skip_with_audit'
  criteria: CheckpointCriteria
  maxRetries?: number
  retryFeedbackTemplate?: string
  escalation?: EscalationConfig
}

export interface CheckpointCriteria {
  outputSchema?: Record<string, unknown>
  rules?: CheckpointRule[]
  llmAssessment?: { prompt: string; passCriteria: string; assessorAgent?: string }
}

export interface CheckpointRule {
  expression: string
  errorMessage: string
  severity: 'error' | 'warning'
}

export interface EscalationConfig {
  channels: string[]
  role: string
  message: string
  timeoutHours?: number
}

export interface GateCondition {
  evaluate?: string
  routes?: Record<string, GateRoute>
  rules?: GateRule[]
  computed?: Record<string, string>
}

export interface GateRoute {
  action: 'continue' | 'enable' | 'fail'
  nodes?: string[]
  reason?: string
}

export interface GateRule {
  when: Record<string, unknown> | { default: true }
  then: GateRoute
}

export interface FragmentDefinition {
  description: string
  inputs: string[]
  nodes: ProtocolNode[]
}

export interface OutputAssembly {
  finalTask: string
  outputMapping: Record<string, string>
}

export interface MigrationSpec {
  version: string
  taskMapping: Record<string, TaskMigrationRule>
}

export interface TaskMigrationRule {
  from: string | null
  outputCompatible: boolean
  requiresRerun?: boolean
  mustRun?: boolean
}

export interface ResolutionOption {
  action: 'retry_with_hint' | 'manual_output' | 'skip_with_default' | 'revert' | 'abort_branch' | 'abort_process'
  description: string
  hint?: string
  outputSchema?: JsonSchema
  defaultOutput?: unknown
}

export type JsonSchema = Record<string, unknown>

export interface CheckpointResult {
  passed: boolean
  checkpointId: string
  schemaValid: boolean
  ruleResults: Array<{ rule: string; passed: boolean; error?: string }>
  llmAssessment?: { passed: boolean; reasoning: string; score?: number }
  diagnostics: string
}

export type CheckpointAction =
  | { type: 'proceed' }
  | { type: 'retry'; feedback: string }
  | { type: 'escalate'; hitlTicketRef: string }
  | { type: 'skip'; auditEntry: string }
  | { type: 'block'; reason: string }
