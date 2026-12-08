---
name: shared-harness-and-model-registry
description: Route every model through one configurable layer with a measured per-model role score, so a capability learned on one surface is usable on another. Use when adding a model, assigning a role, or changing how a surface reaches a model.
---

# Shared harness and model registry

Covers gap **G1** (harness, severity critical) in the ide-landscape gap register. Phase 4 and 5.

## What to do

1. One registry, one harness, one evidence format. No surface reaches a model except through a
   registry entry.
2. The dossier's current revision is the source of truth for a model's role. The adapter reads it
   and replaces the static role table and structural patches with measured values.
3. The static table survives **only** as the fallback for a capability that is not measured, and it
   is labelled as a hypothesis when it is used.
4. A model that fails its role check is demoted automatically. Demotion is a recorded event.
5. A role assignment is measured, never assumed. A vendor table justifies a hypothesis; only a
   scored run on our own instrument promotes.

## Why

Every serious product in the landscape separates *model selection* from *model capability* — Zed's
access paths, OpenCode's `/models`, Continue's roles. We have selection only, and no per-model
score. The register's acceptance is one scored run per model per role on one instrument, with raw
evidence retained.

## What not to do

- Do not promote a model from a vendor benchmark or from `STRUCTURAL_PATCHES`.
- Do not let a model judge its own work.
- Do not let a surface hold its own model list. One registry.
- Do not treat a hypothesis row as a fallback for a capability that **was** measured and failed.

## Issues

- The harness has **zero** references to a dossier today — verified across every `.mjs`, `.js`,
  `.json` and `.md` file under `E:\pc-manager\src`.
- Every row of `MODEL_ROLE_TABLE` is currently `HYPOTHESIS_NOT_SCORED`.

## Dependencies

The dossier read path (Phase 4), the environment key (`research/q09`), the vocabulary mapping
(`research/q15`).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a vendor number is treated as a promotion | a model is trusted without our own evidence | only a scored run on our own instrument promotes |
| a surface keeps a private model list | two surfaces disagree about the same model | one registry, enforced |
| a failed role check is not acted on | a weak model keeps a role it lost | automatic demotion, recorded |
| a model judges its own work | a self-graded pass | a separate judging arm |
