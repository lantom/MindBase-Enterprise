import type { SseEvent } from '../types'

/**
 * Parse an SSE `data:` line into a typed SseEvent.
 * Returns null if the line is not a valid data line.
 */
export function parseSseLine(line: string): SseEvent | null {
  if (!line.startsWith('data: ')) return null
  const json = line.slice(6).trim()
  if (!json) return null
  try {
    return JSON.parse(json) as SseEvent
  } catch {
    return null
  }
}

/**
 * Consume a Response body as a stream of SSE events.
 * Calls `onEvent` for each parsed event.
 */
export async function consumeSseStream(
  response: Response,
  onEvent: (event: SseEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  if (!response.body) throw new Error('Response body is null')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      if (signal?.aborted) break
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const event = parseSseLine(line)
        if (event) onEvent(event)
      }
    }
  } finally {
    reader.releaseLock()
  }
}
