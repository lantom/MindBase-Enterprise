import { loadConfig } from './config.js'
import { logger } from './logger.js'
import { connectDatabase, getNotifyClient, runMigrations } from './db/connection.js'
import { createDatabaseQueries } from './db/index.js'
import { createLlmProvider } from './llm/factory.js'
import { createEmbeddingProvider } from './rag/embeddings.js'
import { RecursiveTextSplitter } from './rag/chunker.js'
import { IngestionPipeline } from './rag/pipeline.js'
import { Retriever } from './rag/retriever.js'
import { RagContextBuilder } from './rag/context-builder.js'
import { createToolRegistry } from './agent/tools.js'
import { AgentExecutor } from './agent/executor.js'
import { MemoryManager } from './memory/memory.js'
import { TelegramGateway } from './gateway/telegram.js'
import { TeamsGateway } from './gateway/teams.js'
import { WebhookGateway } from './gateway/webhook.js'
import { MessageRouter } from './gateway/message-router.js'
import { HitlManagerImpl } from './protocol/hitl.js'
import { CorridorEngine } from './protocol/corridor.js'
import { SlaTracker } from './protocol/sla.js'
import { WorkerPool } from './protocol/worker-pool.js'
import { ProtocolEngine } from './protocol/engine.js'
import { ProtocolAuthoringService } from './protocol/authoring.js'
import { ProtocolAwarenessService } from './protocol/awareness.js'
import { ProcessAnalyzer } from './observer/analyzer.js'
import { AgentLifecycleManager } from './observer/agent-lifecycle.js'
import { ObserverActions } from './observer/actions.js'
import { ProposalManager } from './observer/proposals.js'
import { Observer } from './observer/observer.js'
import { TaskScheduler } from './scheduler/scheduler.js'
import { createApiServer } from './api/server.js'
import type { MessagingGateway } from './gateway/gateway.js'
import type { ChatHandler, ProtocolHandler, InboundMessage, User, OutboundMessage, ParsedCommand } from './types.js'

