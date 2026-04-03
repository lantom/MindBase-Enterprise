import { describe, it, expect } from 'vitest'
import { parseSseLine } from './stream'

describe('parseSseLine', () => {
  it('parses token event', () => {
    const event = parseSseLine('data: {"type":"token","content":"Hello"}')
    expect(event).toEqual({ type: 'token', content: 'Hello' })
  })

  it('parses done event', () => {
    const event = parseSseLine('data: {"type":"done","input_tokens":100,"output_tokens":50,"conversation_id":"abc"}')
    expect(event).toEqual({ type: 'done', input_tokens: 100, output_tokens: 50, conversation_id: 'abc' })
  })

  it('returns null for non-data lines', () => {
    expect(parseSseLine('')).toBeNull()
    expect(parseSseLine('event: message')).toBeNull()
    expect(parseSseLine(': keep-alive')).toBeNull()
  })

  it('returns null for invalid JSON', () => {
    expect(parseSseLine('data: {invalid json}')).toBeNull()
  })
})
