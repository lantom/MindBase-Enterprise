# Frontend Execution State — Subagent-Driven Development

> Po `/clear` přečti tento soubor a pokračuj přesně odtud.
> Příkaz k pokračování: "pokračuj podle plánu"

---

## Execution Approach

**Metoda:** superpowers:subagent-driven-development
**Plán:** `docs/superpowers/plans/2026-04-03-frontend.md`
**Working dir:** `C:\Users\tomas\OneDrive\Dokumenty\repo\MindBase-Enterprise`

Po přečtení tohoto souboru:
1. Přečti plán z `docs/superpowers/plans/2026-04-03-frontend.md`
2. Vytvoř TodoWrite se všemi 13 tasky
3. Spusť Task 1 subagent-driven způsobem (implementer → spec reviewer → code quality reviewer)

---

## Stav tasků

- [ ] Task 1: Entra ID Auth Stub
- [ ] Task 2: Chat SSE Endpoint
- [ ] Task 3: Static File Serving + Build Scripts
- [ ] Task 4: Frontend Scaffolding (Vite + React + TypeScript)
- [ ] Task 5: TypeScript Types + API Client + SSE Stream Parser
- [ ] Task 6: CSS — Theme, Layout, Components
- [ ] Task 7: Sidebar + Header Components
- [ ] Task 8: RightPanel + Panel Tabs
- [ ] Task 9: Chat Messages + Composer
- [ ] Task 10: HITL Card + ProgressStrip + CitationCard
- [ ] Task 11: useChat Hook
- [ ] Task 12: App Composition
- [ ] Task 13: Integration + Backend Tests

---

## Projekt Context (pro subagenty)

### Co existuje (NESMÍŠ přepsat bez důvodu)
- `src/` — kompletní TypeScript backend (Fastify, Protocol Engine, RAG, Observer, LLM providers)
- `src/api/server.ts` — Fastify server, registrace routes přes `createApiServer(deps)`
- `src/api/middleware/auth.ts` — API key auth middleware (X-API-Key header)
- `src/config.ts` — `AppConfig` interface + `loadConfig()` z env vars
- `src/index.ts` — main(), vytváří všechny závislosti a předává je do `createApiServer`
- `src/llm/anthropic.ts` — `AnthropicProvider` s `@anthropic-ai/sdk`
- `src/rag/context-builder.ts` — `RagContextBuilder` s metodou `buildContext(userId, query)`
- `tests/` — Vitest testy, 7 souborů, 61 testů, všechny procházejí
- `package.json` — scripts: build, start, dev, migrate, seed, test, typecheck

### Tech stack backendu
- Node.js + TypeScript (ESM, `"type": "module"`)
- Fastify v5
- PostgreSQL + pgvector
- `@anthropic-ai/sdk` pro Claude
- Vitest pro testy

### Klíčové konvence backendu
- Import paths končí `.js` (TypeScript ESM: `import { foo } from './bar.js'`)
- Route factory pattern: `createXxxRoutes(deps)` vrací async function pro `app.register()`
- Auth hook v `server.ts` — whitelist `/api/v1/health`, `/webhook`, statické soubory
- `ApiServerDeps` interface v `server.ts` — přidej sem nové deps

### Co task musí přidat/změnit
Viz detailní popis každého tasku v plánu.

---

## Model doporučení pro subagenty

| Task | Model | Důvod |
|---|---|---|
| 1 (Entra stub) | sonnet | Mechanický, 2 soubory |
| 2 (Chat SSE) | sonnet | Klíčový endpoint, integrace s existujícím kódem |
| 3 (Static serving) | haiku | Triviální |
| 4 (Vite scaffold) | haiku | Konfigurace souborů |
| 5 (Types + API client) | haiku | Čisté TypeScript typy |
| 6 (CSS) | haiku | Copy-paste z plánu |
| 7 (Sidebar + Header) | haiku | Jednoduché React komponenty |
| 8 (RightPanel + tabs) | haiku | Jednoduché React komponenty |
| 9 (Chat components) | sonnet | Composer s logikou slash commands |
| 10 (HITL + strips) | haiku | Jednoduché komponenty |
| 11 (useChat hook) | sonnet | Komplexní state management + streaming |
| 12 (App composition) | haiku | Wiring komponent dohromady |
| 13 (Integration tests) | sonnet | E2E ověření |

---

## Verifikace před startem

Před spuštěním Task 1 ověř:
```bash
npx tsc --noEmit    # musí projít
npx vitest run      # 61 testů musí projít
```

---

## Instrukce pro implementer subagent (šablona)

Každý subagent dostane:
1. **Scene-setting:** "Implementuješ Task N z frontend plánu pro MindBase Enterprise..."
2. **Plný text tasku** z `docs/superpowers/plans/2026-04-03-frontend.md`
3. **Projekt context** (sekce výše)
4. **Instrukce:** "Postupuj přesně podle kroků. TDD: nejdřív test, pak implementace. Commituj po každém tasku."
5. **Tools:** Read, Write, Edit, Bash, Glob, Grep

Reviewer subagenty dostanou:
- Plný text tasku (spec requirements)
- `git diff HEAD~1` nebo git SHA rozsah
- Instrukci: "Ověř, že implementace splňuje spec. Nehledej styl — jen spec compliance."
