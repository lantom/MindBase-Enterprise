import { describe, it, expect } from 'vitest'
import { evaluateExpression } from '../../src/protocol/expressions.js'

// SLA deadline expressions are evaluated using evaluateExpression.
// These tests verify that SLA deadline computation expressions work correctly.

describe('SLA deadline expressions', () => {
  it('computes deadline as addHours from process.startedAt', () => {
    const startedAt = '2024-01-15T10:00:00.000Z'
    const context = {
      process: { startedAt },
      now: new Date().toISOString(),
    }
    const result = evaluateExpression('addHours(process.startedAt, 24)', context) as string
    const deadline = new Date(result)
    const start = new Date(startedAt)
    const diffHours = (deadline.getTime() - start.getTime()) / 3600000
    expect(Math.round(diffHours)).toBe(24)
  })

  it('computes deadline as addDays from process.startedAt', () => {
    const startedAt = '2024-01-15T10:00:00.000Z'
    const context = {
      process: { startedAt },
      now: new Date().toISOString(),
    }
    const result = evaluateExpression('addDays(process.startedAt, 7)', context) as string
    const deadline = new Date(result)
    const start = new Date(startedAt)
    const diffDays = (deadline.getTime() - start.getTime()) / 86400000
    expect(Math.round(diffDays)).toBe(7)
  })

  it('computes elapsed percentage correctly', () => {
    // Test the warning threshold math: elapsed / total > 0.8
    const startedAt = new Date(Date.now() - 9 * 3600000).toISOString() // 9 hours ago
    const deadline = new Date(Date.now() + 1 * 3600000).toISOString() // 1 hour from now
    // Total = 10h, elapsed = 9h, pct = 90%

    const context = { startedAt, deadline, now: new Date().toISOString() }
    const pct = evaluateExpression(
      'daysBetween(startedAt, now) / daysBetween(startedAt, deadline)',
      context
    ) as number
    expect(pct).toBeGreaterThan(0.8) // should trigger warning
  })

  it('deadline in the future is valid', () => {
    const result = evaluateExpression('addHours(now(), 48)', {}) as string
    const deadline = new Date(result)
    expect(deadline.getTime()).toBeGreaterThan(Date.now())
  })

  it('addHours with 0 returns same time', () => {
    const base = '2024-06-01T12:00:00.000Z'
    const result = evaluateExpression('addHours(base, 0)', { base }) as string
    expect(new Date(result).getTime()).toBe(new Date(base).getTime())
  })

  it('parses ISO date strings', () => {
    const result = evaluateExpression('parseDate("2024-01-01")', {}) as string
    expect(result).toContain('2024-01-01')
  })
})
