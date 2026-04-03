# MindBase Enterprise v5 — UX Specification

> Derived from SeyForsage frontend implementation. Adapted for on-prem deployment
> (no Azure, local web server), maximizing Claude LLM via Claude Max license.

---

## 1. Stack Decision

| Layer | Technology | Rationale |
|---|---|---|
| Frontend framework | **React 18 + Vite + TypeScript** | Native TS, no Python dependency, fully custom |
| Backend API | Fastify (existing) | Existing REST API, adds `/api/v1/chat` SSE endpoint |
| LLM | Claude (Anthropic SDK) | Claude Max license — no Azure OpenAI needed |
| Persistence | PostgreSQL (existing) | Conversation history stored in existing DB |
| Auth | **Entra ID stub** (disabled) | Implemented, not active; ENV `ENTRA_AUTH_ENABLED=false` bypasses it |
| Deployment | `npm run dev` (Fastify :3000) + `npm run dev:frontend` (Vite :5173) | Fully local, no Docker required |

**Chainlit: zero dependency, zero usage.** Removed completely.

---

## 2. Application Layout

Three-column layout matching SeyForsage D1 design:

```
┌──────────────┬────────────────────────────────────┬─────────────┐
│   SIDEBAR    │           CHAT AREA                 │ RIGHT PANEL │
│   280px      │           flex-1                    │   320px     │
│              │                                     │             │
│ Chat history │  [Header: App name + profile badge] │  Tabs:      │
│ (PostgreSQL) │                                     │  • Sources  │
│              │  [Messages — streaming]             │  • Trace    │
│ Profiles:    │                                     │  • Cost     │
│  General     │  [HITL cards when pending]          │             │
│  Documents   │                                     │             │
│  Processes   │  [Composer input]                   │             │
└──────────────┴────────────────────────────────────┴─────────────┘
```

Right panel collapses below 1024px viewport width.

---

## 3. Design Tokens

```css
--sf-brand:       #043F51   /* dark teal — sidebar, user bubbles, send button */
--sf-brand-hover: #065a73
--sf-accent:      #884DFF   /* purple — focus rings, active tab, HITL border */
--sf-accent-bg:   #ede9fe
--sf-accent-text: #7c3aed
--sf-success:     #89E103   /* green — approve button, done steps */
--sf-success-bg:  #dcfce7
--sf-danger:      #dc2626
--sf-danger-bg:   #fee2e2
--sf-warning:     #d97706
--sf-bg:          #f8fafc   /* main background */
--sf-surface:     #ffffff
--sf-text:        #1e293b
--sf-text-2:      #64748b
--sf-text-3:      #94a3b8
--sf-border:      #e2e8f0
--sf-border-light:#f1f5f9
--sf-sidebar-border: rgba(255,255,255,0.1)
--sf-font:        'Sora', sans-serif
--sf-mono:        'JetBrains Mono', monospace
```

Fonts: Self-hosted `.woff2` — Sora (300–700) + JetBrains Mono (400–500).
No Google Fonts CDN.

---

## 4. Chat Profiles

Three profiles selectable from the header. Profile sets system prompt + welcome card.

### 4.1 General Assistant (`Obecný asistent`) — **default**
- System prompt: General Q&A, summaries, text generation. Czech language.
- Welcome: 3-card grid showing available modes, then text input.

### 4.2 Document Analysis (`Analýza dokumentu`)
- System prompt: RAG-focused. Always cite sources as `[Zdroj N]`.
- Welcome: Upload instructions, `/upload` command hint.
- Activates: RAG pipeline, citation cards in right panel Sources tab.

### 4.3 Process Automation (`Automatizace procesu`)
- System prompt: Protocol/workflow execution, HITL explanation, Czech.
- Welcome: Invite to describe a process to automate.
- Activates: Workflow progress strip, HITL approval cards.

---

## 5. Message Types

### 5.1 User Message
- Right-aligned bubble
- Background: `#043F51`, text: white
- Max width: 85%, border-radius: 12px
- Padding: 10px 16px

### 5.2 AI Message
- Left-aligned
- Background: white, border: `1px solid #e2e8f0`, border-radius: 12px
- Padding: 12px 16px, font-size: 14px, line-height: 1.6
- Max width: 85%
- Streams token by token

### 5.3 Error Message
- Left border: `4px solid #dc2626`
- Template: "Omlouvám se, došlo k chybě... **Chyba:** {error}"

### 5.4 System Notice
- Fallback mode notice displayed when backend unavailable

---

## 6. Composer / Input Area

- White background, `border-top: 1px solid #e2e8f0`
- Input: Sora 14px, placeholder color `#94a3b8`
- Focus ring: `#884DFF` border + `rgba(136,77,255,0.1)` box-shadow
- Send button: `#043F51` bg, white icon, hover `#065a73`, border-radius 8px

