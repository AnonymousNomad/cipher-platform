// Two different models, one identity - shown in a transcript, not asserted.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { createIdentityChain } = await import('../src/harness/identity-chain.mjs');
const { buildIdentityTranscript } = await import('../src/harness/identity-transcript.mjs');

const dirs = [];
function chain() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-transcript-'));
  dirs.push(d);
  return createIdentityChain({ file: path.join(d, 'identity.jsonl') });
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

test('two different models holding one identity is shown, run by run', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial identity' });
  const t = buildIdentityTranscript({
    chain: c,
    runs: [
      { run_id: 'r1', model: 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M', identity_version: 1, at: '2026-12-08T10:00:00Z' },
      { run_id: 'r2', model: 'gemma-4-E4B-it-Q4_K_M', identity_version: 1, at: '2026-12-08T10:05:00Z' },
    ],
  });
  assert.equal(t.one_identity_across_models, true);
  assert.equal(t.models.length, 2, 'two different models');
  assert.deepEqual(t.identity_versions, [1], 'one identity version in force for both');
  assert.equal(t.runs[0].identity_sha256, t.runs[1].identity_sha256);
  assert.equal(t.problems.length, 0);
});

test('a run that cannot name its identity version is refused, not counted', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial identity' });
  const t = buildIdentityTranscript({
    chain: c,
    runs: [
      { run_id: 'r1', model: 'a', identity_version: 1 },
      { run_id: 'r2', model: 'b' },
    ],
  });
  assert.equal(t.one_identity_across_models, false);
  assert.ok(t.problems.some((p) => p.reason === 'RUN_IDENTITY_VERSION_REQUIRED'));
});

test('an identity version from another chain is refused', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial identity' });
  const t = buildIdentityTranscript({
    chain: c,
    runs: [
      { run_id: 'r1', model: 'a', identity_version: 1 },
      { run_id: 'r2', model: 'b', identity_version: 7 },
    ],
  });
  assert.equal(t.one_identity_across_models, false);
  assert.ok(t.problems.some((p) => p.reason === 'IDENTITY_VERSION_NOT_IN_THIS_CHAIN'));
});

test('one model alone is not a model switch', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial identity' });
  const t = buildIdentityTranscript({ chain: c, runs: [{ run_id: 'r1', model: 'a', identity_version: 1 }] });
  assert.equal(t.one_identity_across_models, false, 'the gate asks for a switch');
  assert.equal(t.problems.length, 0);
});
