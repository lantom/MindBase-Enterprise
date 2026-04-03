import type { DocumentChunker, ChunkOptions } from './types.js'

function estimateTokens(text: string, lang: 'en' | 'cs' | 'auto' = 'auto'): number {
  const charCount = text.length
  if (lang === 'cs') return Math.ceil(charCount * 0.5)
  if (lang === 'en') return Math.ceil(charCount * 0.25)
  // Auto: detect by non-ASCII ratio
  const nonAscii = (text.match(/[^\x00-\x7F]/g) ?? []).length
  const ratio = nonAscii / charCount
  const multiplier = ratio > 0.15 ? 0.5 : 0.25
  return Math.ceil(charCount * multiplier)
}

function splitByParagraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map(s => s.trim()).filter(s => s.length > 0)
}

function splitBySentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 0)
}

function splitByWords(text: string): string[] {
  return text.split(/\s+/).filter(s => s.length > 0)
}

export class RecursiveTextSplitter implements DocumentChunker {
  private targetTokens: number
  private overlapTokens: number

  constructor(targetTokens = 512, overlapTokens = 50) {
    this.targetTokens = targetTokens
    this.overlapTokens = overlapTokens
  }

  chunk(text: string, options?: ChunkOptions): string[] {
    const target = options?.targetTokens ?? this.targetTokens
    const overlap = options?.overlapTokens ?? this.overlapTokens
    const lang = options?.language ?? 'auto'

    const chunks: string[] = []
    const paragraphs = splitByParagraphs(text)

    let currentChunk = ''
    let currentTokens = 0

    for (const paragraph of paragraphs) {
      const paraTokens = estimateTokens(paragraph, lang)

      if (paraTokens > target) {
        // Paragraph too big - split by sentences
        if (currentChunk) {
          chunks.push(currentChunk.trim())
          currentChunk = ''
          currentTokens = 0
        }
        const sentences = splitBySentences(paragraph)
        for (const sentence of sentences) {
          const sentTokens = estimateTokens(sentence, lang)
          if (sentTokens > target) {
            // Sentence too big - split by words
            const words = splitByWords(sentence)
            let wordChunk = ''
            let wordTokens = 0
            for (const word of words) {
              const wt = estimateTokens(word, lang)
              if (wordTokens + wt > target && wordChunk) {
                chunks.push(wordChunk.trim())
                // Overlap: keep last N tokens worth of words
                const overlapWords = getOverlapWords(wordChunk, overlap, lang)
                wordChunk = overlapWords + ' ' + word
                wordTokens = estimateTokens(wordChunk, lang)
              } else {
                wordChunk += (wordChunk ? ' ' : '') + word
                wordTokens += wt
              }
            }
            if (wordChunk) chunks.push(wordChunk.trim())
          } else {
            if (currentTokens + sentTokens > target && currentChunk) {
              chunks.push(currentChunk.trim())
              const overlapText = getOverlapText(currentChunk, overlap, lang)
              currentChunk = overlapText + ' ' + sentence
              currentTokens = estimateTokens(currentChunk, lang)
            } else {
              currentChunk += (currentChunk ? ' ' : '') + sentence
              currentTokens += sentTokens
            }
          }
        }
      } else {
        if (currentTokens + paraTokens > target && currentChunk) {
          chunks.push(currentChunk.trim())
          const overlapText = getOverlapText(currentChunk, overlap, lang)
          currentChunk = overlapText + '\n\n' + paragraph
          currentTokens = estimateTokens(currentChunk, lang)
        } else {
          currentChunk += (currentChunk ? '\n\n' : '') + paragraph
          currentTokens += paraTokens
        }
      }
    }

    if (currentChunk.trim()) chunks.push(currentChunk.trim())
    return chunks.filter(c => c.length > 0)
  }
}

function getOverlapText(text: string, overlapTokens: number, lang: 'en' | 'cs' | 'auto'): string {
  const words = splitByWords(text)
  let result = ''
  let tokens = 0
  for (let i = words.length - 1; i >= 0; i--) {
    const wt = estimateTokens(words[i], lang)
    if (tokens + wt > overlapTokens) break
    result = words[i] + (result ? ' ' + result : '')
    tokens += wt
  }
  return result
}

function getOverlapWords(text: string, overlapTokens: number, lang: 'en' | 'cs' | 'auto'): string {
  return getOverlapText(text, overlapTokens, lang)
}
