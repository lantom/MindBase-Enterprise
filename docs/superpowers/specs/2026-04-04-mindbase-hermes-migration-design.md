# MindBase Enterprise v5 — Hermes Migration Design

**Date:** 2026-04-04  
**Status:** Approved  
**Scope:** Complete backend rewrite from TypeScript to Python, hermes-agent as core execution framework

---

## 1. Goal

Replace the current custom TypeScript agent backend with NousResearch/hermes-agent (v0.7+) as the core multi-agent execution framework. The React frontend is unchanged. PostgreSQL + pgvector stays. Hermes must be independently updatable without touching MindBase code.

---

## 2. Architecture

```
React Frontend (unchanged — same /api/v1/* contract)
        │
        ▼
┌─────────────────────────────────────────────┐
│   MindBase API Layer  (FastAPI, Python)      │
│   chat · conversations · documents ·         │
│   protocols · processes · hitl · observer    │
│   auth: X-API-Key middleware                 │
└────────────────┬────────────────────────────┘
                 │ POST /v1/chat/completions (SSE)
                 ▼
┌─────────────────────────────────────────────┐
│   Hermes Agent Core  (vendor/hermes-agent)   │
│   git submodule — never modified             │
│   HTTP :8642  (OpenAI-compatible API)        │
│                                              │
│   ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│   │  ReAct   │  │  Skills  │  │  Memory  │  │
│   │  Loop    │  │(MindBase)│  │  Sources │  │
│   └──────────┘  └──────────┘  └──────────┘  │
│                                    │         │
│                       MCP Client ──┘         │
└────────────────────────┬────────────────────┘
                         │ MCP protocol
                         ▼
┌─────────────────────────────────────────────┐
│   MindBase MCP Server  (Python, :8643)       │
│   ┌──────────┐ ┌──────────┐ ┌────────────┐  │
│   │  RAG     │ │Protocol  │ │ SharePoint │  │
│   │ pgvector │ │ Engine   │ │ / OneDrive │  │
│   └──────────┘ └──────────┘ └────────────┘  │
└────────────────────────┬────────────────────┘
                         ▼
              PostgreSQL + pgvector
```

---

## 3. Key Decisions

### 3.1 Hermes as Git Submodule

Hermes lives at `vendor/hermes-agent/` as a git submodule pinned to a specific commit.

```bash
git submodule add https://github.com/NousResearch/hermes-agent vendor/hermes-agent
git submodule update --remote  # update to latest
```

**Isolation rules (non-negotiable):**
- Zero modifications to any file inside `vendor/hermes-agent/`
- All MindBase customizations via hermes config files, skills directory, and MCP server
- Breaking changes on hermes update = fix in MindBase adapter layer only

### 3.2 Hermes Memory Sources (v0.7 multi-memory)

Hermes 0.7 exposes a `MemorySource` interface. MindBase registers:

| Source | Type | Content |
|--------|------|---------|
| `mindbase-pgvector` | Custom MCP memory | Organization documents (RAG) |
| `hermes-native` | Built-in | Cross-session agent learning |
| `honcho` | Built-in | User behavioral model |

RAG is no longer a standalone pipeline — it becomes a hermes memory source via the MCP server. The agent queries it like any other memory.

### 3.3 MindBase as MCP Server

MindBase exposes all its capabilities as an MCP server on port 8643. Hermes auto-discovers tools via `list_tools()`. This is the primary extension boundary.

MCP tool groups:
- `rag_*` — semantic search, keyword search, document retrieval
- `protocol_*` — create/start/pause/resume/cancel processes
- `observer_*` — metrics, anomalies, proposals
- `document_*` — document CRUD, ingestion
- `schedule_*` — cron task management
- `hitl_*` — create ticket, check status

### 3.4 MindBase Skills (Hermes Skills API)

MindBase-specific procedural knowledge injected into hermes system prompt via skills:

| Skill | Purpose |
|-------|---------|
| `mindbase/rag-retrieval` | When and how to query RAG memory source |
| `mindbase/protocol-execution` | How to use protocol_* tools |
| `mindbase/sla-monitoring` | SLA escalation procedures |
| `mindbase/observer` | Observer analysis procedures |
| `mindbase/hitl-handling` | HITL ticket creation and resolution |

Skills live in `mindbase/skills/` and are registered in hermes config — no hermes modification.

### 3.5 Protocol Engine

Pure Python, independent of hermes. Owns:
- Process state machine (pending → running → completed/failed)
- Task dependency graph (DAG resolution)
- Parallel task dispatch (asyncio)
- Checkpoint enforcement (Corridor Engine)
- SLA tracking and escalation
- HITL ticket lifecycle

Protocol Engine calls hermes per task execution:
```python
response = await hermes_client.chat(
    messages=task.prompt_messages,
    tools=task.allowed_tools,
    session_id=task.process_id,
)
```

### 3.6 Observer (Meta-Agent)

Hermes agent instance with observer persona. Runs on its own schedule (configurable interval, default: every 5 min). Has access to metrics MCP tools. Autonomous actions execute directly; proposals create HITL tickets.

### 3.7 Messaging Gateway

Telegram and Teams adapters inherit from `BasePlatformAdapter` (same interface as hermes gateway, but MindBase-owned). They translate platform messages into MindBase API calls (not directly into hermes).

### 3.8 API Contract (Frontend Compatibility)

