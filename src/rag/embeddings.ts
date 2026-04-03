import OpenAI from 'openai'
import { Ollama } from 'ollama'
import type { EmbeddingProvider } from '../types.js'
import type { AppConfig } from '../config.js'

class OpenAIEmbeddingProvider implements EmbeddingProvider {
  private client: OpenAI
  readonly dimensions: number
  readonly model: string

  constructor(apiKey: string, model: string = 'text-embedding-3-small', dimensions: number = 1536) {
    this.client = new OpenAI({ apiKey })
    this.model = model
    this.dimensions = dimensions
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({ model: this.model, input: text })
    return response.data[0].embedding
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    const response = await this.client.embeddings.create({ model: this.model, input: texts })
    return response.data.map(d => d.embedding)
  }
}

class OllamaEmbeddingProvider implements EmbeddingProvider {
  private client: Ollama
  readonly dimensions: number
  readonly model: string

  constructor(baseUrl: string, model: string = 'nomic-embed-text', dimensions: number = 768) {
    this.client = new Ollama({ host: baseUrl })
    this.model = model
    this.dimensions = dimensions
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings({ model: this.model, prompt: text })
    return response.embedding
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map(t => this.embed(t)))
  }
}

export function createEmbeddingProvider(config: AppConfig): EmbeddingProvider {
  switch (config.embeddingProvider) {
    case 'openai':
      return new OpenAIEmbeddingProvider(config.openaiApiKey, config.embeddingModel, config.embeddingDimensions)
    case 'ollama':
      return new OllamaEmbeddingProvider(config.ollamaUrl, config.embeddingModel, config.embeddingDimensions)
    default:
      throw new Error(`Unknown embedding provider: ${config.embeddingProvider}`)
  }
}
