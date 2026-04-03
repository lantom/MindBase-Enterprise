// Agent-specific internal types
export interface AgentRecord {
  id: string
  agentId: string
  version: string
  name: string
  description?: string
  executionMode: 'react' | 'single_shot' | 'chain'
  config: Record<string, unknown>
  systemPrompt: string
  skills: string[]
  tools: string[]
  llmProvider?: string
  llmModel?: string
  maxTokens: number
  temperature: number
  status: 'active' | 'deprecated' | 'inactive'
  createdAt: Date
}
