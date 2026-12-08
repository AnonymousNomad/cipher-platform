# Phase 3 — the serving point now states whether its model has evidence

**Date:** 2026-12-08 · **Status: WIRED and VERIFIED** ·
**Code:** `src/harness/dossier.mjs` (`describeServingModel`), `src/server.mjs` (`/api/engine`),
`tests/serving-model-evidence.test.mjs`

## What it answers

`/api/engine` now carries a `dossier` block: **is the model that is actually serving described by
measured evidence?**

It compares the **verified** revision's artifact digest with the digest the engine reports for the model
it loaded. It computes no identity of its own — the substrate owns that, and a wrong artifact id here
would silently make a measured model look unmeasured.

## The four verdicts

| situation | verdict |
|---|---|
| no dossier configured | `NOT_MEASURED`, `matches_serving_model: false` |
| the dossier describes the serving artifact | `MEASURED`, `matches_serving_model: true`, no reason |
| the dossier describes a **different** artifact | `MEASURED`, `matches_serving_model: false`, `DOSSIER_DESCRIBES_A_DIFFERENT_ARTIFACT` |
| the engine reported no digest | `matches_serving_model: false`, `SERVING_MODEL_DIGEST_NOT_OBSERVED` — absence is never a match |
| a tampered store | `REFUSED`, and it vouches for nothing |

A 5-second cache keeps a polling face from spawning the substrate on every read.

## Verified — 6 of 6, including the route

The route test boots the real server and reads `/api/engine`: the block is present and reports
`NOT_MEASURED`. Nothing else moved:

| suite | result |
|---|---|
| turn-state | 20 of 20 |
| serving-model-evidence | 6 of 6 |
| dossier read path | 5 of 5 |
| dossier qualification | 2 of 2 |
| onboarding gate | 16 of 16 |
| cloud dossier roles | 3 of 3 |
| cloud operator routes | 10 of 10 |
| harness contract | 174 of 174 |

## What this does and does not change

**It does not stop the engine.** An unmeasured model stays operational — that is the product working.
What changed is that it is no longer silent: the serving point itself states whether evidence exists.

This advances the goal's condition "a model is served from measured evidence, and an unmeasured model is
never served silently". Today the honest answer on this machine is **NOT_MEASURED**, because no dossier
store exists here — and that answer is now visible at the serving point rather than inferred.

**It is still not a routing decision.** Nothing refuses to serve a model for being unmeasured; the gate
labels rather than blocks. Whether an unmeasured model should be blocked from a role is an operator
policy question, not one this step answers.
