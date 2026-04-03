# MindBase Enterprise v5 — Build Specification (FINAL)

## For Claude Code Automated Development — Fully Self-Contained

Single source of truth. Paste into a fresh Claude Code session. No external references needed.

---

## PROJECT IDENTITY

**Name**: MindBase Enterprise
**Version**: 5.0.0
**Codename**: Hermes
**Purpose**: Enterprise multi-agent RAG platform with deterministic process orchestration and autonomous operations layer
**Target verticals**: Insurance, healthcare, pharma, regulated industries
**Deployment**: Kubernetes (Azure AKS cloud + on-prem H100 offline)
**Tenancy**: Single-tenant (one deployment per organization)

---

## WHAT THIS SYSTEM DOES

MindBase Enterprise is an AI operating platform combining a multi-agent RAG system with a deterministic process orchestration engine and a semi-autonomous operations layer. Users interact via messaging platforms (Telegram, Microsoft Teams). The system runs on Kubernetes and is designed for regulated enterprise environments where process compliance, auditability, and data isolation are mandatory.

Four modes of operation:

**Chat mode** — Direct conversation with the AI assistant. RAG enriches every response with organizational knowledge from SharePoint, OneDrive, and any MCP-connected source.

**Process mode** — Deterministic multi-agent workflows. A protocol (directed graph of typed tasks) orchestrates multiple agents through a workflow. The Corridor Engine enforces that every task passes through configured checkpoints before proceeding. SLA tracking ensures deadlines are met. Tasks without mutual dependencies execute in parallel.

**Authoring mode** — Describe a business process in natural language and the platform generates a validated protocol template, immediately available as a capability.

**Observer mode** — Semi-autonomous operations layer. Monitors agent performance, detects anomalies, auto-recovers from failures (retry, model fallback), proposes agent optimizations (prompt tuning, model swap, decommissioning) for human approval. Generates process analytics and KPI reports.

---

## ARCHITECTURE DECISIONS

### AD-1: Hermes Agent Framework

NousResearch/hermes-agent as the core multi-agent framework. Manages:
- Agent lifecycle (spawn, execute, terminate)
- Tool use orchestration within a single agent turn
- Reasoning loop (ReAct / chain-of-thought)
- Intra-task delegation: primary agent can delegate sub-tasks to other agents from the registry via a `delegate` tool. Delegate runs synchronously, returns output to primary agent. Cross-task multi-agent coordination is handled by the Protocol Engine.

The Protocol Engine owns cross-task orchestration: task sequencing, dependency resolution, retry logic, checkpoint enforcement, SLA tracking, session persistence. Hermes operates as the agent executor called by the Protocol Engine per task.

**Fallback plan**: If Hermes proves unstable, implement a custom ReAct loop (~150 lines). The `AgentExecutor` interface isolates this decision — swap without touching any other code.

### AD-2: Model-Agnostic LLM Provider

Fully abstracted behind `LlmProvider` interface. All providers expose OpenAI-compatible chat completions API contract.

| Provider | Implementation | Use case |
|---|---|---|
| Azure OpenAI | `azure-openai.ts` | Cloud production (maps model → deployment) |
| Anthropic Claude | `anthropic.ts` | Claude Max, Claude API |
| Ollama | `ollama.ts` | Development, local models |
| OpenAI-compatible | `openai-compatible.ts` | vLLM, TGI, any custom endpoint |

Provider selection is per-agent (configured in Agent Registry). If an agent has no `llmProvider`/`llmModel` set, falls back to system-wide default from config.

### AD-3: PostgreSQL + pgvector

PostgreSQL is the sole database. No ORM — raw `pg` driver with parameterized queries, `.sql` migration files, typed `DatabaseQueries` interface. Type safety enforced by Claude Code during development.

- pgvector extension for vector similarity search (HNSW indexes)
- LISTEN/NOTIFY for reactive event delivery
- Advisory locks for distributed coordination
- Recursive CTEs for graph traversal (rollback, dependency resolution)

### AD-4: Universal Messaging Gateway

Abstracted behind `MessagingGateway` interface. Each platform is a gateway adapter.

| Platform | Adapter | Status |
|---|---|---|
| Telegram | Telegram Gateway API (HTTPS + webhooks) | v5 — primary |
| Microsoft Teams | Bot Framework SDK + Entra ID auth | v5 — option |
| Generic | Webhook adapter (HTTP POST) | v5 — fallback |

Platform enums include `slack` for forward compatibility (adapter not in v5 scope).

**Entra ID (Azure AD)**: Optional authentication for Teams adapter. When enabled, validates JWT tokens from Azure AD, maps Azure AD user to MindBase user record. Configuration: tenant ID, client ID, client secret via env vars.

### AD-5: Kubernetes-First Deployment

Helm chart for all environments:
- **Azure AKS** — cloud deployment with Azure Database for PostgreSQL Flexible Server
- **On-prem K8S** — offline deployment with local PostgreSQL and H100 GPU inference

New Azure resource group for full isolation from existing projects.

### AD-6: RAG via Native Connectors + MCP Adapters

Dual-track pattern:
- **Native connectors**: Microsoft Graph API — separate connectors for SharePoint (sites, document libraries) and OneDrive (personal + business drives)
- **MCP adapters**: Universal extensibility for databases, REST APIs, web sources, custom systems

Both tracks produce the same `RawDocument` type consumed by the ingestion pipeline.

### AD-7: Corridor Engine

Extension of the Protocol Engine enforcing process compliance. Checkpoints are explicit nodes in the dependency graph — a sixth node type (`checkpoint`). Checkpoint behavior is configurable per gate:

| Policy | On failure |
|---|---|
| `strict` | Block task, escalate to HITL immediately |
| `retry` | Agent retries with feedback (max N attempts), then escalate |
| `auto_approve` | Log warning, continue |
| `skip_with_audit` | Log audit entry, continue |

Checkpoint evaluation timing: evaluates AFTER its dependency (preceding task) completes. If `retry` policy, the preceding task is reset to `ready` with feedback injected into its next prompt.

### AD-8: Semi-Autonomous Observer

The Observer is a meta-agent that manages the agent fleet and process health. Two tiers of action:

**Autonomous actions** (no approval needed):
- Retry failed tasks with modified parameters
- Switch to fallback LLM model when primary is unavailable
- Log observations, generate metrics, record anomalies
- Send alerts and notifications

**Proposed actions** (require human approval via HITL):
- Modify agent system prompts (prompt tuning based on error patterns)
- Swap agent LLM model (e.g., upgrade underperforming agent to stronger model)
- Register new agent variants (A/B test configurations)
- Decommission agents with sustained poor performance
- Adjust protocol checkpoint thresholds

Observer proposals are submitted as HITL tickets with evidence (metrics, error patterns, proposed diff). Admin approves/rejects via Telegram or API.

### AD-9: SLA Tracking and Parallel Execution

**SLA tracking**: Every process and task can have a deadline. When deadline approaches (configurable threshold, e.g., 80% of SLA elapsed), Observer triggers warning. On breach, escalation via configured channels. SLA compliance rate tracked as process KPI.

**Parallel execution**: Tasks without mutual dependencies execute concurrently. Engine evaluates the dependency graph, identifies independent task sets, and dispatches them to a worker pool. Mutex via PostgreSQL advisory locks for shared resources (e.g., artifact writes). Single-pod deployment uses in-process worker pool (configurable concurrency limit, default: 3).

---

## COMPONENT ARCHITECTURE

