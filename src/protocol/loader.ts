import { readFile } from 'fs/promises'
import type { DatabaseQueries } from '../types.js'
import type { ProtocolTemplate, ProtocolNode } from './types.js'
import { expandFragmentRefs } from './fragments.js'
import { validateProtocolTemplate } from './validator.js'
import { logger } from '../logger.js'

export class ProtocolLoader {
  constructor(private db: DatabaseQueries) {}

  async loadFromDb(name: string, version?: string): Promise<ProtocolTemplate> {
    const raw = await this.db.protocols.get(name, version)
    if (!raw) throw new Error(`Protocol not found: ${name}${version ? `@${version}` : ''}`)
    return this.parse(raw)
  }

  async loadFromFile(filePath: string): Promise<ProtocolTemplate> {
    const content = await readFile(filePath, 'utf-8')
    return this.parse(JSON.parse(content))
  }

  async save(template: ProtocolTemplate): Promise<void> {
    const validation = validateProtocolTemplate(template)
    if (!validation.valid) {
      throw new Error(`Invalid protocol template: ${validation.errors.join(', ')}`)
    }
    this.validateDag(template.nodes)
    await this.db.protocols.save(template)
    logger.info({ name: template.name, version: template.version }, 'Protocol saved')
  }

  parse(raw: unknown): ProtocolTemplate {
    // DB rows use snake_case; ProtocolTemplate uses camelCase — normalize
    const r = raw as Record<string, unknown>
    const isDbRow = r.protocolId == null && r.id != null

    const template = isDbRow
      ? {
          ...r,
          protocolId: r.id,
          // Map snake_case DB columns → camelCase ProtocolTemplate fields
          inputs: r.input_schema ?? {},
          outputAssembly: r.output_assembly ?? undefined,
          migrationFrom: r.migration_from ?? undefined,
          triggerDescription: r.trigger_description ?? undefined,
        } as unknown as ProtocolTemplate
      : raw as ProtocolTemplate

    const validation = validateProtocolTemplate(template)
    if (!validation.valid) {
      throw new Error(`Invalid protocol: ${validation.errors.join(', ')}`)
    }
    return template
  }

  expandFragments(template: ProtocolTemplate): ProtocolTemplate {
    const expandedNodes = expandFragmentRefs(template)
    return { ...template, nodes: expandedNodes }
  }

  validateDag(nodes: ProtocolNode[]): void {
    const nodeIds = new Set(nodes.map(n => n.id))

    // Check all dependencies reference valid nodes
    for (const node of nodes) {
      for (const dep of node.dependsOn) {
        // Handle OR deps "a|b|c"
        const deps = dep.split('|').map(d => d.trim())
        for (const d of deps) {
          if (d && !nodeIds.has(d)) {
            throw new Error(`Node ${node.id} depends on unknown node: ${d}`)
          }
        }
      }
    }

    // Topological sort to detect cycles
    const visited = new Set<string>()
    const inStack = new Set<string>()

    const visit = (nodeId: string): void => {
      if (inStack.has(nodeId)) throw new Error(`Circular dependency detected involving: ${nodeId}`)
      if (visited.has(nodeId)) return
      inStack.add(nodeId)
      const node = nodes.find(n => n.id === nodeId)
      if (node) {
        for (const dep of node.dependsOn) {
          const deps = dep.split('|').map(d => d.trim()).filter(Boolean)
          for (const d of deps) visit(d)
        }
      }
      inStack.delete(nodeId)
      visited.add(nodeId)
    }

    for (const node of nodes) visit(node.id)
  }
}
