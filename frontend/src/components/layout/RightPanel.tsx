import { useState, useEffect } from 'react'
import type { CSSProperties } from 'react'
import type { Source, WorkflowStep, TokenUsage } from '../../types'
import type { DocumentDetail } from '../../api/client'
import { getDocument } from '../../api/client'
import SourcesTab from '../panels/SourcesTab'
import TraceTab from '../panels/TraceTab'
import CostTab from '../panels/CostTab'

type TabId = 'sources' | 'trace' | 'cost'

interface RightPanelProps {
  sources: Source[]
  workflowSteps: WorkflowStep[]
  tokenUsage: TokenUsage
  selectedSource?: Source | null
  isOpen: boolean
  onClose?: () => void
  onOpen?: () => void
  style?: CSSProperties
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'sources', label: 'Zdroje' },
  { id: 'trace',   label: 'Trace' },
  { id: 'cost',    label: 'Náklady' },
]

function scoreColor(score: number): string {
  if (score >= 0.8) return '#22c55e'
  if (score >= 0.5) return '#eab308'
  return '#ef4444'
}

const API_BASE = import.meta.env['VITE_API_URL'] as string ?? ''

function DocumentViewer({ source }: { source: Source }) {
  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!source.id) return
    setLoading(true)
    setError(null)
    setDoc(null)
    getDocument(source.id)
      .then(setDoc)
      .catch(err => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false))
  }, [source.id])

  if (loading) return <p className="panel-empty">Načítání...</p>
  if (error) return <p className="panel-empty" style={{ color: 'var(--sf-danger)' }}>Chyba: {error}</p>

  const detail = doc ?? source
  const color = scoreColor(source.score)
  const pct = Math.round(source.score * 100)
  const hasFile = doc?.metadata?.['filePath'] !== undefined
  const fileUrl = `${API_BASE}/api/v1/documents/${source.id}/file`

  return (
    <div className="doc-viewer">
      <div className="doc-viewer-header">
        <h4 className="doc-viewer-title">{detail.title}</h4>
        <div className="doc-viewer-meta">
          <span className="citation-score" style={{ background: `${color}20`, color }}>{pct}%</span>
          {doc && <span className="doc-viewer-info">Chunk {doc.chunkIndex} &middot; {doc.sourceType}</span>}
        </div>
      </div>
      {hasFile ? (
        <iframe
          className="doc-viewer-pdf"
          src={fileUrl}
          title={detail.title}
        />
      ) : (
        <div className="doc-viewer-content">
          {doc ? doc.content : (source.content ?? source.snippet ?? '')}
        </div>
      )}
    </div>
  )
}

export default function RightPanel({ sources, workflowSteps, tokenUsage, selectedSource, isOpen, onClose, onOpen, style }: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('sources')

  // When a source is selected, switch to sources tab
  useEffect(() => {
    if (selectedSource) setActiveTab('sources')
  }, [selectedSource])

  const mergedStyle: CSSProperties = {
    ...style,
    overflow: isOpen ? undefined : 'hidden',
    minWidth: 0,
  }

  if (!isOpen) {
    return (
      <aside className="right-panel" style={{ overflow: 'visible', minWidth: 0, width: 28, flexShrink: 0, display: 'flex', alignItems: 'flex-start', paddingTop: 8 }}>
        {onOpen && (
          <button className="panel-open-btn" onClick={onOpen} title="Otevřít panel">
            ◀
          </button>
        )}
      </aside>
    )
  }

  return (
    <aside className="right-panel" style={mergedStyle}>
      <div className="tab-bar">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`tab${activeTab === t.id ? ' active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
            {t.id === 'sources' && sources.length > 0 && ` (${sources.length})`}
          </button>
        ))}
        {onClose && (
          <button className="tab panel-close-btn" onClick={onClose} title="Zavřit panel">
            &#x2715;
          </button>
        )}
      </div>
      <div className="panel-content">
        {activeTab === 'sources' && (
          selectedSource
            ? <DocumentViewer source={selectedSource} />
            : <SourcesTab sources={sources} />
        )}
        {activeTab === 'trace'   && <TraceTab steps={workflowSteps} />}
        {activeTab === 'cost'    && <CostTab usage={tokenUsage} />}
      </div>
    </aside>
  )
}
