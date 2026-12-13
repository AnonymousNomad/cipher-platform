# Phase 4e — inline tool payload recovery after manual Compact

**Date:** 2026-12-12
**Status:** IMPLEMENTED and TESTED at contract level. LIVE answer-quality verification and the full suite are still pending.

## Defect and root cause

The restored-Compact live turn replied with prose followed by a legal `memory_retrieve` JSON object. The
existing `recoverEmbeddedIntent` recovery executes embedded calls only when the prose commits to the action.
This preamble had no commitment verb, so the parser returned `answer` and published the raw payload. The
fabricated-result guards did not catch it because the object was a tool REQUEST, not a fabricated tool RESULT.

Two approaches were rejected: broadening commitment so an ambiguous inline object executes directly, and merely
replacing the reply with a failure. The implemented approach returns a typed protocol error for an uncommitted
legal inline payload. The resident must then request a standalone call or plain prose through its existing
bounded correction loop. Explicit refusals and operator suggestions remain non-executing answers.

## Red-green evidence

The new tests first produced **11/13 passing**, with exactly the two intended failures:

- an uncommitted inline payload was classified as `answer` instead of `INLINE_TOOL_INTENT`;
- the turn stopped after one call with the raw payload instead of correction → standalone call → clean prose.

The explicit-refusal control passed and remains a safety boundary. Evidence:
`evidence/phase-04-inline-tool-red.log`.

The implementation changes only the no-commitment branch in `src/resident-intent.mjs`: it returns
`INLINE_TOOL_INTENT`; refusal and operator-suggestion branches still return the non-executing answer shape.

Afterward, **42/42 focused Compact and affordance contracts passed** and **124/125 affected tests passed**.
The only affected-set failure is the pre-existing missing `src/ui/circuit/app.js` fixture, also present in the
full-suite baseline. Logs: `phase-04-inline-tool-focused-final.log` and `phase-04-inline-tool-affected.log`.

## Deterministic recovery proof

The recovery contract uses the real resident loop and real local memory capability:

1. the model returns the compacted live defect — prose plus inline `memory_retrieve` JSON;
2. the parser returns `INLINE_TOOL_INTENT`, so no capability executes from ambiguous prose;
3. the model reissues the same capability as a standalone JSON call;
4. the governed local `memory_retrieve` executes once;
5. a third model call ends with `No relevant earlier discussion was found in memory.` and no failure in the
   completed-turn envelope.

Separate controls assert that an explicit refusal or a tool call suggested to the operator remains an answer,
never an execution.

## Archive-use defect and fs_read guidance

The first live run (`phase-04-compacted-answer-live.json`) proved the protocol recovery: three model calls,
one governed `memory_retrieve`, and no raw JSON payload in the final reply. It was still NOT accepted: the
model asked for clarification instead of summarizing, and the final window receipt recorded trimming. The
archive receipt only named a file; it did not tell the model to read it, so memory retrieval could not supply
the archived rounds.

A new captured-request regression required the receipt to say `Call fs_read with this exact path` when earlier
detail is needed. It failed before the change (`phase-04-archive-guidance-red.log`) and passes afterward
(`phase-04-archive-guidance-focused.log`, 41/41 focused contracts).

## Bounded archive index and default coverage

The fs_read instruction alone did not produce a substantive answer. The second live run read `documents/`
rather than the archive and said it could not summarize, despite its limited checks returning `passed: true`.
That result is rejected as answer-quality evidence. The method changed to a bounded extractive index: the
latest two archived rounds carry 32-character user and assistant previews in the receipt, while full rounds
remain in the JSON file behind fs_read.

The larger index first exposed a fit-path defect: the archive assistant message was dropped as the largest
block. Both archive-control messages are now protected alongside CAPABILITIES and the operator question.
Default-policy coverage is explicit: the shipped 6,144 window preserves the archive path, index and both
recent rounds, while a separate supported 8,191 comparison retains the byte-reduction assertion. All **42/42**
focused contracts pass (`phase-04-default-and-index-focused.log`). The live clean-answer result is labelled
8,191-only. The first live run's 400-iteration final-call fit finding is parked in `PARKING_LOT.md`, not hidden.

