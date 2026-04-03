import type { LlmProvider } from './provider.js'
import type { ChatCompletionRequest, ChatCompletionResponse } from '../types.js'

export class OpenAICompatibleProvider implements LlmProvider {
  readonly name = 'openai_compatible'

  constructor(private baseUrl: string, private apiKey: string, private model: string) {}

  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: request.model || this.model,
        messages: request.messages,
        tools: request.tools,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        response_format: request.responseFormat,
        stop: request.stop,
      }),
    })

    if (!response.ok) {
      const text = await response.text()
      throw new Error(`LLM API error ${response.status}: ${text}`)
    }

    const data = await response.json() as {
      choices: Array<{
        message: { content: string | null; tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }> }
        finish_reason: string
      }>
      usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number }
    }

    const choice = data.choices[0]
    return {
      content: choice.message.content,
      toolCalls: choice.message.tool_calls?.map(tc => ({ id: tc.id, function: tc.function })),
      usage: {
        promptTokens: data.usage?.prompt_tokens ?? 0,
        completionTokens: data.usage?.completion_tokens ?? 0,
        totalTokens: data.usage?.total_tokens ?? 0,
      },
      finishReason: (choice.finish_reason as ChatCompletionResponse['finishReason']) ?? 'stop',
    }
  }
}
