import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('chat SSE endpoint', () => {
  it('emits done event with token counts on successful completion', async () => {
    // The chat route sends SSE events. We test the event formatter.
    const { formatSseEvent } = await import('../../src/api/routes/chat.js')
    const event = formatSseEvent({ type: 'done', input_tokens: 100, output_tokens: 50 })
    expect(event).toBe('data: {"type":"done","input_tokens":100,"output_tokens":50}\n\n')
  })

  it('formats token event correctly', async () => {
    const { formatSseEvent } = await import('../../src/api/routes/chat.js')
    const event = formatSseEvent({ type: 'token', content: 'Hello' })
    expect(event).toBe('data: {"type":"token","content":"Hello"}\n\n')
  })

  it('formats error event correctly', async () => {
    const { formatSseEvent } = await import('../../src/api/routes/chat.js')
    const event = formatSseEvent({ type: 'error', message: 'oops' })
    expect(event).toBe('data: {"type":"error","message":"oops"}\n\n')
  })
})
