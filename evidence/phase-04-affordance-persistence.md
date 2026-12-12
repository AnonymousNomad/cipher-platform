# Phase 4 — conversation-affordance persistence

Date: 2026-12-12. Status: IMPLEMENTED and contract-TESTED; full-suite comparison pending.

## Design

`state/conversation-affordances.json` stores the main affordance session plus up to 32 side chats and
32 forks, sanitized and written atomically. The durable chat log remains the main transcript's
authority. A restored session is never LIVE.

Children are restored BEFORE any interrupted-state persist, so a combined interrupt cannot overwrite
saved side chats and forks with an empty list. Interrupted queues and steers are NOT restored: they are
dropped and recorded as
`INTERRUPTED_STATE_DROPPED { queued, steers }`, so an old message cannot reach a different turn.
Collection limits preserve a full 100-item fork with identical count and digest.

Manual Compact checkpoints persist too. **Manual Compact still does not reduce model context**; that is
a separate remaining gap.

## Contract evidence — 27/27 passed

- Side Chat and Fork survive a fresh process, with no live turn resurrected.
- A queued message and a steer from an interrupted turn restore as zero queue and zero pending steers,
  with the drop receipt present; a new token takes none. In the SAME run, one side chat and one fork
  survive with digests matching their pre-restart values.
- A 100-item fork restores with identical item count and digest, without truncation.
- The manual Compact checkpoint survives.
- Existing wiring and unit contracts remain green.

## Full suite and final state

From the product root after the restore-ordering fix: **1,517 tests, 1,443 pass, 68 fail, 6 skipped**,
with zero per-file failure-set delta and no affordance failures. Evidence:
`full-suite-after-affordance-restore-fix.log` and
`full-suite-classification-after-affordance-restore-fix.json`. The persisted store itself was read: `main.live: false`, queue and
steers empty, and `main-fork-100` has 100 items with parent `main`. Final process inventory: 0
attributable processes. Receipt: `phase-04-affordance-persistence-process-hygiene.json`.
