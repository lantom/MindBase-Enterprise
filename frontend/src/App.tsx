import { useState } from 'react'
import type { ChatProfile } from './types.ts'
import { useChat } from './hooks/useChat.ts'
import Sidebar from './components/layout/Sidebar.tsx'
import Header from './components/layout/Header.tsx'
import RightPanel from './components/layout/RightPanel.tsx'
import ChatArea from './components/chat/ChatArea.tsx'
import Composer from './components/chat/Composer.tsx'

export default function App() {
  const [profile, setProfile] = useState<ChatProfile>('general')

  const chat = useChat(profile)

  const handleSend = async (msg: string) => {
    if (msg === '/help') {
      await chat.sendMessage('/help')
      return
    }
    if (msg === '/clear') {
      chat.clearChat()
      return
    }
    await chat.sendMessage(msg)
  }

  return (
    <div className="app-layout">
      <Sidebar
        conversationId={chat.conversationId}
        onNewChat={chat.clearChat}
      />

      <main className="chat-main">
        <Header profile={profile} onProfileChange={setProfile} />

        <ChatArea
          messages={chat.messages}
          streamingContent={chat.streamingContent}
          pendingHitl={chat.pendingHitl}
          workflowSteps={chat.workflowSteps}
          workflowCurrent={chat.workflowCurrent}
          onHitlDecision={chat.handleHitl}
        />

        <Composer
          onSend={handleSend}
          onUpload={chat.handleUpload}
          disabled={chat.isStreaming}
        />
      </main>

      <RightPanel
        sources={chat.sources}
        workflowSteps={chat.workflowSteps}
        tokenUsage={chat.tokenUsage}
      />
    </div>
  )
}
