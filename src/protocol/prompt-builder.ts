import type { ProcessState } from '../types.js'

export interface PromptContext {
  agentSystemPrompt: string
  processId: string
  processName: string
  taskPath: string
  taskName: string
  taskObjective: string
  resolvedInputs: Record<string, unknown>
  outputSchema: Record<string, unknown>
  previousAttempts?: Array<{ attempt: number; error: string }>
  ragContext?: string
  artifacts?: Array<{ name: string; path: string }>
}

export function buildAgentPrompt(ctx: PromptContext): string {
  const parts: string[] = []

  // 1. Process context
  parts.push(`## Process Context\nProcess ID: ${ctx.processId}\nProcess: ${ctx.processName}\nTask: ${ctx.taskName} (${ctx.taskPath})`)

  // 2. Task objective
  parts.push(`## Task Objective\n${ctx.taskObjective}`)

  // 3. Input data
  if (Object.keys(ctx.resolvedInputs).length > 0) {
    parts.push(`## Input Data\n\`\`\`json\n${JSON.stringify(ctx.resolvedInputs, null, 2)}\n\`\`\``)
  }

  // 4. Artifacts
  if (ctx.artifacts && ctx.artifacts.length > 0) {
    parts.push(`## Available Artifacts\n${ctx.artifacts.map(a => `- ${a.name}: ${a.path}`).join('\n')}`)
  }

  // 5. Previous attempt feedback (if retry)
  if (ctx.previousAttempts && ctx.previousAttempts.length > 0) {
    const latest = ctx.previousAttempts[ctx.previousAttempts.length - 1]
    parts.push(`## Previous Attempt Feedback\nAttempt ${latest.attempt} failed:\n${latest.error}\n\nPlease address this issue in your response.`)
  }

  // 6. Required output format
  parts.push(`## Required Output Format\nRespond with valid JSON matching this schema:\n\`\`\`json\n${JSON.stringify(ctx.outputSchema, null, 2)}\n\`\`\`\n\nYour response must be ONLY valid JSON, no markdown or explanation.`)

  // 7. RAG context
  if (ctx.ragContext) {
    parts.push(`## Relevant Context\n${ctx.ragContext}`)
  }

  return parts.join('\n\n')
}

// Satisfy unused import — ProcessState is used as context type in consuming modules
export type { ProcessState }
