import type { MemoryStore, EmbeddingProvider } from '../types.js'
import type { MemoryExtractionResult } from './types.js'
import { logger } from '../logger.js'

// Regex for CZ/EN memory extraction triggers
const MEMORY_TRIGGER_REGEX = /\b(my|i am|i'm|i prefer|remember|always|never|můj|moje|jsem|preferuji|pamatuj|vždycky|nikdy|rád|nerad)\b/i

export class MemoryManager {
  private decayInterval: ReturnType<typeof setInterval> | null = null

  constructor(
    private store: MemoryStore,
    private embedder: EmbeddingProvider
  ) {}

  async buildMemoryContext(userId: string, message: string): Promise<string> {
    const sections: string[] = []

    const turns = await this.store.getRecentTurns(userId, 10)
    if (turns.length > 0) {
      const text = turns.map(t => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`).join('\n')
      sections.push(`## Recent Conversation\n${text}`)
    }

    try {
      const embedding = await this.embedder.embed(message)
      const memories = await this.store.searchMemories(userId, embedding, 5)
      if (memories.length > 0) {
        const text = memories.map(m => `- [${m.sector}] ${m.content}`).join('\n')
        sections.push(`## Remembered Facts\n${text}`)
      }
    } catch (err) {
      logger.debug({ err }, 'Memory search skipped (embedder unavailable)')
    }

    return sections.join('\n\n')
  }

  async saveConversationTurn(userId: string, role: string, content: string): Promise<void> {
    await this.store.saveTurn(userId, role, content)

    // Extract memories from user messages
    if (role === 'user') {
      const extraction = this.shouldExtractMemory(content)
      if (extraction.shouldExtract) {
        try {
          const embedding = await this.embedder.embed(extraction.content)
          await this.store.saveMemory(userId, extraction.content, embedding, extraction.sector)
          logger.debug({ userId, sector: extraction.sector }, 'Memory extracted and saved')
        } catch (err) {
          logger.debug({ err }, 'Memory save skipped (embedder unavailable)')
        }
      }
    }
  }

  startDecaySweep(intervalMs = 24 * 60 * 60 * 1000): void {
    if (this.decayInterval) clearInterval(this.decayInterval)
    this.decayInterval = setInterval(async () => {
      try {
        await this.store.decayMemories()
        logger.debug('Memory decay sweep completed')
      } catch (err) {
        logger.error({ err }, 'Memory decay sweep failed')
      }
    }, intervalMs)
  }

  stopDecaySweep(): void {
    if (this.decayInterval) {
      clearInterval(this.decayInterval)
      this.decayInterval = null
    }
  }

  private shouldExtractMemory(content: string): MemoryExtractionResult {
    if (!MEMORY_TRIGGER_REGEX.test(content)) {
      return { shouldExtract: false, content, sector: 'episodic' }
    }

    // Semantic: facts/preferences; Episodic: events/highlights
    const isSemanticTrigger = /\b(i prefer|i always|i never|i am|i'm|my name|preferuji|vždycky|nikdy|jsem|jmenuji)\b/i.test(content)

    return {
      shouldExtract: true,
      content: content.slice(0, 500), // cap memory length
      sector: isSemanticTrigger ? 'semantic' : 'episodic',
    }
  }
}