```
┌─────────────────────────────────────────────────────────────┐
│                    Messaging Gateway                         │
│  ┌──────────┐  ┌──────────┐  ┌────────────┐               │
│  │ Telegram  │  │  Teams   │  │  Webhook   │               │
│  └─────┬────┘  └─────┬────┘  └─────┬──────┘               │
│        └──────────────┼─────────────┘                       │
│                       ▼                                      │
│              InboundMessage / OutboundMessage                │
└───────────────────────┬─────────────────────────────────────┘
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    Core Application                          │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │  Chat Mode   │  │ Process Mode │  │  Authoring Mode   │  │
│  └──────┬───────┘  └──────┬───────┘  └────────┬──────────┘  │
│         ▼                 ▼                    ▼             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              Hermes Agent Executor                   │    │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────────┐   │    │
│  │  │  Agent   │  │   Tool   │  │   Delegation     │   │    │
│  │  │ Registry │  │ Registry │  │   (intra-task)   │   │    │
│  │  └──────────┘  └──────────┘  └──────────────────┘   │    │
│  └──────────────────────┬──────────────────────────────┘    │
│                         ▼                                    │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              LLM Provider Layer                      │    │
│  │  ┌───────────┐ ┌────────┐ ┌────────┐ ┌───────────┐  │    │
│  │  │Azure OAI  │ │Claude  │ │Ollama  │ │ OAI-compat│  │    │
│  │  └───────────┘ └────────┘ └────────┘ └───────────┘  │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                              │
│  ┌─────────────────────────────────────────────────────┐    │
│  │         Semi-Autonomous Observer (meta-agent)        │    │
│  │  ┌───────────┐ ┌────────────┐ ┌──────────────────┐  │    │
│  │  │ Metrics & │ │ Anomaly    │ │ Agent Lifecycle   │  │    │
│  │  │ Analytics │ │ Detection  │ │ Management        │  │    │
│  │  └───────────┘ └────────────┘ └──────────────────┘  │    │
│  └─────────────────────────────────────────────────────┘    │
└───────────────────────┬─────────────────────────────────────┘
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer                                 │
│  ┌──────────────────────┐  ┌─────────────────────────────┐  │
│  │  PostgreSQL + pgvector│  │  RAG Ingestion Pipeline     │  │
│  │  (raw SQL, no ORM)   │  │  ┌───────────────────────┐  │  │
│  │                       │  │  │  Native: Graph API    │  │  │
│  │  • Process state      │  │  │  (SharePoint/OneDrive)│  │  │
│  │  • Agent registry     │  │  ├───────────────────────┤  │  │
│  │  • Vector embeddings  │  │  │  MCP Adapters         │  │  │
│  │  • Audit trail        │  │  │  (DB, API, Web, ...)  │  │  │
│  │  • SLA tracking       │  │  └───────────────────────┘  │  │
│  │  • Observer proposals │  │                             │  │
│  └──────────────────────┘  └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## YOUR ROLE

You are the builder for MindBase Enterprise v5. Build the project based on this specification. Write every file, run every install, verify every build. Ask the user if anything is ambiguous.

---

## FILE STRUCTURE

```
mindbase-enterprise/
│
├── src/
│   ├── index.ts                    — Entry point, lifecycle, startup
│   ├── config.ts                   — Configuration loader (dotenv + process.env)
│   ├── logger.ts                   — Pino structured logging
│   ├── types.ts                    — Shared TypeScript types and interfaces
│   │
│   ├── db/
│   │   ├── connection.ts           — PostgreSQL connection pool (pg)
│   │   ├── migrations/
│   │   │   ├── 001_core.sql        — Users, sessions, memory, turns, scheduled tasks
│   │   │   ├── 002_rag.sql         — Documents, pgvector indexes
│   │   │   ├── 003_protocol.sql    — Protocol engine tables (templates, processes, tasks, deps, queue, HITL, agents, executions, logs, artifacts)
│   │   │   ├── 004_observer.sql    — Observations, observer notes, observer actions, observer proposals
│   │   │   ├── 005_sla.sql         — SLA definitions, SLA events
│   │   │   └── 006_triggers.sql    — LISTEN/NOTIFY triggers, audit log triggers
│   │   └── queries/
│   │       ├── users.ts            — User CRUD
│   │       ├── sessions.ts         — Session management
│   │       ├── memory.ts           — Memory + vector search queries
│   │       ├── processes.ts        — Process CRUD + SLA queries
│   │       ├── tasks.ts            — Task CRUD + dependency graph queries
│   │       ├── hitl.ts             — HITL ticket queries
│   │       ├── agents.ts           — Agent registry queries
│   │       ├── audit.ts            — Execution log queries
│   │       ├── documents.ts        — RAG document store queries
│   │       ├── observer.ts         — Observer metrics, notes, proposals queries
│   │       └── scheduler.ts        — Scheduled task queries
│   │
│   ├── llm/
│   │   ├── provider.ts             — LlmProvider interface + shared types
│   │   ├── azure-openai.ts         — Azure OpenAI (deployment mapping)
│   │   ├── anthropic.ts            — Anthropic Claude API (Claude Max)
│   │   ├── ollama.ts               — Ollama local inference
│   │   ├── openai-compatible.ts    — Generic OpenAI-compatible (vLLM, TGI, etc.)
│   │   └── factory.ts              — Provider factory (config → provider instance)
│   │
│   ├── agent/
│   │   ├── executor.ts             — Hermes agent executor wrapper (ReAct loop)
│   │   ├── registry.ts             — Agent registry operations (load, version pin, lifecycle)
│   │   ├── tools.ts                — Tool definitions and handlers for agents
│   │   └── types.ts                — Agent-specific types
│   │
│   ├── rag/
│   │   ├── pipeline.ts             — Ingestion pipeline (chunk, embed, store)
│   │   ├── retriever.ts            — Retrieval (vector search, scoring)
│   │   ├── context-builder.ts      — Build RAG + memory context for agent prompts
│   │   ├── chunker.ts              — Document chunking (recursive text splitter)
│   │   ├── embeddings.ts           — Embedding provider (OpenAI, Ollama, local)
│   │   ├── connectors/
│   │   │   ├── connector.ts        — RagConnector interface
│   │   │   ├── sharepoint.ts       — Microsoft Graph API (SharePoint sites + document libraries)
│   │   │   ├── onedrive.ts         — Microsoft Graph API (OneDrive personal + business drives)
│   │   │   └── mcp-adapter.ts      — Generic MCP adapter connector
│   │   └── types.ts                — RAG-specific types
│   │
│   ├── gateway/
│   │   ├── gateway.ts              — MessagingGateway interface
│   │   ├── telegram.ts             — Telegram Gateway API adapter
│   │   ├── teams.ts                — Microsoft Teams adapter (Bot Framework + Entra ID)
│   │   ├── webhook.ts              — Generic webhook adapter
│   │   ├── message-router.ts       — Routes inbound messages to handlers (includes command parsing)
│   │   └── types.ts                — Gateway-specific types
│   │
│   ├── protocol/
│   │   ├── engine.ts               — Core state machine, process lifecycle, parallel dispatch
│   │   ├── corridor.ts             — Corridor Engine (checkpoint enforcement)
│   │   ├── queue.ts                — Priority task queue (PG-backed)
│   │   ├── resolver.ts             — Input resolution (JSONPath, expressions, templates)
│   │   ├── validator.ts            — JSON Schema validation (ajv)
│   │   ├── prompt-builder.ts       — Agent prompt construction from context
│   │   ├── expressions.ts          — Sandboxed JS expression evaluator (Proxy-wrapped)
│   │   ├── hitl.ts                 — HITL ticket system (create, dispatch, respond, delegate)
│   │   ├── rollback.ts             — Task revert + downstream blocking (recursive CTE)
│   │   ├── stall-detector.ts       — Stall diagnosis + resolution option generation
│   │   ├── loader.ts               — Template loading, fragment expansion, validation
│   │   ├── fragments.ts            — Fragment expansion and ID prefixing
│   │   ├── migration.ts            — Adaptive versioning (in-flight process migration)
│   │   ├── authoring.ts            — Protocol authoring agent (NL → template)
│   │   ├── awareness.ts            — Protocol suggestion matching
│   │   ├── sla.ts                  — SLA tracking, deadline monitoring, escalation
│   │   ├── worker-pool.ts          — Parallel task execution (in-process, configurable concurrency)
│   │   └── types.ts                — Protocol-specific types
│   │
│   ├── observer/
│   │   ├── observer.ts             — Core Observer: metrics, anomaly detection, autonomous actions
│   │   ├── analyzer.ts             — Process analytics, KPI generation, bottleneck detection
│   │   ├── agent-lifecycle.ts      — Agent optimization proposals (prompt tuning, model swap, decommission)
│   │   ├── proposals.ts            — Proposal management (create, submit for approval, apply)
│   │   ├── actions.ts              — Observer action rules (thresholds, triggers, cooldowns)
│   │   └── types.ts                — Observer-specific types
│   │
│   ├── memory/
│   │   ├── memory.ts               — Memory context builder (hybrid mode: turns + vector + decay)
│   │   └── types.ts                — Memory-specific types
│   │
│   ├── api/
│   │   ├── server.ts               — Fastify HTTP API server
│   │   ├── routes/
│   │   │   ├── processes.ts        — Process CRUD + SLA status
│   │   │   ├── hitl.ts             — HITL response endpoints
│   │   │   ├── protocols.ts        — Protocol template CRUD
│   │   │   ├── documents.ts        — RAG document ingestion + search
│   │   │   ├── agents.ts           — Agent registry management
│   │   │   ├── observer.ts         — Observer proposals, analytics, KPI
│   │   │   └── health.ts           — Health check + Prometheus metrics
│   │   └── middleware/
│   │       └── auth.ts             — API key + optional Entra ID JWT validation
│   │
│   ├── scheduler/
│   │   └── scheduler.ts            — Scheduled task executor (poll loop)
│   │
│   └── users/
│       └── users.ts                — User resolution, roles, bootstrap
│
├── protocols/                      — Protocol template JSON files
│   ├── fragments/                  — Reusable fragment definitions
│   └── schemas/                    — Shared JSON Schema definitions
│
├── k8s/
│   ├── helm/
│   │   └── mindbase/
│   │       ├── Chart.yaml
│   │       ├── values.yaml         — Default values
│   │       ├── values-azure.yaml   — Azure AKS overrides
│   │       ├── values-onprem.yaml  — On-prem H100 overrides
│   │       └── templates/
│   │           ├── namespace.yaml
│   │           ├── deployment.yaml
│   │           ├── service.yaml
│   │           ├── configmap.yaml
│   │           ├── secret.yaml
│   │           ├── ingress.yaml
│   │           └── pvc.yaml
│   └── azure/
│       ├── resource-group.bicep
│       ├── aks-cluster.bicep
│       ├── postgresql.bicep
│       └── deploy.sh
│
├── scripts/
│   ├── setup.ts                    — TUI setup wizard (inquirer + chalk + ora)
│   ├── migrate.ts                  — Database migration runner
│   ├── seed.ts                     — Seed agent registry + sample protocols
│   └── ingest.ts                   — Manual document ingestion CLI
│
├── tests/
│   ├── unit/
│   │   ├── expressions.test.ts
│   │   ├── validator.test.ts
│   │   ├── resolver.test.ts
│   │   ├── corridor.test.ts
│   │   ├── chunker.test.ts
│   │   ├── sla.test.ts
│   │   ├── worker-pool.test.ts
│   │   └── queue.test.ts
│   ├── integration/
│   │   ├── process-execution.test.ts
│   │   ├── parallel-execution.test.ts
│   │   ├── hitl-flow.test.ts
│   │   ├── rollback.test.ts
│   │   ├── corridor-enforcement.test.ts
│   │   ├── observer-proposals.test.ts
│   │   ├── rag-pipeline.test.ts
│   │   └── sla-escalation.test.ts
│   └── fixtures/
│       ├── test-protocol.json
│       ├── test-protocol-with-corridor.json
│       ├── test-protocol-parallel.json
│       └── test-agents.json
│
├── Dockerfile
├── .dockerignore
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
└── CLAUDE.md
```

---

## DETAILED SPECIFICATIONS

### `src/types.ts` — Shared Types

```typescript
// ============================================================
// USER & SESSION
// ============================================================

