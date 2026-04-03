import { JSONPath } from 'jsonpath-plus'
import type { ProcessState } from '../types.js'

export class InputResolver {
  resolve(mapping: Record<string, string>, processState: ProcessState): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    for (const [key, expression] of Object.entries(mapping)) {
      result[key] = this.resolveValue(expression, processState)
    }
    return result
  }

  resolveValue(expression: string, processState: ProcessState): unknown {
    // JSONPath: starts with $
    if (expression.startsWith('$')) {
      return this.resolveJsonPath(expression, processState)
    }
    // Template string: contains {{ }}
    if (expression.includes('{{')) {
      return this.resolveTemplate(expression, processState)
    }
    // Literal string
    return expression
  }

  private resolveJsonPath(path: string, processState: ProcessState): unknown {
    const data = {
      inputs: processState.inputs,
      nodes: processState.nodes,
      computed: processState.computed,
    }
    const results = JSONPath({ path, json: data, wrap: false })
    return results
  }

  private resolveTemplate(template: string, processState: ProcessState): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (_, expr) => {
      const value = this.resolveValue(expr.trim(), processState)
      return value != null ? String(value) : ''
    })
  }
}
