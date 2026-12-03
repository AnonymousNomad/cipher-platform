# Model/runtime truth design

**Status:** implementation-authorized by nomad’s 2026-11-27/28 night-shift mandate. No production model/provider switch is implied.  
**Owner:** minimax, `pc-manager` ACTIVE.  
**Scope:** one bounded subsystem. Cache measurement, DSH wiring, new-model acquisition, and engine-source changes are separate plans.

## Problem

Cipher currently has two conflicting model registries. `catalog.mjs` and `profile.mjs` preserve important historical models, while `roster.mjs` introduces a second artifact database with stale Qwen and tier metadata. Activation can occur after a size check even when the artifact’s digest differs from its certificate. Recovery files and historical sidecars can therefore look usable when they are not.

The system needs a single evidence source that distinguishes:

1. file existence;
2. exact byte/digest identity;
3. load/inference qualification;
4. behavioral certification;
5. current engine compatibility;
6. current artifact availability and current-engine recertification.

These states are not interchangeable.

## Decisions

### One canonical registry

Create `src/models/registry.mjs` as the canonical artifact/evidence source. Each record has a stable `id`, artifact path, architecture, expected bytes/digest, role, evidence state, qualification scope, runtime/build identity, worker attribution, and source receipt. It includes current tiers, historical qualified models, North, GLM, DeepSeek, InternVL, and explicitly rejected/unverified candidates.

`catalog.mjs` remains the compatibility projection for profile routes. `roster.mjs` remains the runtime-tier/placement projection. Both consume registry identity rather than duplicating it. Existing route IDs remain stable; the GLM `cipher-deep` and Gemma-12B `cipher-deep` collision is represented as a documented legacy alias, never merged into one artifact.

### Exact identity before activation

Add `artifact-identity.mjs` with streamed SHA-256, a per-process cache, and a Cipher-owned persistent cache keyed by resolved path, byte size, mtime, and bounded first/last-content fingerprints. Sidecars written by anyone else are evidence hints, never proof. `admitTier()` becomes async and validates existence, size, digest (when pinned), and architecture admission before returning `ok:true`.

`swapToTier()` awaits that check before writing selection state. `applyPersistedSelection()` uses only a previously verified cache record and never blocks startup on an unbounded degraded-volume hash; if no valid record exists, activation stays unverified. A missing file, size mismatch, digest mismatch, or unsupported family returns a typed refusal before a child engine is created. Hash failures are `IDENTITY_UNVERIFIED`, never success.

### Profile selection uses the existing verifier

`selectModelRoute()` becomes async and invokes `verifyModelRoute()` before writing a selection. The existing verifier already disables a route on mismatch; selection now refuses unless its expected identity checks return `VERIFIED`. The server awaits selection. No silent fallback is added. A failed boot-time selected tier returns a refusal and leaves the certified resident gate to report the actual state; no alternate model is selected by the registry itself.

### Honest presentation

`rosterView()` exposes `identity_state`, `qualification_scope`, `certified_engine_build`, and `evidence_refs`. A certificate from another engine is labelled `MODEL_LEVEL_HISTORICAL_ENGINE`, not `R7_CERTIFIED`. The UI/API can display historical and considered models without making them selectable. No production selection, provider, proxy, or DSH configuration changes are made by this slice.

### Test strategy

Tests use tiny synthetic files and injected hash functions for the admission helper; real multi-gigabyte model files are never loaded by unit tests. Fixtures prove:

- exact bytes pass;
- size mismatch fails before hashing;
- digest mismatch fails closed;
- unreadable/hash-error is not a pass;
- unsupported architecture fails before engine creation;
- stale Qwen sidecar cannot activate;
- undersized LFM recovery cannot activate;
- Qwen3.5’s certification record is preserved while its engine scope is not inflated;
- North is Phase-A only, and InternVL is an organ with V1–V5 limits.

Existing tests that assert synchronous profile behavior are updated to await the new selection API, not weakened. Full existing suite is run after focused tests; baseline failures remain separately classified.

## Non-goals

- No production restart/cutover, model swap, provider change, or automatic fallback.
- No engine-source mutation in this slice. nomad has explicitly assigned the whole Cipher platform, including engine work, to minimax; later engine work is isolated, implemented by minimax, and recertified rather than handed off.
- No downloads in this slice. DeepSeek/GLM acquisition follows a runtime-support check and its own MODEL lease.
- No model training, weight editing, or access to the protected weight-programming path.
- No DSH redesign: the existing Direction-B adapter and O.L.L.I sequence remain the contract.

## Acceptance

A synthetic wrong-hash model cannot be selected or swapped; a valid model can; every roster/API entry names its evidence and engine scope; focused and existing tests are green except the already documented baseline failures; no production files/services/models are changed.
