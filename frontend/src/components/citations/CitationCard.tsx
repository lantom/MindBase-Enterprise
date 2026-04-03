import type { Source } from '../../types.ts'

interface CitationCardProps {
  source: Source
  index: number
}

function scoreColor(score: number): string {
  if (score >= 0.8) return '#22c55e'
  if (score >= 0.5) return '#eab308'
  return '#ef4444'
}

export default function CitationCard({ source, index }: CitationCardProps) {
  const color = scoreColor(source.score)
  const pct = Math.round(source.score * 100)

  return (
    <div className="citation-card" style={{ borderLeftColor: color }}>
      <div className="citation-card-header">
        <span className="citation-card-title">[Zdroj {index}] {source.title}</span>
        <span className="citation-score" style={{ background: `${color}20`, color }}>
          {pct}%
        </span>
      </div>
      <p className="citation-snippet">{source.snippet}</p>
      {source.url && source.url !== '#' && (
        <a className="citation-link" href={source.url} target="_blank" rel="noopener noreferrer">
          Zobrazit zdroj →
        </a>
      )}
    </div>
  )
}
