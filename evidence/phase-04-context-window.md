# Phase 4 — the context-window policy is wired into the turn path and measured live

**Date:** 2026-12-10
**Status:** IMPLEMENTED, TESTED and MEASURED on a live turn. The Advisor (4d) and the session affordances
(4e) are still not wired.

**Evidence:** this file, evidence/phase-04-window-live.json
**Probe:** scripts/phase04-window-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\harness\window-policy.mjs (new), src\resident.mjs,
tests\turn-context-window.test.mjs (new)

## The gap this closed

The goal asks for "a context-window default that is not the maximum, with the rot threshold stated", a
quarter of the window reserved for output, and a checkpoint at 95% of what remains. The units existed and
were verified — src/harness/turn-budget.mjs and src/harness/compaction.mjs — but **nothing called them**.
The turn path used the engine's MAXIMUM as its window (8,192) and fitted the prompt to 85% of it, so there
was no default, no stated rot threshold, no output reserve and no checkpoint point. Only accountTurn was
wired, because it was needed for the reasoning-volume receipt.

## What is wired now

src/harness/window-policy.mjs composes the two verified units into the ONE policy the turn path uses, so
the numbers in the receipt come from the units and not from a constant written twice. src/resident.mjs:

1. builds the policy from the engine's own window and states it on the turn receipt;
2. fits the prompt to the policy's USABLE budget instead of 85% of the maximum;
3. reserves a quarter of the window for the answer and bounds the output ceiling by it;
4. triggers loss-aware compaction when the prompt crosses the checkpoint point, BEFORE the rot threshold;
5. never drops the CAPABILITIES block — a turn that loses its tool surface cannot act, and a short turn
   beats a turn that cannot act;
6. reports what it dropped, by kind, not only how many.

## The measurement that changed the design

**The first live run found a real defect and the 4,096 proposal was measured too tight.** With the default
at 4,096, the usable prompt budget was 3,072, and the platform's own estimate of a live ordinary turn was
3,095 and 3,200 — so the fit path fired on an ORDINARY turn and dropped two items.

The engine's own token count is the correction: **2,043 and 2,162**. The 3,095/3,200 figures were the
platform's ESTIMATE (characters ÷ 3), which over-states by about 50% on this content. The estimate is
conservative, so it never fits a prompt the engine could have held; that is safe, but it is not a
measurement, and the receipt says so.

**The default is therefore DERIVED, not chosen: three quarters of the engine's own window.** At 8,192 that
is 6,144, which leaves 1,536 reserved for output, 4,608 for the prompt, a checkpoint at 4,377 and a stated
rot threshold of 4,915. The live depth of 2,162 sits well below the checkpoint, so an ordinary
conversation is neither compacted nor trimmed and the headroom grows with the conversation.

## What the live probe measured

Evidence: evidence/phase-04-window-live.json. The product's own daemon, the certified resident READY
(digest f9dbbe3b…, engine ctx 8,192), two ordinary chat turns, on a scratch home with the certification
record COPIED.

| turn | engine prompt tokens | platform estimate | compaction | trimmed | rot reached | output ceiling |
|---|---|---|---|---|---|---|
| 1 | 2,043 | 3,095 | not run | 0 | false | 1,536 |
| 2 | 2,162 | 3,275 | not run | 0 | false | 1,536 |

Both turns answered (state observant, exit_code 0, no failure). Teardown: the daemon stopped gracefully,
both ports closed, no engine process left.

## Tests

- tests/turn-context-window.test.mjs — 11 tests, new.
- The window, budget, ceiling, compaction, adapter and turn-state suites together: **87 of 87**.
- The 17 harness contract files: **174 of 174**, unchanged.

## What this does not claim

- **The Advisor (4d) is still not wired**, and no reviewer model is chosen.
- **The session affordances (4e) are still not wired** — Steer versus Queue, Side Chat, manual Compact and
  Fork session exist as verified units and nothing calls them.
- **Compaction has not been observed firing in a live turn.** The trigger is wired and unit-tested, but a
  live turn never crossed the checkpoint, so the automatic path is proven by test and not by a live run.
- The output CEILING is now bounded by the policy's reserve, but the engine still reports thinking as
  text, so the thinking count remains an estimate.
- The platform's prompt estimate is still characters ÷ 3 and is still conservative by about half.
