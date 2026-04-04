---
name: hitl-handling
description: Human-in-the-loop ticket creation and resolution
version: 1.0.0
author: MindBase Enterprise
license: MIT
---
# HITL Handling

## When to Use
When a process requires human approval before proceeding, or when an anomaly requires human decision.

## Procedure
1. Create ticket: `hitl_create_ticket` with context, options, and deadline.
2. Notify user via active messaging platform.
3. Poll `hitl_ticket_status` until resolved (max 24h).
4. On approval: continue process. On rejection: halt and notify.

## Pitfalls
- Never auto-approve a `strict` checkpoint ticket.
