# Model Runtime Truth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every model’s identity and qualification scope truthful, and refuse invalid artifacts before any activation or engine creation.

**Architecture:** Add one canonical registry and one streamed artifact-identity helper. Keep `catalog.mjs` and `roster.mjs` as compatibility projections, then reuse the same identity verifier in roster swaps, boot selection, and profile selection. No production mutation or model download is part of this plan.

**Tech Stack:** Node.js ESM, built-in `node:fs`, `node:crypto`, `node:test`, existing Cipher model/profile/swap modules.

## Global Constraints

- Preserve all dirty files, worktrees, untracked evidence, and existing PLAN MODE work. Stage nothing and create no commit unless nomad explicitly asks.
- Production `8741`, `8788`, and `E:\CipherHome` are not restarted or modified. Tests use synthetic fixtures/scratch homes only.
- No model load, download, paid call, provider change, automatic fallback, or engine-source edit in this slice.
- Never read the protected Cipher weight-programming path.
- One engine and one heavy task at a time. Any later live model run requires a granted MODEL lease and cleanup proof.
- Use evidence states: VERIFIED, HISTORICAL_QUALIFIED, PRESENT_UNVERIFIED, NOT_CERTIFIED, NOT_TESTED, BLOCKED.
- Execute inline in `E:\pc-manager`; do not create a second implementation tree or overwrite another worker’s changes.

---

### Task 1: Lock the evidence contract with failing tests

**Files:**
- Create: `tests/model-registry.test.mjs`
- Create: `tests/model-artifact-identity.test.mjs`

**Interfaces:**
- Consumes: existing `ROSTER`, `CATALOG`, `certificationFor`, and profile route shapes.
- Produces: expected registry states and typed identity errors used by Tasks 2–4.

- [ ] **Step 1: Write registry contract tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_REGISTRY, registryEntry } from '../src/models/registry.mjs';

test('qualified models are not collapsed into one roster or one engine scope', () => {
  assert.equal(registryEntry('cipher-forge').sha256,
    '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983');
  assert.equal(registryEntry('cipher-forge').qualification_scope,
    'MODEL_LEVEL_HISTORICAL_ENGINE');
  assert.equal(registryEntry('north-mini-code').qualification_scope, 'PHASE_A_REAL_BLOCK_ONLY');
  assert.equal(registryEntry('internvl3-2b').role, 'vision_organ');
  assert.equal(registryEntry('deepseek-coder-v2-lite').qualification_scope, 'NOT_TESTED');
  assert.ok(MODEL_REGISTRY.some((r) => r.id === 'qwen25-coder-3b'));
  assert.ok(MODEL_REGISTRY.some((r) => r.id === 'lfm3-1.7b'));
});

test('legacy deep-tier aliases remain distinct artifacts', () => {
  assert.notEqual(registryEntry('cipher-deep').arch,
    registryEntry('glm4-9b-0414').arch);
});
```

- [ ] **Step 2: Write identity refusal tests using tiny files and injected hashing**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyArtifactIdentity } from '../src/models/artifact-identity.mjs';

test('size mismatch fails before a hash is attempted', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-'));
  const file = path.join(dir, 'model.gguf');
  fs.writeFileSync(file, 'bad');
  let hashed = false;
  const result = await verifyArtifactIdentity(
    { file, bytes: 99, sha256: 'abc' },
    { hashFile: async () => { hashed = true; return 'abc'; } },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_SIZE_MISMATCH');
  assert.equal(hashed, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('digest mismatch and hash failure are never activation passes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-'));
  const file = path.join(dir, 'model.gguf');
  fs.writeFileSync(file, 'actual');
  const mismatch = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { hashFile: async () => 'different' },
  );
  assert.equal(mismatch.error, 'MODEL_HASH_MISMATCH');
  const failure = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { hashFile: async () => { throw new Error('IO_BLOCKED'); } },
  );
  assert.equal(failure.error, 'IDENTITY_UNVERIFIED');
  fs.rmSync(dir, { recursive: true, force: true });
});
```

