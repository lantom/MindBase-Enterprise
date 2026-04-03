import type { ProtocolNode, ProtocolTemplate, FragmentDefinition, FragmentRefNode } from './types.js'

export function expandFragmentRefs(template: ProtocolTemplate): ProtocolNode[] {
  const fragments = template.fragments ?? {}
  const expandedNodes: ProtocolNode[] = []

  for (const node of template.nodes) {
    if (node.type === 'fragment_ref') {
      const fragmentNodes = expandFragment(node, fragments)
      expandedNodes.push(...fragmentNodes)
    } else {
      expandedNodes.push(node)
    }
  }

  // Validate no duplicate IDs after expansion
  const ids = expandedNodes.map(n => n.id)
  const uniqueIds = new Set(ids)
  if (ids.length !== uniqueIds.size) {
    const dups = ids.filter((id, i) => ids.indexOf(id) !== i)
    throw new Error(`Duplicate node IDs after fragment expansion: ${dups.join(', ')}`)
  }

  return expandedNodes
}

function expandFragment(ref: FragmentRefNode, fragments: Record<string, FragmentDefinition>): ProtocolNode[] {
  const fragment = fragments[ref.fragment]
  if (!fragment) throw new Error(`Fragment not found: ${ref.fragment}`)

  return fragment.nodes.map(node => ({
    ...node,
    id: `${ref.prefix}_${node.id}`,
    dependsOn: node.dependsOn.map(dep =>
      // Rewrite internal deps to use prefix
      fragment.nodes.some(n => n.id === dep)
        ? `${ref.prefix}_${dep}`
        : dep // external dep stays as-is
    ),
  }))
}
