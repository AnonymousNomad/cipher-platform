# Phase 4 — a mission resumes with zero lost receipts

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED into the harness mission loop** ·
**Code:** `src/harness/mission-journal.mjs`, `tests/mission-resume.test.mjs`

## The two ways to lose a receipt

1. **A receipt written but not durable.** Every append is synchronous, so a killed process loses nothing
   it claimed.
2. **A step re-run after a resume**, producing a second receipt for work already done. A step whose
   receipt exists is **never** run again.

The journal is append-only JSONL, one receipt per completed step, in order. It is the source of truth
for what has been done — not a cache, not a summary. A resume reads it and continues from the first
step that has no receipt.

## Verified — 4 of 4, with a real interruption

- **a mission killed after step 2 resumes and loses no receipt.** A child process runs the mission and
  exits abruptly; the two receipts written before the kill are still there; a second process runs only
  `step-3` and `step-4`, skipping the receipted steps; the journal ends with **exactly one receipt per
  step, in order, with no duplicates**
- a completed mission is not re-run and gains no receipts
- **a step that throws leaves no receipt claiming it ran** — only the completed step is receipted, and a
  resume re-runs the failed step and continues
- a journal refuses to exist without an identity, and an empty mission is refused rather than run

## What this does NOT do

- **It is not wired into the harness's mission loop.** The kernel has its own path; this journal is not
  consulted by it.
- **The append is synchronous, not fsynced.** A killed process or a killed daemon loses nothing; a
  machine crash could lose the tail. That is the same boundary the evidence ledger already states, and
  it is recorded here rather than glossed.

## What wiring it into the harness would require

Read from `src/harness/kernel.mjs`, not assumed. The harness's mission loop is **model-decided**: each
step's tool and arguments come from the provider, inside `executeMission`, and the run is assembled into
an evidence record. Three things follow, and none is an edit:

1. **Step identity.** A journal needs a stable id per step. In this loop a step is an index into a
   model-decided sequence, so the same index is not the same work across two runs — a resumed mission
   would need the recorded decisions replayed, which is what `src/harness/replay.mjs` exists for.
2. **Where the receipt is written.** The receipt must be durable BEFORE the step counts as done, inside
   a loop that currently writes one evidence record for the whole run at the end.
3. **Resume semantics.** A resume must re-enter a model-decided loop at a step boundary without
   re-asking the model for decisions already taken and receipted.

A coarse alternative — refusing to re-run a completed mission id — would be a **false claim** of this
gate: an interrupted mission would restart from the beginning rather than resume from its checkpoint.
It was considered and rejected.

## Where gate 4 stands

Both halves now exist as verified units: the durable idempotency claim across processes
(`phase-04-idempotency.md`) and the mission resume with zero lost receipts (this file). **The gate is
still not met**, because neither is wired into the approval and mission paths, and no test yet drives
the real endpoint an operator uses.
