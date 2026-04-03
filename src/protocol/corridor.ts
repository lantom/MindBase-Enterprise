import type { DatabaseQueries } from '../types.js'
import type { CheckpointDefinition, CheckpointResult, CheckpointAction } from './types.js'
import type { HitlManager, ProcessState } from '../types.js'
import type { AgentExecutor } from '../agent/executor.js'
import { validateSchema } from './validator.js'
import { evaluateExpression } from './expressions.js'
import { logger } from '../logger.js'

export class CorridorEngine {
  constructor(
    private db: DatabaseQueries,
    private hitlManager: HitlManager,
    private agentExecutor?: AgentExecutor
  ) {}

  async evaluateCheckpoint(
    checkpoint: CheckpointDefinition,
    taskOutput: unknown,
    processState: ProcessState
  ): Promise<CheckpointResult> {
    const ruleResults: CheckpointResult['ruleResults'] = []
    let schemaValid = true

    // 1. JSON Schema validation
    if (checkpoint.criteria.outputSchema) {
      const result = validateSchema(taskOutput, checkpoint.criteria.outputSchema)
      schemaValid = result.valid
      if (!result.valid) {
        ruleResults.push(...result.errors.map(e => ({ rule: 'schema', passed: false, error: e })))
      }
    }

    // 2. Rule evaluation
    if (checkpoint.criteria.rules) {
      const context: Record<string, unknown> = {
        output: taskOutput,
        inputs: processState.inputs,
        nodes: processState.nodes,
      }
      for (const rule of checkpoint.criteria.rules) {
        try {
          const passed = Boolean(evaluateExpression(rule.expression, context))
          ruleResults.push({ rule: rule.expression, passed, error: passed ? undefined : rule.errorMessage })
        } catch (err) {
          ruleResults.push({ rule: rule.expression, passed: false, error: String(err) })
        }
      }
    }

    // 3. LLM assessment (optional)
    let llmAssessment: CheckpointResult['llmAssessment'] | undefined
    if (checkpoint.criteria.llmAssessment && this.agentExecutor) {
      try {
        const prompt = `${checkpoint.criteria.llmAssessment.prompt}\n\nOutput to assess:\n${JSON.stringify(taskOutput, null, 2)}`
        const result = await this.agentExecutor.execute(prompt, {
          systemPrompt: `You are a quality assessor. Evaluate the output and respond with JSON: {"passed": boolean, "reasoning": "string", "score": 0-10}`,
          maxTurns: 1,
        })
        if (result.text) {
          const clean = result.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
          llmAssessment = JSON.parse(clean) as { passed: boolean; reasoning: string; score?: number }
        }
      } catch (err) {
        logger.warn({ err, checkpointId: checkpoint.id }, 'LLM assessment failed')
      }
    }

    const passed = schemaValid &&
      ruleResults.filter(r => r.rule !== 'schema').every(r => r.passed) &&
      (llmAssessment ? llmAssessment.passed : true)

    const diagnostics = ruleResults.filter(r => !r.passed).map(r => r.error).join('; ')

    return { passed, checkpointId: checkpoint.id, schemaValid, ruleResults, llmAssessment, diagnostics }
  }

  async handleFailure(
    taskId: string,
    checkpoint: CheckpointDefinition,
    result: CheckpointResult,
    attempt: number
  ): Promise<CheckpointAction> {
    switch (checkpoint.policy) {
      case 'auto_approve':
        logger.warn({ checkpointId: checkpoint.id, diagnostics: result.diagnostics }, 'Checkpoint auto-approved (policy: auto_approve)')
        return { type: 'proceed' }

      case 'skip_with_audit': {
        const auditEntry = `Checkpoint ${checkpoint.id} skipped at ${new Date().toISOString()}: ${result.diagnostics}`
        await this.db.audit.logEvent({
          task_id: taskId,
          event_type: 'checkpoint_skipped',
          details: { checkpointId: checkpoint.id, diagnostics: result.diagnostics, auditEntry },
        })
        return { type: 'skip', auditEntry }
      }

      case 'retry': {
        const maxRetries = checkpoint.maxRetries ?? 3
        if (attempt < maxRetries) {
          const feedbackTemplate = checkpoint.retryFeedbackTemplate ?? 'Please fix the following issues: {{diagnostics}}'
          const feedback = feedbackTemplate.replace('{{diagnostics}}', result.diagnostics)
          return { type: 'retry', feedback }
        }
        // Exhausted retries — fall through to escalate
        if (checkpoint.escalation) {
          const ticketRef = await this.createEscalationTicket(taskId, checkpoint, result)
          return { type: 'escalate', hitlTicketRef: ticketRef }
        }
        return { type: 'block', reason: `Checkpoint ${checkpoint.id} failed after ${maxRetries} retries: ${result.diagnostics}` }
      }

      case 'strict':
      default:
        if (checkpoint.escalation) {
          const ticketRef = await this.createEscalationTicket(taskId, checkpoint, result)
          return { type: 'escalate', hitlTicketRef: ticketRef }
        }
        return { type: 'block', reason: `Checkpoint ${checkpoint.id} failed (strict policy): ${result.diagnostics}` }
    }
  }

  private async createEscalationTicket(taskId: string, checkpoint: CheckpointDefinition, result: CheckpointResult): Promise<string> {
    const task = await this.db.tasks.get(taskId) as { id: string; processId: string }
    return this.hitlManager.createRequest(task, {
      type: 'approval',
      channels: checkpoint.escalation?.channels ?? [],
      message: checkpoint.escalation?.message ?? `Checkpoint ${checkpoint.id} failed: ${result.diagnostics}`,
      roleRequired: checkpoint.escalation?.role,
      onTimeout: 'escalate',
    })
  }
}
