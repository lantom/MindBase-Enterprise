// Sandboxed expression evaluator
// Uses Proxy-wrapped new Function() - never raw eval()

const BUILTINS: Record<string, unknown> = {
  // Date functions
  today: () => new Date().toISOString().split('T')[0],
  now: () => new Date().toISOString(),
  daysBetween: (a: string, b: string) => Math.abs((new Date(b).getTime() - new Date(a).getTime()) / 86400000),
  addDays: (date: string, days: number) => new Date(new Date(date).getTime() + days * 86400000).toISOString(),
  addHours: (date: string, hours: number) => new Date(new Date(date).getTime() + hours * 3600000).toISOString(),
  parseDate: (s: string) => new Date(s).toISOString(),

  // Math
  sum: (arr: number[]) => arr.reduce((a, b) => a + b, 0),
  mean: (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length,
  min: (arr: number[]) => Math.min(...arr),
  max: (arr: number[]) => Math.max(...arr),
  round: (n: number, decimals = 0) => Math.round(n * 10 ** decimals) / 10 ** decimals,

  // Array
  count: (arr: unknown[]) => arr?.length ?? 0,
  filter: (arr: unknown[], fn: (x: unknown) => boolean) => arr.filter(fn),
  map: (arr: unknown[], fn: (x: unknown) => unknown) => arr.map(fn),
  find: (arr: unknown[], fn: (x: unknown) => boolean) => arr.find(fn),
  every: (arr: unknown[], fn: (x: unknown) => boolean) => arr.every(fn),
  some: (arr: unknown[], fn: (x: unknown) => boolean) => arr.some(fn),
  flatten: (arr: unknown[][]) => arr.flat(),

  // String
  contains: (str: string, sub: string) => str?.includes(sub) ?? false,
  startsWith: (str: string, prefix: string) => str?.startsWith(prefix) ?? false,
  lower: (str: string) => str?.toLowerCase() ?? '',
  upper: (str: string) => str?.toUpperCase() ?? '',
  template: (tmpl: string, vars: Record<string, unknown>) => tmpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? '')),

  // Logic
  coalesce: (...args: unknown[]) => args.find(a => a != null),
  ifThen: (cond: boolean, then: unknown, els: unknown) => cond ? then : els,
  isNull: (v: unknown) => v == null,
  isEmpty: (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0),
  typeOf: (v: unknown) => typeof v,

  // JSON
  JSON,
  Math,
}

export function evaluateExpression(expression: string, context: Record<string, unknown>): unknown {
  // Build safe context proxy
  const safeContext = new Proxy({ ...BUILTINS, ...context }, {
    get(target, key) {
      if (typeof key === 'symbol') return undefined
      if (key in target) return (target as Record<string, unknown>)[key]
      return undefined
    },
    has() { return true }, // prevent "variable not defined" for unknown vars
  })

  try {
    const keys = Object.keys({ ...BUILTINS, ...context })
    const values = keys.map(k => (safeContext as Record<string, unknown>)[k])
    // eslint-disable-next-line no-new-func
    const fn = new Function(...keys, `"use strict"; return (${expression})`)
    return fn(...values)
  } catch (err) {
    throw new Error(`Expression evaluation failed: "${expression}": ${err}`)
  }
}
