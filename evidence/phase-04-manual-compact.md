# Phase 4e — manual Compact acts on the resident model context

**Date:** 2026-12-12
**Status:** IMPLEMENTED and TESTED at contract level; LIVE PROMPT REDUCTION VERIFIED.
**Live answer quality:** NOT ACCEPTED. The compacted real-model reply contained a tool-shaped JSON payload instead of the requested clean summary.
**Full suite:** COMPLETE — 1,527 tests, 1,453 pass, 68 fail, 6 skipped; zero per-file failure-set delta.

## Deliverable and bounded design

Manual Compact now changes the history delivered to the resident, rather than only writing a checkpoint.
The visible durable chat log is never rewritten. For a conversation with more than two durable rounds,
one Compact writes one JSON archive containing all older rounds, leaves one control receipt and keeps the
latest two rounds. Three pairs therefore reach the resident: one archive receipt and two recent rounds.
No model generates a summary and no model call occurs during compaction.

The receipt is CONTROL context. `boundedHistory` preserves it through the relevance filter instead of
silently deleting the only pointer to the archive. Both resident entry points—the ordinary free-form route
and the named-capability route—use `affordanceHistory(4)` when the caller supplied no explicit turns.

## Root causes found by the red contracts

The unvalidated patch passed the old 27 contracts but did not establish the new behavior. New regressions
were observed RED for:

1. durable chat records had no stable identity;
2. each old round produced a separate archive, crowding out recent context;
3. the relevance filter removed the archive receipt before the model request;
4. a transient current-delivery item could be duplicated into earlier history;
5. timestamp comparison dropped turns written at the checkpoint's exact millisecond;
6. a second Compact cleared the prior receipt and archived again;
7. positional IDs and the 100-turn bounded read lost later turns;
8. persistence rewrote absolute Windows paths to `C:\Users\<user>`, breaking restart references;
9. full-length retained replies were restored from the sanitizer-truncated mirror rather than the durable log;
10. the named-capability resident branch bypassed the compacted projection entirely.

Evidence: `phase-04-manual-compact-red-isolated.log` (0/8 passing),
`phase-04-manual-compact-restart-red.log` (the full-length restart regression), and
`phase-04-manual-compact-named-route-red2.log` (the named-route regression). An earlier name-pattern run
selected zero tests and is not used as evidence.

## Implementation

- `src/session.mjs`: new durable turns carry a UUID. Older records remain readable through a legacy
  content-fingerprint/occurrence fallback.
- `src/harness/conversation-affordances.mjs`: synchronization uses source identity and a durable
  `compacted_through_source_id` cursor, never a timestamp or list position. Transient delivery items have
  no source identity and cannot become earlier history. Retained items are rehydrated from the authoritative
  durable log, repairing sanitizer truncation after restart.
- Archives use unique checkpoint filenames with `wx`, so a collision fails instead of overwriting an older
  archive. Only a home-relative reference is persisted; the absolute path is resolved at the model-context
  boundary, keeping the account-name sanitizer from corrupting the receipt.
- A no-op Compact preserves the cursor and resident projection. A later Compact gets a new archive path and
  leaves every earlier archive byte-identical.
- `src/resident.mjs`: the archive receipt is explicitly preserved as control context.
- `src/router.mjs`: both resident routes supply the same compacted history fallback.

## Contract evidence

- **37/37 focused contracts passed**: ten manual-Compact/resident contracts plus the previous 27
  persistence, wiring and session-affordance contracts.
- **118/119 affected tests passed**. The sole failure is the already-recorded missing
  `src/ui/circuit/app.js` case in `secret-handling-contract.test.mjs`; the same failure exists in the
  1,517-test baseline. No Compact/history/steering/persistence failure occurred in this set.

Logs: `phase-04-manual-compact-37.log` and `phase-04-manual-compact-affected-final.log`.

## Real-engine measurement and its limits

Instrument: `scripts/phase04-manual-compact-live.mjs`.
Receipts:

- `phase-04-manual-compact-live.json`: INVALID comparison. Both turns hit `trimmed_items: 6`;
  compacted prompt tokens were eight higher. The first inventory query was also invalid and is not used as
  teardown evidence. Independent inventory found no leftover matching process or listener.
- `phase-04-manual-compact-live-verified.json`: NOT ACCEPTED as a like-for-like comparison. The control
  made two model calls after a tool detour; the compacted turn made one and trimmed two items. Comparing the
  control's later call with the compacted first call would be invalid even though the naive difference was
  109 tokens.
- `phase-04-manual-compact-live-isolated.json`: **REDUCTION VERIFIED, answer quality NOT ACCEPTED.**

The final comparison used the production-supported lean projection and a supported non-maximum 8,191-token
window to isolate manual Compact from automatic fitting. Each turn took the ordinary model route, made exactly
one model call and had `trimmed_items: 0`. The comparison uses the FIRST and only call in each turn:

| measurement | control | restored Compact |
|---|---:|---:|
| engine prompt tokens | 4,444 | 4,420 |
| reduction | — | **24 tokens** |

A separate process wrote one archive of four rounds with cursor `turn-3`. A fresh daemon restored the
checkpoint and five projection items (one receipt plus two user/assistant rounds), then answered through the
real certified resident. The durable chat hash was unchanged by Compact. Both daemons exited, both daemon and
engine ports closed, and each final owned-process inventory returned zero rows without a query error.

**Answer-quality limitation.** The compacted reply included a `memory_retrieve` JSON-shaped payload instead
of the requested clean one-sentence summary. The receipt's numeric `passed: true` covers only the checks the
instrument actually encoded. It is NOT whole-feature or answer-quality acceptance. The supplemental
`phase-04-manual-compact-live-assessment.json` records `PARTIAL — PROMPT REDUCTION VERIFIED; COMPACTED
ANSWER QUALITY NOT ACCEPTED`.

## Full suite

The first attempt timed out after test 883 without a TAP summary and is invalid evidence. The tracked extended
run completed: **1,527 tests, 1,453 pass, 68 fail, 6 skipped** (421,864 ms). The 68 failures are the same
baseline failures: exact comparison found **0 added, 0 removed and 0 cause-changed failures**, with no per-file
delta. Evidence: `full-suite-after-manual-compact-final.log`,
`full-suite-classification-after-manual-compact-final.json` and `full-suite-delta-after-manual-compact.json`.
Final inventory found no owned test runner, live-proof process or listener.

## What this does not claim

- No semantic summary is generated. Older rounds are preserved in a lossless JSON archive behind a path
  receipt; the model may still fail to use that archive correctly, as the live reply demonstrates.
- No product commit was made. `E:pc-manager` remains deliberately uncommitted.
- No live Cipher home or cloud credential was read or used. All model runs used isolated scratch homes.
- No human-wake, cloud, sandbox or visual-acceptance claim is changed by this work.
