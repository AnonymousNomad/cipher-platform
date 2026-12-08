# Phase 4 — an approval executes at most once per durable record, across processes

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED into the approval path** ·
**Code:** `src/harness/idempotency.mjs`, `tests/idempotency-cross-process.test.mjs`

## The claim, and the claim not made

The claim is **at most once per durable record, across processes** — not "exactly once", which is a
promise no process can keep. A second attempt is refused, and the refusal says what already ran.

## The mechanism

Two processes that both read an empty ledger and both write would both believe they claimed. So the
claim is an **exclusive file create**: `open(path, 'wx')` fails when the file exists, atomically, on
Windows and POSIX alike. Whoever creates the lock owns the key; everyone else is refused. No lock
service, no dependency.

The key binds the durable record: `sha256(pending_id | tool_id | args_sha256)`. A different pending
record, a different tool, or different arguments is a different key — and the same record always yields
the same key.

## Verified — 5 of 5

- **two real node processes racing on one key produce exactly one winner**, from different pids, and the
  ledger holds **one** entry rather than two
- the key binds pending, tool and exact arguments, and is stable for the same record
- a second claim in one process is refused and names what already ran
- completion records the result digest, and a **released** preparation may be claimed again
- a claim without a key is refused rather than guessed

## A bug of mine, found by the failure

The first run failed because the race fixture was resolved from `process.cwd()` — which is the notes
workspace, not the product repo — so the path silently pointed at nothing. It now resolves from the test
file itself. A cwd-relative path in a suite run from elsewhere is a silent miss, not an error.

## What still blocks gate 4

1. **It is not wired.** The harness seam bridge still enforces exactly-once with an in-process set; the
   durable claim is not consulted before an approved record executes.
2. **No test drives the real endpoint yet.** This test drives the ledger through two real processes,
   which is the hard half, but the gate asks for a test that drives the endpoint an operator actually
   uses.
3. **The mission-resume half is untouched**: a mission interrupted at any step resuming from its last
   checkpoint with zero lost receipts.
