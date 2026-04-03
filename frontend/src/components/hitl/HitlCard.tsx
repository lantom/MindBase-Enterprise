import type { HitlTicket } from '../../types.ts'

interface HitlCardProps {
  ticket: HitlTicket
  onDecision: (ticketId: string, decision: 'approve' | 'reject' | 'modify') => void
}

export default function HitlCard({ ticket, onDecision }: HitlCardProps) {
  return (
    <div className="hitl-card">
      <div className="hitl-card-title">
        ⚠ Vyžaduje schválení
        <span className="hitl-badge">HITL</span>
      </div>
      <p className="hitl-summary">{ticket.summary}</p>
      {Object.keys(ticket.data).length > 0 && (
        <pre className="hitl-data">{JSON.stringify(ticket.data, null, 2)}</pre>
      )}
      <div className="hitl-actions">
        <button className="btn btn-approve" onClick={() => onDecision(ticket.id, 'approve')}>
          Schválit
        </button>
        <button className="btn btn-reject" onClick={() => onDecision(ticket.id, 'reject')}>
          Zamítnout
        </button>
        <button className="btn btn-modify" onClick={() => onDecision(ticket.id, 'modify')}>
          Upravit
        </button>
      </div>
    </div>
  )
}