FastAPI server exposes identical REST endpoints to current Fastify backend:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/chat` | POST | SSE streaming chat (proxied to hermes) |
| `/api/v1/chat/generate-title` | POST | LLM title generation |
| `/api/v1/conversations` | GET/POST | List/create conversations |
| `/api/v1/conversations/:id` | PATCH/DELETE | Update/delete conversation |
| `/api/v1/conversations/:id/messages` | GET/POST | Messages |
| `/api/v1/documents` | GET | List documents |
| `/api/v1/documents/:id` | GET | Document detail |
| `/api/v1/protocols` | GET/POST | Protocol management |
| `/api/v1/processes` | GET/POST | Process management |
| `/api/v1/processes/:id` | GET/PATCH | Process state |
| `/api/v1/hitl/:id` | POST | HITL decision |
| `/api/v1/observer` | GET | Observer insights |
| `/api/v1/agents` | GET | Agent registry |

Auth: `X-API-Key` header, same as current.

---

## 4. Repository Structure

```
MindBase-Enterprise/
├── vendor/
│   └── hermes-agent/           # git submodule (never modified)
├── mindbase/                   # MindBase Python package
│   ├── __init__.py
│   ├── main.py                 # FastAPI entry point
│   ├── api/
│   │   ├── routes/             # One file per endpoint group
│   │   └── middleware/
│   │       └── auth.py
│   ├── db/
│   │   ├── connection.py       # psycopg3 async pool
│   │   ├── migrations/         # SQL files (reused from src/db/migrations/)
│   │   └── queries/            # Typed async query functions
│   ├── hermes/
│   │   ├── client.py           # AsyncHTTPX client → hermes :8642
│   │   ├── config.py           # Generate ~/.hermes/config.yaml
│   │   └── process_manager.py  # Subprocess lifecycle
│   ├── mcp/
│   │   ├── server.py           # FastMCP server (:8643)
│   │   └── tools/
│   │       ├── rag_tools.py
│   │       ├── protocol_tools.py
│   │       ├── observer_tools.py
│   │       └── document_tools.py
│   ├── protocol/
│   │   ├── engine.py
│   │   ├── corridor.py
│   │   └── sla.py
│   ├── observer/
│   │   ├── agent.py
│   │   ├── metrics.py
│   │   └── proposals.py
│   ├── rag/
│   │   ├── memory_source.py    # Hermes 0.7 memory source adapter
│   │   ├── retriever.py        # pgvector search
│   │   └── embeddings.py       # Embedding provider abstraction
│   ├── gateway/
│   │   ├── base.py
│   │   ├── telegram.py
│   │   └── teams.py
│   └── skills/                 # Hermes skills (Markdown)
│       ├── rag-retrieval/SKILL.md
│       ├── protocol-execution/SKILL.md
│       ├── sla-monitoring/SKILL.md
│       ├── observer/SKILL.md
│       └── hitl-handling/SKILL.md
├── frontend/                   # React (unchanged)
├── scripts/
│   ├── ingest.py               # Document ingestion (replaces ingest.ts)
│   └── setup_hermes.py         # Configure hermes for MindBase
├── pyproject.toml              # Python dependencies
├── docker-compose.yml          # Updated: adds hermes service
├── docker-compose.override.yml
└── helm/                       # Kubernetes Helm chart
    ├── Chart.yaml
    ├── values.yaml
    └── templates/
```

---

## 5. Python Stack

| Component | Library |
|-----------|---------|
| API framework | FastAPI + uvicorn |
| DB driver | psycopg3 (async) |
| HTTP client | httpx (async) |
| MCP server | fastmcp |
| Hermes HTTP client | httpx |
| Telegram | python-telegram-bot |
| Teams/Entra | botframework-connector |
| Embeddings | httpx (Ollama/OpenAI API calls) |
| Tests | pytest + pytest-asyncio |
| Package manager | uv |

---

## 6. Deployment

### Docker Compose (dev)

```yaml
services:
  hermes:
    build: ./vendor/hermes-agent
    ports: ["8642:8642"]
    volumes: ["hermes-config:/root/.hermes"]
    command: hermes gateway --platform api_server

  mindbase-api:
    build: .
    ports: ["3000:3000"]
    depends_on: [hermes, postgres]
    environment:
      HERMES_API_URL: http://hermes:8642

  mindbase-mcp:
    build: .
    ports: ["8643:8643"]
    command: python -m mindbase.mcp.server
    depends_on: [postgres]

  postgres: ...
  frontend: ...
```

### Kubernetes (Helm)

Three deployments: `hermes`, `mindbase-api`, `mindbase-mcp`. ConfigMap for hermes config. PVC for hermes data (`~/.hermes`). PostgreSQL via external Azure DB or StatefulSet.

---

## 7. Migration Path

The TypeScript backend (`src/`) is deleted. SQL migrations are reused. Frontend is untouched.

Phase order:
1. Hermes submodule + setup scripts + Docker service
2. FastAPI skeleton + auth middleware + DB layer (psycopg3)
3. MCP server + RAG tools
4. Hermes client + chat route (SSE) + conversation management
5. Protocol Engine (state machine, DAG, parallel tasks)
6. Corridor Engine + SLA tracking
7. Observer meta-agent
8. Hermes skills (all 5)
9. Telegram gateway
10. Teams gateway + Entra ID
11. Ingestion script (Python rewrite)
12. Helm chart
13. Full integration tests

---

## 8. Success Criteria

- `docker-compose up` starts entire stack including hermes
- React frontend works identically (same UX, same API contract)
- Chat queries use hermes ReAct loop with MCP tools visible
- RAG results appear via hermes memory source (not custom pipeline)
- `git submodule update --remote` updates hermes with zero MindBase code changes
- Protocol Engine executes a multi-task process with checkpoint enforcement
- Observer detects a simulated anomaly and creates a HITL proposal
- Telegram adapter delivers a message end-to-end
- Helm chart deploys to local k3s cluster
