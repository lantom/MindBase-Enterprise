import { Ajv } from 'ajv'
import addFormatsModule from 'ajv-formats'
import type { ErrorObject } from 'ajv'

// ajv-formats: Plugin type is callable, but TS may not see it as such under NodeNext.
// Cast through unknown to apply it safely.
const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv

const ajv = new Ajv({ allErrors: true, coerceTypes: false })
addFormats(ajv)

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export function validateSchema(data: unknown, schema: Record<string, unknown>): ValidationResult {
  const validate = ajv.compile(schema)
  const valid = validate(data)
  if (valid) return { valid: true, errors: [] }

  const errors = (validate.errors ?? []).map((e: ErrorObject) => {
    const path = e.instancePath || '(root)'
    return `${path}: ${e.message}`
  })
  return { valid: false, errors }
}

export function validateProtocolTemplate(template: unknown): ValidationResult {
  // Basic structural validation
  const t = template as Record<string, unknown>
  const errors: string[] = []

  if (!t.protocolId) errors.push('Missing protocolId')
  if (!t.version) errors.push('Missing version')
  if (!t.name) errors.push('Missing name')
  if (!Array.isArray(t.nodes)) errors.push('nodes must be an array')
  if (!t.config) errors.push('Missing config')

  return { valid: errors.length === 0, errors }
}
