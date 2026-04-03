// ============================================================
// USER & SESSION
// ============================================================

export interface User {
  id: string
  platformId: string
  platform: 'telegram' | 'teams' | 'slack' | 'webhook'
  role: 'admin' | 'user' | 'viewer'
  displayName: string
  language: string
  voiceMode: boolean
  createdAt: Date
  lastActiveAt: Date
}

export interface Session {
  id: string
  userId: string
  agentSessionId: string
  updatedAt: Date
}

// ============================================================
// MESSAGING GATEWAY
// ============================================================

export interface InboundMessage {
  id: string
  platform: string
  userId: string
  chatId: string
  text?: string
  mediaType?: 'voice' | 'photo' | 'video' | 'document'
  mediaUrl?: string
  mediaPath?: string
  replyToMessageId?: string
  timestamp: Date
  raw: unknown
}

export interface OutboundMessage {
  chatId: string
  text?: string
  mediaType?: 'voice' | 'photo' | 'document'
  mediaBuffer?: Buffer
  replyToMessageId?: string
  inlineKeyboard?: InlineButton[][]
}

export interface InlineButton {
  text: string
  callbackData: string
}

export interface CallbackQuery {
  id: string
  chatId: string
  userId: string
  data: string
  messageId: string
}

// ============================================================
// MEMORY
// ============================================================

export interface Memory {
  id: string
  userId: string
  content: string
  embedding: number[]
  sector: 'semantic' | 'episodic'
  salience: number
  topicKey?: string
  createdAt: Date
  accessedAt: Date
}

export interface Turn {
  id: string
  userId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: Date
}

// ============================================================
// PROCESS STATE
// ============================================================

export interface ProcessState {
  processId: string
  protocolId: string
  protocolVersion: string
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
  inputs: Record<string, unknown>
  nodes: Record<string, { output: unknown; status: string }>
  computed: Record<string, unknown>
  createdAt: Date
}

// ============================================================
// STORE INTERFACES
// ============================================================

export interface MemoryStore {
  saveTurn(userId: string, role: string, content: string): Promise<void>
  getRecentTurns(userId: string, limit?: number): Promise<Turn[]>
  saveMemory(userId: string, content: string, embedding: number[], sector: 'semantic' | 'episodic'): Promise<void>
  searchMemories(userId: string, embedding: number[], limit?: number): Promise<Memory[]>
  decayMemories(): Promise<void>
}

export interface DocumentStore {
  upsertChunk(doc: {
    sourceType: string
    sourceId: string
    title: string
    content: string
    embedding: number[]
    hash: string
    chunkIndex: number
    metadata?: Record<string, unknown>
  }): Promise<string>
  removeBySource(sourceType: string, sourceId: string): Promise<void>
  searchByEmbedding(
    embedding: number[],
    options?: { topK?: number; scoreThreshold?: number; sourceTypes?: string[] }
  ): Promise<RetrievedChunk[]>
  getByHash(hash: string): Promise<{ id: string } | null>
}

