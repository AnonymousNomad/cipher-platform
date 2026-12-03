import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-swap-identity-'));
process.env.CIPHER_HOME = home;
const { admitTier, rosterView, CONSIDERED } = await import(pathToFileURL('E:/pc-manager/src/models/roster.mjs').href);
const { swapToTier, applyPersistedSelection } = await import(pathToFileURL('E:/pc-manager/src/models/swap.mjs').href);
const { clearArtifactIdentityCache } = await import(pathToFileURL('E:/pc-manager/src/models/artifact-identity.mjs').href);

test('North is not a selectable R7 tier and is never read by admission', async () => {
  let hashed = false;
  const result = await admitTier('north-mini-code', {
    hashFile: async () => { hashed = true; return 'unused'; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'UNKNOWN_TIER');
  assert.equal(hashed, false);
});

test('a wrong Qwen digest fails before swap state is written', async (t) => {
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const result = await swapToTier('cipher-forge', {
    actor: 'test',
    identityOptions: { hashFile: async () => '0'.repeat(64) },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_HASH_MISMATCH');
  assert.equal(fs.existsSync(path.join(home, 'state', 'model-roster.json')), false);
});

test('boot cached-only admission never starts an unbounded hash', async () => {
  let hashed = false;
  const result = await admitTier('cipher-forge', {
    cachedOnly: true,
    hashFile: async () => { hashed = true; return 'unused'; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'IDENTITY_VERIFICATION_REQUIRED');
  assert.equal(hashed, false);
});

test('a verified selection applies from the persistent cache after process reset', async () => {
  const admitted = await admitTier('cipher-forge', {
    hashFile: async () => '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983',
  });
  assert.equal(admitted.ok, true);
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-roster.json'), JSON.stringify({
    schema: 'cipher-model-roster-state/1', selected_tier: 'cipher-forge', history: [],
  }));
  clearArtifactIdentityCache();
  const selected = await applyPersistedSelection();
  assert.equal(selected.applied, true);
  assert.equal(selected.tier, 'cipher-forge');
});

test('roster evidence exposes Qwen scope and the omitted model archive', () => {
  const forge = rosterView('cipher').find((tier) => tier.id === 'cipher-forge');
  assert.equal(forge.qualification_scope, 'MODEL_LEVEL_HISTORICAL_ENGINE');
  assert.equal(forge.sha256, '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983');
  assert.ok(forge.evidence_refs.length > 0);
  for (const id of ['qwen25-coder-3b', 'lfm3-1.7b', 'north-mini-code', 'deepseek-coder-v2-lite', 'internvl3-2b']) {
    assert.ok(CONSIDERED.some((record) => record.id === id), `${id} is missing from considered evidence`);
  }
});
