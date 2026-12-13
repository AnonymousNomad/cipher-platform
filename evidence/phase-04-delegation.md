# Phase 4d — fixture-only delegation review wired into resident turns

**Date:** 2026-12-12
**Status:** IMPLEMENTED and TESTED at contract level. Real-engine receipt and full suite are pending.
**Cloud claim:** no hosted model was called and no credential was read. The reviewer is the declared
`fixture/cloud-tier`, with `real_model: false`, `NOT_A_MODEL_RESULT` and egress `NONE`.

## Bounded design

D0/OFF remains the default and performs no review. D1/ASK wraps both resident entry points with
`runWithDelegation`. The reviewer runs through the existing harness mission seam using the declared
no-egress fixture provider. The main model is never switched: its provider/model identity is checked before
and after the turn.

Before acting, the review receives ALL durable turns through the new read-only `allChatTurns()` accessor,
not the latest-100 window or the bounded model prompt. It also receives the current request, tool results,
errors and execution-control events in order. A failed turn produces a STUCK review. Every correction
increment produces BEFORE_CHANGING_APPROACH before the next model call. A successful turn produces
WORK_BELIEVED_DONE. Reviewer failure returns a refusal receipt and never fabricates a review or a second
main-model failure.

## Receipt privacy

Mission objectives are generic and carry no transcript text. `consultAdvisor` propagates the fixture
mission/honesty record as `delegation` in both its result and its ADVISOR_REVIEW receipt, while conversation
content is represented by counts rather than persisted text. One contract scans the result, the in-memory
service receipts and every file under a scratch home for a unique sensitive sentence; none contains it.

## Red-green evidence

The first run failed because `src/harness/delegation-turn.mjs` did not exist. A subsequent run passed 13/14
but exposed a real timing defect: a direct correction branch called the next model BEFORE the review. The
trigger was moved from only `recordDiscard` to EVERY correction increment, with no post-return duplicate.
The exact event sequence is now:

`before_acting → main call 1 → before_changing_approach → main call 2 → work_believed_done`.

Final contracts: **14/14** across `tests/delegation-turn.test.mjs` and `tests/advisor.test.mjs`, including:

- D0 performs no review;
- D1 fixture timing and provenance;
- prompt-free result, service-receipt and scratch-file state;
- 101 durable turns plus current, tool, error and control items;
- exact approach-change ordering;
- stuck and reviewer-failure refusals;
- the actual named-capability router path.

Affected recovery, orchestration, session, history and Compact suites: **214/215**, with only the known
missing `src/ui/circuit/app.js` fixture. Logs: `phase-04-delegation-focused2.log` and
`phase-04-delegation-affected.log`.

## Real-engine receipt

Instrument: `scripts/phase04-delegation-live.mjs`. A real certified local resident runs with
`CIPHER_DELEGATION_MODE=ASK`. The gate requires an answer, before_acting and work_believed_done reviews,
unchanged resident identity, fixture-only provenance, prompt-free review receipts and clean teardown.
Fixture egress declarations are NOT treated as packet-level no-network proof for the resident turn.

RESULT: **VERIFIED** (`phase-04-delegation-live.json`). The real resident answered: “The current local
evidence is defined by the provided prompt context, including the runtime identity, tool protocols, and the
established Cipher home directory.” Reviews ran in the required outer order `before_acting` then
`work_believed_done`, with 5 and 11 conversation items respectively. Every review returned the declared
`FIXTURE_VERDICT`. The resident identity stayed unchanged, all fixture provenance fields matched
`NOT_RUN / NOT_A_MODEL_RESULT / NONE / fixture-cloud-tier`, and review receipts did not contain the prompt.
The daemon exited, both ports closed, and the final owned-process inventory returned zero rows without a
query error. This verifies the real local turn with fixture review; it is not a hosted-cloud proof.

## Full suite

**1,539 tests, 1,465 pass, 68 fail, 6 skipped** (385,187 ms). Exact comparison against the 1,532-test
baseline found **0 added, 0 removed and 0 cause-changed failures**, with no per-file delta. Evidence:
`full-suite-after-delegation.log`, `full-suite-classification-after-delegation.json` and
`full-suite-delta-after-delegation.json`. Final owned-process and listener inventories are empty.
