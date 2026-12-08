# Phase 10 — a clean install from the artifact, keyed to the artifact hash

**Date:** 2026-12-08 · **Status: MEASURED for a hash-keyed tree. The shipping format is not chosen, and a model
turn is not part of this artifact.**
**Evidence:** this file, evidence/phase-10-artifact-manifest.json, evidence/phase-10-clean-install.json
**Scripts:** scripts/phase10-artifact.mjs, scripts/phase10-clean-install.mjs

## What the artifact is, and what it is not

The product has no packaging today: no installer, no archive, nothing to hash. The research this phase rests on
records the shipping format as an open question that follows Nomad OS, so this gate does not choose one. It
defines what a clean install must verify — a directory tree, a deterministic manifest, and one tree hash every
later claim is keyed to. A package can wrap this tree without changing the gate.

**The artifact:** 831 files, 18,304,856 bytes, tree SHA-256
319b0c227da061f204c8d0b985f197ee13b5e57457c6c0c39ad72f68ed0929ee. The hash covers every file's path, size and
content hash in sorted order, so a single changed byte changes it.

## What the gate does

1. **The source must still be the artifact.** The tree is re-hashed and compared with the manifest; a mismatch
   stops the run with ARTIFACT_HASH_MISMATCH, because nothing below would mean anything.
2. **The install is a copy, and the copy is hashed against the artifact** — the same 831 files and the same tree
   hash in the install directory.
3. **The whole user environment is redirected to a temporary directory** — a temporary home and its own token
   file — because a test that touches the real home is not a clean-install test.
4. **The installed daemon is booted from the copy** and asked to serve.
5. **What was not proven is reported as plainly as what was.**

## What was measured

| check | result |
|---|---|
| the source matches the manifest hash | ok — 831 files, same hash |
| the installed copy is the artifact | ok — 831 files, 18,304,856 bytes, same hash |
| the installed daemon answers /health | ok — 3.9 s |
| the install writes its own operator token into the temporary home | ok |
| the install serves the senses route | ok — 200 |
| the install serves LIVE status and reports the runtime honestly | ok — on false, qualified false, missing the sherpa-onnx KWS runtime |

Teardown: the daemon stopped and both ports are closed. The receipt is keyed to the artifact hash.

## What is NOT proven

- **A model turn.** The models are separate artifacts and are not part of this tree, so a clean install says
  nothing about inference.
- **The shipping format.** This gate verifies a hash-keyed tree; whether Nomad OS wraps it as an installer, an
  archive or something else is an open decision.
- **The operator's home.** Nothing here touched it — by construction, not by luck.
