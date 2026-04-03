# MindBase Enterprise v5 — Audit komponent

## Legenda

- **MUST** = Bez tohoto systém nefunguje nebo nesplní show-case účel
- **KEEP** = Přidaná hodnota odpovídá nákladům na implementaci
- **DEFER** = Implementovat až po v5 launch, teď zbytečná práce
- **DROP** = Over-engineering, nahradit jednodušším řešením

---

## INFRASTRUKTURA A ZÁKLAD

| Komponenta | Verdict | Důvod |
|---|---|---|
| PostgreSQL + pgvector | MUST | Jediná DB. Bez diskuze. |
| ~~Drizzle ORM~~ | DROP | Rozhodnuto. Raw `pg` driver + `.sql` migrace + typovaný `DatabaseQueries` interface. |
| Pino logger | MUST | Structured logging je nutnost pro K8S (stdout → fluentd/loki). Alternativa neexistuje rozumná. |
| Config loader (`config.ts`) | MUST | Ale **zjednodušit**: `process.env` přímo, žádný vlastní `.env` parser. V K8S jdou env vars přes ConfigMap/Secret. Vlastní `readEnvFile()` je zbytečná abstrakce — `dotenv` pro lokální dev stačí. |
| Fastify (HTTP API server) | KEEP | Potřebuješ health endpointy pro K8S probes, HITL webhook, process API. Fastify je lehký a rychlý. **Ale**: Express by udělal totéž. Pokud Claude Code bude mít s Fastify problémy, neboj se přejít na Express. |
| `@inquirer/prompts` + `chalk` + `ora` (TUI wizard) | DEFER | Pro show-case na investory nepotřebuješ interaktivní TUI setup. Konfiguraci řeší K8S ConfigMap + Secret. TUI je nice-to-have pro on-prem operátory, ne pro demo. **Nahradit**: `scripts/seed.ts` který naplní DB z env vars + JSON fixtures. |
| Vitest (testy) | MUST | Pro automatizovaný vývoj v Claude Code je test suite jediný způsob, jak ověřit, že kód funguje. |

---

## LLM PROVIDER LAYER

| Komponenta | Verdict | Důvod |
|---|---|---|
| `LlmProvider` interface | MUST | Jádro model-agnosticity. Bez tohoto nemůžeš přepínat providery. |
| `azure-openai.ts` | MUST | Primární provider pro Azure show-case. |
| `openai-compatible.ts` | MUST | Pokrývá vLLM, TGI, Ollama, a jakýkoliv budoucí local endpoint. Jeden soubor. |
| `anthropic.ts` | DEFER | Claude API je jen další OpenAI-compatible endpoint s mírně jiným auth. Pro show-case nepotřebuješ dedicated provider — `openai-compatible.ts` s custom headers zvládne i Claude API. Implementuj až když bude reálná poptávka. |
| `ollama.ts` | DROP | Ollama endpoint JE OpenAI-compatible. Stačí `openai-compatible.ts` s `endpoint: http://localhost:11434/v1`. Dedicated soubor je zbytečný. |
| `factory.ts` | KEEP | 10 řádků kódu, ale zjednodušuje bootstrap. Nechat. |

**Výsledek**: Z 5 provider souborů zůstanou 3: `provider.ts`, `azure-openai.ts`, `openai-compatible.ts` + `factory.ts`.

---

## HERMES AGENT FRAMEWORK

| Komponenta | Verdict | Důvod |
|---|---|---|
| `@nousresearch/hermes-agent` | **RISKY** | Hermes-agent je relativně nový projekt. Zkontroluj, jestli má stabilní API, dostatečnou dokumentaci, a jestli reálně funguje s různými LLM backendy. **Fallback plán**: Pokud Hermes nefunguje spolehlivě, implementuj vlastní ReAct loop — je to ~150 řádků kódu (message → LLM → tool calls → execute → loop). To je reálně vše, co AgentExecutor dělá. |
| `agent/executor.ts` | MUST | Ať už wrappuje Hermes nebo vlastní ReAct loop, toto je jádro systému. |
| `agent/registry.ts` | MUST | Bez tohoto nemůžeš mít per-task agenty s různými systémovými prompty a modely. |
| `agent/tools.ts` | MUST | Agenti bez nástrojů jsou jen chatboti. |
| Multi-agent delegation | DEFER | Agent volající jiného agenta zní sexy, ale pro show-case to nepotřebuješ. Protocol Engine už orchestruje multi-agent workflow na úrovni tasků. Intra-task delegace je edge case — implementuj až bude reálný use-case. |

