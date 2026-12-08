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
   needs the recorded decisions **recovered**, so the loop can skip the model call for steps already
   receipted and go on asking it for the rest.

   **Correction to an earlier reading of mine:** I first wrote that a resume would need the decisions
   *replayed*, and named `src/harness/replay.mjs`. That is wrong, and reading the module shows why:
   `replayRun` **re-executes** every recorded call — it is a determinism check with `model_calls: 0`.
   Replaying a receipted step in a resume would run its side effect a second time, which is exactly what
   the journal exists to prevent. A resume must SKIP a receipted step, not replay it.
2. **Where the receipt is written.** The receipt must be durable BEFORE the step counts as done, inside
   a loop that currently writes one evidence record for the whole run at the end.
3. **Resume semantics.** A resume must re-enter a model-decided loop at a step boundary without
   re-asking the model for decisions already taken and receipted.

A coarse alternative — refusing to re-run a completed mission id — would be a **false claim** of this
gate: an interrupted mission would restart from the beginning rather than resume from its checkpoint.
It was considered and rejected.

## The concrete shape, read from the loop

`executeMission` in `src/harness/kernel.mjs` runs `while (step < maxSteps)`, and each iteration:
projects the context, asks `provider.next({ projection, round: 0, step, mission, model, last })`,
increments `step`, applies the structural patch, and calls `invokeTool(toolId, args, { approval })` —
which pushes the call into the `calls` array that the run's evidence is assembled from at the end.

A journal wiring therefore has one insertion point and one obligation:

- **before** `provider.next`, ask whether `${missionId}:${step}` already has a receipt; if it does, do not
  call the provider and do not invoke the tool — push the recorded call into `calls` so the run's evidence
  stays complete;
- **after** a step invokes, append its receipt, keyed the same way, so a later process sees it.

The journal must be optional: with none bound the loop is exactly what it is today, which is what keeps
the 174 harness contract tests meaningful.

## Wired into the harness, on an explicit resume

`executeMission` now accepts an optional `journal`. Before it asks the provider for a step it looks for
`${missionId}:${step}` in the journal; a receipted step is **skipped** — no provider call, no second
invocation — and its recorded call is pushed into the run so the evidence stays complete. After a step
acts, its receipt is appended under the same key.

`runMission` passes the journal through, and `createHarnessService` binds one **only when a run asks to
resume** (`input.resume === true`), with the directory supplied by the service. Both `localService` and
`cloudService` pass `<CIPHER_HOME>/state/missions`.

**Binding it unconditionally was considered and rejected:** a fresh run would then skip steps an earlier
run receipted, which is not what the operator asked for. A resume is an explicit act.

### Verified at the kernel — 2 of 2

A second kernel and a second provider share one journal: the first run invokes the tool twice and writes
two receipts; the second run **invokes nothing**, asks the model only for the step that had no receipt,
adds no duplicate receipts, and its evidence still contains both recorded calls. With no journal bound,
the loop is exactly what it was.

The harness contract suite is unchanged at **174 of 174**.

## Where gate 4 stands

Both halves now exist as verified units: the durable idempotency claim across processes
(`phase-04-idempotency.md`) and the mission resume with zero lost receipts (this file). **The gate is
still not met**, because neither is wired into the approval and mission paths, and no test yet drives
the real endpoint an operator uses.
