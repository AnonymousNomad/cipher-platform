# Phase 4 — Harness Sync

**Status: PLANNED. Not authorised to build. The entry gate is not met.**

## Purpose

Every time the harness runs a model it does not recognise, it asks permission to probe it, learns
what it can, stores it as a tamper-evident dossier, and changes how it serves that model. This is
the subsystem the owner asked for by name.

## Entry gate — and this is the blocker

**The dossier's environment key must be able to express the run that actually happened.** Today it
cannot: `env_key` is a hash over `[artifact_profile_id, engine_revision, ggml_revision,
backend_policy, host_fingerprint, settings_hash]`, `backend_policy` is an own-runtime concept with
no Vulkan value, and `host_fingerprint` reports `accelerator: null`. The engine that is serving
right now therefore has **no dossier representation at all**.

Extending the identity model is the first task of this phase, not a later one. See
`research/q08` and `research/q09`.

## What already exists — do not rebuild it

The dossier substrate, the hash-chained revisions, the staged-then-accepted promotion, the
environment non-inheritance, the one-year freshness horizon, the `UNQUALIFIED / ACCEPTED / VERIFIED /
EXPIRED` states, the archived evidence, the five batteries, and the `covert-harness` producer that
turns a battery into an ingestible qualification bundle with zero hand-editing. D3 proved the whole
chain reproduces class-for-class, and produced a real measured negative (a 2.6B model marked
UNQUALIFIED after 47.7 minutes).

## Work items

1. **Extend the identity model**: a bounded accelerator identity in the fingerprint, and a
   runtime-kind plus placement term in `env_key`.
2. **Remove the CPU pins** in the producer and the daemon (shared with Phase 2) so a probe can
   measure GPU behaviour at all.
3. **The onboarding gate**: detect an unknown model, ask permission, never serve silently.
4. **The probe ladder**: L0 metadata (free, automatic) → L1 smoke (permission) → L2 role batteries
   (permission, with a time and token estimate) → L3 longitudinal (free, continuous).
5. **Permission keyed on `(artifact_profile_id, env_key, battery_digest)`**, remembered, re-asked
   only on change or expiry.
6. **Probe isolation**: a probe's own memory namespace, never the model's journals, skills or
   identity.
7. **The read path**: the adapter reads the dossier's current revision and replaces the static
   `MODEL_ROLE_TABLE` and `STRUCTURAL_PATCHES` with measured values, falling back to the static
   table **only** where a capability is not measured.
8. **Longitudinal evidence**: real missions append scored observations.
9. **Cloud identity binding**: a cloud model has no artifact to hash, so its identity is built from
   provider, model identifier, endpoint and date.
10. **Reconcile `registry.mjs`** into the dossier, preserving every label (see `research/q15`).
11. **Add the missing batteries**: real tool-call emission, long-context recall, and a placement
    dimension on every run (see `research/q10`).

## Exit gate

- An unknown model is **never** served silently.
- A tampered dossier is **refused**.
- The adapter's behaviour **demonstrably changes** when the dossier changes.

All three must be shown, not asserted.

## What not to do

- Do not rebuild the dossier, the batteries or the producer.
- Do not promote a model on a vendor benchmark. A vendor table justifies a hypothesis; only a scored
  run on our own instrument promotes.
- Do not let a model judge its own work.
- Do not read absence as a zero. A declined probe serves the model marked **not measured** with
  conservative defaults.
- Do not delete `registry.mjs`. Its labels are evidence of what was actually run.

## Risks

| risk | why it matters |
|---|---|
| the identity model is extended late | every earlier probe result describes a machine that cannot be named |
| a CPU probe result is read as a GPU result | the whole instrument is meaningless for the placement that matters |
| `fair-helix-v1` has a manifest and no source | a battery that cannot be re-run is a battery that can be fabricated |
| a re-key invalidates every dossier at once | strict binding is the owner's choice, so cheap re-probing is not optional |

## Skills used

`probe-ladder-and-permission`, `dossier-identity-and-env-key`,
`shared-harness-and-model-registry`, `deterministic-replay`, `claim-and-evidence-discipline`