async function main(): Promise<void> {
  logger.info('MindBase Enterprise v5 starting...')

  const config = loadConfig()

  // Database
  const pool = await connectDatabase(config.databaseUrl)
  await runMigrations(pool)
  const db = createDatabaseQueries(pool)
  const notifyClient = await getNotifyClient(config.databaseUrl)

  // LLM + Embeddings
  const llmProvider = createLlmProvider(config)
  const embedder = createEmbeddingProvider(config)

  // Tool registry
  const toolRegistry = createToolRegistry()

  // Agent executor
  const agentExecutor = new AgentExecutor(llmProvider, toolRegistry)

  // Memory
  const memoryManager = new MemoryManager(db.memory, embedder)
  memoryManager.startDecaySweep()

  // RAG
  const chunker = new RecursiveTextSplitter()
  const ingestionPipeline = new IngestionPipeline(chunker, embedder, db.documents)
  const retriever = new Retriever(embedder, db.documents)
  const ragContextBuilder = new RagContextBuilder(retriever, db.memory, embedder)

  // Gateway
  let gateway: MessagingGateway
  if (config.messagingPlatform === 'telegram') {
    gateway = new TelegramGateway(config.telegramGatewayToken, config.telegramWebhookUrl)
  } else if (config.messagingPlatform === 'teams') {
    gateway = new TeamsGateway({
      appId: config.teamsAppId,
      appPassword: config.teamsAppPassword,
      entraTenantId: config.entraTenantId,
    })
  } else {
    gateway = new WebhookGateway()
  }

  // Notifier helper
  const notifier = async (channels: string[], message: string): Promise<void> => {
    for (const channel of channels) {
      await gateway.sendMessage({ chatId: channel, text: message }).catch(() => {})
    }
  }

  // Protocol Engine components
  const hitlManager = new HitlManagerImpl(db, gateway)
  const corridorEngine = new CorridorEngine(db, hitlManager, agentExecutor)
  const slaTracker = new SlaTracker(db, notifier)
  const workerPool = new WorkerPool(config.maxParallelTasks)

  // Observer
  const analyzer = new ProcessAnalyzer(db)
  const lifecycleManager = new AgentLifecycleManager(db, analyzer, agentExecutor)
  const observerActions = new ObserverActions(db, notifier)
  const observer = new Observer(db, agentExecutor, config, analyzer, lifecycleManager, observerActions)
  const proposalManager = new ProposalManager(db, hitlManager)

  const engine = new ProtocolEngine(
    db, agentExecutor, corridorEngine, hitlManager,
    observer, slaTracker, workerPool, notifyClient
  )

  // Authoring + Awareness
  const authoring = new ProtocolAuthoringService(db, agentExecutor)
  const awareness = new ProtocolAwarenessService(db, embedder)

  // Register search_knowledge tool handler
  toolRegistry.register(
    { type: 'function', function: { name: 'search_knowledge', description: 'Search knowledge base', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } },
    async (args) => {
      const chunks = await retriever.retrieve(args.query as string, { topK: 5 })
      return chunks.map(c => `${c.title}: ${c.content}`).join('\n\n')
    }
  )

  // Chat handler
  const chatHandler: ChatHandler = {
    async handle(msg: InboundMessage, user: User): Promise<OutboundMessage> {
      const context = await ragContextBuilder.buildContext(user.id, msg.text ?? '')
      const result = await agentExecutor.execute(msg.text ?? '', {
        systemPrompt: `You are a helpful AI assistant for ${user.displayName}.\n\n${context}`,
        maxTurns: 10,
        onTyping: () => gateway.sendTypingIndicator(msg.chatId).catch(() => {}),
      })
      await memoryManager.saveConversationTurn(user.id, 'user', msg.text ?? '')
      await memoryManager.saveConversationTurn(user.id, 'assistant', result.text ?? '')
      return { chatId: msg.chatId, text: result.text ?? 'I could not generate a response.' }
    }
  }

  // Protocol command handler
  const protocolHandler: ProtocolHandler = {
    async handleCommand(cmd: ParsedCommand, msg: InboundMessage, user: User): Promise<OutboundMessage> {
      try {
        switch (cmd.command) {
          case 'process': {
            if (cmd.subcommand === 'start') {
              const protocolName = cmd.args[0]
              if (!protocolName) return { chatId: msg.chatId, text: 'Usage: /process start <protocol-name>' }
              const processId = await engine.startProcess(protocolName, {}, user.id)
              return { chatId: msg.chatId, text: `✅ Process started: \`${processId}\`` }
            }
            if (cmd.subcommand === 'status') {
              const processId = cmd.args[0]
              if (!processId) return { chatId: msg.chatId, text: 'Usage: /process status <process-id>' }
              const process = await db.processes.get(processId) as { status: string; name: string } | null
              if (!process) return { chatId: msg.chatId, text: 'Process not found.' }
              return { chatId: msg.chatId, text: `Process: ${process.name}\nStatus: ${process.status}` }
            }
            if (cmd.subcommand === 'list') {
              const processes = await db.processes.list() as Array<{ id: string; name: string; status: string }>
              if (processes.length === 0) return { chatId: msg.chatId, text: 'No processes found.' }
              const text = processes.slice(0, 10).map(p => `• ${p.name} (${p.status}) — \`${p.id}\``).join('\n')
              return { chatId: msg.chatId, text: `**Active Processes:**\n${text}` }
            }
            if (cmd.subcommand === 'cancel') {
              const processId = cmd.args[0]
              if (!processId) return { chatId: msg.chatId, text: 'Usage: /process cancel <process-id>' }
              await engine.cancelProcess(processId)
              return { chatId: msg.chatId, text: `Process ${processId} cancelled.` }
            }
            return { chatId: msg.chatId, text: 'Unknown process subcommand. Try: start|status|list|cancel|resume' }
          }
          case 'approve': {
            const ticketRef = cmd.args[0]
            if (!ticketRef) return { chatId: msg.chatId, text: 'Usage: /approve <ticket-ref>' }
            await hitlManager.handleResponse(ticketRef, { approved: true }, user.id)
            return { chatId: msg.chatId, text: `✅ Ticket ${ticketRef} approved.` }
          }
          case 'reject': {
            const ticketRef = cmd.args[0]
            if (!ticketRef) return { chatId: msg.chatId, text: 'Usage: /reject <ticket-ref>' }
            await hitlManager.handleResponse(ticketRef, { approved: false }, user.id)
            return { chatId: msg.chatId, text: `❌ Ticket ${ticketRef} rejected.` }
          }
          case 'newchat': {
            await db.sessions.delete(user.id)
            return { chatId: msg.chatId, text: '🆕 New conversation started.' }
          }
          case 'observe': {
            const report = await analyzer.generateReport()
            return { chatId: msg.chatId, text: report }
          }
          case 'proposals': {
            if (cmd.subcommand === 'list') {
              const proposals = await db.observer.getPendingProposals() as Array<{ id: string; type: string; description: string }>
              if (proposals.length === 0) return { chatId: msg.chatId, text: 'No pending proposals.' }
              const text = proposals.map(p => `• [${p.type}] ${p.description}\n  ID: \`${p.id}\``).join('\n\n')
              return { chatId: msg.chatId, text: `**Pending Proposals:**\n\n${text}` }
            }
            if (cmd.subcommand === 'approve') {
              const proposalId = cmd.args[0]
              if (!proposalId) return { chatId: msg.chatId, text: 'Usage: /proposals approve <id>' }
              await db.observer.updateProposal(proposalId, 'approved', user.id)
              await lifecycleManager.applyProposal(proposalId).catch(() => {})
              return { chatId: msg.chatId, text: `✅ Proposal ${proposalId} approved and applied.` }
            }
            return { chatId: msg.chatId, text: 'Usage: /proposals list|approve|reject' }
          }
          case 'agents': {
            const agents = await db.agents.list() as Array<{ agent_id: string; name: string; status: string; version: string }>
            const text = agents.map(a => `• ${a.name} (${a.agent_id}@${a.version}) — ${a.status}`).join('\n')
            return { chatId: msg.chatId, text: `**Agent Registry:**\n${text || 'No agents registered.'}` }
          }
          case 'protocol': {
            if (cmd.subcommand === 'list') {
              const protocols = await db.protocols.list() as Array<{ name: string; version: string; description: string }>
              const text = protocols.map(p => `• ${p.name}@${p.version}: ${p.description ?? ''}`).join('\n')
              return { chatId: msg.chatId, text: `**Protocols:**\n${text || 'No protocols registered.'}` }
            }
            if (cmd.subcommand === 'author') {
              const input = cmd.args.join(' ')
              if (!input) return { chatId: msg.chatId, text: 'Usage: /protocol author <description>' }
              await gateway.sendTypingIndicator(msg.chatId).catch(() => {})
              const template = await authoring.authorFromText(input)
              return { chatId: msg.chatId, text: `✅ Protocol created: ${template.name} (${template.protocolId})` }
            }
            return { chatId: msg.chatId, text: 'Usage: /protocol list|author' }
          }
          default:
            return { chatId: msg.chatId, text: `Unknown command: /${cmd.command}` }
        }
      } catch (err) {
        logger.error({ err, command: cmd.command }, 'Command handler error')
        return { chatId: msg.chatId, text: `⚠️ Error: ${err instanceof Error ? err.message : String(err)}` }
      }
    }
  }

  // Message router
  const router = new MessageRouter(gateway, chatHandler, protocolHandler, db)
  gateway.onMessage(async (msg: InboundMessage) => router.handleMessage(msg))

  // Scheduler
  const scheduler = new TaskScheduler(db, agentExecutor, gateway)
  scheduler.start()

  // Start gateway
  await gateway.start()

  // Start API server
  const apiServer = await createApiServer({
    config, db, engine, hitlManager, authoring,
    analyzer, lifecycle: lifecycleManager, embedder, ragContextBuilder,
  })

  // Telegram webhook route
  if (config.messagingPlatform === 'telegram') {
    const telegramGw = gateway as TelegramGateway
    apiServer.post('/webhook/telegram', async (req, reply) => {
      await telegramGw.handleUpdate(req.body as Parameters<typeof telegramGw.handleUpdate>[0])
      return reply.send({ ok: true })
    })
  }

  await apiServer.listen({ port: config.apiPort, host: '0.0.0.0' })
  logger.info({ port: config.apiPort }, 'API server listening')

  // Start Protocol Engine listeners
  await engine.startListening()
  await engine.startTick()

  // Start Observer
  observer.start()
  await proposalManager.startListening(notifyClient)

  logger.info('MindBase Enterprise v5 ready ✓')

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down gracefully...')
    engine.stopTick()
    observer.stop()
    scheduler.stop()
    memoryManager.stopDecaySweep()
    await gateway.stop()
    await apiServer.close()
    await pool.end()
    await notifyClient.end()
    logger.info('Shutdown complete')
    process.exit(0)
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

main().catch(err => {
  logger.error({ err }, 'Fatal startup error')
  process.exit(1)
})
