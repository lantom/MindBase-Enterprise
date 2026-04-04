import { useState, useEffect, useCallback, useRef } from 'react'
import type { CSSProperties } from 'react'
import { listConversations, getConversationMessages, deleteConversation } from '../../api/client'
import type { ConversationSummary } from '../../api/client'
import type { ChatMessage } from '../../types'

interface SidebarProps {
  conversationId: string
  onNewChat: () => void
  onLoadConversation: (id: string, messages: ChatMessage[]) => void
  onDeleteConversation?: (id: string) => void
  style?: CSSProperties
}

const NAV_ITEMS = [
  { icon: '📊', label: 'Observer', href: '#observer' },
  { icon: '⚙️', label: 'Protokoly', href: '#protocols' },
  { icon: '📋', label: 'Procesy', href: '#processes' },
]

function formatTime(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const hhmm = d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return hhmm
  return `${d.getDate()}.${d.getMonth() + 1}. ${hhmm}`
}

export default function Sidebar({ conversationId, onNewChat, onLoadConversation, onDeleteConversation, style }: SidebarProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [loading, setLoading] = useState(false)
  const initialized = useRef(false)

  const refresh = useCallback((showLoading = false) => {
    if (showLoading) setLoading(true)
    listConversations()
      .then(setConversations)
      .catch(() => {})
      .finally(() => { if (showLoading) setLoading(false) })
  }, [])

  useEffect(() => {
    refresh(!initialized.current)
    initialized.current = true
  }, [conversationId, refresh])

  // Poll for title updates (AI title generation is async) — silent, no loading flash
  useEffect(() => {
    const timer = setInterval(() => refresh(false), 5000)
    return () => clearInterval(timer)
  }, [refresh])

  const handleSelect = useCallback(async (id: string) => {
    if (id === conversationId) return
    try {
      const msgs = await getConversationMessages(id)
      const chatMessages: ChatMessage[] = msgs.map((m, i) => ({
        id: `loaded-${id}-${i}`,
        role: m.role as 'user' | 'assistant',
        content: m.content,
        timestamp: new Date(m.createdAt).getTime(),
      }))
      onLoadConversation(id, chatMessages)
    } catch {
      // non-fatal
    }
  }, [conversationId, onLoadConversation])

  const handleDelete = useCallback(async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    try {
      await deleteConversation(id)
      setConversations(prev => prev.filter(c => c.id !== id))
      if (id === conversationId) onDeleteConversation?.(id)
    } catch {
      // non-fatal
    }
  }, [conversationId, onDeleteConversation])

  return (
    <aside className="sidebar" style={style}>
      <div className="sidebar-body">
        <div className="sidebar-section-label">Navigace</div>
        {NAV_ITEMS.map(item => (
          <a key={item.href} href={item.href} className="sidebar-item">
            <span className="sidebar-item-icon">{item.icon}</span>
            <span className="sidebar-item-text">{item.label}</span>
          </a>
        ))}

        <div className="sidebar-section-label" style={{ marginTop: 8 }}>Konverzace</div>
        <button className="sidebar-item" onClick={onNewChat}>
          <span className="sidebar-item-icon">+</span>
          <span className="sidebar-item-text">Nová konverzace</span>
        </button>

        {loading && <div className="sidebar-conv-empty">Načítání...</div>}
        {!loading && conversations.length === 0 && (
          <div className="sidebar-conv-empty">Žádné konverzace</div>
        )}
        {conversations.map(conv => (
          <div
            key={conv.id}
            className={`sidebar-conv-item${conv.id === conversationId ? ' active' : ''}`}
            onClick={() => handleSelect(conv.id)}
            title={conv.title}
          >
            <div className="sidebar-conv-content">
              <div className="sidebar-conv-title">{conv.title}</div>
              <div className="sidebar-conv-meta">{formatTime(conv.updatedAt)}</div>
            </div>
            <button
              className="sidebar-conv-delete"
              onClick={(e) => handleDelete(e, conv.id)}
              title="Smazat konverzaci"
            >✕</button>
          </div>
        ))}
      </div>

      <div className="sidebar-footer" />
    </aside>
  )
}
