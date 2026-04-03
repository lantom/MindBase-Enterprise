import type { DatabaseQueries } from '../types.js'
import type { ProcessKpi, AgentKpi } from '../types.js'
import type { BottleneckReport, AnomalyReport } from './types.js'
import { getPool } from '../db/connection.js'
import { logger } from '../logger.js'

export class ProcessAnalyzer {
  constructor(private db: DatabaseQueries) {}

  async getProcessKpi(protocolName: string, period = '7d'): Promise<ProcessKpi> {
    const pool = getPool()
    const interval = period === '7d' ? '7 days' : period === '30d' ? '30 days' : '1 day'

    const { rows } = await pool.query(
      `SELECT
        COUNT(*) as total_runs,
        AVG(EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) as avg_duration_ms,
        COUNT(CASE WHEN status = 'completed' THEN 1 END)::float / COUNT(*) as success_rate,
        AVG(COALESCE((SELECT AVG(cost_usd) FROM task_executions te WHERE te.process_id = p.id), 0)) as avg_cost_usd
       FROM processes p
       JOIN protocol_templates pt ON pt.id = p.protocol_id
       WHERE pt.name = $1 AND p.started_at > NOW() - INTERVAL '${interval}'`,
      [protocolName]
    )
    const row = rows[0] ?? {}

    return {
      processId: protocolName,
      protocolName,
      avgDurationMs: parseFloat(row.avg_duration_ms) || 0,
      successRate: parseFloat(row.success_rate) || 0,
      avgCostUsd: parseFloat(row.avg_cost_usd) || 0,
      checkpointPassRate: 1.0,
      slaComplianceRate: 1.0,
      bottleneckTaskPath: await this.findBottleneck(protocolName),
      totalRuns: parseInt(row.total_runs) || 0,
      period,
    }
  }

  async getAgentKpi(agentId: string, period = '7d'): Promise<AgentKpi> {
    const pool = getPool()
    const interval = period === '7d' ? '7 days' : '30 days'

    const { rows } = await pool.query(
      `SELECT
        COUNT(*) as total_executions,
        AVG(duration_ms) as avg_duration_ms,
        AVG((token_usage->>'totalTokens')::float) as avg_tokens,
        AVG(COALESCE(cost_usd, 0)) as avg_cost_usd,
        COUNT(CASE WHEN status = 'success' THEN 1 END)::float / NULLIF(COUNT(*), 0) as success_rate,
        COUNT(CASE WHEN status = 'failure' THEN 1 END)::float / NULLIF(COUNT(*), 0) as fail_rate
       FROM task_executions
       WHERE timestamp > NOW() - INTERVAL '${interval}'
         AND context->>'agent' = $1`,
      [agentId]
    )
    const row = rows[0] ?? {}

    return {
      agentId,
      avgDurationMs: parseFloat(row.avg_duration_ms) || 0,
      avgTokens: parseFloat(row.avg_tokens) || 0,
      avgCostUsd: parseFloat(row.avg_cost_usd) || 0,
      successRate: parseFloat(row.success_rate) || 0,
      validationFailRate: parseFloat(row.fail_rate) || 0,
      totalExecutions: parseInt(row.total_executions) || 0,
      errorPatterns: [],
      period,
    }
  }

  async detectBottlenecks(protocolName: string): Promise<BottleneckReport[]> {
    const pool = getPool()
    const { rows } = await pool.query(
      `SELECT
        t.task_path,
        AVG(t.duration_ms) as avg_duration_ms,
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY t.duration_ms) as p95_duration_ms,
        COUNT(CASE WHEN t.status = 'failed' THEN 1 END)::float / COUNT(*) as failure_rate
       FROM tasks t
       JOIN processes p ON p.id = t.process_id
       JOIN protocol_templates pt ON pt.id = p.protocol_id
       WHERE pt.name = $1 AND t.duration_ms IS NOT NULL
       GROUP BY t.task_path
       ORDER BY avg_duration_ms DESC
       LIMIT 10`,
      [protocolName]
    )

    return rows.map(r => ({
      taskPath: r.task_path as string,
      avgDurationMs: parseFloat(r.avg_duration_ms) || 0,
      p95DurationMs: parseFloat(r.p95_duration_ms) || 0,
      failureRate: parseFloat(r.failure_rate) || 0,
      suggestion: `Consider optimizing task "${r.task_path}" — it takes ${Math.round(parseFloat(r.avg_duration_ms))}ms on average`,
    }))
  }

  async detectAnomalies(_period = '24h'): Promise<AnomalyReport[]> {
    const pool = getPool()
    const anomalies: AnomalyReport[] = []

    const { rows } = await pool.query(
      `SELECT
        AVG(CASE WHEN timestamp > NOW() - INTERVAL '24 hours' THEN cost_usd END) as recent_cost,
        AVG(CASE WHEN timestamp BETWEEN NOW() - INTERVAL '48 hours' AND NOW() - INTERVAL '24 hours' THEN cost_usd END) as prev_cost
       FROM task_executions`
    )

    const recent = parseFloat(rows[0]?.recent_cost) || 0
    const prev = parseFloat(rows[0]?.prev_cost) || 0
    if (prev > 0 && recent > prev * 2) {
      anomalies.push({
        type: 'cost_spike',
        description: `Cost doubled in last 24h: $${recent.toFixed(4)} vs $${prev.toFixed(4)}`,
        evidence: { recentCost: recent, prevCost: prev },
        severity: 'warning',
      })
    }

    return anomalies
  }

  async generateReport(_scope = 'all'): Promise<string> {
    const anomalies = await this.detectAnomalies()
    const lines = [`# Observer Report — ${new Date().toISOString()}`, '']
    if (anomalies.length === 0) {
      lines.push('No anomalies detected.')
    } else {
      lines.push(`${anomalies.length} anomaly(ies) detected:`)
      for (const a of anomalies) {
        lines.push(`- [${a.severity.toUpperCase()}] ${a.description}`)
      }
    }
    return lines.join('\n')
  }

  private async findBottleneck(protocolName: string): Promise<string | null> {
    const reports = await this.detectBottlenecks(protocolName)
    return reports[0]?.taskPath ?? null
  }
}