export interface User {
  id: string                       // UUID
  platformId: string
  platform: 'telegram' | 'teams' | 'slack' | 'webhook'
  role: 'admin' | 'user' | 'viewer'
  displayName: string
  language: string
  voiceMode: boolean
  createdAt: Date
  lastActiveAt: Date
}

export interface Session {
  id: string
  userId: string
  agentSessionId: string
  updatedAt: Date
}

// ============================================================
// MESSAGING GATEWAY
// ============================================================

export interface InboundMessage {
  id: string
  platform: string
  userId: string
  chatId: string
  text?: string
  mediaType?: 'voice' | 'photo' | 'video' | 'document'
  mediaUrl?: string
  mediaPath?: string
  replyToMessageId?: string
  timestamp: Date
  raw: unknown
}

export interface OutboundMessage {
  chatId: string
  text?: string
  mediaType?: 'voice' | 'photo' | 'document'
  mediaBuffer?: Buffer
  replyToMessageId?: string
  inlineKeyboard?: InlineButton[][]
}

export interface InlineButton {
  text: string
  callbackData: string
}

export interface CallbackQuery {
  id: string
  chatId: string
  userId: string
  data: string
  messageId: string
}

// ============================================================
// MEMORY
// ============================================================

export interface Memory {
  id: string
  userId: string
  content: string
  embedding: number[]
  sector: 'semantic' | 'episodic'  // semantic = facts/prefs, episodic = events/highlights
  salience: number
  topicKey?: string
  createdAt: Date
  accessedAt: Date
}

export interface Turn {
  id: string
  userId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: Date
}

// ============================================================
// PROCESS STATE
// ============================================================

// Assembled at runtime from DB records.
export interface ProcessState {
  processId: string
  protocolId: string
  protocolVersion: string
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
  inputs: Record<string, unknown>
  nodes: Record<string, { output: unknown; status: string }>  // keyed by task_path
  computed: Record<string, unknown>
  createdAt: Date
}

// ============================================================
// STORE INTERFACES
// ============================================================

export interface MemoryStore {
  saveTurn(userId: string, role: string, content: string): Promise<void>
  getRecentTurns(userId: string, limit?: number): Promise<Turn[]>
  saveMemory(userId: string, content: string, embedding: number[], sector: 'semantic' | 'episodic'): Promise<void>
  searchMemories(userId: string, embedding: number[], limit?: number): Promise<Memory[]>
  decayMemories(): Promise<void>
}

export interface DocumentStore {
  upsertChunk(doc: { sourceType: string; sourceId: string; title: string; content: string; embedding: number[]; hash: string; chunkIndex: number; metadata?: Record<string, unknown> }): Promise<string>
  removeBySource(sourceType: string, sourceId: string): Promise<void>
  searchByEmbedding(embedding: number[], options?: { topK?: number; scoreThreshold?: number; sourceTypes?: string[] }): Promise<RetrievedChunk[]>
  getByHash(hash: string): Promise<{ id: string } | null>
}

export interface DatabaseQueries {
  users: {
    getByPlatformId(platformId: string): Promise<User | null>
    upsert(user: Partial<User> & { platformId: string; platform: string }): Promise<string>
  }
  sessions: {
    get(userId: string): Promise<Session | null>
    upsert(userId: string, agentSessionId: string): Promise<void>
    delete(userId: string): Promise<void>
  }
  memory: MemoryStore
  documents: DocumentStore
  protocols: {
    get(name: string, version?: string): Promise<unknown>
    list(status?: string): Promise<unknown[]>
    save(template: unknown): Promise<void>
  }
  processes: {
    create(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
    updateStatus(id: string, status: string): Promise<void>
    list(status?: string): Promise<unknown[]>
    getSlaStatus(id: string): Promise<unknown>
  }
  tasks: {
    create(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
    getByPath(processId: string, path: string): Promise<unknown>
    update(id: string, updates: unknown): Promise<void>
    getReady(processId: string): Promise<unknown[]>
    getByProcess(processId: string): Promise<unknown[]>
    getIndependentReady(processId: string): Promise<unknown[][]>  // groups of parallelizable tasks
  }
  dependencies: {
    create(fromId: string, toId: string, processId: string): Promise<void>
    areAllMet(taskId: string): Promise<boolean>
  }
  queue: {
    enqueue(taskId: string, processId: string, priority?: number): Promise<void>
    dequeue(): Promise<unknown | null>
    dequeueBatch(limit: number): Promise<unknown[]>
  }
  hitl: {
    create(data: unknown): Promise<string>
    getByTicket(ticketRef: string): Promise<unknown>
    updateResponse(requestId: string, response: unknown, status: string, respondedBy: string): Promise<void>
    getTimedOut(): Promise<unknown[]>
    generateTicketRef(): Promise<string>  // PG sequence: HITL-YYYY-NNNN
  }
  agents: {
    get(agentId: string, version?: string): Promise<unknown>
    getLatestVersion(agentId: string): Promise<string>
    list(): Promise<unknown[]>
    save(agent: unknown): Promise<void>
    updateStatus(agentId: string, version: string, status: string): Promise<void>
  }
  audit: {
    logExecution(data: unknown): Promise<string>
    logEvent(data: unknown): Promise<void>
  }
  observer: {
    record(data: unknown): Promise<void>
    createNote(data: unknown): Promise<void>
    getNotes(scope?: string, severity?: string): Promise<unknown[]>
    getActions(): Promise<unknown[]>
    createProposal(data: unknown): Promise<string>
    getProposal(id: string): Promise<unknown>
    updateProposal(id: string, status: string, approvedBy?: string): Promise<void>
    getPendingProposals(): Promise<unknown[]>
    getProcessKpi(processId: string): Promise<unknown>
    getAgentKpi(agentId: string, period?: string): Promise<unknown>
  }
  scheduler: {
    getDue(): Promise<unknown[]>
    updateNextRun(taskId: string, nextRun: Date): Promise<void>
  }
  artifacts: {
    save(data: unknown): Promise<string>
    get(id: string): Promise<unknown>
  }
  health: {
    getProcess(processId: string): Promise<unknown>
    updateProcess(processId: string, health: unknown): Promise<void>
  }
}

// ============================================================
// RAG TYPES
// ============================================================

export interface RawDocument {
  sourceId: string
  title: string
  content: string
  mimeType: string
  metadata: Record<string, unknown>
  lastModified: Date
}

export interface DocumentChange {
  type: 'created' | 'updated' | 'deleted'
  sourceId: string
  document?: RawDocument
}

export interface ListOptions {
  limit?: number
  offset?: number
  modifiedSince?: Date
}

export interface IngestResult {
  documentsProcessed: number
  chunksCreated: number
  chunksUpdated: number
  chunksDeleted: number
  errors: string[]
}

export interface SyncResult extends IngestResult {
  documentsSkipped: number
}

export interface RetrievedChunk {
  documentId: string
  title: string
  content: string
  score: number
  sourceType: string
  metadata: Record<string, unknown>
}

// ============================================================
// EMBEDDING
// ============================================================

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>
  embedBatch(texts: string[]): Promise<number[][]>
  readonly dimensions: number
  readonly model: string
}

// ============================================================
// LLM TYPES
// ============================================================

export interface ChatCompletionRequest {
  model: string
  messages: ChatMessage[]
  tools?: ToolDefinition[]
  temperature?: number
  maxTokens?: number
  responseFormat?: { type: 'json_object' } | { type: 'text' }
  stop?: string[]
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  toolCalls?: ToolCall[]
}

export interface ChatCompletionResponse {
  content: string | null
  toolCalls?: ToolCall[]
  usage: { promptTokens: number; completionTokens: number; totalTokens: number }
  finishReason: 'stop' | 'tool_calls' | 'length'
}

export interface ChatCompletionChunk {
  content?: string
  toolCalls?: Partial<ToolCall>[]
  finishReason?: 'stop' | 'tool_calls' | 'length'
}

export interface ToolCall {
  id: string
  function: { name: string; arguments: string }
}

export interface ToolDefinition {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export interface ToolResult {
  toolCallId: string
  output: string
  isError?: boolean
}

// ============================================================
// AGENT TYPES
// ============================================================

export interface AgentExecutionResult {
  text: string | null
  toolResults?: ToolResult[]
  tokenUsage: { promptTokens: number; completionTokens: number }
  durationMs: number
}

export interface AgentExecutionOptions {
  systemPrompt: string
  tools?: ToolDefinition[]
  maxTurns?: number
  sessionId?: string
  onTyping?: () => void
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<string>

export interface ToolRegistry {
  register(tool: ToolDefinition, handler: ToolHandler): void
  get(name: string): { definition: ToolDefinition; handler: ToolHandler } | undefined
  list(): ToolDefinition[]
  execute(toolCall: ToolCall): Promise<ToolResult>
}

// ============================================================
// HITL MANAGER
// ============================================================

export interface HitlManager {
  createRequest(task: unknown, config: HitlConfig, outputSnapshot?: unknown): Promise<string>
  handleResponse(ticketRef: string, response: unknown, respondedBy: string): Promise<void>
  checkTimeouts(): Promise<void>
  delegateTicket(ticketRef: string, delegateTo: string): Promise<void>
}

// ============================================================
// HANDLERS
// ============================================================

export interface ChatHandler {
  handle(msg: InboundMessage, user: User): Promise<OutboundMessage>
}

export interface ProtocolHandler {
  handleCommand(cmd: ParsedCommand, msg: InboundMessage, user: User): Promise<OutboundMessage>
}

// ============================================================
// SLA
// ============================================================

export interface SlaStatus {
  processId: string
  overallStatus: 'on_track' | 'at_risk' | 'breached'
  taskStatuses: Array<{
    taskPath: string
    deadline: Date
    status: 'on_track' | 'warning' | 'breached' | 'met'
    remainingMs: number
  }>
  complianceRate: number
}

// ============================================================
// WORKER POOL
// ============================================================

export interface WorkerResult {
  taskId: string
  success: boolean
  output?: unknown
  error?: string
  durationMs: number
}

// ============================================================
// COMMAND PARSING
// ============================================================

export interface ParsedCommand {
  command: string
  subcommand?: string
  args: string[]
  options: Record<string, string>
}

// ============================================================
// OBSERVER TYPES
// ============================================================

export interface ObserverProposal {
  id: string
  type: 'prompt_tuning' | 'model_swap' | 'new_agent_variant' | 'decommission_agent' | 'adjust_checkpoint'
  agentId?: string
  description: string
  evidence: Record<string, unknown>      // metrics, error patterns, reasoning
  proposedChange: Record<string, unknown> // diff: what changes
  status: 'pending' | 'approved' | 'rejected' | 'applied'
  createdAt: Date
  approvedBy?: string
  appliedAt?: Date
}

export interface ProcessKpi {
  processId: string
  protocolName: string
  avgDurationMs: number
  successRate: number
  avgCostUsd: number
  checkpointPassRate: number
  slaComplianceRate: number
  bottleneckTaskPath: string | null
  totalRuns: number
  period: string
}

export interface AgentKpi {
  agentId: string
  avgDurationMs: number
  avgTokens: number
  avgCostUsd: number
  successRate: number
  validationFailRate: number
  totalExecutions: number
  errorPatterns: string[]
  period: string
}
```

---

### `src/config.ts` — Configuration

Uses `dotenv` for local dev, `process.env` for K8S (values from ConfigMap/Secret).

```typescript
import 'dotenv/config'  // loads .env in local dev, no-op in K8S

export interface AppConfig {
  // Database
  databaseUrl: string                // postgresql://user:pass@host:5432/mindbase

