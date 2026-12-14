// The operator's receipted hand on identity: versioned, attributed, never silent.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-route-'));
process.env.CIPHER_HOME = home;

const { createServer } = await import('../src/server.mjs');

const server = createServer();
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = 'http://127.0.0.1:' + server.address().port;
const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };

// The server MUST be closed or the runner never exits.
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
});

const post = (body, headers = auth) => fetch(base + '/api/identity/append', {
  method: 'POST', headers, body: JSON.stringify(body),
});
const chainState = async () => (await (await fetch(base + '/api/identity/chain', { headers: auth })).json());

test('an unauthenticated caller can neither read nor append', async () => {
  assert.equal((await fetch(base + '/api/identity/chain')).status, 401);
  assert.equal((await post({ reason: 'x', payload: { a: 1 } }, { 'Content-Type': 'application/json' })).status, 401);
});

test('nothing recorded yet is reported as such', async () => {
  const body = await chainState();
  assert.equal(body.identity.state, 'NONE_RECORDED');
  assert.equal(body.verify.ok, true);
  assert.equal(body.verify.entries, 0);
});

test('a change with no reason is refused: an unreasoned identity change is the drift', async () => {
  const r = await post({ payload: { a: 1 } });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /IDENTITY_REASON_REQUIRED/);
});

test('exactly one of payload or seed_from_persona is required', async () => {
  const both = await post({ reason: 'both', payload: { a: 1 }, seed_from_persona: true });
  assert.equal(both.status, 400);
  const neither = await post({ reason: 'neither' });
  assert.equal(neither.status, 400);
});

test('the operator seeds version 1 from the product persona, and the author cannot be forged', async () => {
  const r = await post({ reason: 'initial identity', seed_from_persona: true, by: 'model', author: 'gemma' });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.entry.version, 1);
  assert.equal(body.entry.by, 'operator', 'the author is the authenticated principal, never the body');
  assert.equal(body.entry.payload.profile.name, 'Cipher');
  assert.equal(body.entry.payload.source, 'identity/personality.json');

  const state = await chainState();
  assert.equal(state.identity.state, 'RECORDED');
  assert.equal(state.identity.version, 1);
  assert.equal(state.verify.ok, true);
});

test('the same identity again is refused rather than recorded as a version', async () => {
  const r = await post({ reason: 'restated', seed_from_persona: true });
  assert.equal(r.status, 409);
  const body = await r.json();
  assert.equal(body.error, 'IDENTITY_UNCHANGED');
  assert.equal(body.version, 1);
  assert.equal((await chainState()).verify.entries, 1);
});

test('a real change is version 2, and history is never rewritten', async () => {
  const parentBefore = (await chainState()).identity.sha256;
  const r = await post({ reason: 'adds a facet', payload: { source: 'operator', profile: { name: 'Cipher', voice: 'quieter' } } });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.entry.version, 2);
  assert.equal(body.entry.parent_sha256, parentBefore, 'the new version names version 1 as its parent');
  assert.notEqual(body.entry.sha256, parentBefore);

  const state = await chainState();
  assert.equal(state.identity.version, 2);
  assert.equal(state.verify.ok, true);
  assert.equal(state.verify.entries, 2);
});

test('a payload that is not an object, or is too large, is refused', async () => {
  const notObject = await post({ reason: 'bad', payload: 'a string' });
  assert.equal(notObject.status, 400);
  const tooLarge = await post({ reason: 'big', payload: { notes: 'x'.repeat(5000) } });
  assert.equal(tooLarge.status, 400);
  assert.match((await tooLarge.json()).error, /IDENTITY_PAYLOAD_TOO_LARGE/);
});
