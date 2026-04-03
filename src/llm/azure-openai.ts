import OpenAI from 'openai'
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions.js'
import type { LlmProvider } from './provider.js'
import type { ChatCompletionRequest, ChatCompletionResponse, ChatMessage } from '../types.js'

function toOpenAIMessage(m: ChatMessage): ChatCompletionMessageParam {
  switch (m.role) {
    case 'system':
      return { role: 'system', content: m.content }
    case 'user':
      return { role: 'user', content: m.content }
    case 'assistant':
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls?.map(tc => ({
          id: tc.id,
          type: 'function' as const,
          function: tc.function,
        })),
      }
    case 'tool':
      return {
        role: 'tool',
        content: m.content,
        tool_call_id: m.toolCallId ?? '',
      }
  }
}

export class AzureOpenAIProvider implements LlmProvider {
  readonly name = 'azure_openai'
  private client: OpenAI

  constructor(endpoint: string, apiKey: string, private deployment: string, private modelName: string) {
    this.client = new OpenAI({
      apiKey,
      baseURL: `${endpoint}/openai/deployments/${deployment}`,
      defaultQuery: { 'api-version': '2024-08-01-preview' },
      defaultHeaders: { 'api-key': apiKey },
    })
  }

  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await this.client.chat.completions.create({
      model: this.deployment,
      messages: request.messages.map(toOpenAIMessage),
      tools: request.tools?.map(t => ({ type: 'function' as const, function: t.function })),
      temperature: request.temperature,
      max_tokens: request.maxTokens,
      response_format: request.responseFormat,
      stop: request.stop,
    })

    const choice = response.choices[0]
    return {
      content: choice.message.content,
      toolCalls: choice.message.tool_calls?.map(tc => ({
        id: tc.id,
        function: { name: tc.function.name, arguments: tc.function.arguments },
      })),
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        totalTokens: response.usage?.total_tokens ?? 0,
      },
      finishReason: (choice.finish_reason === 'tool_calls' ? 'tool_calls'
        : choice.finish_reason === 'length' ? 'length' : 'stop') as ChatCompletionResponse['finishReason'],
    }
  }
}