  // LLM (default provider)
  llmProvider: 'azure_openai' | 'anthropic' | 'ollama' | 'openai_compatible'
  llmEndpoint: string
  llmApiKey: string
  llmModel: string
  llmDeployment?: string             // Azure OpenAI deployment name

  // Embeddings
  embeddingProvider: 'openai' | 'ollama' | 'local'
  embeddingModel: string
  embeddingDimensions: number
  openaiApiKey: string
  ollamaUrl: string

  // Messaging
  messagingPlatform: 'telegram' | 'teams' | 'webhook'
  telegramGatewayToken: string
  telegramWebhookUrl: string

  // Teams + Entra ID (optional)
  teamsAppId: string
  teamsAppPassword: string
  entraTenantId: string
  entraClientId: string
  entraClientSecret: string

  // Microsoft Graph (SharePoint/OneDrive)
  msGraphTenantId: string
  msGraphClientId: string
  msGraphClientSecret: string

  // HTTP API
  apiPort: number
  apiKey: string

  // Observer
  observerIntervalMinutes: number
  observerAutoRetry: boolean
  observerAutoFallback: boolean

  // SLA
  slaWarningThresholdPercent: number  // default: 80

  // Parallel execution
  maxParallelTasks: number            // default: 3

  // System
  logLevel: string
  nodeEnv: string
}

export function loadConfig(): AppConfig
```

---

### `src/logger.ts`

```typescript
import pino from 'pino'
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: true } }
    : undefined,
})
```

---

### `src/db/` — PostgreSQL (raw SQL, no ORM)

#### `src/db/connection.ts`

```typescript
import { Pool, Client } from 'pg'

let pool: Pool
let notifyClient: Client  // dedicated connection for LISTEN/NOTIFY

export async function connectDatabase(databaseUrl: string): Promise<Pool>
export function getPool(): Pool
export async function getNotifyClient(databaseUrl: string): Promise<Client>
export async function runMigrations(pool: Pool): Promise<void>  // executes .sql files in order
```

#### Migration files

`001_core.sql`:
- `users` (id UUID PK, platform_id, platform, role, display_name, language, voice_mode, created_at, last_active_at)
- `sessions` (id, user_id FK, agent_session_id, updated_at)
- `memories` (id, user_id FK, content, embedding vector, sector, salience, topic_key, created_at, accessed_at)
- `turns` (id, user_id FK, role, content, created_at)
- `scheduled_tasks` (id, user_id FK, prompt, schedule, next_run, last_run, last_result, status, created_at)
- pgvector extension, HNSW index on memories.embedding
- Unique index on users.platform_id, sessions.user_id

`002_rag.sql`:
- `documents` (id, source_type, source_id, title, content, metadata JSONB, chunk_index, embedding vector, hash, ingested_at, updated_at)
- HNSW index on documents.embedding
- Indexes on source_type+source_id, hash

`003_protocol.sql`:
- `protocol_templates` (id, name, version, description, trigger_description, config JSONB, input_schema JSONB, nodes JSONB, fragments JSONB, definitions JSONB, output_assembly JSONB, migration_from JSONB, status, created_at, created_by)
- `processes` (id, protocol_id FK, protocol_version, name, inputs JSONB, status, started_by, started_at, completed_at, parent_process_id, migrated_from_id, error, priority)
- `tasks` (id, process_id FK, task_path, node_type, name, agent, agent_version, prompt_template, input_mapping JSONB, output_schema JSONB, resolved_inputs JSONB, output JSONB, status, enabled, attempt, max_retries, error, started_at, completed_at, duration_ms, checkpoint_policy, checkpoint_criteria JSONB, hitl_config JSONB, gate_condition JSONB, loop_config JSONB, subprocess_config JSONB, sla_deadline TIMESTAMP, sla_warning_sent BOOLEAN)
- `task_dependencies` (id, from_task_id FK, to_task_id FK, process_id FK)
- `task_queue` (id, task_id FK, process_id FK, priority, enqueued_at)
- `hitl_requests` (id, task_id FK, process_id FK, ticket_ref UNIQUE, type, channels JSONB, message, required_role, min_approvals, editable_fields JSONB, present_data JSONB, input_schema JSONB, task_output_snapshot JSONB, human_response JSONB, responses JSONB, status, timeout_at, responded_at, responded_by, delegated_to, created_at)
- `agent_registry` (id, agent_id, version, name, description, execution_mode, config JSONB, system_prompt, skills JSONB, tools JSONB, llm_provider, llm_model, max_tokens, temperature, status, created_at)
- `task_executions` (id, task_id FK, process_id FK, attempt, context JSONB, constructed_prompt, agent_response_raw, parsed_output JSONB, validation_result JSONB, token_usage JSONB, duration_ms, cost_usd, status, error, timestamp)
- `execution_logs` (id, task_id, process_id FK, event_type, agent, details JSONB, timestamp)
- `loop_iterations` (id, loop_node FK, process_id FK, index, item JSONB, output JSONB, status, attempt, error, started_at, completed_at)
- `artifacts` (id, name, mime_type, size_bytes, hash, storage_path, process_id, task_id, created_by, created_at)
- `process_health` (id, process_id FK, status, stall_code, stall_reason, blocked_nodes JSONB, resolution_proposal, resolution_options JSONB, last_checked)
- All necessary indexes (composite on process+status, unique on task_path per process, unique on agent_id+version, unique on ticket_ref, etc.)
- PG sequence for HITL ticket refs

`004_observer.sql`:
- `observations` (id, process_id FK, task_id, metric_type, value JSONB, agent, timestamp)
- `observer_notes` (id, scope, scope_ref, category, content, severity, evidence JSONB, created_at)
- `observer_actions` (id, name, metric_type, condition, action_type, channels JSONB, message_template, enabled, last_triggered, cooldown_minutes)
- `observer_proposals` (id, type, agent_id, description, evidence JSONB, proposed_change JSONB, status, created_at, approved_by, applied_at)
- Indexes on metric_type+timestamp, scope+category, severity, proposal status

`005_sla.sql`:
- `sla_definitions` (id, protocol_id FK, task_path, deadline_expression, warning_threshold_percent, escalation_channels JSONB, escalation_role)
- `sla_events` (id, process_id FK, task_id, event_type ['warning', 'breach', 'met'], deadline, actual, created_at)
- Indexes on process+event_type

`006_triggers.sql`:
- `notify_task_status_change()` → pg_notify('task_status_changed', ...)
- `notify_hitl_status_change()` → pg_notify('hitl_status_changed', ...)
- `notify_proposal_status_change()` → pg_notify('proposal_status_changed', ...)
- Corresponding triggers on tasks, hitl_requests, observer_proposals

---

### `src/llm/provider.ts` — LLM Provider Interface

```typescript
export interface LlmProvider {
  readonly name: string
  chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse>
  streamChatCompletion?(request: ChatCompletionRequest): AsyncIterable<ChatCompletionChunk>
}
```

#### `azure-openai.ts`
Maps model name → Azure deployment name. Uses `openai` npm SDK with Azure configuration. Handles Azure-specific auth headers.

#### `anthropic.ts`
Uses `@anthropic-ai/sdk`. Maps ChatCompletionRequest to Anthropic Messages API format. Handles tool_use conversion between OpenAI and Anthropic formats.

#### `ollama.ts`
Uses `ollama` npm package. Maps to Ollama chat API. Handles model pulling if not available locally.

#### `openai-compatible.ts`
Raw fetch to any OpenAI-compatible endpoint. Configurable base URL and auth. Covers vLLM, TGI, LiteLLM, any custom server.

#### `factory.ts`
```typescript
export function createLlmProvider(config: AppConfig): LlmProvider
export function createLlmProviderForAgent(agentConfig: unknown, defaultConfig: AppConfig): LlmProvider
```

---

### `src/agent/executor.ts` — Hermes Agent Executor

```typescript
export class AgentExecutor {
  constructor(private llmProvider: LlmProvider, private toolRegistry: ToolRegistry)

