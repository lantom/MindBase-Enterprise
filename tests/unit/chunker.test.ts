import { describe, it, expect } from 'vitest'
import { RecursiveTextSplitter } from '../../src/rag/chunker.js'

describe('RecursiveTextSplitter', () => {
  it('returns a single chunk for short text', () => {
    const splitter = new RecursiveTextSplitter(512, 50)
    const text = 'Hello world. This is a short document.'
    const chunks = splitter.chunk(text)
    expect(chunks).toHaveLength(1)
    expect(chunks[0]).toBe(text)
  })

  it('splits long English text into multiple chunks', () => {
    const splitter = new RecursiveTextSplitter(50, 5)
    // Each word ~0.25 tokens, so 50 tokens ~ 200 chars
    const text = Array.from({ length: 20 }, (_, i) => `Paragraph ${i + 1}. ` + 'word '.repeat(40)).join('\n\n')
    const chunks = splitter.chunk(text, { language: 'en' })
    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) {
      expect(chunk.length).toBeGreaterThan(0)
    }
  })

  it('returns non-empty chunks only', () => {
    const splitter = new RecursiveTextSplitter(512, 50)
    const text = '\n\n\n   \n\n'
    const chunks = splitter.chunk(text)
    expect(chunks).toHaveLength(0)
  })

  it('handles text with a single very long paragraph (word-level split)', () => {
    const splitter = new RecursiveTextSplitter(20, 5)
    // ~200 words; EN 0.25 token/char, each word ~5 chars = 1.25 tokens; 20 tokens ~ 16 words
    const text = Array.from({ length: 100 }, (_, i) => `word${i}`).join(' ')
    const chunks = splitter.chunk(text, { language: 'en' })
    expect(chunks.length).toBeGreaterThan(1)
    // All original words should appear somewhere
    const combined = chunks.join(' ')
    expect(combined).toContain('word0')
    expect(combined).toContain('word99')
  })

  it('respects custom targetTokens option', () => {
    const splitter = new RecursiveTextSplitter(512, 50)
    const text = Array.from({ length: 5 }, (_, i) => `Para ${i}. ` + 'abc '.repeat(30)).join('\n\n')
    const chunksSmall = splitter.chunk(text, { targetTokens: 20, language: 'en' })
    const chunksLarge = splitter.chunk(text, { targetTokens: 1000, language: 'en' })
    expect(chunksSmall.length).toBeGreaterThanOrEqual(chunksLarge.length)
  })

  it('handles Czech text (higher token density)', () => {
    const splitter = new RecursiveTextSplitter(50, 5)
    // Czech text: higher char-to-token ratio (0.5 vs 0.25)
    const text = Array.from({ length: 10 }, (_, i) =>
      `Odstavec ${i + 1}. Toto je testovací text pro český jazyk. Obsahuje diakritiku: áéíóúůýčšžňřť.`
    ).join('\n\n')
    const chunks = splitter.chunk(text, { language: 'cs' })
    expect(chunks.length).toBeGreaterThan(0)
    // Czech chunks should be shorter (higher token density)
    const enChunks = splitter.chunk(text, { language: 'en' })
    expect(chunks.length).toBeGreaterThanOrEqual(enChunks.length)
  })

  it('produces no empty chunks', () => {
    const splitter = new RecursiveTextSplitter(30, 5)
    const text = 'Short. Sentence. After. Another.\n\nNew paragraph here.\n\nAnd one more.'
    const chunks = splitter.chunk(text, { language: 'en' })
    for (const chunk of chunks) {
      expect(chunk.trim().length).toBeGreaterThan(0)
    }
  })
})
