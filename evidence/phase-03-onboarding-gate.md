# Phase 3 — the onboarding gate, the probe ladder, and the permission that is remembered

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED as units; not yet wired into the serving path** ·
**Code:** `E:\pc-manager\src\harness\onboarding.mjs`, `E:\pc-manager\tests\onboarding-gate.test.mjs`

## The three laws

1. **An unknown model is never served silently.** A model the registry has never seen and the dossier has
   no identity for is **refused outright** — not served as a hypothesis.
2. **A probe never runs without a permission that matches exactly what it would measure.**
3. **A probe never touches the model's own memory, journals, skills or identity.**

## The ladder

| level | permission | note |
|---|---|---|
| L0 metadata | free, automatic | reads what is already there |
| L1 smoke | required | a short run proving the model answers |
| L2 role batteries | required, **with a time and token estimate in the ask** | an ask with no cost is not an ask |
| L3 longitudinal | free, continuous | appends scored observations |

Permission is keyed on `(artifact_profile_id, env_key, battery_digest)` and remembered on disk. It is
re-asked only when one of those three changes, or when it expires — never because a new session started.

**This module grants nothing.** `grant` exists so an operator-authenticated surface can record a
decision; nothing here may call it on its own behalf. `decideOnboarding` decides and never runs a probe.

## Verified

**16 of 16** in `onboarding-gate.test.mjs`, covering every path that could leak:

| proof | result |
|---|---|
| an unknown model | `REFUSE_UNKNOWN_MODEL`, not served, and the refusal names L0 as the free first rung |
| a known but unmeasured model | `SERVE_HYPOTHESIS` only, reason states nothing was measured |
| a measured artifact with an eligible role | `SERVE_MEASURED` |
| a measured artifact with no eligibility for the role | not promoted — `SERVE_HYPOTHESIS` |
| a tampered dossier | `REFUSE_TAMPERED_DOSSIER`, **including probes** — nothing runs against it |
| an L1 probe without permission | `ASK_PERMISSION` with the exact key; `probe_allowed: false` |
| a matching permission | `PROBE_ALLOWED` |
| a different battery digest | re-asked, `PERMISSION_NOT_GRANTED` |
| an expired permission | re-asked, `PERMISSION_EXPIRED` |
| an L2 ask with no estimate | `REFUSE_ESTIMATE_REQUIRED` |
| an L2 ask with an estimate | carries `{cases, tokens, seconds}` |
| L0 and L3 | free, no permission store needed |
| a probe with no `probe:` namespace, or one that would touch the model's memory | `REFUSE_PROBE_ISOLATION` |
| a granted permission | survives reopening the store, and `revoke` removes it |

The harness contract suite is unchanged: **174 tests, 174 pass, 0 fail**. The read-path suite is
unchanged: **5 of 5**.

## What this step does NOT do

- **Nothing is wired into the serving path.** Both modules are exported from `src/harness/index.mjs`,
  but no caller uses them yet, so the resident still serves from the static table.
- **No surface grants permission.** The store records a decision; there is no HTTP route or UI that
  lets the operator make one.
- **No probe exists.** This module decides; it never runs anything.
- **L3 longitudinal evidence is not implemented** — the level is free by design, but nothing appends
  scored observations yet.
- The producer still does not state its runtime, and **the CPU pins are untouched**.

## Governance

`pc-manager` is an ACTIVE assignment of this worker. Everything from phase 2 and phase 3 is
**uncommitted**; the engine assignment additionally requires the operator's word for a commit. Nothing
is running, and every test directory this step created is removed on exit.
