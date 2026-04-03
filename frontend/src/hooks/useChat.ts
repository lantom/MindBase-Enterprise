import { useState, useCallback, useRef, useEffect } from 'react'
import { startChat, respondToHitl, uploadDocument } from '../api/client.ts'
import { consumeSseStream } from '../api/stream.ts'
import type { ChatMessage, ChatProfile, Source, WorkflowStep, HitlTicket, TokenUsage } from '../types.ts'

export interface UseChatReturn {
  messages: ChatMessage[]
  streamingContent: string
  isStreaming: boolean
  sources: Source[]
  workflowSteps: WorkflowStep[]
  workflowCurrent: number
  pendingHitl: HitlTicket | null
  tokenUsage: TokenUsage
  conversationId: string
  sendMessage: (text: string) => Promise<void>
  clearChat: () => void
  handleHitl: (ticketId: string, decision: 'approve' | 'reject' | 'modify') => Promise<void>
  handleUpload: (file: File) => Promise<void>
}

function generateId() {
  return crypto.randomUUID()
}

export function useChat(profile: ChatProfile = 'general'): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [streamingContent, setStreamingContent] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [sources, setSources] = useState<Source[]>([])
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[]>([])
  const [workflowCurrent, setWorkflowCurrent] = useState(-1)
  const [pendingHitl, setPendingHitl] = useState<HitlTicket | null>(null)
  const [tokenUsage, setTokenUsage] = useState<TokenUsage>({ inputTokens: 0, outputTokens: 0 })
  const [conversationId] = useState(generateId)
  const abortRef = useRef<AbortController | null>(null)
  const isStreamingRef = useRef(false)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const sendMessage = useCallback(async (text: string): Promise<void> => {
    if (isStreamingRef.current) return

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }

    setMessages(prev => [...prev, userMsg])
    setSources([])
    setStreamingContent('')
    setIsStreaming(true)
    isStreamingRef.current = true

    abortRef.current = new AbortController()

    const history = messages.concat(userMsg).slice(-20).map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }))

    let accumulated = ''
    let msgSources: Source[] = []

    try {
      const response = await startChat({
        message: text,
        profile,
        conversationId,
        history,
      })

      await consumeSseStream(
        response,
        (event) => {
          if (event.type === 'token') {
            accumulated += event.content
            setStreamingContent(accumulated)
          } else if (event.type === 'sources') {
            msgSources = event.sources
            setSources(event.sources)
          } else if (event.type === 'workflow') {
            setWorkflowSteps(event.steps)
            setWorkflowCurrent(event.current)
          } else if (event.type === 'hitl') {
            setPendingHitl(event.ticket)
          } else if (event.type === 'done') {
            setTokenUsage(prev => ({
              inputTokens: prev.inputTokens + event.input_tokens,
              outputTokens: prev.outputTokens + event.output_tokens,
            }))
          } else if (event.type === 'error') {
            accumulated = `Chyba: ${event.message}`
            setStreamingContent(accumulated)
          }
        },
        abortRef.current.signal,
      )

    } catch (err) {
      accumulated = `Chyba pripojeni: ${err instanceof Error ? err.message : String(err)}`
      setStreamingContent(accumulated)
    }

    // Only update state if not aborted (component still mounted)
    if (!abortRef.current?.signal.aborted) {
      if (accumulated) {
        const assistantMsg: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: accumulated,
          timestamp: Date.now(),
          sources: msgSources,
        }
        setMessages(prev => [...prev, assistantMsg])
      }
      setStreamingContent('')
      setIsStreaming(false)
      isStreamingRef.current = false
    } else {
      isStreamingRef.current = false
    }
  }, [messages, profile, conversationId])

  const clearChat = useCallback(() => {
    abortRef.current?.abort()
    setMessages([])
    setStreamingContent('')
    setIsStreaming(false)
    isStreamingRef.current = false
    setSources([])
    setWorkflowSteps([])
    setWorkflowCurrent(-1)
    setPendingHitl(null)
    setTokenUsage({ inputTokens: 0, outputTokens: 0 })
  }, [])

  const handleHitl = useCallback(async (ticketId: string, decision: 'approve' | 'reject' | 'modify'): Promise<void> => {
    try {
      await respondToHitl(ticketId, decision)
      setPendingHitl(null)
      const labels = { approve: 'Schvaleno', reject: 'Zamitnuto', modify: 'Odeslano k uprave' }
      setMessages(prev => [...prev, {
        id: generateId(),
        role: 'assistant',
        content: labels[decision],
        timestamp: Date.now(),
      }])
    } catch {
      setMessages(prev => [...prev, {
        id: generateId(),
        role: 'assistant',
        content: 'Chyba při odesílání rozhodnutí HITL',
        timestamp: Date.now(),
      }])
    }
  }, [])

  const handleUpload = useCallback(async (file: File): Promise<void> => {
    const result = await uploadDocument(file, conversationId)
    setMessages(prev => [...prev, {
      id: generateId(),
      role: 'assistant',
      content: result.message,
      timestamp: Date.now(),
    }])
  }, [conversationId])

  return {
    messages, streamingContent, isStreaming,
    sources, workflowSteps, workflowCurrent,
    pendingHitl, tokenUsage, conversationId,
    sendMessage, clearChat, handleHitl, handleUpload,
  }
}