  async execute(message: string, options: AgentExecutionOptions): Promise<AgentExecutionResult>
}
```

Wraps `@nousresearch/hermes-agent`, passing configured LLM provider and tool registry. Implements ReAct loop: message → LLM → if tool calls: execute tools, append results, loop → if text: return. Max turns safety limit (default: 10).

---

### `src/rag/` — RAG Pipeline

#### `connectors/connector.ts`
```typescript
export interface RagConnector {
  readonly sourceType: string
  listDocuments(options?: ListOptions): AsyncIterable<RawDocument>
  getDocument(sourceId: string): Promise<RawDocument | null>
  watchChanges?(callback: (change: DocumentChange) => void): void
}
```

#### `connectors/sharepoint.ts`
SharePoint connector via Microsoft Graph API. Enumerates sites and document libraries, lists files, downloads content. Constructor takes tenant ID + site ID(s). Uses `@microsoft/microsoft-graph-client` + `@azure/identity`. Supports delta queries for incremental sync.

#### `connectors/onedrive.ts`
OneDrive connector via Microsoft Graph API. Supports both personal drives (OneDrive) and business drives (OneDrive for Business). Constructor takes user principal name or drive ID. Discovery flow: list available drives → enumerate files per drive. Delta queries for incremental sync. Shares auth config with SharePoint connector (same Graph API credentials).

#### `connectors/mcp-adapter.ts`
Wraps any MCP server as a RagConnector. Translates MCP resource protocol to RagConnector interface.

#### `pipeline.ts`
```typescript
export class IngestionPipeline {
  constructor(chunker: DocumentChunker, embedder: EmbeddingProvider, store: DocumentStore)
  async ingest(connector: RagConnector): Promise<IngestResult>
  async ingestDocument(doc: RawDocument): Promise<void>
  async removeDocument(sourceType: string, sourceId: string): Promise<void>
  async syncConnector(connector: RagConnector): Promise<SyncResult>
}
```
Pipeline: document → chunk (recursive text splitter, ~512 tokens, ~50 token overlap, split on paragraph > sentence > word boundaries, token estimation: 1 char ≈ 0.25 tokens EN / 0.5 tokens CS) → hash check for dedup → embed each chunk → upsert into PostgreSQL.

#### `retriever.ts`
```typescript
export class Retriever {
  constructor(embedder: EmbeddingProvider, store: DocumentStore)
  async retrieve(query: string, options?: { topK?: number; scoreThreshold?: number; sourceTypes?: string[] }): Promise<RetrievedChunk[]>
}
```
Embed query → pgvector cosine similarity → return top-K above threshold.

#### `context-builder.ts`
```typescript
export class RagContextBuilder {
  constructor(retriever: Retriever, memoryStore: MemoryStore)
  async buildContext(userId: string, message: string): Promise<string>
}
```
Builds full context for agent prompt. Priority order (highest first):
1. Recent turns (last 10) — conversational continuity
2. User memories from vector search (top 5) — personal context
3. RAG document chunks (top 10) — organizational knowledge

Sections delimited: `## Recent Conversation`, `## Your Memory`, `## Relevant Documents`. Total capped at 8000 tokens (configurable). Truncation order: documents first, then memories, then turns.

---

### `src/gateway/` — Messaging Gateway

#### `gateway.ts`
```typescript
export interface MessagingGateway {
  readonly platform: string
  start(): Promise<void>
  stop(): Promise<void>
  onMessage(handler: (msg: InboundMessage) => Promise<void>): void
  onCallback?(handler: (callback: CallbackQuery) => Promise<void>): void
  sendMessage(msg: OutboundMessage): Promise<string>
  sendTypingIndicator(chatId: string): Promise<void>
  editMessage?(chatId: string, messageId: string, text: string): Promise<void>
}
```

#### `telegram.ts`
Telegram Gateway API. Webhook-based (HTTPS). Supports text, voice, photos, documents, video, inline keyboards, callback queries. Typing indicator refresh every 4s. Message split at 4096 chars. MarkdownV2 escaping.

#### `teams.ts`
Microsoft Bot Framework SDK (`botbuilder`). Optional Entra ID (Azure AD) JWT validation — when `entraTenantId` is configured, validates tokens and maps Azure AD user to MindBase user. Adaptive Cards for HITL approvals. Proactive messaging via conversation references stored in DB.

#### `webhook.ts`
Generic HTTP endpoint. Accepts POST with `{ chatId, text, mediaUrl? }`. Returns `{ messageId, response }`. For testing and custom integrations.

#### `message-router.ts`
```typescript
export class MessageRouter {
  constructor(gateway: MessagingGateway, chatHandler: ChatHandler, protocolHandler: ProtocolHandler, db: DatabaseQueries)
  async handleMessage(msg: InboundMessage): Promise<void>
}
```

Pipeline:
1. Resolve user (lookup by platformId, bootstrap first user as admin)
2. Parse commands (regex: `/command subcommand arg1 arg2 --key=val`)
3. If command → route to handler
4. If not → check protocol awareness (does message match a registered protocol?)
5. Handle media if present (download, transcribe voice)
6. Build RAG + memory context
7. Show typing indicator
8. Execute via AgentExecutor
9. Format and send response
10. Save turns to memory
11. Update session + last_active

Commands: `/newchat`, `/process start|status|list|cancel|resume|migrate`, `/approve`, `/reject`, `/edit`, `/resolve`, `/observe`, `/agents`, `/protocol list|author|import`, `/schedule`, `/proposals list|approve|reject`

---

### `src/protocol/types.ts` — Protocol Types

