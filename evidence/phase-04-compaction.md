# Phase 4 — two-stage loss-aware compaction

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED into the turn path** ·
**Code:** `src/harness/compaction.mjs`, `tests/compaction.test.mjs`

## What it does

**Stage 1** archives oversized tool outputs to local files and leaves a **one-line path receipt** in
their place. It is loss-aware because the bytes are moved, never destroyed, and the receipt says exactly
where they went. Four things are never touched:

| never archived | why |
|---|---|
| the prefix | so the cache survives — a compaction that rewrites the prefix is a cache miss on every later turn |
| the latest five tool rounds | that is what the model is working on |
| every error result | an error is evidence |
| control states | they are the harness's own bookkeeping |

**No model call.** The function takes no model, calls none, and performs only file writes. A
compaction that asks a model to summarise is a different mechanism with a different failure mode.

**Stage 2** is arithmetic: a quarter of the window is reserved for output, and a checkpoint is taken at
95% of what remains. At the engine's 8,192-token window that is **2,048 reserved, 6,144 usable,
checkpoint at 5,836**.

## Verified — 9 of 9, each protection proven separately

- an oversized output in an **old** round is archived, and the written file's byte length equals the
  original — the bytes are moved, not destroyed
- the receipt is **exactly one line** and names the path
- an oversized output in one of the **latest five** rounds is not archived
- an oversized **error** result is not archived
- an oversized **control state** is not archived
- the **prefix digest is identical** before and after, and the prefix text is byte-identical
- nothing under the 256 KiB threshold is touched
- **zero model calls**, and a write stub shows the only side effect is one file write per archived output
- the budget refuses to be invented — a missing window or archive directory throws

## What this does NOT do

**Nothing calls it yet.** The turn path does not archive anything, so no real conversation has been
compacted. Wiring it into the resident's prompt assembly — and deciding when a round becomes "old" —
is the next step, and it is where the real risk lives: a compaction that runs at the wrong moment can
evict the round the model is reasoning about.

It also does not restore an archived output. The receipt names a path; reading it back is the caller's
decision.
