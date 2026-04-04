import { useState, useCallback, useRef, useEffect } from 'react'
import { startChat, respondToHitl, uploadDocument, createConversation, appendConversationMessage, generateTitle, updateConversationTitle } from '../api/client.ts'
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
  addLocalMessage: (content: string) => void
  clearChat: () => void
  loadConversation: (id: string, messages: ChatMessage[]) => void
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
  const [conversationId, setConversationId] = useState<string>(generateId)
  const abortRef = useRef<AbortController | null>(null)
  const isStreamingRef = useRef(false)
  const conversationCreatedRef = useRef(false)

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

    // Persist conversation on first message
    if (!conversationCreatedRef.current) {
      conversationCreatedRef.current = true
      const tempTitle = text.slice(0, 40)
      createConversation(conversationId, tempTitle)
        .then(() => generateTitle(text))
        .then(title => updateConversationTitle(conversationId, title))
        .catch(() => {/* non-fatal */})
    }
    appendConversationMessage(conversationId, 'user', text).catch(() => {/* non-fatal */})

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
            const mapped: Source[] = event.sources.map(s => ({
              id: s.id,
              title: s.title,
              snippet: s.content,
              score: s.score,
              sourceType: s.sourceType,
              content: s.content,
              metadata: s.metadata,
            }))
            msgSources = mapped
            setSources(mapped)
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
        appendConversationMessage(conversationId, 'assistant', accumulated).catch(() => {/* non-fatal */})
      }
      setStreamingContent('')
      setIsStreaming(false)
      isStreamingRef.current = false
    } else {
      isStreamingRef.current = false
    }
  }, [messages, profile, conversationId])

  const addLocalMessage = useCallback((content: string) => {
    setMessages(prev => [...prev, {
      id: generateId(),
      role: 'assistant',
      content,
      timestamp: Date.now(),
    }])
  }, [])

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
    setConversationId(generateId())
    conversationCreatedRef.current = false
  }, [])

  const loadConversation = useCallback((id: string, msgs: ChatMessage[]) => {
    abortRef.current?.abort()
    setMessages(msgs)
    setStreamingContent('')
    setIsStreaming(false)
    isStreamingRef.current = false
    setSources([])
    setWorkflowSteps([])
    setWorkflowCurrent(-1)
    setPendingHitl(null)
    setTokenUsage({ inputTokens: 0, outputTokens: 0 })
    setConversationId(id)
    conversationCreatedRef.current = true // already exists in DB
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
    sendMessage, addLocalMessage, clearChat, loadConversation, handleHitl, handleUpload,
  }
}
