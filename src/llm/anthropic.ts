import Anthropic from '@anthropic-ai/sdk'
import type { LlmProvider } from './provider.js'
import type { ChatCompletionRequest, ChatCompletionResponse, ChatMessage, ToolCall } from '../types.js'

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic'
  private client: Anthropic

  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey })
  }

  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const systemMessages = request.messages.filter(m => m.role === 'system')
    let systemPrompt = systemMessages.map(m => m.content).join('\n')
    if (request.responseFormat?.type === 'json_object') {
      systemPrompt += '\n\nRespond with valid JSON only.'
    }

    const messages = convertMessages(request.messages.filter(m => m.role !== 'system'))

    const tools = request.tools?.map(t => ({
      name: t.function.name,
      description: t.function.description,
      input_schema: t.function.parameters,
    }))

    const response = await this.client.messages.create({
      model: request.model || this.model,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature ?? 0.7,
      system: systemPrompt || undefined,
      messages,
      tools: tools as Anthropic.Tool[] | undefined,
    })

    let content: string | null = null
    const toolCalls: ToolCall[] = []

    for (const block of response.content) {
      if (block.type === 'text') {
        content = block.text
      } else if (block.type === 'tool_use') {
        toolCalls.push({
          id: block.id,
          function: {
            name: block.name,
            arguments: JSON.stringify(block.input),
          },
        })
      }
    }

    return {
      content,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      },
      finishReason: response.stop_reason === 'tool_use' ? 'tool_calls'
        : response.stop_reason === 'max_tokens' ? 'length'
        : 'stop',
    }
  }
}

function convertMessages(messages: ChatMessage[]): Anthropic.MessageParam[] {
  const result: Anthropic.MessageParam[] = []

  for (const msg of messages) {
    if (msg.role === 'user') {
      result.push({ role: 'user', content: msg.content })
    } else if (msg.role === 'assistant') {
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        const content: Anthropic.ContentBlockParam[] = []
        if (msg.content) content.push({ type: 'text', text: msg.content })
        for (const tc of msg.toolCalls) {
          content.push({
            type: 'tool_use',
            id: tc.id,
            name: tc.function.name,
            input: JSON.parse(tc.function.arguments || '{}'),
          })
        }
        result.push({ role: 'assistant', content })
      } else {
        result.push({ role: 'assistant', content: msg.content })
      }
    } else if (msg.role === 'tool') {
      result.push({
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: msg.toolCallId ?? '',
          content: msg.content,
        }],
      })
    }
  }

  return result
}
