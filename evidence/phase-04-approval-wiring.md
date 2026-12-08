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
  through the server.
- **The mission journal is not wired** into the harness's mission loop.

## Both services now bind the durable ledger

`localService` (`src/harness/local-routes.mjs`) and `cloudService` (`src/cloud/routes.mjs`) are each
constructed with `createIdempotencyLedger({ dir: <CIPHER_HOME>/state/idempotency })`, beside the
operator's pending ledger they already bound. The harness contract suite is unchanged at **174 of 174**.

## Why the endpoint test is harder than it looks

Two facts, read from the product rather than assumed. `openPending` **mints its own record id** (`p_`
plus a UUID), so two processes cannot be made to collide on a chosen id. And the pending ledger is
**file-backed**, so a second process sees the first's `result_at` and is refused by
`PENDING_ALREADY_EXECUTED` — the pending ledger's own guard, not the claim.

The claim is therefore the backstop for the window **between claiming and recording**, which a test can
only exercise by pausing the first process mid-invoke.

## The real endpoint, driven across two processes

`tests/approval-endpoint.test.mjs` boots the real server twice, in two processes, on one Cipher home.
Process A opens a record, approves it through `/api/pending/decide` and executes it through
`/api/harness/pending/execute`. Process B — which never saw that execution — tries the same record and is
refused with **409 `PENDING_ALREADY_EXECUTED`**. The durable ledger on disk holds **exactly one claim**.

**What this proves, and what it does not.** It proves that an approval executes at most once per durable
record across processes, through the endpoint an operator actually uses. It does **not** prove a real
tool action: with no mission behind it the kernel refuses the call with `UNKNOWN_TOOL`, so the record is
executed-and-recorded without a tool running. And the layer that refuses the second process here is the
pending ledger's own `result_at`, not the claim — the claim remains the backstop for the window between
claiming and recording.

One fixture defect fixed on the way: a forced `process.exit` while the server handle was closing tripped
a libuv assertion on Windows. The process now ends by letting the loop drain.
