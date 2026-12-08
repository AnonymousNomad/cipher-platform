---
name: harness-driven-cloud-surface
description: Build the cloud tab on our own harness so a cloud turn emits the same evidence schema as a local turn, in the same UI. Use when adding a provider, a cloud model or a cloud surface.
---

# Harness-driven cloud surface

Covers gap **G12** (cloud, severity critical). Phase 7.

## What to do

1. The cloud surface runs on **our** harness with one capability flag: execution local or remote.
2. If the two paths diverge anywhere else — context contract, approval matrix, receipt format,
   learning loop — the loop is not closed and nothing compounds. Only execution may differ.
3. Model selection, the command centre, the plan of record and the receipts all mirror the local
   path. A cloud mission and a local mission must be visibly the same instrument.
4. Bidirectional delegation, under the same approval matrix, with a receipt naming the other side
   and carrying its hashes.
5. A rate limit is a **typed state** with a retry-after, surfaced in the UI. A 429 is an answer, not
   a model failure.
6. Credentials by **variable name only**. Never a value, never logged, never hashed, never stored.

## Why

Cline, Continue and OpenCode all reach hosted models. We have a foreign harness integration and no
harness-driven cloud surface, so the cloud tab the operator asked for does not exist. The register
marks this critical.

## What not to do

- Do not vendor a foreign runtime to get a cloud tab quickly. DSH is MIT reference material, mined
  and reimplemented — never a dependency.
- Do not make cloud the default path. Local is the default; cloud is a tab.
- Do not hard-code a hosted model identifier. The brief records them as UNVERIFIED.
- Do not treat a free tier as unlimited.

## Issues

- The licence texts for the cloud models were never fetched and must be read before redistribution,
  embedding or commercial packaging.
- Cloud identity binding has no artifact to hash, so it must be built from provider, model
  identifier, endpoint and date.

## Dependencies

Phase 7, `research/q13`, `dossier-identity-and-env-key`, `cross-model-delegation`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the two paths diverge | the loop is not closed and nothing compounds | one harness, one capability flag |
| a key value reaches an evidence file | a credential leak in a receipt | variable name only; a test asserts it |
| a 429 is reported as a model failure | a model is wrongly marked unqualified | rate limit is a typed state |
| a foreign runtime is vendored | attribution debt and release-cadence coupling | reimplement the patterns, never the runtime |
| a hosted identifier is hard-coded | the adapter breaks on a rename | identifiers come from configuration |
