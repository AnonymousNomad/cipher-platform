import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-swap-identity-'));
process.env.CIPHER_HOME = home;
const { admitTier, rosterView, CONSIDERED } = await import(srcUrl('src/models/roster.mjs').href);
const { swapToTier, applyPersistedSelection } = await import(srcUrl('src/models/swap.mjs').href);
const { registryEntry } = await import(srcUrl('src/models/registry.mjs').href);
const { clearArtifactIdentityCache } = await import(srcUrl('src/models/artifact-identity.mjs').href);

// CI (run 52010491956): the 'cipher' fixture tier's artifact is a local file
// with a pinned SHA; on machines without it MODEL_FILE_MISSING fires before
// the identity stages these tests target. The refusal-ordering law is still
// proven by the UNKNOWN_TIER test below, which needs no artifact.
const CIPHER_ARTIFACT_PRESENT = (() => { try { return fs.statSync(registryEntry('cipher').file).isFile(); } catch { return false; } })();
const NEEDS_CIPHER_ARTIFACT = CIPHER_ARTIFACT_PRESENT
  ? false
  : "the 'cipher' roster tier artifact is not on disk at its pinned path on this machine; the hash-verification and cache-apply stages are NOT_TESTED without it (MODEL_FILE_MISSING refuses first, by design)";

test('North is not a selectable R7 tier and is never read by admission', async () => {
  let hashed = false;
  const result = await admitTier('north-mini-code', {
    hashFile: async () => { hashed = true; return 'unused'; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'UNKNOWN_TIER');
  assert.equal(hashed, false);
});

test('a wrong digest fails before swap state is written', { skip: NEEDS_CIPHER_ARTIFACT }, async (t) => {
  // RETARGETED 2026-12-21: the fixture was cipher-forge, whose artifact was
  // deleted by D178 (MODEL_FILE_MISSING fires before the hash stage). The law
  // is unchanged; the fixture is the present, non-active 'cipher' tier whose
  // pinned sha256 is f9dbbe3b...97dc.
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const result = await swapToTier('cipher', {
    actor: 'test',
    identityOptions: { hashFile: async () => '0'.repeat(64) },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_HASH_MISMATCH');
  assert.equal(fs.existsSync(path.join(home, 'state', 'model-roster.json')), false);
});

test('boot cached-only admission never starts an unbounded hash', { skip: NEEDS_CIPHER_ARTIFACT }, async () => {
  let hashed = false;
  const result = await admitTier('cipher', {
    cachedOnly: true,
    hashFile: async () => { hashed = true; return 'unused'; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'IDENTITY_VERIFICATION_REQUIRED');
  assert.equal(hashed, false);
});

test('a verified selection applies from the persistent cache after process reset', { skip: NEEDS_CIPHER_ARTIFACT }, async () => {
  const admitted = await admitTier('cipher', {
    hashFile: async () => 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
  });
  assert.equal(admitted.ok, true);
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-roster.json'), JSON.stringify({
    schema: 'cipher-model-roster-state/1', selected_tier: 'cipher', history: [],
  }));
  clearArtifactIdentityCache();
  const selected = await applyPersistedSelection();
  assert.equal(selected.applied, true);
  assert.equal(selected.tier, 'cipher');
});

test('roster evidence exposes Qwen scope and the omitted model archive', () => {
  // RETARGETED 2026-12-21 (D191): cipher-forge was cut from the roster with the
  // other dead tiers; its registry record keeps the historical evidence, and the
  // considered list exposes it.
  const forge = CONSIDERED.find((record) => record.id === 'cipher-forge');
  assert.ok(forge, 'cipher-forge stays in the registry/considered archive');
  // CONSIDERED exposes the registry scope as excluded_because; the registry
  // record itself keeps qualification_scope and sha256.
  assert.equal(forge.excluded_because, 'MODEL_LEVEL_HISTORICAL_ENGINE');
  assert.equal(registryEntry('cipher-forge').sha256, '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983');
  assert.ok(forge.evidence_refs.length > 0);
  for (const id of ['qwen25-coder-3b', 'lfm3-1.7b', 'north-mini-code', 'deepseek-coder-v2-lite', 'internvl3-2b']) {
    assert.ok(CONSIDERED.some((record) => record.id === id), `${id} is missing from considered evidence`);
  }
});
