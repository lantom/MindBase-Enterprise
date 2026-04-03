import type { WorkflowStep } from '../../types'

interface TraceTabProps {
  steps: WorkflowStep[]
}

export default function TraceTab({ steps }: TraceTabProps) {
  if (steps.length === 0) {
    return <p className="panel-empty">Žádné kroky k zobrazení</p>
  }

  return (
    <div>
      {steps.map((step, i) => (
        <div key={i} className="trace-node">
          <div className={`trace-dot ${step.status}`} />
          <div className="trace-content">
            <h5>{step.name}</h5>
            {step.detail && <p>{step.detail}</p>}
          </div>
        </div>
      ))}
    </div>
  )
}
