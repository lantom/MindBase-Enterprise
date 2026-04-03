import { Ollama } from 'ollama'
import type { LlmProvider } from './provider.js'
import type { ChatCompletionRequest, ChatCompletionResponse } from '../types.js'

export class OllamaProvider implements LlmProvider {
  readonly name = 'ollama'
  private client: Ollama

  constructor(baseUrl: string, private model: string) {
    this.client = new Ollama({ host: baseUrl })
  }

  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await this.client.chat({
      model: request.model || this.model,
      messages: request.messages.map(m => ({ role: m.role, content: m.content })),
      options: {
        temperature: request.temperature,
        num_predict: request.maxTokens,
      },
      stream: false,
    })

    return {
      content: response.message.content,
      usage: {
        promptTokens: response.prompt_eval_count ?? 0,
        completionTokens: response.eval_count ?? 0,
        totalTokens: (response.prompt_eval_count ?? 0) + (response.eval_count ?? 0),
      },
      finishReason: 'stop',
    }
  }
}
