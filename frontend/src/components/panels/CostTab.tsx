import type { TokenUsage } from '../../types'

interface CostTabProps {
  usage: TokenUsage
}

export default function CostTab({ usage }: CostTabProps) {
  const total = usage.inputTokens + usage.outputTokens
  return (
    <div>
      <div className="cost-row">
        <span className="cost-label">Input tokens</span>
        <span className="cost-value">{usage.inputTokens.toLocaleString('cs')}</span>
      </div>
      <div className="cost-row">
        <span className="cost-label">Output tokens</span>
        <span className="cost-value">{usage.outputTokens.toLocaleString('cs')}</span>
      </div>
      <div className="cost-row">
        <span className="cost-label">Celkem</span>
        <span className="cost-value">{total.toLocaleString('cs')}</span>
      </div>
      <p style={{ fontSize: 11, color: 'var(--sf-text-3)', marginTop: 12, textAlign: 'center' }}>
        Claude Max licence — bez poplatků za tokeny
      </p>
    </div>
  )
}
