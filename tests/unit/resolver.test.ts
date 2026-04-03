import { describe, it, expect } from 'vitest'
import { InputResolver } from '../../src/protocol/resolver.js'
import type { ProcessState } from '../../src/types.js'

function makeState(overrides: Partial<ProcessState> = {}): ProcessState {
  return {
    processId: 'proc-1',
    protocolId: 'test-protocol',
    inputs: {},
    nodes: {},
    computed: {},
    ...overrides,
  }
}

describe('InputResolver', () => {
  const resolver = new InputResolver()

  describe('resolveValue — JSONPath', () => {
    it('resolves a top-level input', () => {
      const state = makeState({ inputs: { userId: 'user-42' } })
      const result = resolver.resolveValue('$.inputs.userId', state)
      expect(result).toBe('user-42')
    })

    it('resolves a nested node output', () => {
      const state = makeState({
        nodes: {
          'task1': { output: { score: 9.5 } },
        },
      })
      const result = resolver.resolveValue('$.nodes.task1.output.score', state)
      expect(result).toBe(9.5)
    })

    it('returns undefined for missing path', () => {
      const state = makeState()
      const result = resolver.resolveValue('$.inputs.missing', state)
      expect(result).toBeUndefined()
    })
  })

  describe('resolveValue — template strings', () => {
    it('replaces {{}} with input values', () => {
      const state = makeState({ inputs: { name: 'Alice', role: 'admin' } })
      const result = resolver.resolveValue('Hello {{$.inputs.name}}, role={{$.inputs.role}}', state)
      expect(result).toBe('Hello Alice, role=admin')
    })

    it('leaves unfound placeholders empty', () => {
      const state = makeState()
      const result = resolver.resolveValue('User: {{$.inputs.missing}}', state)
      expect(result).toBe('User: ')
    })
  })

  describe('resolveValue — literal strings', () => {
    it('returns literal strings as-is', () => {
      const state = makeState()
      expect(resolver.resolveValue('constant-value', state)).toBe('constant-value')
    })
  })

  describe('resolve — mapping', () => {
    it('resolves a full input mapping', () => {
      const state = makeState({
        inputs: { document: 'doc.txt', priority: 'high' },
        nodes: { 'extract': { output: { summary: 'extracted summary' } } },
      })
      const mapping = {
        docPath: '$.inputs.document',
        priority: '$.inputs.priority',
        summary: '$.nodes.extract.output.summary',
        label: 'static-label',
      }
      const result = resolver.resolve(mapping, state)
      expect(result).toEqual({
        docPath: 'doc.txt',
        priority: 'high',
        summary: 'extracted summary',
        label: 'static-label',
      })
    })

    it('handles empty mapping', () => {
      const state = makeState()
      expect(resolver.resolve({}, state)).toEqual({})
    })
  })
})
