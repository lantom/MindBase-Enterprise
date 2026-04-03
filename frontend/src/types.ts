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
  title: string
  snippet: string
  score: number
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
  | { type: 'sources'; sources: Source[] }
  | { type: 'workflow'; steps: WorkflowStep[]; current: number }
  | { type: 'hitl'; ticket: HitlTicket }

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
}
