---
name: sla-monitoring
description: SLA tracking and escalation procedures
version: 1.0.0
author: MindBase Enterprise
license: MIT
---
# SLA Monitoring

## When to Use
When the user asks about process deadlines, SLA compliance, or when a process is approaching its deadline.

## Procedure
1. Check active processes with `process_list`.
2. For processes with SLA: calculate remaining time, warn if > 80% elapsed.
3. Escalate via `hitl_create_ticket` if SLA is breached.
