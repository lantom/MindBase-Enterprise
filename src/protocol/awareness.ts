import type { DatabaseQueries } from '../types.js'
import type { EmbeddingProvider } from '../types.js'
import type { ProtocolTemplate } from './types.js'
import { logger } from '../logger.js'

export class ProtocolAwarenessService {
  constructor(
    private db: DatabaseQueries,
    private embedder: EmbeddingProvider
  ) {}

  async findMatchingProtocol(message: string, threshold = 0.75): Promise<ProtocolTemplate | null> {
    const protocols = await this.db.protocols.list('active') as ProtocolTemplate[]
    if (protocols.length === 0) return null

    let queryEmbedding: number[]
    try {
      queryEmbedding = await this.embedder.embed(message)
    } catch {
      return null // embedder might not be available
    }

    let bestMatch: ProtocolTemplate | null = null
    let bestScore = 0

    for (const protocol of protocols) {
      if (!protocol.triggerDescription) continue
      try {
        const protocolEmbedding = await this.embedder.embed(protocol.triggerDescription)
        const score = cosineSimilarity(queryEmbedding, protocolEmbedding)
        if (score > bestScore && score >= threshold) {
          bestScore = score
          bestMatch = protocol
        }
      } catch { /* skip */ }
    }

    if (bestMatch) {
      logger.debug({ protocol: bestMatch.name, score: bestScore }, 'Matching protocol found')
    }
    return bestMatch
  }

  buildAwarenessContext(protocol: ProtocolTemplate): string {
    return `## Available Protocol\n**${protocol.name}**: ${protocol.description ?? ''}\nTo start this process, say: /process start ${protocol.protocolId}`
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, ai, i) => sum + ai * (b[i] ?? 0), 0)
  const magA = Math.sqrt(a.reduce((sum, ai) => sum + ai * ai, 0))
  const magB = Math.sqrt(b.reduce((sum, bi) => sum + bi * bi, 0))
  if (magA === 0 || magB === 0) return 0
  return dot / (magA * magB)
}
