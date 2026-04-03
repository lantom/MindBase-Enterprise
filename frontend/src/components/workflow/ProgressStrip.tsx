import type { WorkflowStep } from '../../types.ts'

interface ProgressStripProps {
  steps: WorkflowStep[]
  current: number
}

export default function ProgressStrip({ steps, current }: ProgressStripProps) {
  if (steps.length === 0) return null

  return (
    <div className="progress-strip">
      {steps.map((step, i) => {
        const status = step.status
        const isLast = i === steps.length - 1
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start' }}>
            <div className="ps-step">
              <div className={`ps-dot ${status}`}>
                {status === 'done' ? '✓' : status === 'error' ? '✗' : i + 1}
              </div>
              <span className={`ps-label${i === current ? ' active' : ''}`}>{step.name}</span>
            </div>
            {!isLast && (
              <div className={`ps-connector${status === 'done' ? ' done' : ''}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}