```typescript
export interface ProtocolTemplate {
  protocolId: string
  version: string
  name: string
  description?: string
  triggerDescription?: string
  config: ProtocolConfig
  inputs: JsonSchema
  definitions?: Record<string, JsonSchema>
  fragments?: Record<string, FragmentDefinition>
  nodes: ProtocolNode[]
  outputAssembly?: OutputAssembly
  migrationFrom?: MigrationSpec
  sla?: SlaDefinition[]
}

export interface ProtocolConfig {
  maxRetries: number
  retryStrategy: 'feedback_loop' | 'simple_retry'
  timeoutPerTaskSeconds: number
  parallelExecution: boolean          // when true, independent tasks run concurrently
  maxParallelTasks?: number           // override system default
  onFailure: 'block_branch' | 'fail_process'
}

export interface SlaDefinition {
  taskPath: string                    // "*" for process-level SLA
  deadlineExpression: string          // e.g., "addHours(process.startedAt, 24)"
  warningThresholdPercent: number     // e.g., 80
  escalationChannels: string[]
  escalationRole?: string
}

// Six node types
export type ProtocolNode =
  | TaskNode | GateNode | LoopNode | SubProcessNode
  | HitlNode | CheckpointNode | FragmentRefNode

interface BaseNode {
  id: string
  name: string
  dependsOn: string[]                 // "|" for OR deps: "a|b|c"
  enabled?: boolean
}

export interface TaskNode extends BaseNode {
  type: 'task'
  agent: string
  promptTemplate: string
  inputMapping: Record<string, string>
  outputSchema: JsonSchema
  hitl?: HitlConfig | null
  maxRetries?: number
}

export interface CheckpointNode extends BaseNode {
  type: 'checkpoint'
  checkpoint: CheckpointDefinition
}

export interface GateNode extends BaseNode {
  type: 'gate'
  condition: GateCondition
}

export interface LoopNode extends BaseNode {
  type: 'loop'
  iterateOver: string
  as: string
  taskTemplate: Omit<TaskNode, 'id' | 'dependsOn' | 'type'>
  errorPolicy: 'fail_fast' | 'continue_on_error'
}

export interface SubProcessNode extends BaseNode {
  type: 'subprocess'
  protocolRef: string
  protocolVersion?: string
  inputMapping: Record<string, string>
  outputMapping: Record<string, string>
}

export interface HitlNode extends BaseNode {
  type: 'hitl'
  hitlConfig: HitlConfig
}

export interface FragmentRefNode extends BaseNode {
  type: 'fragment_ref'
  fragment: string
  prefix: string
  inputs: Record<string, string>
}

export interface CheckpointDefinition {
  id: string
  name: string
  type: 'quality_gate' | 'compliance_check' | 'approval' | 'validation'
  policy: 'strict' | 'retry' | 'auto_approve' | 'skip_with_audit'
  criteria: CheckpointCriteria
  maxRetries?: number
  retryFeedbackTemplate?: string
  escalation?: EscalationConfig
}

export interface CheckpointCriteria {
  outputSchema?: Record<string, unknown>
  rules?: CheckpointRule[]
  llmAssessment?: {
    prompt: string
    passCriteria: string
    assessorAgent?: string
  }
}

export interface CheckpointRule {
  expression: string
  errorMessage: string
  severity: 'error' | 'warning'
}

export interface EscalationConfig {
  channels: string[]
  role: string
  message: string
  timeoutHours?: number
}

export interface HitlConfig {
  type: 'approval' | 'approval_with_edit' | 'input_required' | 'review'
  channels: string[]
  message: string
  roleRequired?: string
  minApprovals?: number
  editableFields?: string[]
  presentData?: string[]             // JSONPath refs to data shown to reviewer
  inputSchema?: JsonSchema
  timeoutHours?: number
  onTimeout: 'pause' | 'escalate' | 'auto_approve' | 'fail'
}

export interface GateCondition {
  evaluate?: string
  routes?: Record<string, GateRoute>
  rules?: GateRule[]
  computed?: Record<string, string>
}

export interface GateRoute {
  action: 'continue' | 'enable' | 'fail'  // enable = re-enable disabled nodes listed in `nodes`
  nodes?: string[]
  reason?: string
}

export interface GateRule {
  when: Record<string, unknown> | { default: true }
  then: GateRoute
}

export interface FragmentDefinition {
  description: string
  inputs: string[]
  nodes: ProtocolNode[]
}

export interface OutputAssembly {
  finalTask: string
  outputMapping: Record<string, string>
}

export interface MigrationSpec {
  version: string
  taskMapping: Record<string, TaskMigrationRule>
}

export interface TaskMigrationRule {
  from: string | null
  outputCompatible: boolean
  requiresRerun?: boolean
  mustRun?: boolean
}

export interface ResolutionOption {
  action: 'retry_with_hint' | 'manual_output' | 'skip_with_default' | 'revert' | 'abort_branch' | 'abort_process'
  description: string
  hint?: string
  outputSchema?: JsonSchema
  defaultOutput?: unknown
}

export type JsonSchema = Record<string, unknown>
```

---

### `src/protocol/engine.ts` — Process Engine

```typescript
export class ProtocolEngine {
  constructor(
    db: DatabaseQueries,
    agentExecutor: AgentExecutor,
    corridorEngine: CorridorEngine,
    hitlManager: HitlManager,
    observer: Observer,
    slaTracker: SlaTracker,
    workerPool: WorkerPool,
    notifyClient: Client
  )

  async startProcess(templateId: string, inputs: object, startedBy: string): Promise<string>
  async advanceProcess(processId: string): Promise<void>
  async resolveStall(taskId: string, action: string, data?: unknown): Promise<void>
  async cancelProcess(processId: string): Promise<void>
  async pauseProcess(processId: string): Promise<void>
  async resumeProcess(processId: string): Promise<void>

  async onTaskCompleted(taskId: string, processId: string): Promise<void>
  async onTaskFailed(taskId: string, processId: string): Promise<void>
  async onHitlResponded(hitlId: string, processId: string, status: string): Promise<void>

  async startListening(): Promise<void>   // PG LISTEN/NOTIFY
  async tick(): Promise<void>             // 30s fallback polling
}
```

`startProcess`: load template → expand fragments → validate inputs → create process + tasks + dependency edges → compute SLA deadlines → set initial states → identify independent ready tasks → dispatch to worker pool → trigger first advance.

`advanceProcess`: identify ready tasks → group independent tasks → dispatch batch to worker pool → for each: execute by type → validate output → evaluate checkpoints → handle HITL → store output → check SLA → enqueue newly unblocked → check process completion.

### `src/protocol/corridor.ts` — Corridor Engine

```typescript
export class CorridorEngine {
  constructor(expressionEvaluator, validator, hitlManager, agentExecutor, db)

  async evaluateCheckpoint(checkpoint: CheckpointDefinition, taskOutput: unknown, processState: ProcessState): Promise<CheckpointResult>
  async handleFailure(taskId: string, checkpoint: CheckpointDefinition, result: CheckpointResult, attempt: number): Promise<CheckpointAction>
}

export interface CheckpointResult {
  passed: boolean
  checkpointId: string
  schemaValid: boolean
  ruleResults: { rule: string; passed: boolean; error?: string }[]
  llmAssessment?: { passed: boolean; reasoning: string; score?: number }
  diagnostics: string
}

export type CheckpointAction =
  | { type: 'proceed' }
  | { type: 'retry'; feedback: string }
  | { type: 'escalate'; hitlTicketRef: string }
  | { type: 'skip'; auditEntry: string }
  | { type: 'block'; reason: string }
```

### `src/protocol/sla.ts` — SLA Tracking

```typescript
export class SlaTracker {
  constructor(db: DatabaseQueries, notifier: (channels: string[], message: string) => Promise<void>)

  async computeDeadlines(processId: string, template: ProtocolTemplate): Promise<void>
  async checkDeadlines(): Promise<void>   // called periodically
  async recordEvent(processId: string, taskId: string, type: 'warning' | 'breach' | 'met'): Promise<void>
  async getSlaStatus(processId: string): Promise<SlaStatus>
}
```

### `src/protocol/worker-pool.ts` — Parallel Execution

```typescript
export class WorkerPool {
  constructor(maxConcurrency: number)

  async dispatch(tasks: WorkerTask[]): Promise<WorkerResult[]>
  async dispatchOne(task: WorkerTask): Promise<WorkerResult>
  getActiveTasks(): number
}

export interface WorkerTask {
  taskId: string
  processId: string
  execute: () => Promise<unknown>
}
```

In-process concurrency via Promise pool. PostgreSQL advisory locks prevent double-execution of the same task across pod restarts.

### Remaining protocol files

All kept from previous spec:

- **`expressions.ts`**: Sandboxed evaluator (Proxy-wrapped `new Function()`). Built-in functions: `today()`, `now()`, `daysBetween()`, `addDays()`, `addHours()`, `parseDate()`, `sum()`, `mean()`, `min()`, `max()`, `round()`, `count()`, `filter()`, `map()`, `find()`, `every()`, `some()`, `flatten()`, `contains()`, `startsWith()`, `lower()`, `upper()`, `template()`, `coalesce()`, `ifThen()`, `isNull()`, `isEmpty()`, `typeOf()`.
- **`resolver.ts`**: JSONPath (`$.inputs.*`, `$.nodes.*.output.*`) + template resolution (`{{variable}}`).
- **`validator.ts`**: ajv JSON Schema validation. Human-readable error messages for agent feedback.
- **`prompt-builder.ts`**: Constructs agent prompt: (1) system prompt from registry, (2) process context, (3) task objective with resolved vars, (4) inputs from prior steps, (5) artifacts, (6) previous attempts with errors if retry, (7) required output JSON Schema, (8) RAG context.
- **`queue.ts`**: PG-backed priority queue. `enqueue()`, `dequeue()`, `dequeueBatch(limit)`. Priority: `process.priority * 1000 + taskDepthInGraph`. Advisory lock on dequeue.
- **`hitl.ts`**: Ticket system (`HITL-YYYY-NNNN` via PG sequence). Telegram inline keyboards / Teams Adaptive Cards. Role-based delegation. Timeout handling.
- **`rollback.ts`**: Recursive CTE graph traversal. Mark task `reverted`, recursively block downstream.
- **`stall-detector.ts`**: Diagnose stuck processes. Generate `ResolutionOption[]`.
- **`loader.ts`**: Load templates from DB or file. Expand fragments. Validate: unique IDs, valid deps, no cycles (topological sort), valid JSON Schemas, valid expressions.
- **`fragments.ts`**: Expand `fragment_ref` nodes. Prefix IDs to avoid collisions.
- **`migration.ts`**: Adaptive versioning. Map old outputs to new tasks. Create new process with `migrated_from` link.
- **`authoring.ts`**: Single-shot: text input → LLM generates JSON template → validate with ajv → register in DB. Agent `protocol_author` in registry.
- **`awareness.ts`**: Compare `trigger_description` against user message (embedding similarity). Inject context into agent prompt.

