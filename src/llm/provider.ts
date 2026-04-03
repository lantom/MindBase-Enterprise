import type { ChatCompletionRequest, ChatCompletionResponse, ChatCompletionChunk } from '../types.js'

export interface LlmProvider {
  readonly name: string
  chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse>
  streamChatCompletion?(request: ChatCompletionRequest): AsyncIterable<ChatCompletionChunk>
}
