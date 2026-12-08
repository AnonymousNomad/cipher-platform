# Phase 2 exit gate — the killed client and the warm slot

**Date:** 2026-12-08 · **Status: MET — VERIFIED** · **Evidence:** `evidence/phase-02-killed-client-governed.json`,
`evidence/phase-02-readback.json`

**Gate (ledger row 2):** "a client killed and restarted mid-session loses no receipt, and the warm slot is
either restored or its loss reported." The repo's own phase document adds: "Both halves must be shown; a
restart that silently re-prefills is a failure."

---

## The shape of the test, and why it is this shape

A plain chat turn writes **no receipt by design** — `resident.mjs` calls `record()` zero times, and the
evidence ledger is written only by `boot`, `shutdown`, `run_scope_teardown`, `letter_read`,
`action_receipt` and `mission_receipt`. The earlier gate run tested a chat turn and correctly found the
ledger unchanged; that was the wrong kind of turn, not a defect.

The governed action used here is **`scratchpad_write`, class 1**, reached through the operator-approved
route `POST /api/scratchpad/write`. `workstation/index.mjs:744` writes an `action_receipt` for every
class-1/2 action, so this is the shape that produces a receipt. The note lands inside
`<CIPHER_HOME>/scratchpad`, and the whole run happens on a **scratch home** and port 8742, so nothing live
is touched.

The client is a **separate process** (`scripts/gate-killed-client-probe.mjs`) that writes a raw HTTP request
and then dies. It never attaches a data listener, so it reads no response byte by construction. The token is
read from disk by the probe itself and never appears in argv, output or evidence.

## What was run, and what came back

Engine ready after **77,398 ms** on a fresh daemon. GPU at ready **3,833 MiB** of 6,144.

| case | client | note on disk | receipt in ledger |
|---|---|---|---|
| A | ended mid-request (half a body sent) | **no** | **none** |
| D | **hard-killed** (`taskkill /F`) mid-request | **no** | **none** |
| B1 | full request sent, process ended at once, no response byte read | **yes**, text matches | **yes** — `bafda7fe…`, `ok: true`, `class: 1`, `via: explicit_approval`, `timing_ms: 5` |
| B2 | full request sent, **hard-killed** 1.5 s later | **yes**, text matches | **yes** — `850d5985…`, `ok: true`, `class: 1`, `via: explicit_approval`, `timing_ms: 6` |

**The strongest single fact: in case B1 the receipt was written 5 ms AFTER the client process had already
ended.** The server completed the governed action and wrote the durable record with no client left to tell.
That is the gate's first half, measured rather than argued.

**Cases A and D are the other direction and matter as much.** An action that never happened leaves no note
and no receipt — the ledger grew by **0** in both. A killed client cannot manufacture phantom evidence.

**The restarted client (case C), re-verified through a second daemon process:** `GET /api/scratchpad/read`
returned 200, `result.ok: true`, `gate-b2.md`, **65 bytes = the 65 expected**, text byte-identical. Both
gate receipt ids are visible through the product's own `GET /api/evidence`. The two reads added **0**
ledger entries — reads are class 0 and stay quiet by design. The note and the receipts survived a full
daemon restart, so they are durable across processes, not just across connections.

## The warm slot — both halves

**A client restart costs no prefill at all.** Across all four client deaths the engine pid stayed **43740**
and `/api/engine` reported `ready: true`, `phase: READY`, `ownership: owned`, `restarts: 1`. The slot is
held by the always-on host; a thin client dying does not touch it.

**When the engine itself dies, the loss is reported and the engine comes back.** The owned pid was verified
as a `covert-engine` process before it was killed:

| ms after the kill | what the platform reported |
|---|---|
| 302 | `ready: false` — the loss is visible immediately |
| 2,321 | supervisor `reason: "EXITED:1"`, `running: false`, pid cleared |
| 9,141 | `phase: STARTING`, `restarts: 2`, new pid 20924 |
| 17,270 | `ready: true`, `phase: READY` — restored |

The restart was **not silent**: 17.3 s of reported not-ready, plus `restarts` and `last_exit` on
`/api/engine`. That is the failure mode the phase document names, and it did not occur.

**A live control for the exit-verdict defect.** The killed engine's exit record reads
`reached_ready: true`, `uptime_s: 90`, `code: 1`. In a supervisor-initiated stop the same field reads
`reached_ready: false` because `terminateOwnedEngine` drops the child handle before the exit event
arrives. Same engine, same supervisor, two opposite verdicts — the defect is now **confirmed by a live
control** to be confined to the supervisor's own stop path, not to readiness detection.

## Two instrument defects of this agent, found and fixed in this run

1. **The read-back compared the wrong field.** `note_text_matches: false` in the first evidence file was
   my driver reading `body.text`; the capability envelope carries the payload under `body.result`. The
   re-run through a fresh daemon compares `body.result.text` and returns **true**, 65 of 65 bytes.
2. **The first verifier fetched before the daemon had bound its port** (`fetch failed`), because it waited
   for the operator token *file*, which already existed from the gate run — and it exited without stopping
   the daemon it had spawned. Both fixed: it now waits for `/health` to answer (2,924 ms) and stops the
   daemon in a `finally` block. Verified by the passing re-run.

The earlier attempt-2 evidence (`evidence/phase-02-killed-client.json`) is left in place; it records the
chat-turn run and the readiness-instrument correction.

## What this gate does NOT establish

- **There is no slot concept in the product.** A search of `src/engine` for `slot`, `prefill_required`
  and `restored` returns only `restoredReason()`. The platform reports the engine's absence and its
  restart; it cannot state that the KV prefix was lost and a full prefill is required. Phase work item 4's
  "report when the slot could not be restored" is therefore satisfied only in the weak sense.
- **The interim contract's cold-start figures do not reproduce.** Ready times measured today: **37.0 s**
  (attempt 2), **68.2 s** (measurement run), **77.4 s** (this run) against the contract's 139–244 s. The
  restart after a kill was ready again in **17.3 s**, which is a new number and probably reflects a warm
  page cache — that is a hypothesis, not a measurement.
- **Throughput at the depth the platform uses is still not measured**, and the lineup gate depends on it.
- **Telemetry gap G13 is still open**: platform-side TTFT, exit code, receipt id on the turn record, and a
  reuse measurement that does not trust the engine's `reused_tokens: 0`.

## Machine state at the end

Daemon stopped through `main.mjs --stop`; **0** covert-engine processes; no listener on 8741, 8742 or
8788; GPU back to **655 MiB** of 6,144.
