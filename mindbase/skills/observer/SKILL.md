---
name: observer
description: Observer meta-agent analysis and proposal procedures
version: 1.0.0
author: MindBase Enterprise
license: MIT
---
# Observer Procedures

## When to Use
When analyzing agent fleet health, detecting anomalies, or generating optimization proposals.

## Procedure
1. Collect metrics: `observer_metrics` for the relevant time window.
2. Identify agents with error rate > 10% or latency > 3x baseline.
3. For autonomous fixes (retry, fallback): execute directly.
4. For proposals (prompt change, model swap): call `observer_create_proposal` with evidence.
