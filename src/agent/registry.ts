import type { DatabaseQueries } from '../types.js'
import type { AgentRecord } from './types.js'
import { logger } from '../logger.js'

export class AgentRegistryService {
  constructor(private db: DatabaseQueries) {}

  async getAgent(agentId: string, version?: string): Promise<AgentRecord | null> {
    const raw = await this.db.agents.get(agentId, version)
    if (!raw) return null
    return this.mapRow(raw as Record<string, unknown>)
  }

  async getActiveAgent(agentId: string): Promise<AgentRecord | null> {
    const latestVersion = await this.db.agents.getLatestVersion(agentId)
    return this.getAgent(agentId, latestVersion)
  }

  async listAgents(): Promise<AgentRecord[]> {
    const rows = await this.db.agents.list()
    return (rows as Record<string, unknown>[]).map(r => this.mapRow(r))
  }

  async saveAgent(agent: Omit<AgentRecord, 'id' | 'createdAt'>): Promise<void> {
    await this.db.agents.save({
      agent_id: agent.agentId,
      version: agent.version,
      name: agent.name,
      description: agent.description,
      execution_mode: agent.executionMode,
      config: agent.config,
      system_prompt: agent.systemPrompt,
      skills: agent.skills,
      tools: agent.tools,
      llm_provider: agent.llmProvider,
      llm_model: agent.llmModel,
      max_tokens: agent.maxTokens,
      temperature: agent.temperature,
      status: agent.status,
    })
    logger.info({ agentId: agent.agentId, version: agent.version }, 'Agent saved to registry')
  }

  async deactivateAgent(agentId: string, version: string): Promise<void> {
    await this.db.agents.updateStatus(agentId, version, 'inactive')
  }

  private mapRow(r: Record<string, unknown>): AgentRecord {
    return {
      id: r.id as string,
      agentId: r.agent_id as string,
      version: r.version as string,
      name: r.name as string,
      description: r.description as string | undefined,
      executionMode: (r.execution_mode as AgentRecord['executionMode']) ?? 'react',
      config: (r.config as Record<string, unknown>) ?? {},
      systemPrompt: (r.system_prompt as string) ?? '',
      skills: (r.skills as string[]) ?? [],
      tools: (r.tools as string[]) ?? [],
      llmProvider: r.llm_provider as string | undefined,
      llmModel: r.llm_model as string | undefined,
      maxTokens: (r.max_tokens as number) ?? 4096,
      temperature: (r.temperature as number) ?? 0.7,
      status: (r.status as AgentRecord['status']) ?? 'active',
      createdAt: r.created_at as Date,
    }
  }
}
