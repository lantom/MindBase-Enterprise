import { describe, it, expect } from 'vitest'
import { validateSchema, validateProtocolTemplate } from '../../src/protocol/validator.js'

describe('validateSchema', () => {
  it('passes valid data against schema', () => {
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        age: { type: 'integer', minimum: 0 },
      },
      required: ['name'],
    }
    const result = validateSchema({ name: 'Alice', age: 30 }, schema)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('fails with missing required field', () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    }
    const result = validateSchema({ age: 30 }, schema)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('fails with wrong type', () => {
    const schema = {
      type: 'object',
      properties: { score: { type: 'number' } },
      required: ['score'],
    }
    const result = validateSchema({ score: 'not-a-number' }, schema)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('score'))).toBe(true)
  })

  it('fails with minimum constraint violation', () => {
    const schema = { type: 'number', minimum: 0 }
    const result = validateSchema(-1, schema)
    expect(result.valid).toBe(false)
  })

  it('validates nested objects', () => {
    const schema = {
      type: 'object',
      properties: {
        user: {
          type: 'object',
          properties: { email: { type: 'string', format: 'email' } },
          required: ['email'],
        },
      },
      required: ['user'],
    }
    const valid = validateSchema({ user: { email: 'test@example.com' } }, schema)
    expect(valid.valid).toBe(true)

    const invalid = validateSchema({ user: { email: 'not-an-email' } }, schema)
    expect(invalid.valid).toBe(false)
  })
})

describe('validateProtocolTemplate', () => {
  it('passes a valid template', () => {
    const template = {
      protocolId: 'test',
      version: '1.0.0',
      name: 'Test Protocol',
      nodes: [{ id: 'task1', type: 'task' }],
      config: {},
    }
    const result = validateProtocolTemplate(template)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('fails without protocolId', () => {
    const template = { version: '1.0.0', name: 'Test', nodes: [], config: {} }
    const result = validateProtocolTemplate(template)
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('Missing protocolId')
  })

  it('fails without nodes array', () => {
    const template = { protocolId: 'x', version: '1.0.0', name: 'Test', nodes: 'bad', config: {} }
    const result = validateProtocolTemplate(template)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('nodes'))).toBe(true)
  })

  it('fails without version', () => {
    const template = { protocolId: 'x', name: 'Test', nodes: [], config: {} }
    const result = validateProtocolTemplate(template)
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('Missing version')
  })

  it('fails without config', () => {
    const template = { protocolId: 'x', version: '1.0.0', name: 'Test', nodes: [] }
    const result = validateProtocolTemplate(template)
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('Missing config')
  })
})
