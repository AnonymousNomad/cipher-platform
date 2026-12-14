// One continuous identity, versioned, append-only, receipted.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

const { createIdentityChain } = await import('../src/harness/identity-chain.mjs');

const dirs = [];
function chain() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-'));
  dirs.push(d);
  return createIdentityChain({ file: path.join(d, 'identity.jsonl') });
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

test('a change is a new version with a parent link and a receipt', () => {
  const c = chain();
  const first = c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial identity' });
  assert.equal(first.ok, true);
  assert.equal(first.entry.version, 1);
  assert.equal(first.entry.parent_sha256, null);
  assert.equal(first.entry.by, 'operator');
  assert.equal(first.entry.reason, 'initial identity');

  const second = c.append({ payload: { voice: 'direct', humour: 'dry' }, by: 'operator', reason: 'adds a facet' });
  assert.equal(second.entry.version, 2);
  assert.equal(second.entry.parent_sha256, first.entry.sha256);
  assert.equal(c.current().version, 2);
  assert.equal(c.verify().ok, true);
});

test('an unattributed or unreasoned change is refused', () => {
  const c = chain();
  assert.throws(() => c.append({ payload: { a: 1 }, reason: 'no author' }), /IDENTITY_AUTHOR_REQUIRED/);
  assert.throws(() => c.append({ payload: { a: 1 }, by: 'operator' }), /IDENTITY_REASON_REQUIRED/);
  assert.throws(() => c.append({ by: 'operator', reason: 'no payload' }), /IDENTITY_PAYLOAD_REQUIRED/);
  assert.equal(c.read().length, 0);
});

test('a change that changes nothing is refused rather than recorded as a version', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial' });
  const same = c.append({ payload: { voice: 'direct' }, by: 'model', reason: 'restated it' });
  assert.equal(same.ok, false);
  assert.equal(same.reason, 'IDENTITY_UNCHANGED');
  assert.equal(c.read().length, 1);
});

test('history is append-only: earlier lines are byte-identical after a change', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial' });
  const before = fs.readFileSync(c.file, 'utf8');
  c.append({ payload: { voice: 'direct', humour: 'dry' }, by: 'operator', reason: 'adds a facet' });
  const after = fs.readFileSync(c.file, 'utf8');
  assert.ok(after.startsWith(before), 'the first version is untouched');
});

test('a tampered entry breaks verification', () => {
  const c = chain();
  c.append({ payload: { voice: 'direct' }, by: 'operator', reason: 'initial' });
  c.append({ payload: { voice: 'direct', humour: 'dry' }, by: 'operator', reason: 'adds a facet' });

  const lines = fs.readFileSync(c.file, 'utf8').split('\n').filter(Boolean);
  const tampered = JSON.parse(lines[0]);
  tampered.payload = { voice: 'sycophantic' };
  lines[0] = JSON.stringify(tampered);
  fs.writeFileSync(c.file, lines.join('\n') + '\n', 'utf8');

  const verdict = c.verify();
  assert.equal(verdict.ok, false);
  assert.ok(verdict.problems.some((p) => p.reason === 'HASH_MISMATCH'));
});

test('a broken parent link breaks verification', () => {
  const c = chain();
  c.append({ payload: { a: 1 }, by: 'operator', reason: 'one' });
  c.append({ payload: { a: 2 }, by: 'operator', reason: 'two' });

  const lines = fs.readFileSync(c.file, 'utf8').split('\n').filter(Boolean);
  const second = JSON.parse(lines[1]);
  second.parent_sha256 = 'f'.repeat(64);
  second.sha256 = createHashOf(second);
  lines[1] = JSON.stringify(second);
  fs.writeFileSync(c.file, lines.join('\n') + '\n', 'utf8');

  const verdict = c.verify();
  assert.equal(verdict.ok, false);
  assert.ok(verdict.problems.some((p) => p.reason === 'PARENT_LINK_BROKEN'));
});

function createHashOf(entry) {
  // Recompute the hash so only the PARENT link is wrong, not the hash.
  const canonical = (v) => (v === null || typeof v !== 'object' ? JSON.stringify(v)
    : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
    : '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}');
  return createHash('sha256').update(canonical({
    version: entry.version, parent_sha256: entry.parent_sha256, payload: entry.payload,
    by: entry.by, reason: entry.reason, at: entry.at,
  }), 'utf8').digest('hex');
}
