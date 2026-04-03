# MindBase Enterprise v5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build MindBase Enterprise v5 — a full enterprise multi-agent RAG platform with deterministic process orchestration, Telegram/Teams messaging, and Kubernetes deployment.

**Architecture:** TypeScript monolith running on Node.js, PostgreSQL + pgvector as sole data store (raw SQL), custom ReAct agent loop (Hermes fallback), Fastify HTTP API, deployed locally via Docker Compose with Anthropic Claude as LLM provider.

**Tech Stack:** TypeScript 5.7, Node.js 22, PostgreSQL 16 + pgvector, Fastify 5, Vitest 2, Docker Compose, Anthropic SDK, OpenAI SDK (Azure), pino logging.

**Local deployment target:** Docker Compose (PostgreSQL + pgvector + app), Anthropic Claude Max as LLM.

---

## Status Legend
- [ ] = not started
- [x] = complete
- [~] = in progress
- [!] = blocked / issue

---

## Phase 1: Project Scaffolding

### Task 1.1: Initialize project structure

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.dockerignore`
- Create: `Dockerfile`
- Create: `.env.example`

- [x] **Step 1:** Create `package.json` with all dependencies from spec
- [x] **Step 2:** Create `tsconfig.json` (strict mode, ESNext, NodeNext modules)
- [x] **Step 3:** Create `.gitignore` (node_modules, dist, .env, *.js.map)
- [x] **Step 4:** Create `Dockerfile` (multi-stage: build + runtime)
- [x] **Step 5:** Create `.env.example` with all config keys documented
- [x] **Step 6:** `npm install`
- [x] **Step 7:** Verify `npm run build` compiles with zero errors on empty src/

### Task 1.2: Create directory structure

- [x] **Step 1:** Create all src/ subdirectories (db/migrations, db/queries, llm, agent, rag/connectors, gateway, protocol, observer, memory, api/routes, api/middleware, scheduler, users)
- [x] **Step 2:** Create protocols/ subdirectories (fragments, schemas)
- [x] **Step 3:** Create tests/ subdirectories (unit, integration, fixtures)
- [x] **Step 4:** Create scripts/ directory
- [x] **Step 5:** Create k8s/helm/mindbase/templates and k8s/azure directories

---

## Phase 2: Foundation Layer

### Task 2.1: `src/types.ts` — All shared TypeScript types

**Files:**
- Create: `src/types.ts`

- [x] **Step 1:** Write all types from spec: User, Session, InboundMessage, OutboundMessage, InlineButton, CallbackQuery, Memory, Turn, ProcessState, MemoryStore, DocumentStore, DatabaseQueries, RawDocument, DocumentChange, ListOptions, IngestResult, SyncResult, RetrievedChunk, EmbeddingProvider, ChatCompletionRequest, ChatMessage, ChatCompletionResponse, ChatCompletionChunk, ToolCall, ToolDefinition, ToolResult, AgentExecutionResult, AgentExecutionOptions, ToolHandler, ToolRegistry, HitlManager, ChatHandler, ProtocolHandler, SlaStatus, WorkerResult, ParsedCommand, ObserverProposal, ProcessKpi, AgentKpi
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 2.2: `src/logger.ts`

**Files:**
- Create: `src/logger.ts`

- [x] **Step 1:** Pino logger with pino-pretty in dev, structured JSON in prod
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 2.3: `src/config.ts`

**Files:**
- Create: `src/config.ts`

- [x] **Step 1:** `loadConfig()` function reading all env vars with defaults
- [x] **Step 2:** Throw on missing required vars (DATABASE_URL, LLM_API_KEY)
- [x] **Step 3:** `npm run typecheck` — zero errors

---

## Phase 3: Database Layer

### Task 3.1: SQL Migrations

**Files:**
- Create: `src/db/migrations/001_core.sql`
- Create: `src/db/migrations/002_rag.sql`
- Create: `src/db/migrations/003_protocol.sql`
- Create: `src/db/migrations/004_observer.sql`
- Create: `src/db/migrations/005_sla.sql`
- Create: `src/db/migrations/006_triggers.sql`

- [x] **Step 1:** `001_core.sql` — users, sessions, memories (pgvector), turns, scheduled_tasks + HNSW index
- [x] **Step 2:** `002_rag.sql` — documents table with pgvector embedding + HNSW index
- [x] **Step 3:** `003_protocol.sql` — protocol_templates, processes, tasks, task_dependencies, task_queue, hitl_requests, agent_registry, task_executions, execution_logs, loop_iterations, artifacts, process_health + PG sequence for HITL ticket refs
- [x] **Step 4:** `004_observer.sql` — observations, observer_notes, observer_actions, observer_proposals
- [x] **Step 5:** `005_sla.sql` — sla_definitions, sla_events
- [x] **Step 6:** `006_triggers.sql` — NOTIFY triggers for task_status_changed, hitl_status_changed, proposal_status_changed

### Task 3.2: `src/db/connection.ts`

**Files:**
- Create: `src/db/connection.ts`

- [x] **Step 1:** `connectDatabase()`, `getPool()`, `getNotifyClient()`, `runMigrations()` (reads .sql files from migrations/ in order)
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 3.3: Database Query Files (11 files)

**Files:**
- Create: `src/db/queries/users.ts`
- Create: `src/db/queries/sessions.ts`
- Create: `src/db/queries/memory.ts`
- Create: `src/db/queries/processes.ts`
- Create: `src/db/queries/tasks.ts`
- Create: `src/db/queries/hitl.ts`
- Create: `src/db/queries/agents.ts`
- Create: `src/db/queries/audit.ts`
- Create: `src/db/queries/documents.ts`
- Create: `src/db/queries/observer.ts`
- Create: `src/db/queries/scheduler.ts`

- [x] **Step 1:** `users.ts` — getByPlatformId (upsert on conflict), upsert
- [x] **Step 2:** `sessions.ts` — get, upsert, delete
- [x] **Step 3:** `memory.ts` — saveTurn, getRecentTurns, saveMemory, searchMemories (cosine similarity via pgvector `<=>` operator), decayMemories
- [x] **Step 4:** `documents.ts` — upsertChunk, removeBySource, searchByEmbedding, getByHash
- [x] **Step 5:** `processes.ts` — create, get, updateStatus, list, getSlaStatus
- [x] **Step 6:** `tasks.ts` — create, get, getByPath, update, getReady, getByProcess, getIndependentReady (recursive CTE to find parallelizable groups)
- [x] **Step 7:** `hitl.ts` — create, getByTicket, updateResponse, getTimedOut, generateTicketRef (PG sequence HITL-YYYY-NNNN)
- [x] **Step 8:** `agents.ts` — get, getLatestVersion, list, save, updateStatus
- [x] **Step 9:** `audit.ts` — logExecution, logEvent
- [x] **Step 10:** `observer.ts` — record, createNote, getNotes, getActions, createProposal, getProposal, updateProposal, getPendingProposals, getProcessKpi, getAgentKpi
- [x] **Step 11:** `scheduler.ts` — getDue, updateNextRun
- [x] **Step 12:** Create `src/db/index.ts` exporting `createDatabaseQueries(pool)` that assembles all query modules into DatabaseQueries
- [x] **Step 13:** `npm run typecheck` — zero errors

---

## Phase 4: LLM Provider Layer

### Task 4.1: LLM Interfaces and Providers

**Files:**
- Create: `src/llm/provider.ts`
- Create: `src/llm/azure-openai.ts`
- Create: `src/llm/anthropic.ts`
- Create: `src/llm/ollama.ts`
- Create: `src/llm/openai-compatible.ts`
- Create: `src/llm/factory.ts`

- [x] **Step 1:** `provider.ts` — LlmProvider interface
- [x] **Step 2:** `azure-openai.ts` — uses `openai` SDK with Azure config, deployment name mapping
- [x] **Step 3:** `anthropic.ts` — uses `@anthropic-ai/sdk`, maps ChatCompletionRequest ↔ Anthropic Messages API (including tool_use ↔ function_call conversion)
- [x] **Step 4:** `ollama.ts` — uses `ollama` npm package
- [x] **Step 5:** `openai-compatible.ts` — raw fetch to configurable base URL
- [x] **Step 6:** `factory.ts` — `createLlmProvider(config)`, `createLlmProviderForAgent(agentConfig, defaultConfig)`
- [x] **Step 7:** `npm run typecheck` — zero errors

---

## Phase 5: RAG Pipeline

### Task 5.1: Embeddings

**Files:**
- Create: `src/rag/types.ts`
- Create: `src/rag/embeddings.ts`

- [x] **Step 1:** `types.ts` — RAG-specific types (re-export from main types.ts where needed)
- [x] **Step 2:** `embeddings.ts` — EmbeddingProvider implementations: OpenAI (text-embedding-3-small), Ollama (nomic-embed-text), factory function

### Task 5.2: Chunker

**Files:**
- Create: `src/rag/chunker.ts`

- [x] **Step 1:** `DocumentChunker` class — recursive text splitter (paragraph > sentence > word), ~512 token target, ~50 token overlap, token estimation: EN 1 char ≈ 0.25 tokens, CS 1 char ≈ 0.5 tokens
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 5.3: Connectors

**Files:**
- Create: `src/rag/connectors/connector.ts`
- Create: `src/rag/connectors/sharepoint.ts`
- Create: `src/rag/connectors/onedrive.ts`
- Create: `src/rag/connectors/mcp-adapter.ts`

- [x] **Step 1:** `connector.ts` — RagConnector interface
- [x] **Step 2:** `sharepoint.ts` — Graph API connector, delta queries for incremental sync, uses `@microsoft/microsoft-graph-client` + `@azure/identity`
- [x] **Step 3:** `onedrive.ts` — Graph API connector for personal + business drives, discovery flow
- [x] **Step 4:** `mcp-adapter.ts` — wraps MCP server as RagConnector
- [x] **Step 5:** `npm run typecheck` — zero errors

### Task 5.4: Pipeline, Retriever, Context Builder

**Files:**
- Create: `src/rag/pipeline.ts`
- Create: `src/rag/retriever.ts`
- Create: `src/rag/context-builder.ts`

- [x] **Step 1:** `pipeline.ts` — IngestionPipeline (ingest, ingestDocument, removeDocument, syncConnector) — hash dedup, chunk, embed, upsert
- [x] **Step 2:** `retriever.ts` — Retriever.retrieve() — embed query → pgvector cosine similarity → top-K above threshold
- [x] **Step 3:** `context-builder.ts` — RagContextBuilder.buildContext() — recent turns + user memories + RAG chunks, 8000 token cap, priority truncation order
- [x] **Step 4:** `npm run typecheck` — zero errors

---

## Phase 6: Agent Executor

### Task 6.1: Agent Types, Tools, Registry

**Files:**
- Create: `src/agent/types.ts`
- Create: `src/agent/tools.ts`
- Create: `src/agent/registry.ts`

- [x] **Step 1:** `types.ts` — agent-specific types
- [x] **Step 2:** `tools.ts` — built-in tool definitions (search_knowledge, get_process_state, create_artifact, delegate) + ToolRegistry implementation
- [x] **Step 3:** `registry.ts` — AgentRegistryService (load from DB, version pinning, lifecycle management)
- [x] **Step 4:** `npm run typecheck` — zero errors

### Task 6.2: `src/agent/executor.ts` — Custom ReAct Loop

**Files:**
- Create: `src/agent/executor.ts`

- [x] **Step 1:** Check if `@nousresearch/hermes-agent` is available on npm
- [x] **Step 2:** Implement `AgentExecutor` with custom ReAct loop (~150 lines): message → build messages array → LLM call → if tool_calls: execute via ToolRegistry, append results, loop → if stop: return text. Max turns safety limit (10). Streaming-capable.
- [x] **Step 3:** `AgentExecutor` interface matches spec exactly: `execute(message, options): Promise<AgentExecutionResult>`
- [x] **Step 4:** `npm run typecheck` — zero errors

---

## Phase 7: Memory System

### Task 7.1: Memory Manager

**Files:**
- Create: `src/memory/types.ts`
- Create: `src/memory/memory.ts`

- [x] **Step 1:** `types.ts` — memory-specific types
- [x] **Step 2:** `memory.ts` — MemoryManager: buildMemoryContext, saveConversationTurn, startDecaySweep, shouldExtractMemory (regex-based detection in CZ/EN)
- [x] **Step 3:** Decay: salience *= 0.98 for memories older than 1 day, delete where salience < 0.1, reset accessed to 1.0
- [x] **Step 4:** `npm run typecheck` — zero errors

---

## Phase 8: Messaging Gateway

### Task 8.1: Gateway Interface and Adapters

**Files:**
- Create: `src/gateway/types.ts`
- Create: `src/gateway/gateway.ts`
- Create: `src/gateway/telegram.ts`
- Create: `src/gateway/teams.ts`
- Create: `src/gateway/webhook.ts`

- [x] **Step 1:** `types.ts` + `gateway.ts` — MessagingGateway interface
- [x] **Step 2:** `telegram.ts` — Telegram Gateway API via HTTPS + webhooks, typing indicator (refresh every 4s), 4096 char split, MarkdownV2 escaping, inline keyboards, voice/photo/document support
- [x] **Step 3:** `teams.ts` — Bot Framework SDK (botbuilder optional dep), Entra ID JWT validation when configured, Adaptive Cards for HITL, proactive messaging
- [x] **Step 4:** `webhook.ts` — Fastify route accepting POST `{chatId, text, mediaUrl?}`, returns `{messageId, response}`
- [x] **Step 5:** `npm run typecheck` — zero errors

### Task 8.2: `src/gateway/message-router.ts`

**Files:**
- Create: `src/gateway/message-router.ts`

- [x] **Step 1:** MessageRouter: resolve user → parse commands (regex `/command subcommand arg --key=val`) → route or handle → media download/transcription → RAG context → typing → AgentExecutor → format + send → save turns → update session
- [x] **Step 2:** All commands: /newchat, /process, /approve, /reject, /edit, /resolve, /observe, /agents, /protocol, /schedule, /proposals
- [x] **Step 3:** `npm run typecheck` — zero errors

---

## Phase 9: Protocol Engine (Largest Phase)

### Task 9.1: Protocol Types

**Files:**
- Create: `src/protocol/types.ts`

- [x] **Step 1:** All protocol types: ProtocolTemplate, ProtocolConfig, SlaDefinition, ProtocolNode (6 types), TaskNode, CheckpointNode, GateNode, LoopNode, SubProcessNode, HitlNode, FragmentRefNode, CheckpointDefinition, CheckpointCriteria, CheckpointRule, EscalationConfig, HitlConfig, GateCondition, GateRoute, GateRule, FragmentDefinition, OutputAssembly, MigrationSpec, TaskMigrationRule, ResolutionOption, JsonSchema
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.2: Expressions Evaluator

**Files:**
- Create: `src/protocol/expressions.ts`

- [x] **Step 1:** Sandboxed evaluator via Proxy-wrapped `new Function()`. Built-ins: today, now, daysBetween, addDays, addHours, parseDate, sum, mean, min, max, round, count, filter, map, find, every, some, flatten, contains, startsWith, lower, upper, template, coalesce, ifThen, isNull, isEmpty, typeOf
- [x] **Step 2:** Context injection (process vars, node outputs) via Proxy
- [x] **Step 3:** `npm run typecheck` — zero errors

### Task 9.3: Resolver

**Files:**
- Create: `src/protocol/resolver.ts`

- [x] **Step 1:** InputResolver: JSONPath resolution (`$.inputs.*`, `$.nodes.*.output.*`) + template strings (`{{variable}}`) against ProcessState
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.4: Validator

**Files:**
- Create: `src/protocol/validator.ts`

- [x] **Step 1:** ajv JSON Schema validation wrapper, human-readable error messages for agent feedback
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.5: Prompt Builder

**Files:**
- Create: `src/protocol/prompt-builder.ts`

- [x] **Step 1:** `buildAgentPrompt()`: (1) system prompt from registry, (2) process context, (3) task objective + resolved vars, (4) inputs from prior steps, (5) artifacts, (6) previous attempt errors if retry, (7) required output JSON Schema, (8) RAG context
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.6: Priority Queue

**Files:**
- Create: `src/protocol/queue.ts`

- [x] **Step 1:** PG-backed priority queue: enqueue, dequeue, dequeueBatch(limit). Priority = process.priority * 1000 + taskDepthInGraph. Advisory lock on dequeue.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.7: Fragment Expansion

**Files:**
- Create: `src/protocol/fragments.ts`

- [x] **Step 1:** `expandFragmentRefs()` — resolves fragment_ref nodes, prefixes IDs to avoid collisions, validates no duplicates after expansion
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.8: Template Loader

**Files:**
- Create: `src/protocol/loader.ts`

- [x] **Step 1:** Load from DB or .json file → expand fragments → validate: unique IDs, valid deps, no cycles (topological sort), valid JSON Schemas, valid expressions
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.9: HITL Manager

**Files:**
- Create: `src/protocol/hitl.ts`

- [x] **Step 1:** HitlManager: createRequest (creates ticket HITL-YYYY-NNNN, sends to channels), handleResponse, checkTimeouts, delegateTicket
- [x] **Step 2:** Telegram: inline keyboard buttons (Approve/Reject/Edit). Teams: Adaptive Card.
- [x] **Step 3:** Timeout handling per onTimeout policy (pause/escalate/auto_approve/fail)
- [x] **Step 4:** `npm run typecheck` — zero errors

### Task 9.10: Rollback

**Files:**
- Create: `src/protocol/rollback.ts`

- [x] **Step 1:** Recursive CTE to traverse dependency graph downstream. Mark task `reverted`, block all downstream tasks.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.11: Stall Detector

**Files:**
- Create: `src/protocol/stall-detector.ts`

- [x] **Step 1:** Diagnose stuck processes (timeout, HITL waiting, max retries hit). Generate ResolutionOption[]: retry_with_hint, manual_output, skip_with_default, revert, abort_branch, abort_process
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.12: Corridor Engine

**Files:**
- Create: `src/protocol/corridor.ts`

- [x] **Step 1:** CorridorEngine.evaluateCheckpoint(): schema validation (ajv) + rule expressions + optional LLM assessment
- [x] **Step 2:** handleFailure(): strict (block + escalate) | retry (reset task to ready with feedback) | auto_approve (log warning) | skip_with_audit (audit entry)
- [x] **Step 3:** `npm run typecheck` — zero errors

### Task 9.13: SLA Tracker

**Files:**
- Create: `src/protocol/sla.ts`

- [x] **Step 1:** SlaTracker: computeDeadlines (expression evaluator with process start time), checkDeadlines (periodic), recordEvent, getSlaStatus
- [x] **Step 2:** Warning at configurable threshold (default 80% elapsed), breach escalation via channels
- [x] **Step 3:** `npm run typecheck` — zero errors

### Task 9.14: Worker Pool

**Files:**
- Create: `src/protocol/worker-pool.ts`

- [x] **Step 1:** WorkerPool: in-process Promise pool with configurable maxConcurrency. dispatch(tasks[]) runs all concurrently up to limit. PG advisory locks prevent double-execution.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.15: Process Migration

**Files:**
- Create: `src/protocol/migration.ts`

- [x] **Step 1:** Adaptive versioning: map old task outputs to new tasks via MigrationSpec.taskMapping. Create new process with `migrated_from` link. Skip tasks marked outputCompatible. Mark requiresRerun tasks as ready.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.16: Protocol Authoring

**Files:**
- Create: `src/protocol/authoring.ts`

- [x] **Step 1:** Single-shot: text → LLM generates JSON template → validate with ajv + loader → register in DB. Uses `protocol_author` agent from registry.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.17: Protocol Awareness

**Files:**
- Create: `src/protocol/awareness.ts`

- [x] **Step 1:** Compare user message against `trigger_description` of all active protocols (embedding similarity). Inject matching protocol context into agent prompt.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 9.18: Protocol Engine (Core)

**Files:**
- Create: `src/protocol/engine.ts`

- [x] **Step 1:** ProtocolEngine class with full constructor (db, agentExecutor, corridorEngine, hitlManager, observer, slaTracker, workerPool, notifyClient)
- [x] **Step 2:** startProcess(): load + validate template → expand fragments → create process/tasks/deps → compute SLA deadlines → identify ready tasks → dispatch to workerPool
- [x] **Step 3:** advanceProcess(): identify ready tasks → group independent → dispatch batch → execute by node type → validate output → checkpoint → HITL → store output → SLA check → enqueue newly ready → check completion
- [x] **Step 4:** Task execution by type: `task` (AgentExecutor), `gate` (expression eval → route), `loop` (iterate, execute taskTemplate per item), `subprocess` (startProcess recursively, max depth 5), `hitl` (createRequest), `checkpoint` (evaluateCheckpoint)
- [x] **Step 5:** startListening(): PG LISTEN on task_status_changed, hitl_status_changed, proposal_status_changed
- [x] **Step 6:** tick(): 30s fallback polling for missed events
- [x] **Step 7:** resolveStall, cancelProcess, pauseProcess, resumeProcess
- [x] **Step 8:** `npm run typecheck` — zero errors

---

## Phase 10: Observer System

### Task 10.1: Observer Types + Actions

**Files:**
- Create: `src/observer/types.ts`
- Create: `src/observer/actions.ts`

- [x] **Step 1:** `types.ts` — observer-specific types
- [x] **Step 2:** `actions.ts` — ObserverActions: load rules from DB, checkThresholds (evaluate condition expressions), trigger notify/log_note/auto_retry/auto_fallback with cooldown
- [x] **Step 3:** `npm run typecheck` — zero errors

### Task 10.2: Analyzer

**Files:**
- Create: `src/observer/analyzer.ts`

- [x] **Step 1:** ProcessAnalyzer: getProcessKpi, getAgentKpi, detectBottlenecks (p95 duration + failure rate per task_path), detectAnomalies (cost_spike, latency_spike, error_rate_increase, sla_breach_trend), generateReport
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 10.3: Agent Lifecycle Manager

**Files:**
- Create: `src/observer/agent-lifecycle.ts`

- [x] **Step 1:** AgentLifecycleManager: evaluateAgents → generate proposals
- [x] **Step 2:** proposePromptTuning: collect error patterns from failed executions → LLM generates improved prompt → proposal with diff
- [x] **Step 3:** proposeModelSwap, proposeNewVariant, proposeDecommission, proposeCheckpointAdjustment, applyProposal
- [x] **Step 4:** `npm run typecheck` — zero errors

### Task 10.4: Proposal Manager + Core Observer

**Files:**
- Create: `src/observer/proposals.ts`
- Create: `src/observer/observer.ts`

- [x] **Step 1:** `proposals.ts` — ProposalManager: submit (creates HITL ticket), onApproved, onRejected, getPending, startListening (PG NOTIFY)
- [x] **Step 2:** `observer.ts` — Observer: recordTaskMetrics, recordHitlMetrics, recordProcessMetrics, recordCheckpointMetrics (autonomous), autoRetryFailedTask, autoFallbackModel, runAnalysisCycle (calls analyzer + lifecycle manager), checkActions
- [x] **Step 3:** `npm run typecheck` — zero errors

---

## Phase 11: Users + Scheduler

### Task 11.1: Users

**Files:**
- Create: `src/users/users.ts`

- [x] **Step 1:** resolveUser(platformId, platform) — find or create, first user bootstrapped as admin. hasRole(userId, role) — hierarchy: admin > user > viewer.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 11.2: Scheduler

**Files:**
- Create: `src/scheduler/scheduler.ts`

- [x] **Step 1:** Poll loop every 60s. getDue() → execute each via AgentExecutor → send result via gateway → cron-parser for next run → updateNextRun()
- [x] **Step 2:** `npm run typecheck` — zero errors

---

## Phase 12: HTTP API

### Task 12.1: Auth Middleware + Routes

**Files:**
- Create: `src/api/middleware/auth.ts`
- Create: `src/api/routes/processes.ts`
- Create: `src/api/routes/hitl.ts`
- Create: `src/api/routes/protocols.ts`
- Create: `src/api/routes/documents.ts`
- Create: `src/api/routes/agents.ts`
- Create: `src/api/routes/observer.ts`
- Create: `src/api/routes/health.ts`

- [x] **Step 1:** `auth.ts` — X-API-Key header validation, optional Entra ID JWT validation (validate issuer + audience + signature, cache JWKS)
- [x] **Step 2:** `processes.ts` — POST /start, GET /:id, GET /:id/tasks
- [x] **Step 3:** `hitl.ts` — POST /hitl/:ticket_ref (respond)
- [x] **Step 4:** `protocols.ts` — GET list, POST author, POST import
- [x] **Step 5:** `documents.ts` — POST ingest, GET search
- [x] **Step 6:** `agents.ts` — GET list, PUT /:id
- [x] **Step 7:** `observer.ts` — GET /kpi/:protocol, GET /proposals, POST /proposals/:id
- [x] **Step 8:** `health.ts` — GET /health (DB ping + app info), GET /metrics (Prometheus text format)

### Task 12.2: `src/api/server.ts`

**Files:**
- Create: `src/api/server.ts`

- [x] **Step 1:** Fastify server with JSON schema validation on all routes, register auth middleware, register all route plugins under `/api/v1`
- [x] **Step 2:** `npm run typecheck` — zero errors

---

## Phase 13: Entry Point

### Task 13.1: `src/index.ts`

**Files:**
- Create: `src/index.ts`

- [x] **Step 1:** Boot sequence: loadConfig → connectDatabase → runMigrations → create all service instances → start gateway → start API server → start observer interval → start scheduler → start SLA checker → start PG LISTEN → graceful shutdown (SIGINT/SIGTERM)
- [x] **Step 2:** `npm run typecheck` — zero errors
- [x] **Step 3:** `npm run build` — zero errors

---

## Phase 14: Scripts

### Task 14.1: `scripts/migrate.ts`

**Files:**
- Create: `scripts/migrate.ts`

- [x] **Step 1:** CLI: load config → connect → runMigrations → report migrations applied → exit
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 14.2: `scripts/seed.ts`

**Files:**
- Create: `scripts/seed.ts`

- [x] **Step 1:** Seed agent_registry with default agents: `general_assistant` (default), `protocol_author`, `checkpoint_assessor`, `prompt_optimizer`. Seed sample protocols from protocols/*.json.
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 14.3: `scripts/ingest.ts`

**Files:**
- Create: `scripts/ingest.ts`

- [x] **Step 1:** CLI: connector type (sharepoint/onedrive/mcp) + config → IngestionPipeline.ingest() → report result
- [x] **Step 2:** `npm run typecheck` — zero errors

### Task 14.4: `scripts/setup.ts`

**Files:**
- Create: `scripts/setup.ts`

- [x] **Step 1:** TUI wizard with ASCII art banner, @inquirer/prompts, chalk, ora. Steps: mode selection → requirements check → feature selection → API keys → DB config + test → migrate → seed → .env write → CLAUDE.md personalization → summary
- [x] **Step 2:** `npm run typecheck` — zero errors

---

## Phase 15: Protocol Fixtures

### Task 15.1: Sample Protocol Files

**Files:**
- Create: `protocols/sample-process.json`
- Create: `protocols/sample-process-with-corridor.json`
- Create: `protocols/fragments/approval-chain.json`

- [x] **Step 1:** `sample-process.json` — 3-task sequential process (document_review → summary → approval_check), demonstrates basic flow
- [x] **Step 2:** `sample-process-with-corridor.json` — same with a `strict` checkpoint node between tasks
- [x] **Step 3:** `fragments/approval-chain.json` — reusable approval fragment (hitl + checkpoint)
- [x] **Step 4:** Create `tests/fixtures/test-protocol.json`, `test-protocol-with-corridor.json`, `test-protocol-parallel.json`, `test-agents.json`

---

## Phase 16: Unit Tests

### Task 16.1: Unit Test Suite

**Files:**
- Create: `tests/unit/expressions.test.ts`
- Create: `tests/unit/validator.test.ts`
- Create: `tests/unit/resolver.test.ts`
- Create: `tests/unit/corridor.test.ts`
- Create: `tests/unit/chunker.test.ts`
- Create: `tests/unit/sla.test.ts`
- Create: `tests/unit/worker-pool.test.ts`
- Create: `tests/unit/queue.test.ts`

- [x] **Step 1:** `expressions.test.ts` — test all 25+ built-in functions, test Proxy sandbox (no global access), test template strings
- [x] **Step 2:** `validator.test.ts` — test valid/invalid schemas, test human-readable error formatting
- [x] **Step 3:** `resolver.test.ts` — test JSONPath resolution, template string resolution, missing refs
- [x] **Step 4:** `corridor.test.ts` — test all 4 checkpoint policies (strict/retry/auto_approve/skip_with_audit) with mocked dependencies
- [x] **Step 5:** `chunker.test.ts` — test chunk size limits, overlap, paragraph/sentence/word splitting
- [x] **Step 6:** `sla.test.ts` — test deadline computation, warning threshold detection, breach detection
- [x] **Step 7:** `worker-pool.test.ts` — test concurrency limits, parallel execution timing, error isolation
- [x] **Step 8:** `queue.test.ts` — test enqueue/dequeue ordering, priority sorting (mocked PG)
- [x] **Step 9:** `npm test` — all unit tests pass

---

## Phase 17: Integration Tests

### Task 17.1: Integration Test Suite (requires Docker)

**Files:**
- Create: `tests/integration/process-execution.test.ts`
- Create: `tests/integration/parallel-execution.test.ts`
- Create: `tests/integration/hitl-flow.test.ts`
- Create: `tests/integration/rollback.test.ts`
- Create: `tests/integration/corridor-enforcement.test.ts`
- Create: `tests/integration/observer-proposals.test.ts`
- Create: `tests/integration/rag-pipeline.test.ts`
- Create: `tests/integration/sla-escalation.test.ts`
- Create: `vitest.config.ts`

- [x] **Step 1:** `vitest.config.ts` — unit tests run always, integration tests only when `INTEGRATION=true` (skip if no Docker)
- [x] **Step 2:** `process-execution.test.ts` — full flow: create protocol → startProcess → advance through tasks → verify completed
- [x] **Step 3:** `parallel-execution.test.ts` — 3 independent tasks run concurrently, timing-verified
- [x] **Step 4:** `hitl-flow.test.ts` — create → send to channel → simulate response → verify process continues
- [x] **Step 5:** `rollback.test.ts` — complete task → rollback → verify downstream blocked
- [x] **Step 6:** `corridor-enforcement.test.ts` — all 4 checkpoint policies end-to-end
- [x] **Step 7:** `observer-proposals.test.ts` — create proposal → approve via HITL → apply → verify DB state
- [x] **Step 8:** `rag-pipeline.test.ts` — ingest document → search → verify retrieval
- [x] **Step 9:** `sla-escalation.test.ts` — set deadline in past → checkDeadlines → verify breach event created
- [x] **Step 10:** `npm test` — all unit tests pass (integration skipped without Docker)

---

## Phase 18: Local Deployment

### Task 18.1: Docker Compose for Local Development

**Files:**
- Create: `docker-compose.yml`
- Create: `docker-compose.override.yml`

- [x] **Step 1:** `docker-compose.yml` — services: postgres (pgvector/pgvector:pg16), mindbase app (build from Dockerfile). PostgreSQL with pgvector extension pre-enabled.
- [x] **Step 2:** `docker-compose.override.yml` — dev overrides: app uses `npm run dev` (tsx watch), mount src/ as volume for hot reload
- [x] **Step 3:** `.env` file created from `.env.example` with: LLM_PROVIDER=anthropic, LLM_API_KEY=<from env>, LLM_MODEL=claude-opus-4-6, MESSAGING_PLATFORM=telegram, LOG_LEVEL=debug, DATABASE_URL=postgresql://mindbase:mindbase@localhost:5432/mindbase

### Task 18.2: Local deployment verification

- [x] **Step 1:** `docker compose up -d postgres` — start PostgreSQL
- [x] **Step 2:** Wait for PostgreSQL to be ready (`pg_isready`)
- [x] **Step 3:** `npm run migrate` — apply all 6 migrations
- [x] **Step 4:** `npm run seed` — seed agent registry + sample protocols
- [x] **Step 5:** `npm run build` — TypeScript compilation
- [x] **Step 6:** `npm start` — start the application
- [x] **Step 7:** `curl http://localhost:3000/api/v1/health` — verify `{"status":"ok"}`
- [x] **Step 8:** `npm test` — all unit tests pass
- [x] **Step 9:** `npm run typecheck` — zero TypeScript errors
- [x] **Step 10:** Document what user needs to provide: TELEGRAM_GATEWAY_TOKEN + ANTHROPIC_API_KEY in .env

