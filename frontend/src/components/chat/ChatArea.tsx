import { useEffect, useRef } from 'react'
import type { ChatMessage, HitlTicket, WorkflowStep, Source } from '../../types.ts'
import Message from './Message.tsx'
import HitlCard from '../hitl/HitlCard.tsx'
import ProgressStrip from '../workflow/ProgressStrip.tsx'

interface ChatAreaProps {
  messages: ChatMessage[]
  streamingContent: string
  isStreaming: boolean
  pendingHitl: HitlTicket | null
  workflowSteps: WorkflowStep[]
  workflowCurrent: number
  onHitlDecision: (ticketId: string, decision: 'approve' | 'reject' | 'modify') => void
  onSourceClick?: (source: Source) => void
}

function WelcomeScreen() {
  return (
    <div className="welcome-screen">
      <div className="welcome-logo">MB</div>
      <h2 className="welcome-title">Dobrý den!</h2>
      <p className="welcome-subtitle">Jsem MindBase Enterprise AI asistent. Jak vám mohu pomoci?</p>
      <div className="welcome-grid">
        {[
          { icon: '💬', name: 'Obecný asistent', desc: 'Dotazy, analýza, generování textu' },
          { icon: '📄', name: 'Analýza dokumentu', desc: 'RAG vyhledávání, citace, porovnání' },
          { icon: '⚙️', name: 'Automatizace procesu', desc: 'Protokoly a workflow' },
        ].map(c => (
          <div key={c.name} className="welcome-card">
            <div className="welcome-card-icon">{c.icon}</div>
            <div className="welcome-card-name">{c.name}</div>
            <div className="welcome-card-desc">{c.desc}</div>
          </div>
        ))}
      </div>
      <p className="welcome-hint">Vyberte profil nahoře, nebo rovnou napište dotaz.</p>
    </div>
  )
}

export default function ChatArea({
  messages, streamingContent, isStreaming, pendingHitl,
  workflowSteps, workflowCurrent, onHitlDecision, onSourceClick,
}: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingContent])

  const showWelcome = messages.length === 0 && !streamingContent && !isStreaming

  return (
    <div className="chat-messages">
      {showWelcome ? (
        <WelcomeScreen />
      ) : (
        <>
          {messages.map(msg => <Message key={msg.id} message={msg} onSourceClick={onSourceClick} />)}

          {workflowSteps.length > 0 && (
            <ProgressStrip steps={workflowSteps} current={workflowCurrent} />
          )}

          {pendingHitl && (
            <HitlCard ticket={pendingHitl} onDecision={onHitlDecision} />
          )}

          {isStreaming && !streamingContent && (
            <div className="message-row assistant">
              <div className="message-bubble thinking">
                <span className="thinking-dot" />
                <span className="thinking-dot" />
                <span className="thinking-dot" />
              </div>
            </div>
          )}

          {streamingContent && (
            <div className="message-row assistant">
              <div className="message-bubble streaming">{streamingContent}</div>
            </div>
          )}
        </>
      )}
      <div ref={bottomRef} />
    </div>
  )
}
