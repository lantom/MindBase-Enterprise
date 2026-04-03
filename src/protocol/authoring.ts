import type { DatabaseQueries } from '../types.js'
import type { AgentExecutor } from '../agent/executor.js'
import type { ProtocolTemplate } from './types.js'
import { ProtocolLoader } from './loader.js'
import { logger } from '../logger.js'

const AUTHORING_SYSTEM_PROMPT = `You are a protocol template designer for MindBase Enterprise.
When given a description of a business process, generate a valid JSON protocol template.

The template must follow this structure:
{
  "protocolId": "kebab-case-id",
  "version": "1.0.0",
  "name": "Human Readable Name",
  "description": "What this protocol does",
  "triggerDescription": "When to trigger this protocol",
  "config": {
    "maxRetries": 3,
    "retryStrategy": "feedback_loop",
    "timeoutPerTaskSeconds": 300,
    "parallelExecution": false,
    "onFailure": "block_branch"
  },
  "inputs": { "type": "object", "properties": {} },
  "nodes": [
    {
      "id": "task_id",
      "type": "task",
      "name": "Task Name",
      "dependsOn": [],
      "agent": "general_assistant",
      "promptTemplate": "Your task is to...",
      "inputMapping": {},
      "outputSchema": { "type": "object", "properties": {} }
    }
  ]
}

Respond with ONLY valid JSON, no markdown.`

export class ProtocolAuthoringService {
  private loader: ProtocolLoader

  constructor(
    private db: DatabaseQueries,
    private agentExecutor: AgentExecutor
  ) {
    this.loader = new ProtocolLoader(db)
  }

  async authorFromText(input: string): Promise<ProtocolTemplate> {
    logger.info('Authoring protocol from natural language input')

    const result = await this.agentExecutor.execute(input, {
      systemPrompt: AUTHORING_SYSTEM_PROMPT,
      maxTurns: 1,
    })

    if (!result.text) throw new Error('Agent returned no output during authoring')

    // Parse and validate
    let template: ProtocolTemplate
    try {
      const clean = result.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
      template = JSON.parse(clean) as ProtocolTemplate
    } catch (err) {
      throw new Error(`Failed to parse generated protocol template: ${err}`)
    }

    // Validate and save
    await this.loader.save(template)
    logger.info({ protocolId: template.protocolId }, 'Protocol authored and saved')
    return template
  }
}
