export interface ObserverActionRule {
  name: string
  metricType: string
  condition: string
  actionType: 'notify' | 'log_note' | 'auto_retry' | 'auto_fallback'
  channels?: string[]
  messageTemplate?: string
  cooldownMinutes: number
  lastTriggered?: Date
}

export interface BottleneckReport {
  taskPath: string
  avgDurationMs: number
  p95DurationMs: number
  failureRate: number
  suggestion: string
}

export interface AnomalyReport {
  type: 'cost_spike' | 'latency_spike' | 'error_rate_increase' | 'sla_breach_trend'
  description: string
  evidence: Record<string, unknown>
  severity: 'info' | 'warning' | 'critical'
}
