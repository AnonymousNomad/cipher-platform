# WS-10 items 1-3 — compaction continuity guarantees

Date: 2026-12-23. Worktree: `E:\pc-manager`. Plan: `E:\cipher-platform\plans\FINISH_LINE_PLAN_20261223.md` section 11. Research: `E:\cipher-platform\research\DSH_MCODE_IDEAS_20261223.md` rows 1, 4, 5.

## Result

All three WS-10 items are implemented, test-first, uncommitted (parent verifies/commits). Stage 1 remains zero-model-call and does not change the prefix; the backstop is appended by the host after the checkpoint.

## Source provenance (documentation vs code)

- **Item 1 — post-checkpoint backstops (MCode): DOCUMENTATION.** Source is MCode docs `get-started/context-and-compaction.md` — "Four Deterministic Host Backstops" (research row 1). The MCode app code was not read or run in this session. Cipher gap was confirmed against Cipher code (`src/harness/compaction.mjs`, `compaction-adapter.mjs` had no state block).
- **Item 2 — tool-call/result pairing validation (DSH): DOCUMENTATION.** Source is local DSH docs `subsystem-compaction.md` lines on `toolPairingBalancedBefore/After` (research row 4). DSH was not cloned or run (plan §11 states DSH ideas are documentation claims, not code readings).
- **Item 3 — durable compaction lock (DSH): DOCUMENTATION.** Source is local DSH docs `subsystem-compaction.md` lock paragraph `compaction/start|summary|end` (research row 5). Not a DSH code reading.
- All Cipher-side gap checks were against actual Cipher code (now modified); no upstream product code was executed.

## What changed (file:line)

### New files
- `tests/ws10-backstop.test.mjs` — 6 tests: verbatim builder content, explicit empty sections, host append after stage 1 with zero model calls + unchanged prefix, forged/stale backstop replacement, host-store collection (goals/todos/subagents/delegations), real `residentTurn` integration with stubbed chat.
- `tests/ws10-pairing.test.mjs` — 10 tests: clean pair, orphan call/result detection, range replace/trim refusal before replacement, paired removal allowed, text trim allowed, resident message classification/refusal, legacy-orphan tolerance, explicit call-id matching.
- `tests/ws10-lock.test.mjs` — 7 tests: start→summary→end order and release, adapter lifecycle with apply, unmatched start blocks compactStage1/compactResidentMessages/manualCompact, start+summary without end blocks, failure mid-lock leaves orphan, released lock allows later compaction, resident entry blocked with no fake archive.

### Modified files
- `src/journal.mjs`
  - `:34` `COMPACTION_JOURNAL_SCHEMA`, `:36` `compactionJournalFile()` (`CIPHER_HOME/journal/compaction.jsonl`), `:41` `appendCompactionEvent()` (synchronous durable append), `:49` `readCompactionJournal()`, `:63` `compactionLockState()` — unmatched `compaction/start` (no matching `compaction/end`) reports `locked: true`.
- `src/harness/compaction.mjs`
  - `:42` `compactionLockStatus()`, `:47` `assertCompactionUnlocked()` throws `COMPACTION_LOCKED`, `:66` `withCompactionLock()` records start → summary → end (end appended last, after `run` returns; a thrown/crashed run leaves an unmatched lock).
  - `:119` `validateToolPairing()`, `:176` `validateToolPairingChange()` throws `COMPACTION_TOOL_PAIRING_ORPHAN` for newly introduced orphans (pre-existing legacy orphans do not block unrelated changes), `:197` `replaceItemRange()`, `:210` `trimItems()` validate derived history BEFORE returning; never mutate input.
  - `:264` `compactStage1Core()` (existing stage 1 preserved), `:329` `compactStage1()` now runs under `withCompactionLock` and writes summary with archive paths, `:354` `compactStage1WithinLock()` for a caller already holding the lock.
