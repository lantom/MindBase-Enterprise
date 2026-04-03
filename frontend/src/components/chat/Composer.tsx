import { useState, useRef, type KeyboardEvent } from 'react'

interface ComposerProps {
  onSend: (message: string) => void
  onUpload: (file: File) => void
  disabled: boolean
}

const SLASH_COMMANDS: { cmd: string; desc: string }[] = [
  { cmd: '/help', desc: 'Nápověda' },
  { cmd: '/clear', desc: 'Nová konverzace' },
  { cmd: '/upload', desc: 'Nahrát soubor' },
]

export default function Composer({ onSend, onUpload, disabled }: ComposerProps) {
  const [value, setValue] = useState('')
  const [showHint, setShowHint] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleSend = () => {
    const msg = value.trim()
    if (!msg || disabled) return

    if (msg === '/upload') {
      fileInputRef.current?.click()
      setValue('')
      return
    }

    onSend(msg)
    setValue('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleInput = () => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 150)}px`
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onUpload(file)
    e.target.value = ''
  }

  return (
    <div className="composer">
      <div className="composer-box">
        <textarea
          ref={textareaRef}
          className="composer-input"
          placeholder="Napište zprávu... (/help pro příkazy)"
          value={value}
          onChange={e => { setValue(e.target.value); setShowHint(e.target.value.startsWith('/')) }}
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          rows={1}
          disabled={disabled}
        />
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          accept=".txt,.pdf,.json,.csv,.docx"
          onChange={handleFileChange}
        />
        <button className="composer-send" onClick={handleSend} disabled={disabled || !value.trim()}>
          ↑
        </button>
      </div>
      {showHint && (
        <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {SLASH_COMMANDS.filter(c => c.cmd.startsWith(value)).map(c => (
            <button
              key={c.cmd}
              onClick={() => { setValue(c.cmd); setShowHint(false); textareaRef.current?.focus() }}
              style={{ fontSize: 12, padding: '3px 10px', borderRadius: 6, border: '1px solid var(--sf-border)', background: 'var(--sf-surface)', cursor: 'pointer', color: 'var(--sf-text-2)', fontFamily: 'var(--sf-font)' }}
            >
              {c.cmd} <span style={{ color: 'var(--sf-text-3)' }}>{c.desc}</span>
            </button>
          ))}
        </div>
      )}
      <p className="composer-hint">Enter odeslat · Shift+Enter nový řádek · /help nápověda</p>
    </div>
  )
}
