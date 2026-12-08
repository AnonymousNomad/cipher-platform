# Phase 4 — the turn budget: a window default below the maximum, and a ceiling that charges thinking

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as a unit; NOT WIRED** ·
**Code:** `src/harness/turn-budget.mjs`, `tests/turn-budget.test.mjs`

## Gate 4b — the default window is not the maximum

`contextWindowPolicy()` refuses a default equal to or above the maximum: a default that is the ceiling is
not a default, it is an absence of one. The policy states the **rot threshold in tokens**, not only as a
fraction.

At the engine's 8,192-token window with a 4,096 default:

| field | value |
|---|---|
| maximum | 8,192 |
| default | 4,096 |
| headroom above the default | 4,096 |
| rot fraction | 0.8 |
| **rot threshold** | **3,276 tokens** |

Compaction is due at 3,276 and not before.

**The 4,096 default is a proposal, not a measurement.** It is grounded in what was measured: prefill
costs **4.5–6.8 ms per prompt token** on this machine, so a full 8,192-token prompt would cost roughly
45 s before the first token, and the platform's own floor is 1,988 tokens for a short message. A default
at half the window leaves room for a real conversation without paying that on every turn. The number is
mine to correct.

## Gate 4c — the output ceiling charges thinking

`accountTurn()` charges reasoning **first**: the answer is what is left. A turn whose thinking consumes
the whole ceiling is reported `THINKING_CONSUMED_THE_CEILING` with an allowance of zero.

The receipt carries `thinking_tokens` as a first-class field alongside `output_tokens`,
`used_tokens`, `ceiling_tokens` and `headroom_tokens`. **The reasoning volume is never folded away.**

## Verified — 7 of 7

- a default equal to or above the maximum is refused
- the rot threshold is stated in tokens
- compaction is due at the threshold and not before
- thinking is charged against the ceiling — 900 + 200 over a 1,000 ceiling is over; 500 + 400 is not
- the receipt shows reasoning volume
- a turn that reasons its whole allowance has nothing left
- garbage is refused rather than guessed, and negative counts are clamped, never subtracted into a
  bigger allowance

## What this does NOT do

**Nothing calls it.** The resident still applies its own cap
(`Math.max(64, Math.min(1600, opts.maxTokens || 1024))` in `resident.mjs`) and does not charge thinking
against it. Wiring the ceiling into the turn path means reading the engine's reasoning token count — the
engine reports `thinking` as text, so counting it is an approximation, and that approximation must be
labelled as one when it lands.