---

### `src/observer/` — Semi-Autonomous Observer

#### `observer.ts` — Core

```typescript
export class Observer {
  constructor(db: DatabaseQueries, agentExecutor: AgentExecutor, config: AppConfig)

  // Metrics recording (called by engine after every task)
  async recordTaskMetrics(task, execution): Promise<void>
  async recordHitlMetrics(request): Promise<void>
  async recordProcessMetrics(process): Promise<void>
  async recordCheckpointMetrics(checkpoint, result): Promise<void>

  // Autonomous actions (no approval needed)
  async autoRetryFailedTask(taskId: string, modifiedParams?: unknown): Promise<void>
  async autoFallbackModel(agentId: string, fallbackModel: string): Promise<void>

  // Periodic analysis (runs on interval)
  async runAnalysisCycle(): Promise<void>

  // Check and execute action rules
  async checkActions(): Promise<void>
}
```

#### `analyzer.ts` — Process Analytics & KPI

```typescript
export class ProcessAnalyzer {
  constructor(db: DatabaseQueries)

  async getProcessKpi(protocolName: string, period?: string): Promise<ProcessKpi>
  async getAgentKpi(agentId: string, period?: string): Promise<AgentKpi>
  async detectBottlenecks(protocolName: string): Promise<BottleneckReport[]>
  async detectAnomalies(period?: string): Promise<AnomalyReport[]>
  async generateReport(scope?: string): Promise<string>
}

export interface BottleneckReport {
  taskPath: string
  avgDurationMs: number
  p95DurationMs: number
  failureRate: number
  suggestion: string
}

export interface AnomalyReport {
  type: 'cost_spike' | 'latency_spike' | 'error_rate_increase' | 'sla_breach_trend'
  description: string
  evidence: Record<string, unknown>
  severity: 'info' | 'warning' | 'critical'
}
```

#### `agent-lifecycle.ts` — Agent Optimization

```typescript
export class AgentLifecycleManager {
  constructor(db: DatabaseQueries, analyzer: ProcessAnalyzer, agentExecutor: AgentExecutor)

  // Analyze agent performance and generate proposals
  async evaluateAgents(): Promise<ObserverProposal[]>

  // Proposal generators
  async proposePromptTuning(agentId: string, errorPatterns: string[]): Promise<ObserverProposal>
  async proposeModelSwap(agentId: string, currentKpi: AgentKpi): Promise<ObserverProposal>
  async proposeNewVariant(agentId: string, hypothesis: string): Promise<ObserverProposal>
  async proposeDecommission(agentId: string, reason: string): Promise<ObserverProposal>
  async proposeCheckpointAdjustment(checkpointId: string, passRate: number): Promise<ObserverProposal>

  // Apply approved proposals
  async applyProposal(proposalId: string): Promise<void>
}
```

How `proposePromptTuning` works: Observer collects error patterns from failed task executions for a specific agent. Sends patterns + current system prompt to an analysis LLM. LLM generates improved prompt. Proposal includes: current prompt, proposed prompt, evidence (error logs, failure rate), expected improvement reasoning.

#### `proposals.ts` — Proposal Management

```typescript
export class ProposalManager {
  constructor(db: DatabaseQueries, hitlManager: HitlManager)

  async submit(proposal: ObserverProposal): Promise<string>  // creates HITL ticket
  async onApproved(proposalId: string, approvedBy: string): Promise<void>
  async onRejected(proposalId: string, reason?: string): Promise<void>
  async getPending(): Promise<ObserverProposal[]>

  // Listen for proposal approval via PG NOTIFY
  async startListening(notifyClient: Client): Promise<void>
}
```

#### `actions.ts` — Action Rules

```typescript
export class ObserverActions {
  constructor(db: DatabaseQueries, notifier: (channels: string[], message: string) => Promise<void>)

  async checkThresholds(): Promise<void>
  async getActiveRules(): Promise<ObserverActionRule[]>
}

export interface ObserverActionRule {
  name: string
  metricType: string
  condition: string                    // expression
  actionType: 'notify' | 'log_note' | 'auto_retry' | 'auto_fallback'
  channels?: string[]
  messageTemplate?: string
  cooldownMinutes: number
  lastTriggered?: Date
}
```

---

### `src/memory/memory.ts` — Memory System

Hybrid mode only (turns + vector search + salience decay).

```typescript
export class MemoryManager {
  constructor(store: MemoryStore, embedder: EmbeddingProvider)

  async buildMemoryContext(userId: string, message: string): Promise<string>
  async saveConversationTurn(userId: string, role: string, content: string): Promise<void>
  async startDecaySweep(intervalMs?: number): void

  // Semantic detection for memory extraction
  private shouldExtractMemory(content: string): boolean
  // Regex: /\b(my|i am|i'm|i prefer|remember|always|never|můj|jsem|preferuji|pamatuj|vždycky|nikdy)\b/i
}
```

Decay: `UPDATE memories SET salience = salience * 0.98 WHERE created_at < NOW() - INTERVAL '1 day'`. Delete where `salience < 0.1`. Accessed memories reset `salience` to 1.0.

---

### `src/api/server.ts` — HTTP API

Fastify with built-in JSON Schema validation on routes.

| Method | Path | Description |
|---|---|---|
| POST | /api/v1/process/start | Start process `{ protocolName, version?, inputs, startedBy }` |
| GET | /api/v1/process/:id | Process status + SLA |
| GET | /api/v1/process/:id/tasks | List tasks |
| POST | /api/v1/hitl/:ticket_ref | Respond `{ action, response?, respondedBy }` |
| GET | /api/v1/protocols | List templates |
| POST | /api/v1/protocol/author | Authoring `{ input, inputType }` → template |
| POST | /api/v1/documents/ingest | Trigger ingestion `{ connectorType, config }` |
| GET | /api/v1/documents/search | Semantic search `{ query, topK?, sourceTypes? }` |
| GET | /api/v1/agents | List agents |
| PUT | /api/v1/agents/:id | Update agent config |
| GET | /api/v1/observer/kpi/:protocol | Process KPI |
| GET | /api/v1/observer/proposals | Pending proposals |
| POST | /api/v1/observer/proposals/:id | Approve/reject `{ action, reason? }` |
| GET | /api/v1/health | Health check |
| GET | /api/v1/metrics | Prometheus format |

Auth: `X-API-Key` header. Optional Entra ID JWT when configured.

---

### `src/scheduler/scheduler.ts`

Poll loop every 60s. `getDue()` → for each: `agentExecutor.execute(task.prompt)` → send result via gateway → compute next run via cron expression → `updateNextRun()`.

---

### `src/users/users.ts`

`resolveUser(platformId, platform)` — find or create user. First user auto-bootstrapped as admin. `hasRole(userId, role)` — role hierarchy: admin > user > viewer.

---

## KUBERNETES DEPLOYMENT

### Azure AKS

```
Resource Group: rg-mindbase-enterprise-showcase
Location: West Europe

Resources:
├── AKS Cluster: aks-mindbase (Standard_D2s_v3, 1-3 nodes)
│   └── Namespace: mindbase
├── Azure Database for PostgreSQL Flexible Server: pg-mindbase
│   ├── pgvector extension enabled
│   └── SKU: Burstable B1ms
├── Container Registry: crmindbase
└── Key Vault: kv-mindbase
```

### Helm values-onprem.yaml (H100 offline)

```yaml
postgresql:
  external: false
  deploy: true

llm:
  provider: openai_compatible
  endpoint: http://vllm-service:8000/v1
  model: ""                           # set at deploy time

embedding:
  provider: ollama
  endpoint: http://ollama-service:11434
  model: nomic-embed-text
  dimensions: 768

gpu:
  enabled: true
  nodeSelector:
    nvidia.com/gpu: "true"
  resources:
    limits:
      nvidia.com/gpu: 1
```

---

## TUI SETUP WIZARD (`scripts/setup.ts`)

Uses `@inquirer/prompts`, `chalk`, `ora`.