- `src/harness/compaction-adapter.mjs`
  - `:35` `COMPACTION_BACKSTOP_MARKER`, `:102` `isCompactionBackstopMessage()`, `:134-220` read-only host store readers (`readActiveGoals`, `readOpenTodos`, `readInFlightSubagents`, `readInFlightBackgroundTasks`), `:223` `collectCompactionBackstopState()`, `:248` `buildCompactionBackstop()` (deterministic, verbatim request, explicit `(none)` sections), `:311` `appendCompactionBackstop()` removes any previous/forged block then appends the fresh host block last.
  - `:41-80` `toItems()` now classifies assistant tool-call messages as `kind: 'tool_call'` (`:71`) and treats `COMPACTION BACKSTOP` as control state (`:38`).
  - `:321` `validateMessagePairingChange()`, `:326` `replaceMessageRange()`, `:339` `trimMessageIndexes()`, `:359` `findPairedToolCallIndex()`.
  - `:383` `compactResidentMessages()`: `:406` runs under `withCompactionLock`; `:412` uses `compactStage1WithinLock`; `:430-441` collects host state and appends backstop after checkpoint when archive changed; `:444` records summary (`backstop_appended`); `:453` calls optional `apply(nextMessages)` BEFORE end is released.
- `src/resident.mjs` (compaction path only)
  - `:49` imports `validateMessagePairingChange`, `findPairedToolCallIndex`.
  - `:2292-2305` compaction call passes `latestUserRequest: raw`, applies rewritten messages via `apply` inside the lock, records `backstop_appended`.
  - Fit loop (`:2338`, `:2345-2363`, `:2379-2393`, `:2408`, `:2419`): every tool-result text trim, result drop, and largest-block drop validates the derived history BEFORE mutating; dropping a result pairs with removing its call when needed; unsafe candidates are skipped/refused.
- Existing compaction tests changed: **none** (existing tests needed no modification).

## Validation run

Node: `E:\nodejs\node-v26.4.0-win-x64\node.exe`, cwd `E:\pc-manager`, preload relative `--import ./tests/isolation.mjs`.

Command: `node --test --import ./tests/isolation.mjs tests/ws10-backstop.test.mjs tests/ws10-pairing.test.mjs tests/ws10-lock.test.mjs`
- **Fail-before (unmodified code): 23 tests, 0 pass, 23 fail.**
- **Pass-after: 23 tests, 23 pass, 0 fail.**

Regression command: same runner with
`tests/compaction.test.mjs tests/compaction-adapter.test.mjs tests/compaction-protected-rounds.test.mjs tests/context-engine-guarantees.test.mjs tests/manual-compact-resident-context.test.mjs tests/cloud-prompt-budget.test.mjs tests/cold-prompt-count.test.mjs tests/turn-context-window.test.mjs`
- **60 tests, 60 pass, 0 fail.**

Additional callers of `compactStage1` / manual compact:
`tests/cloud-delegation-reviewer-explicit.test.mjs tests/conversation-affordances-wiring.test.mjs`
- **18 tests, 18 pass, 0 fail.**

Total regression verified: **78 pass, 0 fail.**

## Not verified / limitations

- DSH and MCode behaviour was not read from their source code; all three items are implemented from documentation claims (stated above).
- No git operations, no daemon start/stop, no model load, no download, no deletion, no writes under `E:\CipherHome`, no credential values read/hashed; full suite was NOT run.
- The resident backstop integration test uses a stubbed `chat`; no live engine/model turn was run.
- Lock recovery/unlock tooling is NOT implemented: an unmatched lock deliberately blocks every compaction entry point and stays until the journal is inspected/resolved by an operator. No automatic recovery path was requested or tested.
- Multi-process concurrent compaction race is not tested (single-process synchronous journal read/append only).
- Backstop host state is capped at 10 records per section; goals/todos/subagents/delegations are read-only snapshots at compaction time.
- Backstop is appended only when stage 1 actually archived something (`changed === true`); a checkpoint with zero archived outputs appends no block.
- Tool-call detection in resident messages is heuristic (XML tag, `<function`, or JSON `{"tool":...,"args":...}`); pairing is positional for resident messages (which carry no call ids). Explicit `tool_call_id` pairing was tested synthetically only.
