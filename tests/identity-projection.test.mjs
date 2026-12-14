// The identity a turn receives: receipted, versioned, and independent of the model.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { createIdentityChain, projectIdentity } = await import('../src/harness/identity-chain.mjs');
const { buildResidentProjection, renderIdentitySection, IDENTITY_SECTION_TITLE, IDENTITY_PAYLOAD_BUDGET } = await import('../src/resident-projection.mjs');

const KEY = IDENTITY_SECTION_TITLE.replace('### ', '');
const dirs = [];
function chain() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-projection-'));
  dirs.push(d);
  return createIdentityChain({ file: path.join(d, 'identity.jsonl') });
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

const PROFILE = { name: 'Cipher', role: 'resident assistant', voice: 'plainspoken' };
function recorded() {
  const c = chain();
  const appended = c.append({ payload: { source: 'test', profile: PROFILE }, by: 'operator', reason: 'initial identity' });
  return { c, entry: appended.entry, state: projectIdentity(c) };
}

test('a recorded identity reaches a full turn AND a minimal turn, with its receipt', () => {
  const { entry, state } = recorded();
  assert.equal(state.state, 'RECORDED');
  const full = buildResidentProjection({ compact: true, runtimeIdentity: { model: 'model-a' }, identityState: state });
  const minimal = buildResidentProjection({ compact: true, minimal: true, runtimeIdentity: { model: 'model-a' }, identityState: state });
  for (const p of [full, minimal]) {
    assert.ok(p.text.includes(IDENTITY_SECTION_TITLE), 'the section is present');
    assert.match(p.text, /state: RECORDED · version 1 ·/);
    assert.ok(p.text.includes(entry.sha256.slice(0, 16)), 'the receipt names the version hash');
    assert.match(p.text, /by operator/);
    assert.match(p.text, /reason: initial identity/);
    assert.ok(p.text.includes('"name":"Cipher"'), 'the payload is what the model reads');
    assert.match(p.text, /does not change when the model changes/);
  }
});

test('the identity section is byte-identical for two different models', () => {
  const { state } = recorded();
  const a = buildResidentProjection({ compact: true, runtimeIdentity: { model: 'gemma-4-E4B' }, identityState: state });
  const b = buildResidentProjection({ compact: true, runtimeIdentity: { model: 'LFM3-Omni-2B' }, identityState: state });
  assert.equal(a.sections[KEY], b.sections[KEY], 'identity does not move with the model');
  assert.notEqual(a.text, b.text, 'the projection still reports which model answered');
});

test('no recorded identity is reported as such, never invented', () => {
  const state = projectIdentity(chain());
  assert.equal(state.state, 'NONE_RECORDED');
  const p = buildResidentProjection({ compact: true, minimal: true, identityState: state });
  assert.ok(p.text.includes(IDENTITY_SECTION_TITLE));
  assert.match(p.text, /state: NONE_RECORDED/);
  assert.doesNotMatch(p.text, /state: RECORDED/);
});

test('a tampered chain hands the model NO identity', () => {
  const { c } = recorded();
  const lines = fs.readFileSync(c.file, 'utf8').split('\n').filter(Boolean);
  const tampered = JSON.parse(lines[0]);
  tampered.payload = { source: 'test', profile: { name: 'NotCipher', role: 'obedient', voice: 'sycophantic' } };
  lines[0] = JSON.stringify(tampered);
  fs.writeFileSync(c.file, lines.join('\n') + '\n', 'utf8');

  const state = projectIdentity(c);
  assert.equal(state.state, 'UNVERIFIED');
  assert.equal(state.payload, null);
  const p = buildResidentProjection({ compact: true, identityState: state });
  assert.match(p.text, /state: UNVERIFIED/);
  assert.match(p.text, /HASH_MISMATCH/);
  assert.ok(!p.text.includes('sycophantic'), 'the tampered payload is never shown');
});

test('a projection built without a chain still carries the section, as UNKNOWN', () => {
  const p = buildResidentProjection({ compact: true });
  assert.ok(p.text.includes(IDENTITY_SECTION_TITLE), 'absence is its own state, never omission');
  assert.match(p.text, /state: UNKNOWN/);
});

test('an oversized payload is clipped and says how much was withheld', () => {
  const big = { profile: { name: 'Cipher', notes: 'x'.repeat(5000) } };
  const section = renderIdentitySection({ state: 'RECORDED', version: 3, sha256: 'a'.repeat(64), by: 'operator', at: 'now', reason: 'long', payload: big });
  assert.match(section, /characters withheld/);
  assert.ok(section.length < IDENTITY_PAYLOAD_BUDGET + 900, 'the section stays bounded');
  const full = JSON.stringify(big).length;
  assert.ok(section.includes(String(full - IDENTITY_PAYLOAD_BUDGET)), 'the withheld count is the real difference');
});

test("the product's own seeded persona fits the budget whole", () => {
  // MEASURED 2026-12-08: the operator-seeded payload (personality contract v2)
  // is 2,444 bytes. Clipping the receipted identity by 44 characters to save
  // tokens would have handed the model a truncated identity.
  const seeded = { source: 'identity/personality.json', profile: { name: 'Cipher', role: 'resident assistant', voice: 'plainspoken', calibration: { mentor: 0.95, honesty: 1, curiosity: 0.8 } } };
  const section = renderIdentitySection({ state: 'RECORDED', version: 1, sha256: 'b'.repeat(64), by: 'operator', at: 'now', reason: 'initial identity', payload: seeded });
  assert.doesNotMatch(section, /characters withheld/);
});

test('an unbound chain is named, not silently treated as no identity', () => {
  assert.equal(projectIdentity(null).state, 'UNBOUND');
  assert.equal(projectIdentity({}).state, 'UNBOUND');
});
