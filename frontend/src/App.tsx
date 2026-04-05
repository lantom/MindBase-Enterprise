import { useState, useEffect, useCallback } from 'react'
import type { ChatProfile, Source } from './types.ts'
import { useChat } from './hooks/useChat.ts'
import TopBar from './components/layout/TopBar.tsx'
import Sidebar from './components/layout/Sidebar.tsx'
import RightPanel from './components/layout/RightPanel.tsx'
import ChatArea from './components/chat/ChatArea.tsx'
import Composer from './components/chat/Composer.tsx'

const MIN_SIDEBAR = 160
const MAX_SIDEBAR = 420
const MIN_RIGHT   = 200
const MAX_RIGHT   = 520

function startDrag(
  e: React.MouseEvent,
  startWidth: number,
  min: number,
  max: number,
  direction: 'ltr' | 'rtl',
  setter: (w: number) => void
) {
  e.preventDefault()
  const startX = e.clientX

  const onMove = (ev: MouseEvent) => {
    const delta = direction === 'ltr'
      ? ev.clientX - startX
      : startX - ev.clientX
    setter(Math.max(min, Math.min(max, startWidth + delta)))
  }
  const onUp = () => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

export default function App() {
  const [profile] = useState<ChatProfile>('general')
  const [sidebarWidth, setSidebarWidth] = useState(280)
  const [rightWidth, setRightWidth]     = useState(320)
  const [rightOpen, setRightOpen]       = useState(true)
  const [theme, setTheme]               = useState<'light' | 'dark'>('light')
  const [selectedSource, setSelectedSource] = useState<Source | null>(null)

  const chat = useChat(profile)

  const handleSourceClick = useCallback((source: Source) => {
    setSelectedSource(source)
    setRightOpen(true)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const HELP_TEXT = `**Dostupné příkazy:**

/help — zobrazí tuto nápovědu
/clear — vymaže konverzaci

**Profily:**
💬 Obecný asistent — dotazy, analýza, generování textu
📄 Analýza dokumentu — RAG vyhledávání, citace, porovnání
⚙️ Automatizace procesu — protokoly a HITL workflow

**Klávesové zkratky:**
Enter — odeslat zprávu
Shift+Enter — nový řádek`

  const handleSend = async (msg: string, file?: File) => {
    if (msg === '/help') {
      chat.addLocalMessage(HELP_TEXT)
      return
    }
    if (msg === '/clear') { chat.clearChat(); return }

    if (file) {
      // For text-based files include content inline; for others upload to RAG first
      const textTypes = ['text/', 'application/json', 'text/csv', 'text/markdown']
      if (textTypes.some(t => file.type.startsWith(t)) || file.name.match(/\.(txt|md|json|csv)$/i)) {
        const content = await file.text()
        const combined = `[Příloha: ${file.name}]\n${content.slice(0, 8000)}\n\n${msg}`
        await chat.sendMessage(combined)
      } else {
        await chat.handleUpload(file)
        await chat.sendMessage(msg)
      }
      return
    }

    await chat.sendMessage(msg)
  }

  return (
    <div className="app-root">
      <TopBar
        theme={theme}
        onThemeToggle={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
      />

      <div className="app-layout">
        <Sidebar
          conversationId={chat.conversationId}
          onNewChat={chat.clearChat}
          onLoadConversation={chat.loadConversation}
          onDeleteConversation={() => chat.clearChat()}
          style={{ width: sidebarWidth }}
        />

        <div
          className="resize-handle"
          onMouseDown={e => startDrag(e, sidebarWidth, MIN_SIDEBAR, MAX_SIDEBAR, 'ltr', setSidebarWidth)}
        />

        <main className="chat-main">
          <ChatArea
            messages={chat.messages}
            streamingContent={chat.streamingContent}
            isStreaming={chat.isStreaming}
            pendingHitl={chat.pendingHitl}
            workflowSteps={chat.workflowSteps}
            workflowCurrent={chat.workflowCurrent}
            onHitlDecision={chat.handleHitl}
            onSourceClick={handleSourceClick}
          />

          <Composer
            onSend={handleSend}
            onUpload={chat.handleUpload}
            disabled={chat.isStreaming}
          />
        </main>

        {rightOpen && (
          <div
            className="resize-handle"
            onMouseDown={e => startDrag(e, rightWidth, MIN_RIGHT, MAX_RIGHT, 'rtl', setRightWidth)}
          />
        )}
        <RightPanel
          sources={chat.sources}
          workflowSteps={chat.workflowSteps}
          tokenUsage={chat.tokenUsage}
          selectedSource={selectedSource}
          isOpen={rightOpen}
          onClose={() => { setRightOpen(false); setSelectedSource(null) }}
          onOpen={() => setRightOpen(true)}
          style={{ width: rightOpen ? rightWidth : 0 }}
        />
      </div>
    </div>
  )
}
