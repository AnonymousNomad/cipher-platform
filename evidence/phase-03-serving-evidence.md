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

## The turn itself carries the verdict

The engine route remembers the digest the engine reported, and a chat turn reuses it — probing the
engine mid-inference would compete with the turn's own work. Every `POST /api/chat` response now carries
an `evidence` block beside the answer.

**An unmeasured model is allowed to answer. It is never allowed to answer silently.** That was the last
place the verdict was missing: the operator could read it from the engine route, but an answer on its own
said nothing about the model behind it.

Verified: the route test posts a real turn through the server and reads the block back —
**7 of 7** in the suite, with turn-state still **20 of 20**.
