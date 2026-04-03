import type { Source } from '../../types'

interface SourcesTabProps {
  sources: Source[]
}

function scoreColor(score: number): string {
  if (score >= 0.8) return '#22c55e'
  if (score >= 0.5) return '#eab308'
  return '#ef4444'
}

export default function SourcesTab({ sources }: SourcesTabProps) {
  if (sources.length === 0) {
    return <p className="panel-empty">Žádné zdroje v této odpovědi</p>
  }

  return (
    <>
      {sources.map((s, i) => {
        const color = scoreColor(s.score)
        const pct = Math.round(s.score * 100)
        return (
          <div key={i} className="source-card" style={{ borderLeft: `4px solid ${color}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <h5>[Zdroj {i + 1}] {s.title}</h5>
              <span className="citation-score" style={{ background: `${color}20`, color }}>
                {pct}%
              </span>
            </div>
            <p>{s.snippet}</p>
            {s.url && <a className="citation-link" href={s.url} target="_blank" rel="noopener noreferrer">Zobrazit zdroj →</a>}
          </div>
        )
      })}
    </>
  )
}
