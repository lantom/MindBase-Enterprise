import type { ToolDefinition, ToolHandler, ToolRegistry, ToolCall, ToolResult } from '../types.js'
import { logger } from '../logger.js'

export class ToolRegistryImpl implements ToolRegistry {
  private tools = new Map<string, { definition: ToolDefinition; handler: ToolHandler }>()

  register(tool: ToolDefinition, handler: ToolHandler): void {
    this.tools.set(tool.function.name, { definition: tool, handler })
    logger.debug({ tool: tool.function.name }, 'Tool registered')
  }

  get(name: string) {
    return this.tools.get(name)
  }

  list(): ToolDefinition[] {
    return Array.from(this.tools.values()).map(t => t.definition)
  }

  async execute(toolCall: ToolCall): Promise<ToolResult> {
    const entry = this.tools.get(toolCall.function.name)
    if (!entry) {
      return { toolCallId: toolCall.id, output: `Tool not found: ${toolCall.function.name}`, isError: true }
    }
    try {
      let args: Record<string, unknown> = {}
      try { args = JSON.parse(toolCall.function.arguments || '{}') } catch {}
      const output = await entry.handler(args)
      return { toolCallId: toolCall.id, output }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { toolCallId: toolCall.id, output: `Tool error: ${msg}`, isError: true }
    }
  }
}

// Built-in tool definitions (handlers registered externally by the app)
export const BUILTIN_TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'search_knowledge',
      description: 'Search the organizational knowledge base for relevant information',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          topK: { type: 'number', description: 'Number of results to return (default: 5)' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_process_state',
      description: 'Get the current state of a running process',
      parameters: {
        type: 'object',
        properties: {
          processId: { type: 'string', description: 'Process ID' },
        },
        required: ['processId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_artifact',
      description: 'Save a file artifact (document, report, etc.)',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Artifact name/filename' },
          content: { type: 'string', description: 'File content' },
          mimeType: { type: 'string', description: 'MIME type (default: text/plain)' },
        },
        required: ['name', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delegate',
      description: 'Delegate a sub-task to another agent',
      parameters: {
        type: 'object',
        properties: {
          agentId: { type: 'string', description: 'Target agent ID from the registry' },
          task: { type: 'string', description: 'Task description for the agent' },
          context: { type: 'object', description: 'Additional context to pass' },
        },
        required: ['agentId', 'task'],
      },
    },
  },
]

export function createToolRegistry(): ToolRegistryImpl {
  return new ToolRegistryImpl()
}
