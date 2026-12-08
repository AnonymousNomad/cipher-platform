# Phase 4a — the compaction adapter: wired behind an off-by-default flag, not enabled

**Date:** 2026-12-08 · **Status: IMPLEMENTED, TESTED and WIRED — NOT ENABLED. No live turn has been
compacted.**
**Evidence:** this file, evidence/phase-04-compaction-adapter.tap
**Product, uncommitted:** E:\pc-manager\src\harness\compaction-adapter.mjs, src\resident.mjs,
tests\compaction-adapter.test.mjs

## What was missing

The compaction unit was verified and nothing called it: the resident's messages carry no kinds, and the unit
protects four things BY KIND — the prefix, the latest tool rounds, every error result and control states. The
gap was the step between the two, and D32 named the risk: a wrong guess evicts the round the model is reasoning
about.

## What was built

src/harness/compaction-adapter.mjs derives the kinds from the resident's own message shapes, measured in
src/resident.mjs:

- message 0, the system prompt — prefix
- a user message starting with TOOL RESULT (tool): — a tool output, or an ERROR result when its payload parses
  and says ok:false
- an injected state block (PROJECT STATE, MEMORY, CAPABILITIES, LIVE STATE, WORKSPACE, MACHINE) — control
- everything else — a plain message

**Conservative means it refuses to guess:** anything it cannot classify with certainty becomes a plain message,
and a plain message is never archived. The adapter never mutates the messages it is given; the caller decides
whether to apply the result.

## How it is wired

In src/resident.mjs, before the existing context fitting, and only when the environment variable
CIPHER_COMPACTION is exactly 1. **The default is off, so no turn changes.** A failure inside it is caught and the
existing fitting continues, because a compaction must never break a turn.

## What the tests prove

tests/compaction-adapter.test.mjs — **5 tests, 5 pass**, on a conversation built from the resident's real
shapes:

1. the kinds are derived correctly, and a payload saying ok:false is an error result;
2. an oversized OLD tool output is archived behind a ONE-LINE receipt, the prefix digest does not move, the
   error result is untouched, the control state is untouched, the operator question is untouched, and the five
   latest tool results are untouched;
3. the archived bytes are on disk and equal the original — moved, not destroyed;
4. the adapter never mutates the messages it was given;
5. nothing is archived when no archive directory is named.

The compaction unit's own suite is unchanged at 9 of 9, and the resident module loads with the new import.

## What is NOT done

- **It is not enabled.** The flag is off by default, and D32 requires a review before it is.
- **No live turn has been compacted**, so nothing here is a measurement of a real conversation.
- **The destructive fitting remains the default path**: the resident still trims tool results and drops the
  largest blocks when the prompt does not fit. This work does not remove that; it makes the loss-aware path
  available beside it.
