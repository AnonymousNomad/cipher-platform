# Phase 2 — turn telemetry (gap G13): implemented and verified

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED for three of the four items** ·
**Evidence:** `evidence/phase-02-turn-telemetry.json`, `evidence/phase-02-turn-receipt.json`

The requirement (phase work item 3): "Telemetry on every turn: TTFT measured from the start of the
request, tokens/s, token counts, exit codes, receipt id, and the reused-token count."

---

## What changed in the product

All four files are in `E:\pc-manager` and are **uncommitted** — the owner has not asked for product
commits, so the tree is left for his review.

| file | change |
|---|---|
| `src/engine/turn-state.mjs` | the record gains `platform_ttft_ms`, `receipt_ids` and `exit_code`; `addTiming` accepts `platformTtftMs` and sets it **once**, from the first chunk, staying null when nothing streamed; `close` accepts `receiptIds` (filtered to non-empty strings, capped at 64) and derives `exit_code` — 0 answered, 1 faulted; `snapshot` exposes all three |
| `src/resident.mjs` | passes `platformTtftMs: firstDeltaAt - callStarted`. The timestamp `firstDeltaAt` **already existed** in the module — it was captured and then dropped. Gap 1 was a missing field, not a missing clock |
| `src/router.mjs` | collects receipt ids from the execution trace's `tool.execution.completed` events and passes them to `close` on both the normal and the throwing path |
| `tests/turn-state.test.mjs` | five new tests, including a guard that the **published bus event shape is unchanged** |

**The wire contract did not move.** The existing test pins the exact key set of the published turn event,
so the new measurements live in the record and in `/api/turn`, never on the bus event. The new test
asserts both the open and the closed event still carry exactly the contract keys.

**Tests: 20 of 20 pass** (was 15 of 15), 610 ms, on a scratch home.

## Verified against a live engine, three runs

| field | what was observed |
|---|---|
| `platform_ttft_ms` | **12,218 ms** against the engine's own **11,840.25 ms** on a streamed model turn — a **377.7 ms** difference, which is connect and arrival. Null on both deterministic turns that made no model call |
| `exit_code` | **0** on the two answered turns; **1** on the refused turn (`outcome: fault`, `reason: CONCERNED`) |
| `receipt_ids` | `[]` when the turn ran no governed action; **`["89e7a93f-292f-49cd-b4b2-7818003fa50d"]`** on a turn whose class-1 `scratchpad_append` executed, matching the ledger entry exactly (`ok: true`, `class: 1`, `via: standing_grant`) |

Both figures stay honest under the module's own rules: an unmeasured value is null, never zero, and the
engine's number is kept beside the platform's rather than replaced by it.

## A finding from the first live run: a refused governed action writes no receipt

The first run's governed action was **refused**: `AUTHORITY_REQUIRED`. The deterministic route calls
`invoke()` — the non-operator path — and no grant existed for the class-1 capability.

**No `action_receipt` was written for that refusal.** The refusal is still visible: the turn closed as
`fault` / `CONCERNED` with `exit_code: 1`, and the execution trace carries the
`tool.execution.completed` event with `ok: false`. With a standing grant the same action executes and
writes a receipt carrying `via: standing_grant`.

**Recorded, not changed.** The workstation's law is "no claim without a receipt", and a refusal makes no
claim. Whether a refusal should also leave a ledger entry is a design question for the owner, not a defect
this phase should fix on its own.

## What is still open

- **The reuse measurement (gap 3) is not implemented.** The engine reports `reused_tokens: 0` on every
  reply, and the platform still does not measure reuse itself. The throughput run's repeat probe showed no
  measurable reuse benefit at 5,280 tokens, but that probe was not byte-identical, so reuse at depth is
  **NOT ESTABLISHED**.
- **Durability (gap 4) is unchanged**: the ledger appends without an fsync, which costs nothing against a
  killed client or a killed daemon and only matters on a machine crash.
