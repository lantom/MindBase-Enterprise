import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { useChat } from './useChat.ts'

// Mock API client
vi.mock('../api/client.ts', () => ({
  startChat: vi.fn().mockRejectedValue(new Error('Network error')),
  respondToHitl: vi.fn(),
  uploadDocument: vi.fn().mockResolvedValue({ ok: true, message: 'Uploaded' }),
}))

describe('useChat', () => {
  it('initialises with empty messages', () => {
    const { result } = renderHook(() => useChat())
    expect(result.current.messages).toEqual([])
    expect(result.current.isStreaming).toBe(false)
  })

  it('clearChat resets messages', () => {
    const { result } = renderHook(() => useChat())
    act(() => { result.current.clearChat() })
    expect(result.current.messages).toEqual([])
  })

  it('adds user message when sendMessage called', async () => {
    const { result } = renderHook(() => useChat())
    await act(async () => {
      await result.current.sendMessage('Hello').catch(() => {})
    })
    expect(result.current.messages[0]?.role).toBe('user')
    expect(result.current.messages[0]?.content).toBe('Hello')
  })
})
