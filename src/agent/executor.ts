import type { LlmProvider } from '../llm/provider.js'
import type {
  ToolRegistry, AgentExecutionResult, AgentExecutionOptions,
  ChatMessage, ToolDefinition
} from '../types.js'
import { logger } from '../logger.js'

const DEFAULT_MAX_TURNS = 10

export class AgentExecutor {
  constructor(
    private llmProvider: LlmProvider,
    private toolRegistry: ToolRegistry
  ) {}

  async execute(message: string, options: AgentExecutionOptions): Promise<AgentExecutionResult> {
    const startTime = Date.now()
    let totalPromptTokens = 0
    let totalCompletionTokens = 0

    const messages: ChatMessage[] = [
      { role: 'system', content: options.systemPrompt },
      { role: 'user', content: message },
    ]

    const tools: ToolDefinition[] = options.tools ?? this.toolRegistry.list()
    const maxTurns = options.maxTurns ?? DEFAULT_MAX_TURNS

    let finalText: string | null = null
    let turns = 0

    while (turns < maxTurns) {
      turns++
      options.onTyping?.()

      const response = await this.llmProvider.chatCompletion({
        model: '',  // provider uses its configured model
        messages,
        tools: tools.length > 0 ? tools : undefined,
        temperature: 0.7,
        maxTokens: 4096,
      })

      totalPromptTokens += response.usage.promptTokens
      totalCompletionTokens += response.usage.completionTokens

      if (response.content) {
        // Add assistant response to messages
        messages.push({
          role: 'assistant',
          content: response.content,
          toolCalls: response.toolCalls,
        })
      }

      // If no tool calls, we're done
      if (!response.toolCalls || response.toolCalls.length === 0 || response.finishReason === 'stop') {
        finalText = response.content
        break
      }

      // Add assistant message with tool calls when there's no content
      if (!response.content) {
        messages.push({
          role: 'assistant',
          content: '',
          toolCalls: response.toolCalls,
        })
      }

      // Execute tool calls
      for (const toolCall of response.toolCalls) {
        logger.debug({ tool: toolCall.function.name }, 'Executing tool')
        const result = await this.toolRegistry.execute(toolCall)
        messages.push({
          role: 'tool',
          content: result.output,
          toolCallId: result.toolCallId,
        })
      }
    }

    if (turns >= maxTurns && !finalText) {
      logger.warn({ turns, maxTurns }, 'Agent reached max turns without finishing')
      const lastAssistant = [...messages].reverse().find((m: ChatMessage) => m.role === 'assistant')
      finalText = lastAssistant?.content ?? null
    }

    return {
      text: finalText,
      tokenUsage: { promptTokens: totalPromptTokens, completionTokens: totalCompletionTokens },
      durationMs: Date.now() - startTime,
    }
  }
}
