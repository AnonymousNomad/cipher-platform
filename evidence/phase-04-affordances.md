# Phase 4 — Steer versus Queue, Side Chat, manual Compact, Fork

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED** ·
**Code:** `src/harness/session-affordances.mjs`, `tests/session-affordances.test.mjs`

## The four mechanisms

**Steer versus Queue.** While a turn is running, an incoming message either reaches the running turn or
waits for it to close. **The mode must be chosen — it is not defaulted.** A default would suit the
harness, not the operator, and the failure is silent in both directions: a steer that became a queue
arrives too late to change anything, and a queue that became a steer interrupts work the operator
wanted finished.

**Side Chat.** A conversation beside the main one. It never touches the main transcript — proved by
digest equality, not by assertion.

**Manual Compact.** Compaction happens when the operator asks for it, and only then. It is **refused
while a turn is live**: compacting the context a running turn is reasoning over is how a model loses
the round it was in the middle of. When it runs it writes a checkpoint and a receipt.

**Fork.** A child session starts from a point in the parent. The parent is byte-identical afterwards,
the child has its own identity, and a turn in the child never appears in the parent.

## Verified — 10 of 10

- a message while idle is delivered immediately
- **while a turn is live, no mode means no delivery** — nothing queued or steered by accident
- a steer reaches the running turn and is never dropped
- a queued message is **never delivered early**, and is delivered when the turn closes
- queued messages keep their order
- a side chat leaves the main transcript digest unchanged
- manual compact is refused while a turn is live, and **no checkpoint is written for a refused compaction**
- manual compact archives the old oversized output, leaves the prefix unchanged, and records a checkpoint
- a fork starts from the parent, leaves the parent byte-identical, and the child's turns never reach it
- a session refuses to exist without an identity, and an empty message is refused

## What this does NOT do

**Nothing calls them.** The resident has no steer or queue path, there is no side chat surface, and no
UI offers manual compact or fork. These are the mechanisms; the surfaces that use them are later work.

The compaction they invoke is the same `compactStage1` from gate 4a, so the protections — prefix, latest
five rounds, errors, control states — apply here unchanged.
