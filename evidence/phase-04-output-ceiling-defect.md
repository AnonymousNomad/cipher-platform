# Phase 4c — thinking-inclusive output ceiling defect

Date: 2026-12-12. Status: root cause MEASURED, regression TESTED, live re-run pending.

## Live failure

Two real runs enabled reasoning through `/api/thinking` and requested a detailed proof with
`CIPHER_CONTEXT_WINDOW=256` (64 output tokens). Both returned HTTP 500 instead of a governed refusal.
The second captured the turn reason: **`(messages || []).reduce is not a function`**. Both daemons and
engines stopped cleanly.

## Root cause

`src/resident.mjs` called `approxTokens(rThinking)` with a string. `approxTokens` expects a message
array and reaches `rawEstimate`, whose `(messages || []).reduce` therefore throws before the
`THINKING_INCOMPLETE` refusal or its ceiling receipt can be written.

## Regression proof

New `tests/thinking-output-ceiling.test.mjs` returned an incomplete thinking response through the
resident. Before the fix it failed with the exact stack:

```
TypeError: (messages || []).reduce is not a function
  rawEstimate (src/harness/prompt-estimate.mjs:26)
  estimatePrompt (src/harness/prompt-estimate.mjs:45)
  approxTokens (src/resident.mjs:2072)
  residentTurnInner (src/resident.mjs:2284)
```

The fix passes a message object: `approxTokens([{ role: 'assistant', content: rThinking }])`.

After the fix, the focused suite passed **16/16**: the new regression, prompt-estimate, turn-budget
and turn-ceiling contracts. The regression requires a concerned refusal, `THINKING_INCOMPLETE`, a
non-empty reply, 64-token ceiling, 204 estimated thinking tokens, 64 output tokens, 268 used tokens,
and `OUTPUT_CEILING_EXCEEDED`.

## Live verification — PASSED

The patched real run passed all six checks. The turn returned a concerned refusal: “Thinking ended
before a complete answer was produced. You can inspect the partial execution trace or switch to
Instant.” Its failure kind is `THINKING_INCOMPLETE`. The receipt is:

- ceiling 64 tokens; thinking 69 (estimated from text); output 0; used 69; headroom -5;
- `over_ceiling: true`, `reason: OUTPUT_CEILING_EXCEEDED`;
- `thinking_enabled`, `ceiling_is_64`, `reasoning_volume_present`, `ceiling_marked_exceeded`,
  `incomplete_answer_refused`, and `no_fake_success` all true.

Daemon and engine stopped; both ports closed; no covert-engine process remained. Evidence:
`phase-04-output-ceiling-live.json`.

## Suite instrumentation lesson

The first full-suite run was launched from the notes workspace, not the product root. It reported 73
failures against the baseline's 68. The five differences were two module resolutions from the current
working directory and three `skills/cipher-workshop` relative-path failures. Running those three files
from `E:\pc-manager` passed **7/7**, proving they were instrument artefacts, not product regressions.
A second full-suite run was then launched with `Start-Process -WorkingDirectory 'E:\pc-manager'` for
the valid comparison. Result: **1,508 tests, 1,434 pass, 68 fail, 6 skipped**, duration 483,027 ms.
The per-file failure-set delta against `full-suite-classification-after-window.json` is **EMPTY**, and
no failure names thinking or the output ceiling. Evidence: `full-suite-after-thinking-ceiling-cwd.log`
and `full-suite-classification-after-thinking-ceiling-cwd.json`.
