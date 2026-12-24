// WS-1 ITEM 4: A MALFORMED PAIRING REQUEST CANNOT BURN THE SINGLE-USE GRANT.
//
// The grant is spent by exactly one valid POST /api/session/start with an
// empty JSON object. Transport validation (content type, JSON, empty body)
// must run BEFORE redemption, so a wrong content type, malformed JSON or a
// non-empty body leaves the code redeemable.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws1-pairing-'));
const previous = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  CIPHER_MISSION_ROOT: process.env.CIPHER_MISSION_ROOT,
  CIPHER_PRODUCTION: process.env.CIPHER_PRODUCTION,
  CIPHER_ACTOR_WORKER: process.env.CIPHER_ACTOR_WORKER,
  CIPHER_DOC_ROOTS: process.env.CIPHER_DOC_ROOTS,
  CIPHER_SILENT_ORIGINS: process.env.CIPHER_SILENT_ORIGINS,
};
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_DOC_ROOTS;
delete process.env.CIPHER_SILENT_ORIGINS;

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const { PairingGrants, PAIRING_REFUSALS } = await import('../src/pairing.mjs');

const TOKEN = 'cd'.repeat(32);
const INVALID = PAIRING_REFUSALS.INVALID;
const servers = [];

after(async () => {
  for (const s of servers) {
    if (!s.listening) continue;
    s.closeAllConnections?.();
    await new Promise((resolve) => s.close(resolve));
  }
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(home, { recursive: true, force: true });
});

async function boot() {
  const grants = new PairingGrants();
  const server = createServer({ access: new HttpAccess({ operatorToken: TOKEN }), pairingGrants: grants });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  return { grants, base: 'http://127.0.0.1:' + server.address().port };
}

const start = (base, grant, { headers = {}, body = '{}' } = {}) => fetch(base + '/api/session/start', {
  method: 'POST',
  headers: { authorization: 'Bearer ' + grant, 'content-type': 'application/json', ...headers },
  body,
});

test('a wrong content type does not burn the pairing grant', async () => {
  const { base, grants } = await boot();
  const { grant } = grants.issue();
  const bad = await start(base, grant, { headers: { 'content-type': 'text/plain' } });
  assert.equal(bad.status, 415, 'the malformed request is refused on its content type');
  assert.equal((await bad.json()).error, 'JSON_REQUIRED');
  assert.equal(grants.outstanding(), 1, 'the grant is still redeemable after a wrong content type');
  const good = await start(base, grant);
  assert.equal(good.status, 200, 'the valid request redeems the preserved grant');
  assert.equal((await good.json()).authenticated, true);
});

test('a non-empty body does not burn the pairing grant', async () => {
  const { base, grants } = await boot();
  const { grant } = grants.issue();
  const bad = await start(base, grant, { body: JSON.stringify({ extra: true }) });
  assert.equal(bad.status, 400, 'a session start accepts only an empty JSON object');
  assert.equal((await bad.json()).error, 'INVALID_SESSION_REQUEST');
  assert.equal(grants.outstanding(), 1, 'the grant survives a non-empty body');
  const good = await start(base, grant);
  assert.equal(good.status, 200, 'the valid request redeems the preserved grant');
});

test('malformed JSON does not burn the pairing grant', async () => {
  const { base, grants } = await boot();
  const { grant } = grants.issue();
  const bad = await start(base, grant, { body: '{' });
  assert.equal(bad.status, 400, 'malformed JSON is a typed 400');
  assert.equal((await bad.json()).error, 'INVALID_JSON');
  assert.equal(grants.outstanding(), 1, 'the grant survives malformed JSON');
  const good = await start(base, grant);
  assert.equal(good.status, 200, 'the valid request redeems the preserved grant');
});

test('only a genuinely invalid grant is refused with the grant code', async () => {
  const { base, grants } = await boot();
  const refused = await start(base, 'e'.repeat(64));
  assert.equal(refused.status, 401);
  assert.equal((await refused.json()).error, INVALID);
  assert.equal(grants.outstanding(), 0);
});