### Slash Commands
| Command | Action |
|---|---|
| `/help` | Show help message with available commands and profiles |
| `/clear` | Reset conversation_id, clear sources, confirmation message |
| `/upload` | Open file picker (PDF, DOCX, TXT, CSV, JSON — max 20MB, 5 files) |

---

## 7. File Upload

- Triggered by `/upload` command or attaching files to message
- Accepted: `text/plain`, `application/pdf`, `application/json`, `text/csv`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
- Max: 20 MB per file, 5 files at once
- Files forwarded to `POST /api/v1/documents` (existing Fastify endpoint)
- Success: "✓ {filename} ({size}) nahrán"
- Error: "✗ {filename}: {reason}"

---

## 8. Citation System

Activated in Document Analysis profile when AI response contains `[Zdroj N]` markers.

**In-chat:** `<citation-card>` Web Component rendered as `cl.Custom` element:
- Left border color: green (≥80%), yellow (≥50%), red (<50%) based on relevance score
- Shows: `[Zdroj N] Title`, snippet (3 lines clamped), "Zobrazit zdroj →" link

**Right panel (Sources tab):**
- All cited sources listed as `sf-source-card` cards
- Title, snippet, relevance score
- Clears on `/clear` or new conversation

---

## 9. Workflow Progress Strip

Activated in Process Automation profile when a protocol is running.

`<progress-strip>` Web Component:
- Horizontal steps with circles + connectors
- States: `pending` (gray), `current` (blue pulse animation), `done` (green ✓)
- Updates live via Chainlit `cl.Message` updates
- Shows step name truncated to 80px

Injected from backend as `cl.Custom` element when `ProtocolEngine` emits step events.

---

## 10. HITL Approval Cards

Shown when `ProtocolEngine` emits a HITL ticket (PG NOTIFY → Chainlit push).

Card structure:
```
┌─────────────────────────────────────────┐  ← 2px #884DFF border, 12px radius
│ ⚠ Vyžaduje schválení     [System badge] │
│                                         │
│ {summary text}                          │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ {data preview — monospace}          │ │  ← #f8fafc bg, JetBrains Mono 12px
│ └─────────────────────────────────────┘ │
│                                         │
│ [Schválit] [Zamítnout] [Upravit]  ⏱ 5m │
└─────────────────────────────────────────┘
```

Button styles:
- Schválit: `#89E103` bg, `#1e293b` text
- Zamítnout: `#fee2e2` bg, `#dc2626` text
- Upravit: `#f1f5f9` bg, `#475569` text

Clicking any button:
1. `POST /api/v1/hitl/{ticket_id}` with `{ decision, user_id }`
2. Action buttons removed
3. Confirmation message sent

---

## 11. Right Panel — Three Tabs

### Sources tab
- Lists `sf-source-card` for each RAG source used in current response
- Empty state: "Žádné zdroje v této odpovědi"

