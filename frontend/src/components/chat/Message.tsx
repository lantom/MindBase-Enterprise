import type { ChatMessage } from '../../types.ts'

interface MessageProps {
  message: ChatMessage
  streaming?: boolean
}

export default function Message({ message, streaming }: MessageProps) {
  const isUser = message.role === 'user'
  const time = new Date(message.timestamp).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className={`message-bubble${streaming ? ' streaming' : ''}`}>
        {message.content}
      </div>
      {!streaming && (
        <div className="message-meta">{time}</div>
      )}
    </div>
  )
}
