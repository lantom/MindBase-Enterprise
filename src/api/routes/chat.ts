import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import Anthropic from '@anthropic-ai/sdk'
import type { AppConfig } from '../../config.js'
import type { DatabaseQueries } from '../../types.js'
import type { RagContextBuilder } from '../../rag/context-builder.js'
import { logger } from '../../logger.js'

export interface ChatRouteDeps {
  config: AppConfig
  db: DatabaseQueries
  ragContextBuilder: RagContextBuilder
}

export interface SseEvent {
  type: 'token' | 'done' | 'error' | 'sources' | 'workflow' | 'hitl'
  [key: string]: unknown
}

/** Format an SSE event as a `data: ...\n\n` string. */
export function formatSseEvent(event: SseEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`
}

export function createChatRoutes(deps: ChatRouteDeps) {
  const anthropic = new Anthropic({ apiKey: deps.config.llmApiKey })
  const model = deps.config.llmModel || 'claude-opus-4-6'

  return async function chatRoutes(app: FastifyInstance): Promise<void> {

    // POST /api/v1/chat — streaming SSE response
    app.post('/chat', async (req: FastifyRequest, reply: FastifyReply) => {
      const body = req.body as {
        message: string
        profile?: string
        conversationId?: string
        history?: Array<{ role: 'user' | 'assistant'; content: string }>
      }

      if (!body?.message?.trim()) {
        return reply.code(400).send({ error: 'message is required' })
      }

      const conversationId = body.conversationId ?? crypto.randomUUID()
      const profile = body.profile ?? 'general'
      const userId = 'local-admin'

      // SSE headers
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'X-Accel-Buffering': 'no',
      })

      const send = (event: SseEvent): void => {
        reply.raw.write(formatSseEvent(event))
      }

      try {
        // RAG context
        const ragContext = await deps.ragContextBuilder.buildContext(userId, body.message)
          .catch(() => '')

        const systemPrompt = buildSystemPrompt(profile, ragContext)

        // Build message history
        const messages: Anthropic.MessageParam[] = []
        for (const h of body.history ?? []) {
          messages.push({ role: h.role, content: h.content })
        }
        messages.push({ role: 'user', content: body.message })

        // Abort stream on client disconnect
        const abortController = new AbortController()
        req.raw.on('close', () => { abortController.abort() })

        // Stream from Anthropic
        let inputTokens = 0
        let outputTokens = 0

        const stream = anthropic.messages.stream({
          model,
          max_tokens: 4096,
          system: systemPrompt,
          messages,
        })

        stream.on('text', (text) => {
          if (abortController.signal.aborted) return
          send({ type: 'token', content: text })
        })

        if (!abortController.signal.aborted) {
          const finalMessage = await stream.finalMessage()
          inputTokens = finalMessage.usage.input_tokens
          outputTokens = finalMessage.usage.output_tokens
          send({ type: 'done', input_tokens: inputTokens, output_tokens: outputTokens, conversation_id: conversationId })
        }

      } catch (err) {
        logger.error({ err }, 'chat_stream_error')
        send({ type: 'error', message: err instanceof Error ? err.message : String(err) })
      } finally {
        reply.raw.end()
      }

      return reply
    })

    // GET /api/v1/chat/history — recent conversation turns from memory
    app.get('/chat/history', async (_req: FastifyRequest, reply: FastifyReply) => {
      try {
        const memories = await deps.db.memory.getRecentTurns('local-admin', 50)
        return reply.send({ history: memories })
      } catch {
        return reply.send({ history: [] })
      }
    })
  }
}

function buildSystemPrompt(profile: string, ragContext: string): string {
  const base: Record<string, string> = {
    general: 'Jsi MindBase Enterprise AI asistent. Odpovídáš v češtině. Pomáhej s obecnými dotazy, shrnutími a úkoly. Buď stručný a přesný.',
    documents: 'Jsi MindBase Enterprise AI asistent specializovaný na analýzu dokumentů. Používej RAG kontext pro vyhledávání relevantních informací. Pokud cituješ, uváděj zdroj ve formátu [Zdroj N]. Odpovídáš v češtině.',
    processes: 'Jsi MindBase Enterprise AI asistent pro automatizaci obchodních procesů. Pomáhej s definicí, spouštěním a monitorováním protokolů. Objasni jednotlivé kroky a požaduj potvrzení u kritických akcí (HITL). Odpovídáš v češtině.',
  }

  const prompt = base[profile] ?? base['general']!
  return ragContext ? `${prompt}\n\n## Kontext z znalostní báze:\n${ragContext}` : prompt
}
