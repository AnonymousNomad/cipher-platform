---
name: resumable-sessions
description: Resume a long session within the same context budget with zero lost receipts. Use when designing session state, compaction, snapshots or restart survival.
---

# Resumable sessions

Covers gap **G7** (session state, severity high). Phase 3.

## What to do

1. A **round** is the unit of resumability and of budget. A **step** is the unit of evidence.
2. A mission interrupted at any step resumes from the last checkpoint with the **same context
   budget** and zero lost receipts.
3. Persist the warm slot across a client restart so a restart does not cost a full prefill — and
   report it when the slot could not be restored.
4. The register's gate is a **200-turn session** resumed within the same budget with zero lost
   receipts. That is the number to design against, not a vague "long session".

## Why

OpenCode has snapshots and compaction; Cline has checkpoints. We have none, so long sessions cannot
be resumed or bounded. On a machine where a full prefill of a 3,702-token prompt takes 55.6 seconds,
losing the warm slot on every restart is a real cost.

## What not to do

- Do not compact by summarising the record. Evidence is raw, never summarised; a summary is a
  projection, not the record.
- Do not resume without a receipt. A resume that cannot be audited is a guess.
- Do not silently re-prefill and present it as a restore.

## Issues

- The 200-turn gate against an 8,192-token context is a genuine constraint, not a formality.
- Slot persistence and prefix reuse interact: a restored slot must carry its `base_key`.

## Dependencies

Phase 3 slot persistence, `prefix-cache-discipline`, `deterministic-replay`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a resume loses a receipt | the record is incomplete and nobody knows | zero lost receipts is a gate, not a goal |
| compaction summarises evidence | a later grader cannot re-score | evidence stays raw; summaries are projections |
| a restored slot carries a stale key | wrong tokens served from a stale KV | the base key travels with the slot |
| a restart silently re-prefills | 55 seconds of latency presented as a restore | report the restore or the loss |