---

## RAG PIPELINE

| Komponenta | Verdict | Důvod |
|---|---|---|
| `rag/pipeline.ts` (ingestion) | MUST | Bez ingestion není RAG. |
| `rag/retriever.ts` | MUST | Bez retrieval není RAG. |
| `rag/context-builder.ts` | MUST | Spojuje RAG + memory do kontextu pro agenta. |
| `rag/chunker.ts` | KEEP | Ale **zjednodušit**: Recursive text splitter je ~50 řádků. Nepotřebuješ `tiktoken` — počítej tokeny heuristikou (1 token ≈ 4 chars pro angličtinu, 1 token ≈ 2 chars pro češtinu). Pro show-case je to dostačující. |
| `rag/embeddings.ts` | MUST | Ale je to jen wrapper nad OpenAI embedding API call. ~30 řádků. |
| `rag/connectors/sharepoint.ts` | KEEP | Klíčový pro enterprise demo (pojišťovny mají SharePoint). |
| `rag/connectors/onedrive.ts` | DEFER | SharePoint a OneDrive sdílejí Microsoft Graph API. `sharepoint.ts` může pokrýt obojí s jiným `driveId`. Separátní soubor je zbytečná duplikace. |
| `rag/connectors/confluence.ts` | DEFER | Implementuj až bude reálný zákazník s Confluence. Pro show-case stačí SharePoint + MCP. |
| `rag/connectors/mcp-adapter.ts` | MUST | Toto je tvoje univerzální extenzibilita. Jeden soubor, pokryje cokoliv. |
| Reranking (cross-encoder) | DROP | Pro show-case zbytečné. pgvector cosine similarity je dostatečná. Reranking přidává latenci a závislost na dalším modelu. |

**Výsledek**: Z 6 RAG souborů + 4 konektorů zůstane 5 souborů + 2 konektory.

---

## MESSAGING GATEWAY

| Komponenta | Verdict | Důvod |
|---|---|---|
| `gateway/gateway.ts` (interface) | MUST | Abstrakce je správná. |
| `gateway/telegram.ts` | MUST | Primární platforma pro show-case. |
| `gateway/teams.ts` | DEFER | Pro show-case investorům stačí Telegram. Teams adapter je ~500 řádků kódu navíc + Azure AD app registration + Bot Framework komplexita. Implementuj v druhé iteraci, až bude konkrétní enterprise zákazník s Teams. |
| `gateway/webhook.ts` | KEEP | ~80 řádků kódu. Umožňuje testování bez Telegramu a budoucí integrace. Low effort, high utility. |
| `gateway/command-parser.ts` | KEEP | Ale je to ~30 řádků: split string, rozpoznej `/příkaz`. Nepotřebuje vlastní soubor — může být funkce v `message-router.ts`. |
| `gateway/message-router.ts` | MUST | Centrální routing logika. |

**Výsledek**: Teams odložit. Command parser sloučit do routeru. Ze 7 souborů → 4.

---

## PROTOCOL ENGINE