---

## Phase 19: Kubernetes / Helm Charts

### Task 19.1: Helm Chart

**Files:**
- Create: `k8s/helm/mindbase/Chart.yaml`
- Create: `k8s/helm/mindbase/values.yaml`
- Create: `k8s/helm/mindbase/values-azure.yaml`
- Create: `k8s/helm/mindbase/values-onprem.yaml`
- Create: `k8s/helm/mindbase/templates/namespace.yaml`
- Create: `k8s/helm/mindbase/templates/deployment.yaml`
- Create: `k8s/helm/mindbase/templates/service.yaml`
- Create: `k8s/helm/mindbase/templates/configmap.yaml`
- Create: `k8s/helm/mindbase/templates/secret.yaml`
- Create: `k8s/helm/mindbase/templates/ingress.yaml`
- Create: `k8s/helm/mindbase/templates/pvc.yaml`
- Create: `k8s/azure/resource-group.bicep`
- Create: `k8s/azure/aks-cluster.bicep`
- Create: `k8s/azure/postgresql.bicep`
- Create: `k8s/azure/deploy.sh`

- [x] **Step 1:** `Chart.yaml` — name: mindbase, version: 5.0.0
- [x] **Step 2:** `values.yaml` — all default values (image, replicas, resources, env vars as refs to secret/configmap)
- [x] **Step 3:** `values-azure.yaml` — Azure Database for PostgreSQL Flexible Server, ACR image ref
- [x] **Step 4:** `values-onprem.yaml` — deploy local PG, vLLM endpoint, Ollama embeddings, GPU node selector
- [x] **Step 5:** All K8S templates (Deployment, Service, ConfigMap, Secret, Ingress, PVC, Namespace)
- [x] **Step 6:** Azure Bicep files for RG, AKS, PostgreSQL
- [x] **Step 7:** `deploy.sh` — az login check → bicep deploy → get AKS creds → helm upgrade --install

