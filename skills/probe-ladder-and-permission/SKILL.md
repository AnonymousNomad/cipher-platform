---
name: probe-ladder-and-permission
description: Measure an unknown model on a rising-cost ladder, ask permission once per identity, isolate the probe, and serve a declined model as not measured. Use when the harness meets a model it does not recognise.
---

# Probe ladder and permission

Platform skill. Phase 4. Governs `research/q08`, `q09` and `q10`.

## What to do

1. **L0 metadata** — free, automatic, no permission: architecture, context, quantisation, chat
   template, licence, declared tool format.
2. **L1 smoke** — permission: does it answer, does it emit a valid tool call, does it stream, time to
   first token, tokens/s.
3. **L2 role batteries** — permission, with a **time and token estimate** stated as information.
4. **L3 longitudinal** — free and continuous: scored observations from real missions.
5. Permission is keyed on `(artifact_profile_id, env_key, battery_digest)`, remembered, and re-asked
   only when one of those changes or the entry expires. Never re-ask for a model whose dossier is
   valid.
6. **Probe isolation**: a probe uses its own memory namespace and never writes to the model's
   journals, skills or identity.
7. **A declined probe serves the model marked "not measured" with conservative defaults.** Nothing
   is assumed and absence is never a zero.
8. Credits are **not** a blocker. The prompt states estimated time and token cost as information.

## Why

This is the subsystem the owner asked for by name, and these are his decisions. The substrate
already exists and is tested — the dossier, the batteries and the producer. The missing work is the
wire, the gate, the ladder, the isolation and the identity model.

## What not to do

- Do not serve an unknown model silently.
- Do not rebuild the dossier, the batteries or the producer.
- Do not let a probe write to the model's journals, skills or identity.
- Do not read absence as a zero. "Not measured" is its own state, everywhere it appears.
- Do not let a probe evict the warm session slot.
- Do not promote a model on a vendor benchmark.

## Issues

- **The producer pins `DeviceKind::Cpu`**, so no probe can measure GPU behaviour today. No role
  score says anything about the placement the model will actually run in.
- The environment key cannot express a Vulkan run, so the engine that is serving today cannot be
  described by the dossier at all. Extending identity is the first task, not a later one.
- `fair-helix-v1` has a manifest and no source, so it cannot be re-run.

## Dependencies

`research/q08`, `q09`, `q10`, `q03` (slots), `dossier-identity-and-env-key`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| an unmeasured model is served silently | a model is trusted on nothing | the onboarding gate; "not measured" is visible |
| a probe contaminates the model's memory | journals polluted by test text | separate memory namespace, enforced |
| a CPU probe result is read as a GPU result | the instrument is meaningless for the placement that matters | remove the CPU pins before trusting a GPU role score |
| a tampered dossier is served | a model is trusted on forged evidence | hash-chained revisions, staged-then-accepted promotion |
| a stale qualification is served | year-old evidence presented as current | the freshness horizon; EXPIRED is a real state |
| a probe steals the card | every live turn re-prefills | probes queue; the warm slot is never evicted |