| Komponenta | Verdict | Důvod |
|---|---|---|
| `protocol/engine.ts` | MUST | Jádro process mode. |
| `protocol/corridor.ts` | MUST | Tvůj key differentiator. Toto je to, co investoři uvidí. |
| `protocol/types.ts` | MUST | Type definice pro celý engine. |
| `protocol/queue.ts` | KEEP | Ale **zvážit zjednodušení**: Máš single-pod deployment. Priority queue v PostgreSQL (ORDER BY priority, enqueued_at LIMIT 1 + advisory lock) je ~20 řádků SQL. Nepotřebuješ celou `TaskQueue` třídu — stačí dvě funkce: `enqueue()` a `dequeue()`. |
| `protocol/resolver.ts` | MUST | Input mapping mezi tasky je esenciální. |
| `protocol/validator.ts` | MUST | JSON Schema validace outputů je jádro Corridor konceptu. |
| `protocol/prompt-builder.ts` | MUST | Konstrukce promptu pro agenty. |
| `protocol/expressions.ts` | MUST | Gate conditions potřebují expression evaluator. **Ale**: 30+ built-in funkcí je over-kill. Pro v5 stačí: porovnávání, logické operátory, přístup k properties, `contains()`, `isEmpty()`, `ifThen()`. Zbytek přidej postupně. |
| `protocol/hitl.ts` | MUST | Human-in-the-loop je klíčový pro regulované prostředí. |
| `protocol/loader.ts` | MUST | Načítání a validace templates. |
| `protocol/rollback.ts` | KEEP | Recursive CTE v PostgreSQL je elegantní. ~80 řádků. Rollback demonstruje enterprise-grade robustnost. |
| `protocol/stall-detector.ts` | KEEP | ~100 řádků. Dává systému schopnost self-diagnostiky. Impresivní pro demo. |
| `protocol/fragments.ts` | DEFER | Reusable fragments jsou nice-to-have. Pro show-case stačí self-contained protokoly. Přidej až budeš mít 10+ protokolů se sdílenými vzory. |
| `protocol/migration.ts` | DEFER | Adaptive versioning je feature pro provoz v produkci po měsících. Pro show-case máš jednu verzi každého protokolu. Zbytečná komplexita teď. |
| `protocol/authoring.ts` | KEEP | "Popiš proces a systém ho vytvoří" je WOW moment pro investory. Ale **zjednodušit**: nepotřebuje multi-turn clarification flow. Stačí single-shot: text → LLM → JSON template → validate → register. |
| `protocol/awareness.ts` | DEFER | Protocol suggestion ("Mám na to proces, chceš ho spustit?") je chytrý, ale pro v5 stačí explicitní `/process start`. Awareness vyžaduje embedding matching přes protocol descriptions — zbytečná práce teď. |

**Výsledek**: Ze 15 souborů → 11. Fragments, migration a awareness odloženy. Expressions a authoring zjednodušeny.

---

## OBSERVER MODULE

| Komponenta | Verdict | Důvod |
|---|---|---|
| `observer/observer.ts` | KEEP | **Ale radikálně zjednodušit.** Pro show-case nepotřebuješ analýzy bottlenecků a cost trendů. Potřebuješ: zaloguj metriky per task execution (duration, tokens, status). To je INSERT do jedné tabulky. Prometheus endpoint pro K8S monitoring. Hotovo. |
| `observer/actions.ts` | DROP | Konfigurovatelné threshold alerty s cooldowny? To je monitoring platforma, ne AI agent. Pro K8S máš Prometheus + Alertmanager. Neduplikuj to v aplikaci. |

**Výsledek**: Observer zůstane jako metrics logger + Prometheus export. Ze 3 souborů → 1.

---

## MEMORY SYSTEM

| Komponenta | Verdict | Důvod |
|---|---|---|
| `memory/memory.ts` | MUST | Ale jen hybrid mode. **Drop** vector-only a simple mody. V praxi nikdo nechce vector-only (drahé) ani simple (hloupé). Hybrid je jediný rozumný default. Nemá smysl implementovat tři cesty. |
| `memory/decay.ts` | KEEP | ~20 řádků: `UPDATE memories SET salience = salience * 0.98 WHERE ...`. Může být funkce v `memory.ts`, nepotřebuje vlastní soubor. |

**Výsledek**: 1 soubor místo 3. Jen hybrid mode.

---

## HTTP API

| Komponenta | Verdict | Důvod |
|---|---|---|
| `api/server.ts` | MUST | K8S health probes to vyžadují. |
| `api/routes/health.ts` | MUST | Liveness + readiness probe + Prometheus metrics. |
| `api/routes/processes.ts` | MUST | Spouštění a monitoring procesů přes API. |
| `api/routes/hitl.ts` | MUST | Webhook pro HITL odpovědi. |
| `api/routes/protocols.ts` | KEEP | CRUD pro protocol templates. |
| `api/routes/documents.ts` | KEEP | Trigger pro document ingestion. |
| `api/routes/agents.ts` | DEFER | Agent registry management přes API? Pro show-case stačí seed script. CRUD přes API až v produkci. |
| `api/middleware/auth.ts` | MUST | API key check. ~15 řádků. |
| `api/middleware/validation.ts` | DROP | Fastify má built-in JSON Schema validaci přes route schemas. Nepotřebuješ vlastní middleware. |

**Výsledek**: Ze 9 souborů → 6.

---

## K8S / AZURE INFRA