export interface DatabaseQueries {
  users: {
    getByPlatformId(platformId: string): Promise<User | null>
    upsert(user: Partial<User> & { platformId: string; platform: string }): Promise<string>
  }
  sessions: {
    get(userId: string): Promise<Session | null>
    upsert(userId: string, agentSessionId: string): Promise<void>
    delete(userId: string): Promise<void>
  }
  memory: MemoryStore
  documents: DocumentStore
  protocols: {
    get(name: string, version?: string): Promise<unknown>
    list(status?: string): Promise<unknown[]>
    save(template: unknown): Promise<void>
  }
  processes: {
    create(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
    updateStatus(id: string, status: string, error?: string): Promise<void>
    list(status?: string): Promise<unknown[]>
    getSlaStatus(id: string): Promise<unknown>
  }
  tasks: {
    create(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
    getByPath(processId: string, path: string): Promise<unknown>
    update(id: string, updates: unknown): Promise<void>
    getReady(processId: string): Promise<unknown[]>
    getByProcess(processId: string): Promise<unknown[]>
    getIndependentReady(processId: string): Promise<unknown[][]>
  }
  dependencies: {
    create(fromId: string, toId: string, processId: string): Promise<void>
    areAllMet(taskId: string): Promise<boolean>
  }
  queue: {
    enqueue(taskId: string, processId: string, priority?: number): Promise<void>
    dequeue(): Promise<unknown | null>
    dequeueBatch(limit: number): Promise<unknown[]>
  }
  hitl: {
    create(data: unknown): Promise<string>
    getByTicket(ticketRef: string): Promise<unknown>
    updateResponse(requestId: string, response: unknown, status: string, respondedBy: string): Promise<void>
    getTimedOut(): Promise<unknown[]>
    generateTicketRef(): Promise<string>
  }
  agents: {
    get(agentId: string, version?: string): Promise<unknown>
    getLatestVersion(agentId: string): Promise<string>
    list(): Promise<unknown[]>
    save(agent: unknown): Promise<void>
    updateStatus(agentId: string, version: string, status: string): Promise<void>
  }
  audit: {
    logExecution(data: unknown): Promise<string>
    logEvent(data: unknown): Promise<void>
  }
  observer: {
    record(data: unknown): Promise<void>
    createNote(data: unknown): Promise<void>
    getNotes(scope?: string, severity?: string): Promise<unknown[]>
    getActions(): Promise<unknown[]>
    createProposal(data: unknown): Promise<string>
    getProposal(id: string): Promise<unknown>
    updateProposal(id: string, status: string, approvedBy?: string): Promise<void>
    getPendingProposals(): Promise<unknown[]>
    getProcessKpi(processId: string): Promise<unknown>
    getAgentKpi(agentId: string, period?: string): Promise<unknown>
  }
  scheduler: {
    getDue(): Promise<unknown[]>
    updateNextRun(taskId: string, nextRun: Date): Promise<void>
  }
  artifacts: {
    save(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
  }
  health: {
    getProcess(processId: string): Promise<unknown>
    updateProcess(processId: string, health: unknown): Promise<void>
  }
}

// ============================================================
// RAG TYPES
// ============================================================

export interface RawDocument {
  sourceId: string
  title: string
  content: string
  mimeType: string
  metadata: Record<string, unknown>
  lastModified: Date
}

export interface DocumentChange {
  type: 'created' | 'updated' | 'deleted'
  sourceId: string
  document?: RawDocument
}

export interface ListOptions {
  limit?: number
  offset?: number
  modifiedSince?: Date
}

export interface IngestResult {
  documentsProcessed: number
  chunksCreated: number
  chunksUpdated: number
  chunksDeleted: number
  errors: string[]
}

export interface SyncResult extends IngestResult {
  documentsSkipped: number
}

export interface RetrievedChunk {
  documentId: string
  title: string
  content: string
  score: number
  sourceType: string
  metadata: Record<string, unknown>
}

// ============================================================
// EMBEDDING
// ============================================================

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>
  embedBatch(texts: string[]): Promise<number[][]>
  readonly dimensions: number
  readonly model: string
}

// ============================================================
// LLM TYPES
// ============================================================

export interface ChatCompletionRequest {
  model: string
  messages: ChatMessage[]
  tools?: ToolDefinition[]
  temperature?: number
  maxTokens?: number
  responseFormat?: { type: 'json_object' } | { type: 'text' }
  stop?: string[]
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  toolCalls?: ToolCall[]
}

export interface ChatCompletionResponse {
  content: string | null
  toolCalls?: ToolCall[]
  usage: { promptTokens: number; completionTokens: number; totalTokens: number }
  finishReason: 'stop' | 'tool_calls' | 'length'
}

export interface ChatCompletionChunk {
  content?: string
  toolCalls?: Partial<ToolCall>[]
  finishReason?: 'stop' | 'tool_calls' | 'length'
}

export interface ToolCall {
  id: string
  function: { name: string; arguments: string }
}

export interface ToolDefinition {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export interface ToolResult {
  toolCallId: string
  output: string
  isError?: boolean
}

// ============================================================
// AGENT TYPES
// ============================================================

export interface AgentExecutionResult {
  text: string | null
  toolResults?: ToolResult[]
  tokenUsage: { promptTokens: number; completionTokens: number }
  durationMs: number
}

export interface AgentExecutionOptions {
  systemPrompt: string
  tools?: ToolDefinition[]
  maxTurns?: number
  sessionId?: string
  onTyping?: () => void
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<string>

export interface ToolRegistry {
  register(tool: ToolDefinition, handler: ToolHandler): void
  get(name: string): { definition: ToolDefinition; handler: ToolHandler } | undefined
  list(): ToolDefinition[]
  execute(toolCall: ToolCall): Promise<ToolResult>
}

// ============================================================
// HITL MANAGER
// ============================================================

export interface HitlManager {
  createRequest(task: unknown, config: HitlConfig, outputSnapshot?: unknown): Promise<string>
  handleResponse(ticketRef: string, response: unknown, respondedBy: string): Promise<void>
  checkTimeouts(): Promise<void>
  delegateTicket(ticketRef: string, delegateTo: string): Promise<void>
}

// ============================================================
// HANDLERS
// ============================================================

export interface ChatHandler {
  handle(msg: InboundMessage, user: User): Promise<OutboundMessage>
}

export interface ProtocolHandler {
  handleCommand(cmd: ParsedCommand, msg: InboundMessage, user: User): Promise<OutboundMessage>
}

// ============================================================
// SLA
// ============================================================

export interface SlaStatus {
  processId: string
  overallStatus: 'on_track' | 'at_risk' | 'breached'
  taskStatuses: Array<{
    taskPath: string
    deadline: Date
    status: 'on_track' | 'warning' | 'breached' | 'met'
    remainingMs: number
  }>
  complianceRate: number
}

// ============================================================
// WORKER POOL
// ============================================================

export interface WorkerResult {
  taskId: string
  success: boolean
  output?: unknown
  error?: string
  durationMs: number
}

// ============================================================
// COMMAND PARSING
// ============================================================

export interface ParsedCommand {
  command: string
  subcommand?: string
  args: string[]
  options: Record<string, string>
}

// ============================================================
// OBSERVER TYPES
// ============================================================

export interface ObserverProposal {
  id: string
  type: 'prompt_tuning' | 'model_swap' | 'new_agent_variant' | 'decommission_agent' | 'adjust_checkpoint'
  agentId?: string
  description: string
  evidence: Record<string, unknown>
  proposedChange: Record<string, unknown>
  status: 'pending' | 'approved' | 'rejected' | 'applied'
  createdAt: Date
  approvedBy?: string
  appliedAt?: Date
}

export interface ProcessKpi {
  processId: string
  protocolName: string
  avgDurationMs: number
  successRate: number
  avgCostUsd: number
  checkpointPassRate: number
  slaComplianceRate: number
  bottleneckTaskPath: string | null
  totalRuns: number
  period: string
}

export interface AgentKpi {
  agentId: string
  avgDurationMs: number
  avgTokens: number
  avgCostUsd: number
  successRate: number
  validationFailRate: number
  totalExecutions: number
  errorPatterns: string[]
  period: string
}

// ============================================================
// HITL CONFIG (used in protocol types, defined here for sharing)
// ============================================================

export interface HitlConfig {
  type: 'approval' | 'approval_with_edit' | 'input_required' | 'review'
  channels: string[]
  message: string
  roleRequired?: string
  minApprovals?: number
  editableFields?: string[]
  presentData?: string[]
  inputSchema?: Record<string, unknown>
  timeoutHours?: number
  onTimeout: 'pause' | 'escalate' | 'auto_approve' | 'fail'
}
