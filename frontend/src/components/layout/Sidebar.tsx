interface SidebarProps {
  conversationId: string
  onNewChat: () => void
}

const NAV_ITEMS = [
  { icon: '📊', label: 'Observer', href: '#observer' },
  { icon: '⚙️', label: 'Protokoly', href: '#protocols' },
  { icon: '📋', label: 'Procesy', href: '#processes' },
]

export default function Sidebar({ onNewChat }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo">MB</div>
        <div>
          <div className="sidebar-title">MindBase Enterprise</div>
          <div className="sidebar-subtitle">v5 · On-prem</div>
        </div>
      </div>

      <div className="sidebar-body">
        <div className="sidebar-section-label">Konverzace</div>
        <button className="sidebar-item" onClick={onNewChat}>
          <span className="sidebar-item-icon">+</span>
          <span className="sidebar-item-text">Nová konverzace</span>
        </button>

        <div className="sidebar-section-label" style={{ marginTop: 8 }}>Navigace</div>
        {NAV_ITEMS.map(item => (
          <a key={item.href} href={item.href} className="sidebar-item">
            <span className="sidebar-item-icon">{item.icon}</span>
            <span className="sidebar-item-text">{item.label}</span>
          </a>
        ))}
      </div>

      <div className="sidebar-footer">
        MindBase s.r.o. · Claude Max
      </div>
    </aside>
  )
}
