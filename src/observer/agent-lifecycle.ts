import type { DatabaseQueries, ObserverProposal, AgentKpi } from '../types.js'
import type { ProcessAnalyzer } from './analyzer.js'
import type { AgentExecutor } from '../agent/executor.js'
import { logger } from '../logger.js'

export class AgentLifecycleManager {
  constructor(
    private db: DatabaseQueries,
    private analyzer: ProcessAnalyzer,
    private agentExecutor: AgentExecutor
  ) {}

  async evaluateAgents(): Promise<ObserverProposal[]> {
    const agents = await this.db.agents.list() as Array<{ agent_id: string; version: string }>
    const proposals: ObserverProposal[] = []

    for (const agent of agents) {
      const kpi = await this.analyzer.getAgentKpi(agent.agent_id)
      if (kpi.successRate < 0.7 && kpi.totalExecutions > 10) {
        proposals.push(await this.proposePromptTuning(agent.agent_id, kpi.errorPatterns))
      }
      if (kpi.avgDurationMs > 30000 && kpi.totalExecutions > 10) {
        proposals.push(await this.proposeModelSwap(agent.agent_id, kpi))
      }
    }
    return proposals
  }

  async proposePromptTuning(agentId: string, errorPatterns: string[]): Promise<ObserverProposal> {
    const agent = await this.db.agents.get(agentId) as { system_prompt: string } | null
    const currentPrompt = agent?.system_prompt ?? ''

    let improvedPrompt = currentPrompt
    try {
      const result = await this.agentExecutor.execute(
        `Given this agent system prompt:\n\n${currentPrompt}\n\nAnd these error patterns:\n${errorPatterns.join('\n')}\n\nSuggest an improved system prompt that addresses these errors. Respond with only the improved prompt text.`,
        { systemPrompt: 'You are a prompt optimization expert.', maxTurns: 1 }
      )
      improvedPrompt = result.text ?? currentPrompt
    } catch (err) {
      logger.warn({ err, agentId }, 'Failed to generate improved prompt')
    }

    const proposal: ObserverProposal = {
      id: crypto.randomUUID(),
      type: 'prompt_tuning',
      agentId,
      description: `Improve system prompt for agent ${agentId} based on error patterns`,
      evidence: { errorPatterns, currentPrompt },
      proposedChange: { systemPrompt: improvedPrompt },
      status: 'pending',
      createdAt: new Date(),
    }
    const id = await this.db.observer.createProposal(proposal)
    return { ...proposal, id }
  }

  async proposeModelSwap(agentId: string, kpi: AgentKpi): Promise<ObserverProposal> {
    const proposal: ObserverProposal = {
      id: crypto.randomUUID(),
      type: 'model_swap',
      agentId,
      description: `Swap model for agent ${agentId} — avg latency ${Math.round(kpi.avgDurationMs)}ms`,
      evidence: { kpi },
      proposedChange: { llmModel: 'claude-opus-4-6' },
      status: 'pending',
      createdAt: new Date(),
    }
    const id = await this.db.observer.createProposal(proposal)
    return { ...proposal, id }
  }

  async proposeNewVariant(agentId: string, hypothesis: string): Promise<ObserverProposal> {
    const proposal: ObserverProposal = {
      id: crypto.randomUUID(),
      type: 'new_agent_variant',
      agentId,
      description: hypothesis,
      evidence: {},
      proposedChange: { newVariant: true },
      status: 'pending',
      createdAt: new Date(),
    }
    const id = await this.db.observer.createProposal(proposal)
    return { ...proposal, id }
  }

  async proposeDecommission(agentId: string, reason: string): Promise<ObserverProposal> {
    const proposal: ObserverProposal = {
      id: crypto.randomUUID(),
      type: 'decommission_agent',
      agentId,
      description: reason,
      evidence: {},
      proposedChange: { status: 'inactive' },
      status: 'pending',
      createdAt: new Date(),
    }
    const id = await this.db.observer.createProposal(proposal)
    return { ...proposal, id }
  }

  async proposeCheckpointAdjustment(checkpointId: string, passRate: number): Promise<ObserverProposal> {
    const proposal: ObserverProposal = {
      id: crypto.randomUUID(),
      type: 'adjust_checkpoint',
      description: `Checkpoint ${checkpointId} pass rate is ${Math.round(passRate * 100)}% — consider adjusting criteria`,
      evidence: { checkpointId, passRate },
      proposedChange: { policy: passRate < 0.3 ? 'retry' : 'auto_approve' },
      status: 'pending',
      createdAt: new Date(),
    }
    const id = await this.db.observer.createProposal(proposal)
    return { ...proposal, id }
  }

  async applyProposal(proposalId: string): Promise<void> {
    const proposal = await this.db.observer.getProposal(proposalId) as ObserverProposal
    if (!proposal) throw new Error(`Proposal not found: ${proposalId}`)
    if (proposal.status !== 'approved') throw new Error(`Proposal ${proposalId} is not approved`)

    switch (proposal.type) {
      case 'prompt_tuning':
        if (proposal.agentId) {
          const agent = await this.db.agents.get(proposal.agentId) as Record<string, unknown>
          await this.db.agents.save({ ...agent, system_prompt: (proposal.proposedChange as Record<string, unknown>).systemPrompt })
        }
        break
      case 'model_swap':
        if (proposal.agentId) {
          const agent = await this.db.agents.get(proposal.agentId) as Record<string, unknown>
          await this.db.agents.save({ ...agent, llm_model: (proposal.proposedChange as Record<string, unknown>).llmModel })
        }
        break
      case 'decommission_agent':
        if (proposal.agentId) {
          const version = await this.db.agents.getLatestVersion(proposal.agentId)
          await this.db.agents.updateStatus(proposal.agentId, version, 'inactive')
        }
        break
    }

    await this.db.observer.updateProposal(proposalId, 'applied')
    logger.info({ proposalId, type: proposal.type }, 'Proposal applied')
  }
}