## Live scope

The dedicated live instrument is `scripts/phase04-compacted-answer-live.mjs`. It does not alter the earlier
reduction gate. It checks restored checkpoint state, a completed non-failure turn, clean prose, governed tool
calls and teardown. It explicitly does NOT infer `INLINE_TOOL_INTENT` from call count, does not capture
first-call window trimming, and does not re-prove the earlier 24-token reduction.

FIRST LIVE RESULT: clean protocol recovery, but clarification instead of an answer; NOT ACCEPTED.
SECOND LIVE RESULT with fs_read guidance: limited checks passed, but the actual reply read `documents/` and
was not a substantive summary; NOT ACCEPTED. The method changed to a bounded archive index.
THIRD LIVE RESULT with concrete project topics: the model called fs_read on the EXACT archive path and
answered in clean prose without clarification, with no final-call trimming. The reply was: “The core discussion
revolves around establishing and reinforcing the principle of keeping the cipher project work local,
observable, and reversible, with evidence required for every decision.” This is a clean generic summary, but
it missed the required project-topic coverage. **Clean governed answer VERIFIED; substantive/topic-specific
answer quality NOT ACCEPTED.** The failed receipt is preserved as `phase-04-compacted-answer-live-v3.json`.
The two-preview absolute-path index then FAILED the unchanged first-call reduction gate: 4,422 → 4,463,
which is 41 tokens LARGER (`phase-04-manual-compact-live-after-index.json`). The receipt was bounded again:
a home-relative fs_read path, only the latest archived round's two 32-character previews, and a shorter
instruction. All 42 focused contracts pass (`phase-04-relative-receipt-focused.log`). That fixed inclusion
still FAILED the first-call gate: 4,420 → 4,458, which is 38 tokens LARGER
(`phase-04-manual-compact-live-after-relative.json`).

The final policy is savings-aware: include the extractive index only when the resulting history is at least
50% smaller than the replaced archived pair; otherwise omit it. Small conversations therefore keep reduction,
while long conversations retain semantic context. The policy passes 42/42 focused contracts, including the
explicit 6,144-default small-payload omission case and the 8,191 long-payload inclusion/byte-reduction case
(`phase-04-adaptive-index-focused.log`). The adaptive index alone still failed by one token
(`phase-04-manual-compact-live-after-adaptive.json`). Conditional guidance then passed all 42 focused contracts
(`phase-04-adaptive-guidance-focused.log`). Its unchanged first-call gate also FAILED, by two tokens
(`phase-04-manual-compact-live-after-adaptive-guidance.json`). All receipt tuning then STOPPED. The D86
absolute-path receipt without index or guidance was restored, while INLINE_TOOL_INTENT and archive-control fit
protection remain. All 42 focused contracts pass (`phase-04-restore-d86-focused.log`). Semantic
summarization remains NOT ACCEPTED. The restored-D86 first-call gate ALSO failed to reproduce reduction:
4,418 → 4,448, with the multi-call/last-call controls false (`phase-04-manual-compact-live-restored-d86.json`).
Current reduction is therefore NOT VERIFIED. No more receipt variants were attempted. The affected suite
finished 126/127 with only the pre-existing missing-circuit fixture (`phase-04-inline-tool-final-affected.log`).

## Full suite

**1,532 tests, 1,458 pass, 68 fail, 6 skipped** (378,338 ms). Exact comparison against the 1,527-test
baseline found **0 added, 0 removed and 0 cause-changed failures**, with no per-file delta. Evidence:
`full-suite-after-inline-tool.log`, `full-suite-classification-after-inline-tool.json` and
`full-suite-delta-after-inline-tool.json`. Final inventory found no owned test runner, live-proof process or
listener.