| Komponenta | Verdict | Důvod |
|---|---|---|
| Helm chart | MUST | Standard pro K8S deployment. |
| `values.yaml` + `values-azure.yaml` | MUST | Základ. |
| `values-onprem.yaml` | KEEP | H100 offline je v zadání. I když to teď nedeployuješ, mít values soubor připravený ukazuje investorům readiness. ~30 řádků YAML. |
| Bicep IaC (`resource-group.bicep`, `aks-cluster.bicep`, `postgresql.bicep`) | KEEP | Infrastruktura jako kód je enterprise standard. **Ale**: Zvážit zda nebude jednodušší `deploy.sh` s `az cli` příkazy místo Bicep. Bicep je čistší, ale Claude Code s ním může mít problémy. |
| `deploy.sh` | MUST | Jeden script: create RG → deploy AKS → deploy PG → build image → helm install. |

---

## SCHEDULER

| Komponenta | Verdict | Důvod |
|---|---|---|
| `scheduler/scheduler.ts` | DEFER | Polling loop pro cron joby. Pro show-case nepotřebuješ — procesy se spouštějí přes API nebo Telegram příkaz. Scheduler je feature pro produkční provoz (daily briefings, automated reports). |

---

## USER MANAGEMENT

| Komponenta | Verdict | Důvod |
|---|---|---|
| `users/users.ts` | KEEP | Ale **zjednodušit**: Pro show-case stačí single-user (admin). Resolve user = lookup by platformId, if not found create as admin. Role-based access je nice-to-have. ~40 řádků. |

---

## SCRIPTS

| Komponenta | Verdict | Důvod |
|---|---|---|
| `scripts/setup.ts` (TUI wizard) | DROP (viz výše) | Nahradit jednoduchým `seed.ts`. |
| `scripts/status.ts` | DROP | Health check je přes `/api/v1/health`. CLI skript je duplikace. |
| `scripts/migrate.ts` | MUST | Spouští `.sql` migrace. |
| `scripts/seed.ts` | MUST | Naplní agent registry + sample protokoly. |
| `scripts/ingest.ts` | KEEP | CLI pro ruční ingestování dokumentů. Užitečné pro demo setup. |

---

## SOUHRNNÁ TABULKA

| Kategorie | Původně souborů | Po auditu | Ušetřeno |
|---|---|---|---|
| DB layer | 12 (schema + queries) | 11 (raw SQL) | -1 (drop Drizzle schema) |
| LLM providers | 6 | 3 | -3 |
| Agent | 4 | 4 | 0 |
| RAG | 10 | 7 | -3 |
| Gateway | 7 | 4 | -3 |
| Protocol engine | 15 | 11 | -4 |
| Observer | 3 | 1 | -2 |
| Memory | 3 | 1 | -2 |
| HTTP API | 9 | 6 | -3 |
| Scheduler | 2 | 0 | -2 |
| Users | 2 | 1 | -1 |
| Scripts | 5 | 3 | -2 |
| K8S/Azure | ~12 | ~12 | 0 |
| **Celkem** | **~90** | **~64** | **~26 souborů** |

To je **~30% redukce** při zachování všech klíčových features pro show-case.

---

## ZÁVISLOSTI PO AUDITU

**Zachovat:**
- `pg` — PostgreSQL driver
- `pgvector` — vector support
- `ajv` — JSON Schema validace
- `fastify` — HTTP API
- `pino` + `pino-pretty` — logging
- `openai` — Azure OpenAI SDK + embeddings
- `dotenv` — lokální dev (env loading)
- `typescript` + `tsx` + `@types/node`
- `vitest`

**Posoudit:**
- `@nousresearch/hermes-agent` — ověřit stabilitu; mít fallback plán (vlastní ReAct loop)
- `@microsoft/microsoft-graph-client` + `@azure/identity` — jen pro SharePoint connector

**Vyhodit:**
- `drizzle-orm` + `drizzle-kit` — rozhodnuto
- `@anthropic-ai/sdk` — `openai-compatible.ts` pokryje
- `ollama` (npm package) — `openai-compatible.ts` pokryje
- `tiktoken` — heuristika stačí
- `@inquirer/prompts` + `chalk` + `ora` — TUI wizard odložen
- `cron-parser` — scheduler odložen
- `botbuilder` + `botframework-connector` — Teams odložen