### Task 19.2: CLAUDE.md for the project

**Files:**
- Create: `CLAUDE.md`

- [x] **Step 1:** Project-specific CLAUDE.md using template from spec, with actual values filled in

---

## Phase 20: Final Verification

### Task 20.1: Full build and test

- [x] **Step 1:** `npm run typecheck` — zero errors
- [x] **Step 2:** `npm run build` — zero errors
- [x] **Step 3:** `npm test` — all unit tests green
- [x] **Step 4:** Start app locally: `docker compose up -d postgres && npm start`
- [x] **Step 5:** Health check: `curl http://localhost:3000/api/v1/health`
- [x] **Step 6:** Test process start via API: `curl -X POST http://localhost:3000/api/v1/process/start -H "X-API-Key: dev-key" -d '{"protocolName":"sample-process","inputs":{},"startedBy":"test"}'`
- [x] **Step 7:** Check logs for no errors
- [x] **Step 8:** Document final state for user handover

---

## Configuration Required from User

Before the app is fully operational, the user needs to provide:

1. **`ANTHROPIC_API_KEY`** — Claude Max API key → set in `.env`
2. **`TELEGRAM_GATEWAY_TOKEN`** — Bot token from @BotFather → set in `.env`
3. **`TELEGRAM_WEBHOOK_URL`** — Public HTTPS URL for webhook (use ngrok locally) → set in `.env`

These are set in `.env` (already gitignored). All other config has sensible defaults for local development.

---

## Known Risks & Mitigations

| Risk | Mitigation |
|---|---|
| `@nousresearch/hermes-agent` not on npm | Custom ReAct loop (~150 lines) — already planned |
| pgvector extension not available | Use pgvector/pgvector:pg16 Docker image which has it pre-installed |
| TypeScript circular imports | Careful layering: types → db → llm → rag → agent → memory → gateway → protocol → observer → api |
| Integration tests need Docker | Separate vitest config, skip integration unless `INTEGRATION=true` |
| Telegram webhook needs public URL | ngrok for local testing, documented in handover notes |