**Welcome screen**:
```
 ███╗   ███╗██╗███╗   ██╗██████╗ ██████╗  █████╗ ███████╗███████╗
 ████╗ ████║██║████╗  ██║██╔══██╗██╔══██╗██╔══██╗██╔════╝██╔════╝
 ██╔████╔██║██║██╔██╗ ██║██║  ██║██████╔╝███████║███████╗█████╗
 ██║╚██╔╝██║██║██║╚██╗██║██║  ██║██╔══██╗██╔══██║╚════██║██╔══╝
 ██║ ╚═╝ ██║██║██║ ╚████║██████╔╝██████╔╝██║  ██║███████║███████╗
 ╚═╝     ╚═╝╚═╝╚═╝  ╚═══╝╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚══════╝╚══════╝
                                                    enterprise v5

 Welcome to MindBase Enterprise — your AI operating platform.

 This wizard will configure your instance in a few minutes.
```

**Wizard flow**: Mode selection (QuickStart / Advanced / From Export) → Requirements check → Feature selection (platform, memory, protocol engine, optional features) → API keys → Database config + test → Schema migration → Agent registry seed → CLAUDE.md personalization → Service summary.

---

## DEPENDENCIES

```json
{
  "dependencies": {
    "@nousresearch/hermes-agent": "latest",
    "pg": "^8.13",
    "pgvector": "^0.2",
    "ajv": "^8.17",
    "fastify": "^5.1",
    "pino": "^9.5",
    "pino-pretty": "^13.0",
    "openai": "^4.75",
    "@anthropic-ai/sdk": "^0.35",
    "ollama": "^0.5",
    "dotenv": "^16.4",
    "@microsoft/microsoft-graph-client": "^3.0",
    "@azure/identity": "^4.5",
    "cron-parser": "^4.9",
    "@inquirer/prompts": "^7.2",
    "chalk": "^5.3",
    "ora": "^8.1"
  },
  "devDependencies": {
    "typescript": "^5.7",
    "tsx": "^4.19",
    "@types/node": "^22",
    "@types/pg": "^8.11",
    "vitest": "^2.1"
  },
  "optionalDependencies": {
    "botbuilder": "^4.23",
    "botframework-connector": "^4.23"
  }
}
```

---

## BUILD ORDER

1. `.gitignore`, `package.json`, `tsconfig.json`, `Dockerfile`, `.dockerignore`
2. `src/types.ts`
3. `src/logger.ts`
4. `src/config.ts`
5. `src/db/migrations/001_core.sql` → `002_rag.sql` → `003_protocol.sql` → `004_observer.sql` → `005_sla.sql` → `006_triggers.sql`
6. `src/db/connection.ts`
7. `src/db/queries/*.ts` (all 11 query files)
8. `src/llm/provider.ts` → `azure-openai.ts` → `anthropic.ts` → `ollama.ts` → `openai-compatible.ts` → `factory.ts`
9. `src/rag/types.ts` → `embeddings.ts` → `chunker.ts` → `connectors/connector.ts` → `connectors/sharepoint.ts` → `connectors/onedrive.ts` → `connectors/mcp-adapter.ts` → `pipeline.ts` → `retriever.ts` → `context-builder.ts`
10. `src/agent/types.ts` → `tools.ts` → `registry.ts` → `executor.ts`
11. `src/memory/types.ts` → `memory.ts`
12. `src/users/users.ts`
13. `src/gateway/types.ts` → `gateway.ts` → `telegram.ts` → `teams.ts` → `webhook.ts` → `message-router.ts`
14. `src/protocol/types.ts` → `expressions.ts` → `resolver.ts` → `validator.ts` → `prompt-builder.ts` → `queue.ts` → `fragments.ts` → `loader.ts` → `corridor.ts` → `hitl.ts` → `rollback.ts` → `stall-detector.ts` → `sla.ts` → `worker-pool.ts` → `migration.ts` → `authoring.ts` → `awareness.ts` → `engine.ts`
15. `src/observer/types.ts` → `actions.ts` → `analyzer.ts` → `agent-lifecycle.ts` → `proposals.ts` → `observer.ts`
16. `src/scheduler/scheduler.ts`
17. `src/api/middleware/auth.ts` → `routes/*.ts` (all 7) → `server.ts`
18. `src/index.ts`
19. `CLAUDE.md`
20. `.env.example`
21. `protocols/sample-process.json` + `protocols/sample-process-with-corridor.json` + `protocols/fragments/approval-chain.json`
22. `scripts/setup.ts` → `migrate.ts` → `seed.ts` → `ingest.ts`
23. `k8s/helm/mindbase/**`
24. `k8s/azure/**`
25. `tests/**`
26. `npm install` → `npm run build` → `npm run typecheck` → `npm test`

---

## KNOWN GOTCHAS

1. **pgvector dimensions**: HNSW index dimension must match embedding model. Switching models = reindex + re-embed.
2. **PG LISTEN/NOTIFY**: Not persistent. If listener disconnects, notifications lost. 30s polling fallback.
3. **Hermes stability**: Verify before committing. Custom ReAct loop (~150 lines) as fallback.
4. **Telegram Gateway API**: Requires publicly accessible webhook URL. In K8S use Ingress.
5. **Azure OpenAI**: Uses deployment names, not model names. Provider must map.
6. **Parallel execution mutex**: Advisory locks on task dequeue prevent double-execution.
7. **Expression safety**: Never raw `eval()`. Proxy-wrapped `new Function()` only.
8. **Circular deps**: Loader must detect via topological sort.
9. **Subprocess depth**: Max 5 to prevent infinite nesting.
10. **HITL timeout races**: PG advisory locks for atomic operations.
11. **JSON from agents**: Strip markdown fences, extract JSON robustly.
12. **Checkpoint ordering**: Must be explicit nodes in dependency graph.
13. **K8S secrets**: Never in ConfigMaps. Use K8S Secrets or Key Vault CSI.
14. **Offline H100**: Pre-pull all images. No internet in offline mode.
15. **Observer proposal cycles**: Cooldown prevents proposing same change repeatedly.
16. **SLA deadline computation**: Use expression evaluator with process start time as context.
17. **Fragment ID collisions**: Validate after expansion.
18. **Migration compatibility**: Validate old output against new schema.
19. **Artifact storage**: Use PV path or Azure Blob. Store path reference in DB, not binary.
20. **Entra ID JWT validation**: Validate issuer, audience, and signature. Cache JWKS.
21. **Worker pool backpressure**: If all workers busy, new tasks wait in PG queue.

---

## TESTING STRATEGY

**Unit tests** (Vitest):
- expressions, validator, resolver, corridor (all policies), chunker, queue, sla, worker-pool

**Integration tests** (PostgreSQL in Docker via testcontainers):
- Full process execution (start → advance → complete)
- Parallel execution (independent tasks run concurrently)
- Corridor enforcement (all 4 policies)
- HITL flow (create → respond → continue)
- Rollback (revert → downstream blocked)
- SLA tracking (warning → breach → escalation)
- Observer proposals (create → approve → apply)
- RAG pipeline (ingest → search → retrieve)

**Fixtures**: test-protocol.json, test-protocol-with-corridor.json, test-protocol-parallel.json, test-agents.json

---

## PACKAGE.JSON SCRIPTS

```json
{
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx watch src/index.ts",
    "setup": "tsx scripts/setup.ts",
    "migrate": "tsx scripts/migrate.ts",
    "seed": "tsx scripts/seed.ts",
    "ingest": "tsx scripts/ingest.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "docker:build": "docker build -t mindbase-enterprise .",
    "helm:install": "helm install mindbase k8s/helm/mindbase",
    "helm:upgrade": "helm upgrade mindbase k8s/helm/mindbase"
  }
}
```

---

## CLAUDE.md TEMPLATE

```markdown
# [ASSISTANT_NAME]

You are [USER_NAME]'s enterprise AI assistant on MindBase Enterprise v5.
Connected via [PLATFORM]. Deployed on Kubernetes.

## Personality

Your name is [ASSISTANT_NAME]. Direct, precise, no fluff.
No em dashes. No AI clichés. No sycophancy. Execute, don't explain. If you don't know, say so.

## Environment

- Hermes multi-agent RAG platform
- PostgreSQL + pgvector
- RAG sources: SharePoint, OneDrive, MCP adapters
- Protocol Engine with Corridor enforcement + SLA tracking
- Semi-autonomous Observer managing agent fleet
- LLM: [LLM_PROVIDER] / [LLM_MODEL]

## Available Protocols

[PROTOCOL_AWARENESS_BLOCK]

## Commands

/process start|status|list|cancel|resume|migrate
/approve|reject|edit <ticket>
/resolve <task_id> retry|manual|skip|revert|abort
/observe [scope] — Observer insights and KPI
/proposals list|approve|reject — Observer proposals
/agents list — Agent registry
/protocol list|author|import
/schedule add|list|pause|remove
/newchat — Reset session
```

---

## AFTER BUILDING

1. `npm install`
2. `npm run build` — fix TypeScript errors
3. `npm run typecheck`
4. `npm run migrate` — apply all SQL migrations
5. `npm run seed` — agent registry + sample protocols
6. `npm test`
7. Report: file count, feature list, line count
8. Tell user: "Run `npm run setup` for guided configuration, or deploy to AKS with `k8s/azure/deploy.sh`."
