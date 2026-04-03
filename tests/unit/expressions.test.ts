import { describe, it, expect } from 'vitest'
import { evaluateExpression } from '../../src/protocol/expressions.js'

describe('evaluateExpression', () => {
  it('evaluates simple arithmetic', () => {
    expect(evaluateExpression('2 + 2', {})).toBe(4)
  })

  it('evaluates context variables', () => {
    expect(evaluateExpression('score >= 7', { score: 8 })).toBe(true)
    expect(evaluateExpression('score >= 7', { score: 5 })).toBe(false)
  })

  it('uses builtin today()', () => {
    const result = evaluateExpression('today()', {})
    expect(typeof result).toBe('string')
    expect(result as string).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('uses builtin now()', () => {
    const result = evaluateExpression('now()', {})
    expect(typeof result).toBe('string')
    expect(new Date(result as string).getFullYear()).toBeGreaterThan(2020)
  })

  it('uses sum()', () => {
    expect(evaluateExpression('sum(nums)', { nums: [1, 2, 3] })).toBe(6)
  })

  it('uses count()', () => {
    expect(evaluateExpression('count(items)', { items: ['a', 'b'] })).toBe(2)
  })

  it('uses contains()', () => {
    expect(evaluateExpression('contains(text, "hello")', { text: 'say hello world' })).toBe(true)
    expect(evaluateExpression('contains(text, "xyz")', { text: 'say hello world' })).toBe(false)
  })

  it('uses coalesce()', () => {
    expect(evaluateExpression('coalesce(a, b, 42)', { a: null, b: undefined })).toBe(42)
    expect(evaluateExpression('coalesce(a, b)', { a: 'first', b: 'second' })).toBe('first')
  })

  it('uses template()', () => {
    const result = evaluateExpression('template("Hello {{name}}!", {name: "World"})', {})
    expect(result).toBe('Hello World!')
  })

  it('uses Math and JSON builtins', () => {
    expect(evaluateExpression('Math.abs(-5)', {})).toBe(5)
    expect(evaluateExpression('JSON.parse(\'{"x":1}\').x', {})).toBe(1)
  })

  it('uses daysBetween()', () => {
    const result = evaluateExpression('daysBetween("2024-01-01", "2024-01-11")', {})
    expect(result).toBe(10)
  })

  it('uses addDays()', () => {
    const result = evaluateExpression('addDays("2024-01-01", 7)', {}) as string
    expect(result).toContain('2024-01-08')
  })

  it('uses ifThen()', () => {
    expect(evaluateExpression('ifThen(x > 0, "pos", "neg")', { x: 5 })).toBe('pos')
    expect(evaluateExpression('ifThen(x > 0, "pos", "neg")', { x: -1 })).toBe('neg')
  })

  it('uses every() and some()', () => {
    expect(evaluateExpression('every(items, x => x > 0)', { items: [1, 2, 3] })).toBe(true)
    expect(evaluateExpression('every(items, x => x > 0)', { items: [1, -1, 3] })).toBe(false)
    expect(evaluateExpression('some(items, x => x < 0)', { items: [1, -1, 3] })).toBe(true)
  })

  it('throws on undefined variables (sandboxed, not global scope)', () => {
    // Unknown variables not in context cause ReferenceError — this is correct sandbox behavior
    expect(() => evaluateExpression('unknownVar123 == null', {})).toThrow('Expression evaluation failed')
  })

  it('throws on syntax error', () => {
    expect(() => evaluateExpression('((( invalid', {})).toThrow('Expression evaluation failed')
  })

  it('uses round()', () => {
    expect(evaluateExpression('round(3.14159, 2)', {})).toBe(3.14)
  })
})
