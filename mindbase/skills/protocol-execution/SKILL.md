---
name: protocol-execution
description: How to start, monitor, and control MindBase process workflows
version: 1.0.0
author: MindBase Enterprise
license: MIT
---
# Protocol Execution

## When to Use
When the user asks to start a business process, workflow, or automated task defined in a protocol.

## Procedure
1. List available protocols with `protocol_list`.
2. Start a process: `process_start` with protocol ID and input parameters.
3. Monitor status: `process_status` — report progress to user.
4. If a checkpoint is reached: `hitl_create_ticket` and inform the user they need to approve.

## Pitfalls
- Never skip HITL checkpoints marked as `strict`.
- Always confirm with the user before starting an irreversible process.
