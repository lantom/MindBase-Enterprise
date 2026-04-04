export type ChatProfile = 'general' | 'documents' | 'processes'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  sources?: Source[]
  workflowSteps?: WorkflowStep[]
}

export interface Source {
  id?: string
  title: string
  snippet: string
  score: number
  sourceType?: string
  content?: string
  metadata?: Record<string, unknown>
  url?: string
}

export interface WorkflowStep {
  name: string
  status: 'pending' | 'running' | 'done' | 'error'
  detail?: string
}

export interface HitlTicket {
  id: string
  summary: string
  data: Record<string, unknown>
  deadline?: string
}

export interface Protocol {
  name: string
  version: string
  description?: string
  protocolId: string
}

export type SseEvent =
  | { type: 'token'; content: string }
  | { type: 'done'; input_tokens: number; output_tokens: number; conversation_id: string }
  | { type: 'error'; message: string }
  | { type: 'sources'; sources: Array<{ id: string; title: string; score: number; content: string; sourceType: string; metadata: Record<string, unknown> }> }
  | { type: 'workflow'; steps: WorkflowStep[]; current: number }
  | { type: 'hitl'; ticket: HitlTicket }

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
}
