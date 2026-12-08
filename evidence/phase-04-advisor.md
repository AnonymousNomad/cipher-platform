# Phase 4 — the Advisor

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED, and no reviewer is chosen** ·
**Code:** `src/harness/advisor.mjs`, `tests/advisor.test.mjs`

## The three laws

1. **The main model is never switched.** The advisor exists so the cache survives: a review that swapped
   the working model would cost a full re-prefill on every consultation, which is the thing it avoids.
2. **The advisor sees the whole conversation.** A projection is not a review — that would be a second
   opinion about a summary.
3. **The advisor has its own effort and its own context.** Borrowing the main model's settings would
   make the review a mirror of the work it reviews.

## The four moments

`before_acting`, `stuck`, `before_changing_approach`, `work_believed_done`. Anything else is refused
by name.

## Verified — 7 of 7

- all four triggers accepted, an invented trigger refused
- **the main model is reported unchanged** — in the result and in the receipt
- the reviewer receives **every** conversation item, in order, unprojected — the error item is visible
  to it
- the advisor's effort and context are its own, and are **null** rather than borrowed when not supplied
- a reviewer that **throws** produces a refusal, and the main model is still reported unchanged
- a reviewer that returns **no verdict** produces a refusal — work that asked for a review never
  proceeds as though it received one
- the receipt records the trigger, the main model, the reviewer's effort and context, the verdict and
  how many items were reviewed

## A defect my own test caught

The first version defaulted a missing `conversation` to an empty array, so a caller that forgot to
pass one would have received a **verdict on nothing**. The test refused it. An empty conversation is now
refused outright: a review of nothing is not a review.

## The cost, stated

A whole-conversation review re-reads the conversation in the reviewer's own context. At the measured
**4.5–6.8 ms per prompt token** on this machine, a 2,000-token conversation costs roughly **10 s per
consultation**. That is the price of the main model's cache surviving, and it is why the four triggers
are moments rather than a cadence.

## What this does NOT do

**No reviewer is chosen and nothing calls it.** The reviewer is injected, so which model answers is
still an open decision — the local resident in a fresh context, or a cloud model. That choice belongs to
the operator, and it decides both the quality of the review and its cost.
