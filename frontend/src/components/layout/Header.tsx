import { useState } from 'react'
import type { ChatProfile } from '../../types.ts'

interface HeaderProps {
  profile: ChatProfile
  onProfileChange: (p: ChatProfile) => void
  rightPanelOpen?: boolean
  onOpenRightPanel?: () => void
}

const PROFILES: { id: ChatProfile; label: string; desc: string; icon: string }[] = [
  { id: 'general',   label: 'Obecný asistent',    desc: 'Dotazy, analýza, generování textu', icon: '💬' },
  { id: 'documents', label: 'Analýza dokumentu',  desc: 'RAG vyhledávání, citace',           icon: '📄' },
  { id: 'processes', label: 'Automatizace procesu', desc: 'Protokoly a HITL workflow',       icon: '⚙️' },
]

export default function Header({ profile, onProfileChange, rightPanelOpen, onOpenRightPanel }: HeaderProps) {
  const [open, setOpen] = useState(false)
  const current = PROFILES.find(p => p.id === profile) ?? PROFILES[0]!

  return (
    <header className="chat-header" style={{ position: 'relative' }}>
      <span className="chat-header-title">MindBase Enterprise</span>

      {!rightPanelOpen && onOpenRightPanel && (
        <button className="panel-open-btn" onClick={onOpenRightPanel} title="Otevřít panel">
          ◀
        </button>
      )}

      <button className="profile-badge" onClick={() => setOpen(o => !o)}>
        {current.icon} {current.label} ▾
      </button>

      {open && (
        <div className="profile-menu">
          {PROFILES.map(p => (
            <button
              key={p.id}
              className={`profile-option${profile === p.id ? ' selected' : ''}`}
              onClick={() => { onProfileChange(p.id); setOpen(false) }}
            >
              <span className="profile-option-name">{p.icon} {p.label}</span>
              <span className="profile-option-desc">{p.desc}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  )
}
