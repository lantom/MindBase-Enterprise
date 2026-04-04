import ReactMarkdown from 'react-markdown'
import type { ChatMessage, Source } from '../../types.ts'

interface MessageProps {
  message: ChatMessage
  streaming?: boolean
  onSourceClick?: (source: Source) => void
}

export default function Message({ message, streaming, onSourceClick }: MessageProps) {
  const isUser = message.role === 'user'
  const time = new Date(message.timestamp).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' })
  const sources = message.sources ?? []

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className={`message-bubble${streaming ? ' streaming' : ''}`}>
        {isUser ? (
          message.content
        ) : (
          <ReactMarkdown>{message.content}</ReactMarkdown>
        )}
        {!streaming && !isUser && sources.length > 0 && (() => {
          const maxScore = Math.max(...sources.map(s => s.score), 0.0001)
          return (
            <div className="source-chips">
              {sources.map((s, i) => (
                <button
                  key={s.id ?? i}
                  className="source-chip"
                  onClick={() => onSourceClick?.(s)}
                  title={s.title}
                >
                  <span className="source-chip-icon">&#128196;</span>
                  <span className="source-chip-title">{s.title}</span>
                  <span className="source-chip-score">{Math.round((s.score / maxScore) * 100)}%</span>
                </button>
              ))}
            </div>
          )
        })()}
      </div>
      {!streaming && (
        <div className="message-meta">{time}</div>
      )}
    </div>
  )
}
