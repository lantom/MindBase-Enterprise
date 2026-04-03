import type { MemoryStore, EmbeddingProvider, RetrievedChunk } from '../types.js'
import type { Retriever } from './retriever.js'

const MAX_CONTEXT_TOKENS = 8000

function estimateTokens(text: string): number {
  return Math.ceil(text.length * 0.25)
}

function truncateToTokens(text: string, maxTokens: number): string {
  const maxChars = maxTokens * 4
  if (text.length <= maxChars) return text
  return text.slice(0, maxChars) + '...[truncated]'
}

export class RagContextBuilder {
  constructor(
    private retriever: Retriever,
    private memoryStore: MemoryStore,
    private embedder: EmbeddingProvider
  ) {}

  async buildContext(userId: string, message: string): Promise<string> {
    let remainingTokens = MAX_CONTEXT_TOKENS
    const sections: string[] = []

    // 1. Recent turns (last 10) — highest priority
    const turns = await this.memoryStore.getRecentTurns(userId, 10)
    if (turns.length > 0) {
      const turnsText = turns.map(t => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`).join('\n')
      const truncated = truncateToTokens(turnsText, Math.floor(remainingTokens * 0.5))
      sections.push(`## Recent Conversation\n${truncated}`)
      remainingTokens -= estimateTokens(truncated)
    }

    // 2. User memories from vector search (top 5)
    try {
      const queryEmbedding = await this.embedder.embed(message)
      const memories = await this.memoryStore.searchMemories(userId, queryEmbedding, 5)
      if (memories.length > 0) {
        const memText = memories.map(m => `- ${m.content}`).join('\n')
        const truncated = truncateToTokens(memText, Math.floor(remainingTokens * 0.3))
        sections.push(`## Your Memory\n${truncated}`)
        remainingTokens -= estimateTokens(truncated)
      }
    } catch { /* embedding might fail in tests */ }

    // 3. RAG document chunks (top 10) — lowest priority
    if (remainingTokens > 500) {
      try {
        const chunks = await this.retriever.retrieve(message, { topK: 10 })
        if (chunks.length > 0) {
          const docsText = chunks.map((c: RetrievedChunk) => `### ${c.title}\n${c.content}`).join('\n\n')
          const truncated = truncateToTokens(docsText, remainingTokens - 100)
          sections.push(`## Relevant Documents\n${truncated}`)
        }
      } catch { /* retrieval might fail */ }
    }

    return sections.join('\n\n')
  }
}
