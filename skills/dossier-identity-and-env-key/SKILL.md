---
name: dossier-identity-and-env-key
description: Make the dossier environment key express the run that actually happened, and migrate the hand-written roster without losing a single label. Use when extending identity, adding a backend, or migrating a model record.
---

# Dossier identity and environment key

Platform skill. Phase 4 and 7. Governs `research/q08`, `q09` and `q15`.

## What to do

1. The environment key must express **the run that actually happened**. Today it is a hash over
   `[artifact_profile_id, engine_revision, ggml_revision, backend_policy, host_fingerprint,
   settings_hash]`. Add a **runtime-kind term** (own runtime vs llama.dll-backed, plus the backend
   actually used and the placement mode).
2. Add a **bounded accelerator identity** to the host fingerprint: vendor, model name, VRAM class.
   No serials, no GUIDs, no usernames, no paths, no network identifiers, no driver version. The
   fingerprint's own rule is that dynamic state is MEASUREMENT, never identity.
3. **Re-derive, do not migrate**, when the key changes. A qualification earned under the old key is
   a different qualification input. Say so, and re-probe.
4. Migrate the roster with **nothing lost**: every label becomes a dossier state **plus the original
   string preserved verbatim**, plus `runtime_scope`, `worker` and `evidence_refs`.
5. Preserve rejections. `ROLE_FIT_REJECTED` with its score is evidence, not an absence.
6. A null hash means **"not observed"**, never an empty hash.

## Why

Today a Vulkan run has no `backend_policy` and therefore no environment key at all, so the engine
that is serving right now cannot be described by the dossier. And the roster carries facts the
dossier has no field for — including warnings like "R7 load/inference qualified; unsafe as agent
brain", which a migration would destroy.

## What not to do

- Do not map `HISTORICAL_QUALIFIED` to `ACCEPTED`. It describes a different artifact or runtime.
- Do not drop a label because it has no dossier equivalent. That is exactly when it carries
  information.
- Do not let a rejection decay into "not measured". It was measured.
- Do not split the compound internvl label without keeping the original string.
- Do not put a driver version in identity — a driver bump would invalidate every qualification.
- Do not let a re-key silently invalidate a dossier without telling the operator. A re-probe is a
  permission event.

## Issues

- `os_build` is in the fingerprint, so a Windows feature update invalidates every qualification on
  the box. That may be correct; it should be a decision, not an accident.
- `ram_class_gib` is a power-of-two class, so 16.1 GB and 31.9 GB share class 32.
- Several `evidence_refs` point into trees deleted or moved in the 2026-12-07 cut and need checking
  before they are trusted.

## Dependencies

`research/q08`, `q09`, `q15`. `probe-ladder-and-permission` consumes the key.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a qualification is inherited across a hardware difference | a placement decision wrong for the hardware | bounded accelerator identity in the fingerprint |
| a Vulkan run is recorded as a CUDA run | the dossier describes an engine that does not exist | runtime-kind term in the key |
| a historical qualification is promoted | a model is trusted on evidence from another artifact | map to EXPIRED or UNQUALIFIED with the reason |
| a label with no equivalent is dropped | real information destroyed in migration | every label preserved verbatim |
| a Windows update silently re-keys everything | every model becomes "not measured" overnight | decide explicitly; surface the re-key |