### Trace tab
- Timeline of protocol steps with dot-line visualization
- Dot colors: `done` (#89E103), `current` (#884DFF animated), `pending` (#e2e8f0)
- Shows step name, detail text, duration in JetBrains Mono

### Cost tab
- Session token usage: input / output / total
- Estimated cost in USD (or token count only if Claude Max — cost = 0)
- Note for on-prem: "Claude Max license — poplatek za tokeny neúčtován"

---

## 12. Sidebar

- Background: `#043F51`, text: white
- Width: 280px, collapses to 48px icon-only mode
- Sections: Conversations (recent threads), Profiles (3 icons)
- Section labels: 11px, uppercase, `rgba(255,255,255,0.5)`
- Item hover: `rgba(255,255,255,0.1)`
- Active item: `rgba(136,77,255,0.2)`, white text
- Section dividers: `rgba(255,255,255,0.1)`

Thread history stored in PostgreSQL via Chainlit data layer adapter.

---

## 13. Welcome Screen

Shown on new conversation start (`on_chat_start`):

```
        ┌──────┐
        │ MB   │   ← #043F51 bg, #89E103 text, 12px radius
        └──────┘
    Dobrý den!
    Jsem MindBase Enterprise AI asistent.

  ┌──────────┐  ┌──────────┐  ┌──────────┐
  │    💬    │  │    📄    │  │    ⚙️    │
  │ Obecný   │  │ Analýza  │  │ Procesy  │
  │ asistent │  │ dokumentu│  │          │
  └──────────┘  └──────────┘  └──────────┘

  Vyberte profil vlevo, nebo rovnou napište dotaz.
```

Cards: white bg, `1px solid #e2e8f0`, 12px radius.

---

## 14. Authentication — Entra ID Stub

`src/api/middleware/entra-auth.ts` — implemented but inactive on-prem.

```
ENTRA_AUTH_ENABLED=false   → middleware is a pass-through (on-prem default)
ENTRA_AUTH_ENABLED=true    → validates Azure AD Bearer tokens (cloud deployment)
```

Required env vars when enabled: `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`.

Stub always sets `request.user = { id: 'local-admin', role: 'admin' }` when disabled.

---

## 15. API Integration (Backend ↔ Frontend)

MindBase Fastify backend remains unchanged. Chainlit calls it via httpx.

| Action | Frontend → Fastify |
|---|---|
| Send chat message | `POST /api/v1/chat` with SSE streaming response |
| Get conversation history | `GET /api/v1/chat/history?limit=50` |
| HITL decision | `POST /api/v1/hitl/{ticket_id}` with `{ decision: approve\|reject\|modify }` |
| File upload | `POST /api/v1/documents` (multipart) |
| Observer insights | `GET /api/v1/observer/insights` |
| Protocol list | `GET /api/v1/protocols` |
| Start process | `POST /api/v1/processes` |

Chat SSE response format (newline-delimited JSON events):
```
data: {"type":"token","content":"Hello"}
data: {"type":"sources","sources":[{"title":"...","snippet":"...","score":0.92}]}
data: {"type":"workflow","steps":[...],"current":1}
data: {"type":"hitl","ticket":{"id":"...","summary":"...","data":{}}}
data: {"type":"done","input_tokens":450,"output_tokens":180}
data: {"type":"error","message":"..."}
```

All requests include `X-API-Key: {API_KEY}` header (from env).

**On-prem fallback:** If Fastify is unavailable, Chainlit falls back to direct
Claude API call via Anthropic SDK — no Azure OpenAI dependency.

---

## 16. On-Prem Adaptations (vs. SeyForsage)

| SeyForsage | MindBase Enterprise (on-prem) |
|---|---|
| Chainlit framework | React + Vite + TypeScript (custom, no Python) |
| Azure Entra ID OAuth | Entra ID **stub** — implemented, ENV-disabled on-prem |
| Azure OpenAI primary | Claude (Anthropic SDK) primary |
| Azure OpenAI fallback | Claude direct API fallback |
| SurrealDB data layer | PostgreSQL (existing, via Fastify) |
| Python backend | TypeScript / Node.js Fastify only |
| Pricing display (USD) | Token count only; "Claude Max — bez poplatků za tokeny" |
| Multi-tenant | Single tenant (on-prem operator) |
| Teams gateway | Not implemented |

---

## 17. File Structure (to implement)

```
frontend/
  index.html
  vite.config.ts
  tsconfig.json
  src/
    main.tsx
    App.tsx
    types.ts
    api/
      client.ts         # fetch wrappers for all Fastify endpoints
      stream.ts         # SSE streaming parser
    hooks/
      useChat.ts        # conversation state, send message, history
      useProtocols.ts   # protocol list, process start
    components/
      layout/
        Sidebar.tsx     # left 280px dark teal sidebar
        Header.tsx      # top bar with profile selector badge
        RightPanel.tsx  # right 320px panel with tab bar
      chat/
        ChatArea.tsx    # message list + scroll management
        Message.tsx     # user / AI message bubble
        Composer.tsx    # input + slash commands
      hitl/
        HitlCard.tsx    # approval card with 3 action buttons
      workflow/
        ProgressStrip.tsx  # step progress indicator
      citations/
        CitationCard.tsx   # RAG source card
      panels/
        SourcesTab.tsx
        TraceTab.tsx
        CostTab.tsx
    styles/
      theme.css         # design tokens, global reset
      layout.css        # three-column layout, sidebar, right panel
      components.css    # message bubbles, composer, cards

src/api/routes/
  chat.ts               # NEW: POST /api/v1/chat (SSE), GET /api/v1/chat/history
  static.ts             # NEW: serve frontend/dist in production
src/api/middleware/
  entra-auth.ts         # NEW: Entra ID stub (pass-through when disabled)
```

---

## 18. Environment Variables

```env
# LLM — Claude Max (primary, existing)
ANTHROPIC_API_KEY=sk-ant-...
LLM_PROVIDER=anthropic
LLM_MODEL=claude-opus-4-6

# Entra ID stub (add to .env)
ENTRA_AUTH_ENABLED=false
ENTRA_TENANT_ID=
ENTRA_CLIENT_ID=
ENTRA_CLIENT_SECRET=

# Frontend (Vite build-time, prefix VITE_)
VITE_API_URL=http://localhost:3000
VITE_API_KEY=dev-key
```

---

## 19. Running Locally

```bash
# Terminal 1 — PostgreSQL + Fastify backend
docker compose up
npm run migrate && npm run seed
npm run dev                    # Fastify on :3000

# Terminal 2 — React frontend (dev)
npm run dev:frontend           # Vite on :5173, proxied to :3000
```

Access at: `http://localhost:5173`

Production build (single server):
```bash
npm run build:frontend         # outputs to frontend/dist/
npm run start                  # Fastify serves frontend/dist/ at /
```