- [ ] **Step 3: Run the tests and capture the expected red result**

Run: `node --test tests/model-registry.test.mjs tests/model-artifact-identity.test.mjs`  
Expected: FAIL because `src/models/registry.mjs` and `artifact-identity.mjs` do not exist. Do not edit the assertions to manufacture a pass.

---

### Task 2: Add the canonical registry and artifact verifier

**Files:**
- Create: `src/models/registry.mjs`
- Create: `src/models/artifact-identity.mjs`

**Interfaces:**
- Consumes: verified audit facts in `docs/MODEL_RUNTIME_AUDIT_20261128.md`.
- Produces: `MODEL_REGISTRY`, `registryEntry(id)`, `registryView()`, and `verifyArtifactIdentity(tier, {hashFile})`.

- [ ] **Step 1: Implement typed identity verification**

Use `fs.statSync` for existence/size and a streamed `crypto.createHash('sha256')` for content. Normalize the expected/actual digest to lowercase. Return `{ok:true, file, bytes, sha256, identity_state:'VERIFIED'}` only after all checks pass. Return typed `MODEL_FILE_MISSING`, `MODEL_SIZE_MISMATCH`, `MODEL_HASH_MISMATCH`, or `IDENTITY_UNVERIFIED` otherwise. Cache only successful results in a process-local map and a Cipher-owned persistent record keyed by resolved path + size + mtime + bounded first/last-content fingerprints; never cache failures as proof. Boot uses only these verified records and never performs an unbounded hash.

- [ ] **Step 2: Implement the canonical records**

Include current roster artifacts, Qwen2.5, LFM3-1.7B, LFM2.5 recovery, North, GLM Q3/IQ4 lineages, DeepSeek-Coder-V2-Lite, InternVL3-2B, and rejected/unverified candidates from the audit. Each record carries `id`, `file`, `arch`, `bytes`, `sha256`, `role`, `qualification_scope`, `runtime_scope`, `worker`, and `evidence_refs`. Do not mark DeepSeek or North whole-model serving qualified.

- [ ] **Step 3: Run the new tests**

Run: `node --test tests/model-registry.test.mjs tests/model-artifact-identity.test.mjs`  
Expected: all registry and identity tests pass without reading a real model weight.

---

### Task 3: Make roster/catalog projections consume the registry

**Files:**
- Modify: `src/models/catalog.mjs`
- Modify: `src/models/roster.mjs`
- Modify: `src/models/swap.mjs`
- Modify: `src/main.mjs`

**Interfaces:**
- Consumes: `registryEntry`, `verifyArtifactIdentity`.
- Produces: async `admitTier(id)`, awaited `swapToTier`, awaited `applyPersistedSelection`, and truthful roster evidence fields.

- [ ] **Step 1: Replace duplicated artifact identity fields with registry lookups**

Keep existing route IDs and placement fields. Add `catalog_id` to roster entries and resolve `file`, `arch`, `bytes`, and `sha256` through the registry. Preserve the existing `CATALOG` export shape for profile consumers and add the missing qualified/considered records there through the registry projection. Do not silently remove historical entries.

- [ ] **Step 2: Make activation hash-gated**

Change `admitTier` to async and await `verifyArtifactIdentity`. Return the typed refusal unchanged. Await it in `swapToTier` and `applyPersistedSelection`; update `main.mjs` to `await applyPersistedSelection()`. No engine spawn occurs on a failed identity check.

- [ ] **Step 3: Expose qualification scope instead of a generic green label**

Add `identity_state`, `qualification_scope`, `certified_engine_build`, and `evidence_refs` to `rosterView`. Preserve `present`, `bytes_on_disk`, `ready`, `verification`, and `battery` for existing consumers. A Qwen model pin remains visible but is not labelled R7-certified.

- [ ] **Step 4: Run focused and neighboring tests**

