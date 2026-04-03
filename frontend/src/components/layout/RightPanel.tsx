import { useState } from 'react'
import type { Source, WorkflowStep, TokenUsage } from '../../types'
import SourcesTab from '../panels/SourcesTab'
import TraceTab from '../panels/TraceTab'
import CostTab from '../panels/CostTab'

type TabId = 'sources' | 'trace' | 'cost'

interface RightPanelProps {
  sources: Source[]
  workflowSteps: WorkflowStep[]
  tokenUsage: TokenUsage
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'sources', label: 'Zdroje' },
  { id: 'trace',   label: 'Trace' },
  { id: 'cost',    label: 'Náklady' },
]

export default function RightPanel({ sources, workflowSteps, tokenUsage }: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('sources')

  return (
    <aside className="right-panel">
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
      </div>
      <div className="panel-content">
        {activeTab === 'sources' && <SourcesTab sources={sources} />}
        {activeTab === 'trace'   && <TraceTab steps={workflowSteps} />}
        {activeTab === 'cost'    && <CostTab usage={tokenUsage} />}
      </div>
    </aside>
  )
}
