# Phase 3 — an unknown model is never started

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED (the rule); the lifecycle is not integration-tested** ·
**Code:** `src/engine/supervisor.mjs` (`rosterKnowsModel`, `startEngine`), `tests/unknown-model-gate.test.mjs`

## The gap this closes

Every other step made the verdict visible. None of them stopped an unknown model from being served. The
one place a model begins to serve is the engine spawn, and that is where the gate now sits.

## What it does

`startEngine()` refuses before provisioning an engine token and before any spawn:

```
reason:      MODEL_UNKNOWN_TO_ROSTER
last_error:  not named by the roster: <path>
```

The rule is exported as `rosterKnowsModel(modelPath)` so it can be checked without starting anything.

## Verified — 4 of 4 on the rule

| proof | result |
|---|---|
| the shipped binding | names a model the roster knows — the gate does not break the product today |
| a path the roster does not name | refused |
| empty, null, undefined | refused |
| every roster entry | knows itself by its own path |
| a different file in a **known directory** | **not** known — knowing a directory is not knowing an artifact |

The supervisor's own suites are unchanged: ownership 7 pass / 6 skipped, identity-retry 2 pass, and
turn-state 20 of 20.

## What is established by reading, not by a test

**"Nothing is spawned" is established by code reading**: the gate returns before `ensureEngineToken()`
and before the spawn. It is not integration-tested, because `schedule()` sets a poll timer that is not
`unref`'d — a test that calls `startSupervisor()` keeps the process alive. **Two such tests hung in this
session and had to be killed.** The rule is therefore tested directly and the lifecycle is left to the
suites that already own it.

## What this gate does NOT enforce

It enforces **known**, not **measured**. A model the roster names but the dossier has never qualified
still starts — and is labelled unmeasured at the serving point and on every turn. Blocking an unmeasured
model is the operator policy question this phase deliberately did not answer alone.