Run: `node --test tests/model-registry.test.mjs tests/model-artifact-identity.test.mjs tests/r3n-model-binding.test.mjs`  
Expected: all pass. Then run `node --test tests/plan-store.test.mjs tests/plan-approval-gate.test.mjs` to confirm unrelated goal/plan behavior did not regress.

---

### Task 4: Require profile verification before route selection

**Files:**
- Modify: `src/models/profile.mjs:860-955`
- Modify: `src/server.mjs:383-396`
- Test: `tests/model-profile-selection.test.mjs`

**Interfaces:**
- Consumes: existing `verifyModelRoute({route_id, confirm})` and profile persistence.
- Produces: async `selectModelRoute(options)` that refuses mismatched/unverified identity and an awaited HTTP selection route.

- [ ] **Step 1: Write the failing selection test**

Build a scratch profile with a tiny model whose expected digest is deliberately wrong. Assert that `await selectModelRoute({route_id:'bad', confirm:true})` rejects with `ROUTE_NOT_RUNNABLE` or `HASH_MISMATCH`, that no `selected_route` is persisted, and that `route.can_activate === false`. Add a valid tiny artifact control that reaches `VERIFIED` and is selectable.

- [ ] **Step 2: Run the selection test red**

Run: `node --test tests/model-profile-selection.test.mjs`  
Expected: the current synchronous selection writes a route without invoking the verifier, so the invalid-artifact test fails.

- [ ] **Step 3: Invoke verification inside selection and await it in HTTP**

Make `selectModelRoute` async, call `await verifyModelRoute({route_id, confirm:true})`, re-read the route, and refuse unless `route.verification.status === 'VERIFIED'`. Preserve license acknowledgement and subject checks. Update `server.mjs` to `await modelProfile.selectModelRoute(...)`.

- [ ] **Step 4: Run selection and existing binding tests**

Run: `node --test tests/model-profile-selection.test.mjs tests/r3n-model-binding.test.mjs`  
Expected: valid artifacts pass, mismatches fail before selection, existing route identity assertions remain intact.

---

### Task 5: Verify the whole slice and leave evidence

**Files:**
- Create: `artifacts/model-runtime-truth-20261128.json`
- Modify: `AGENT_NOTES.md`
- Modify: `docs/CIPHER_MASTER_HANDOFF_20261126.md`
- Modify: `src/ui/desktop/CHANGES.md`

**Interfaces:**
- Consumes: all focused tests and current Git diff.
- Produces: reproducible evidence and a correct handoff for the cache/DSH slices.

- [ ] **Step 1: Run focused and full checks**

Run: `node --test tests/model-registry.test.mjs tests/model-artifact-identity.test.mjs tests/model-profile-selection.test.mjs tests/r3n-model-binding.test.mjs`  
Then: `npm test`  
Record exact totals and retain the six known baseline failure classes unless new evidence changes them. Do not run a live model or production service for this slice.

- [ ] **Step 2: Run source integrity checks**

Run: `git --no-optional-locks -C 'E:\pc-manager' diff --check`  
Run the canonical corruption gate on changed/new source and test files, with an output under `artifacts/`. Check that no real model file was modified and no production state was written.

- [ ] **Step 3: Write the evidence report and journal**

Record changed files, test totals, known failures, artifact identity decisions, and the next measured cache experiment in `artifacts/model-runtime-truth-20261128.json` and `AGENT_NOTES.md`. Update the master handoff and desktop CHANGES with PLAN MODE and this model-truth result. Preserve the six existing live PLAN MODE PNGs.

- [ ] **Step 4: Independent review before the next subsystem**

Call advisor with the saved report and test evidence. Only then open the separate cache-measurement plan or the established DSH Direction-B implementation. Do not declare the full sovereign platform complete.

- [ ] **Step 5: No commit**

Do not stage or commit. The working tree and every pre-existing artifact remain preserved for nomad’s review.
