# Phase 4 — the durable claim is wired into the approval execute path

**Date:** 2026-12-08 · **Status: WIRED at the approval layer and VERIFIED; no test drives the real endpoint yet** ·
**Code:** `src/harness/pending-approval.mjs`, `src/harness/service.mjs`, `tests/approval-idempotency.test.mjs`

## What changed

`executeApproved` now claims a durable key **before** it invokes the tool, keyed on
`(pending_id, tool_id, args_sha256)` — the same triple the approval record already binds. The in-process
`inFlight` set could not see another process; the ledger can. A refused claim returns **409
`PENDING_ALREADY_CLAIMED`** and names who already ran it.

Two details that matter more than the happy path:

- **A tool that throws releases the claim.** The action never ran, so the claim is a failed preparation,
  not a result — otherwise a retry would be refused forever.
- **Without a ledger bound, nothing changes.** The bridge keeps its in-process guarantee and reports no
  claim, so every existing caller behaves exactly as before.

`createHarnessService` accepts an `idempotency` option and passes it to the bridge; unbound, the bridge
is built as it always was.

## Verified — 3 of 3 at the approval layer

The test builds **two bridges with separate in-process state and separate views of the pending ledger**,
sharing one durable directory. That is the real failure the claim exists for: each process believes it is
first, and only the durable claim can tell them otherwise.

- the second bridge is refused with `PENDING_ALREADY_CLAIMED`, and **the tool ran exactly once** across
  both
- a throwing tool releases the claim, and the retry succeeds
- with no ledger bound, the bridge behaves exactly as before and reports no claim

The harness contract suite is unchanged at **174 of 174**; the cross-process ledger suite is **5 of 5**
and the mission-resume suite **4 of 4**.

## What still blocks gate 4

- **No test drives the real endpoint.** `/api/harness/pending/execute` exists and calls
  `service.executeApproved`, but the full ask → approve → execute flow is not yet driven end to end
  through the server, and no service in `server.mjs` is constructed with an `idempotency` ledger yet.
- **The mission journal is not wired** into the harness's mission loop.
