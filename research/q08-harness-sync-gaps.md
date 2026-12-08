# Q8 — Harness Sync: what is built and what is not

**Answer: the substrate is built, tested and proven to reproduce. The wire does not exist. And a new
finding makes the gap wider than the plan recorded: the substrate cannot describe the engine that is
actually serving today, and no probe can measure GPU behaviour at all.**

## Built — do not rebuild any of it

- **Dossier substrate** (`crates/covert-dossier`): hash-chained revisions
  (`dossier_revision_id = SHA256(domain_separator || parent_revision_id || JCS(payload))`),
  staged-then-accepted promotion with tamper negatives, `qualification_for_env` filtering by
  `env_key` so environment is never inherited, a one-year `FRESHNESS_HORIZON_MS`,
  `eligible_roles` returning **UNQUALIFIED / ACCEPTED / VERIFIED / EXPIRED**, archived and
  retention-pinned evidence with a proven sweep that never removes it, and a deliberately bounded
  host fingerprint.
- **Batteries**: `fair-helix-v1`, `fair-helix-v1.1`, `role-agent-v1`, `role-coding-v1`,
  `role-planning-v1`, `role-review-v1`, each with a source and a canonical manifest. The digest is
  authoritative: "a name/version match with a different digest is a different qualification input."
- **Producer** (`crates/covert-engine/src/bin/covert-harness.rs`, 29,766 B): battery source →
  canonical manifest → deterministic run (engine, chat envelope, greedy) → deterministic scorer →
  typed verifier stamp → qualification bundle ingestible with **zero hand-editing**, failing closed
  on a changed battery, scorer, artifact or environment, or on missing evidence.
- **Proof**: D3 reproduced a 1.2B run class-for-class with an identical `result_digest`, ingested
  as rev3 with 6 refs verified. A real measured negative exists too — a 2.6B rerun, 47.7 min wall,
  ΣTTFT 157,777 ms, 17,105 tokens (~6.0 tok/s), 6 correct / 1 stale / 2 wrong / 1 unparsed →
  **UNQUALIFIED**. Verification battery: 70 tests, 0 failures.

## Not built — this is the work

1. **The harness never reads the dossier.** A search of every `.mjs`, `.js`, `.json` and `.md`
   file under `E:\pc-manager\src` returns **no reference to a dossier at all** — verified across
   the whole tree, not one file.
2. **No onboarding gate.** Nothing detects an unknown model; nothing asks permission to probe.
3. **No longitudinal path.** Real missions never append scored observations, so the most valuable
   evidence is never collected.
4. **No probe isolation.** Nothing stops a probe transcript contaminating the model's journals.
5. **No cloud identity binding.** The substrate is artifact-shaped; a cloud model has no file to hash.
6. **The harness keeps a hand-written dossier instead.** `src/harness/model-adapters.mjs` serves a
   static `MODEL_ROLE_TABLE` where **every row is `HYPOTHESIS_NOT_SCORED`**, plus
   `STRUCTURAL_PATCHES` whose basis is a vendor benchmark. `src/models/registry.mjs` (20,501 B) is
   a per-model roster that is a dossier in all but name.

## New findings from this session — these change the design

- **The producer pins `DeviceKind::Cpu`** (`covert-harness.rs:67` and `:310`). **No probe can
  measure GPU behaviour**, so no role score says anything about the placement a model will actually
  run in. The daemon pins CPU too (`covert-daemon/src/state.rs:204`).
- **The environment key cannot describe a Vulkan run.** `env_key` is a hash over
  `[artifact_profile_id, engine_revision, ggml_revision, backend_policy, host_fingerprint,
  settings_hash]`, and `backend_policy` is a lineage-A concept with no Vulkan value. The engine
  that is serving today therefore has **no dossier representation at all**.
- **The host fingerprint's `accelerator` is `null`** (`host.rs`), so GPU identity is invisible
  even on the CUDA path — see Q9.

## What to do, in order

1. **Extend the identity model first.** Until `env_key` can express "llama.dll b11946 + Vulkan +
   this placement", the dossier cannot describe the production engine and every later step is
   blocked. Add a runtime-kind term and a bounded accelerator identity.
2. **Remove the CPU pins** from the producer and the daemon (Q6).
3. **Build the read path**: the adapter reads the dossier's current revision and replaces the static
   role table and patches with measured values, falling back to the static table **only** where a
   capability is not measured.
4. **Build the onboarding gate and the probe ladder**: L0 metadata (free, automatic) → L1 smoke
   (permission) → L2 role batteries (permission, with a time and token estimate) → L3 longitudinal
   (free, continuous).
5. **Key permission on `(artifact_profile_id, env_key, battery_digest)`**, remembered, re-asked only
   on change or expiry.
6. **Isolate probes**: their own memory namespace, never the model's journals, skills or identity.
7. **Reconcile, do not delete, `registry.mjs`** — its labels are evidence of what was actually run
   (see Q15).

## What not to do

- Do not rebuild the dossier, the batteries or the producer. They are done and tested.
- Do not promote a model on a vendor benchmark. A vendor table justifies a hypothesis; only a scored
  run on our own instrument promotes.
- Do not let a model judge its own work.
- Do not serve an unmeasured model silently.

## Open issues

- `fair-helix-v1.source.json` is **missing** — that battery has a manifest and no source, so it is
  not reproducible. Only v1.1 is usable.
- Bounded debt recorded by D3: evidence archiving for mutable sources, ledger-tier rollups, and the
  external scorer registry path.

## Dependencies

Q9 (environment key), Q10 (battery fit), Q15 (vocabulary), Phase 4.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a qualification inherited across a hardware difference | a model promoted on evidence from a machine it will not run on | `env_key` non-inheritance, extended to carry the accelerator and the runtime kind |
| a probe contaminates the model's journals | the model's own memory is polluted by test text | probe isolation as a hard rule, not a convention |
| a tampered dossier is served | a model is trusted on forged evidence | hash-chained revisions, staged-then-accepted promotion, tamper negatives |
| a stale qualification is served | evidence from a year ago is presented as current | the freshness horizon, and EXPIRED as a real state |
| a role score from a CPU probe is applied to a GPU run | the whole instrument is meaningless for the placement that matters | remove the CPU pins before any GPU role score is trusted |
