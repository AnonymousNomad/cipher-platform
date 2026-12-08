# D02 — Harness Sync

**Date:** 2026-12-07 · **Made by:** the owner · **Status:** ACCEPTED

The owner asked for a first-class subsystem: every time the harness runs a model it does not
recognise, it asks permission to probe that model, learns its strengths and weaknesses and
everything the harness can learn about it, saves it to documented files per model, and builds a
dossier over time so the harness knows how to serve that model better.

## The owner's decisions

| decision | choice |
|---|---|
| Environment binding | **Strict, but make re-probing cheap** — reuse archived evidence wherever the battery digest still matches, so an engine rebuild costs minutes rather than hours |
| What a probe may spend | **Credits are not a blocker.** Local and cloud probes are both allowed; the prompt shows estimated time and token cost as information, not as a gate |
| If the owner declines a probe | **Serve the model marked "not measured" with conservative defaults.** Nothing is assumed and absence is never a zero |

## What already exists — do not rebuild it

The dossier substrate, the hash-chained revisions, the staged-then-accepted promotion, the
environment non-inheritance, the one-year freshness horizon, the `UNQUALIFIED / ACCEPTED / VERIFIED /
EXPIRED` states, the archived and retention-pinned evidence, the bounded host fingerprint, the five
batteries, and the `covert-harness` producer that turns a battery into an ingestible qualification
bundle with zero hand-editing.

D3 proved the chain reproduces class-for-class, and produced a real measured negative: a 2.6B rerun,
47.7 minutes wall, ~6.0 tok/s, 6 correct / 1 stale / 2 wrong / 1 unparsed → **UNQUALIFIED**.

## What is missing — this is the work

1. **The harness never reads the dossier.** Verified across every `.mjs`, `.js`, `.json` and
   `.md` file under `E:\pc-manager\src`: **no reference to a dossier at all**.
2. **No onboarding gate.** Nothing detects an unknown model; nothing asks permission.
3. **No longitudinal path.** Real missions never append scored observations.
4. **No probe isolation.** A probe transcript can contaminate the model's journals.
5. **No cloud identity binding.** A cloud model has no artifact to hash.
6. **The harness keeps a hand-written dossier instead** — a static `MODEL_ROLE_TABLE` where every
   row is `HYPOTHESIS_NOT_SCORED`, plus `STRUCTURAL_PATCHES` based on vendor benchmarks.

## Two findings that widen the gap

- **The producer pins `DeviceKind::Cpu`** (`covert-harness.rs:67` and `:310`), and so does the
  daemon (`covert-daemon/src/state.rs:204`). **No probe can measure GPU behaviour**, so no role
  score says anything about the placement a model will actually run in.
- **The environment key cannot describe a Vulkan run.** `backend_policy` is an own-runtime concept
  with no Vulkan value, and `host_fingerprint` reports `accelerator: null`. The engine that is
  serving today has no dossier representation at all. **Extending identity is the first task of
  Phase 4, not a later one.**

## The design

- **Probe ladder, rising cost.** L0 metadata (free, automatic) → L1 smoke (permission) → L2 role
  batteries (permission, with a time and token estimate) → L3 longitudinal (free, continuous).
- **Permission per identity and remembered**, keyed on `(artifact_profile_id, env_key,
  battery_digest)`, re-asked only on change or expiry.
- **Probe isolation**: its own memory namespace, never the model's journals, skills or identity.
- **"Not measured" is a real state**, never a zero, and the client shows it.
- **Read path**: the adapter reads the dossier's current revision and replaces the static role table
  and patches with measured values, falling back to the static table only where a capability is not
  measured.

## Evidence

`research/q08-harness-sync-gaps.md`, `research/q09-accelerator-env-key.md`,
`research/q10-battery-fit.md`, `research/q15-status-vocabulary.md`,
`phases/phase-04-harness-sync.md`, `skills/probe-ladder-and-permission/SKILL.md`,
`skills/dossier-identity-and-env-key/SKILL.md`.
