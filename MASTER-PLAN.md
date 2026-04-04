# MindBase Enterprise — Master Plan

> Průběžně aktualizovaný přehled stavu projektu. Aktualizuj po každé dokončené fázi.

**Aktuální stav:** `IN PROGRESS — Fáze 0 (příprava)`  
**Cíl:** Kompletní TypeScript → Python rewrite s hermes-agent jako core frameworkem  
**Spec:** `docs/superpowers/specs/2026-04-04-mindbase-hermes-migration-design.md`  
**Plán:** `docs/superpowers/plans/2026-04-04-mindbase-hermes-migration.md`  

---

## Sub-Agent Protokol (POVINNÉ)

Každý sub-agent MUSÍ:
1. Začít příkazem `/clear` (vyčistit kontext)
2. Číst POUZE soubory relevantní pro přiřazený task (viz plán)
3. Udržovat kontext pod 60% — při přiblížení: commitnout, zdokumentovat, předat
4. Po každém tasku: spustit testy, commitnout, označit jako hotové
5. NIKDY nemodifikovat soubory v `vendor/hermes-agent/`

---

## Fáze a stav

| Fáze | Popis | Tasky | Stav |
|------|-------|-------|------|
| **0** | Příprava (design, spec, plán) | — | ✅ DONE |
| **1** | Foundation (hermes submodule, Python projekt, DB, auth, FastAPI) | T1–T5 | ⬜ TODO |
| **2** | API Layer (Conversations, Documents) | T6–T8 | ⬜ TODO |
| **3** | Hermes Integration (client, chat SSE, MCP, skills) | T9–T12 | ⬜ TODO |
| **4** | Protocol Engine (DAG, Corridor, SLA, HITL) | T13–T17 | ⬜ TODO |
| **5** | Observer (metrics, meta-agent) | T18 | ⬜ TODO |
| **6** | MCP Tools + Agent Registry | T19 | ⬜ TODO |
| **7** | Messaging Gateways (Telegram, Teams) | T20–T21 | ⬜ TODO |
| **8** | DevOps (Ingestion, Docker, Helm) | T22–T25 | ⬜ TODO |
| **9** | Testing + Cleanup (integration tests, TS removal, smoke) | T26–T28 | ⬜ TODO |

---

## Aktuální blokery

_Žádné._

---

## Klíčové technické rozhodnutí

| Rozhodnutí | Volba | Důvod |
|-----------|-------|-------|
| Hermes integrace | Git submodule (`vendor/hermes-agent/`) | Nezávislá aktualizace |
| Backend | FastAPI + psycopg3 | Async, moderní Python |
| Hermes komunikace | HTTP API `:8642` | Čistá izolace |
| RAG | Hermes memory source přes MCP | Hermes 0.7 multi-memory |
| DB | PostgreSQL + pgvector (beze změny) | Migrace SQL kompatibilní |
| Frontend | React + Vite (beze změny) | Stejný API kontrakt |

---

## Hermes Update Postup

```bash
cd vendor/hermes-agent
git pull origin main
cd ../..
python scripts/setup_hermes.py
pytest tests/ -v
git add vendor/hermes-agent
git commit -m "chore: update hermes-agent to <verze>"
```

---

## Statistiky

- **Celkem tasků:** 28  
- **Celkem kroků:** 120  
- **Hotové tasky:** 0 / 28  
- **Odhadovaný rozsah:** Kompletní backend rewrite (~5000 řádků Python)

---

_Naposledy aktualizováno: 2026-04-04_
