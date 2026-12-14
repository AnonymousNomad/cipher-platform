// http-silent-origins.test.mjs — the silent same-device origin gate.
// Law: configured origins get sessions with NO pairing ritual; every other
// origin keeps the exact pre-patch behavior (401 / ORIGIN_DENIED); the
// native-bearer bootstrap rule still binds origin-trust principals.
import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-silent-origins-'));
process.env.CIPHER_HOME = home;

const EXT_ORIGIN = 'chrome-extension://testextorigin0000000000000000000000';
const { HttpAccess } = await import('../src/http-access.mjs?silent-origins-test');
const { createServer } = await import('../src/server.mjs?silent-origins-test');

const access = new HttpAccess();
const server = createServer({ access, port: 0, silentOrigins: [EXT_ORIGIN] });
const base = await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
});

const get = (route, headers = {}) => fetch(`${base}${route}`, { headers });
const post = (route, body, headers = {}) => fetch(`${base}${route}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('listed silent origin gets a session with zero ritual', async () => {
  const r = await get('/api/session', { origin: EXT_ORIGIN });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.authenticated, true);
  assert.match(body.csrf, /^[A-Za-z0-9_-]{43}$/, 'csrf issued for the origin session');
  assert.equal(body.role, 'operator');
});

test('origin-trust principal is recognized on mutations (403 vs 401 proves it)', async () => {
  const session = await (await get('/api/session', { origin: EXT_ORIGIN })).json();
  const r = await post('/api/session/start', {}, { origin: EXT_ORIGIN, 'x-cipher-csrf': session.csrf });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'NATIVE_BOOTSTRAP_REQUIRED', 'authenticated but bootstrap still native-bearer-only');
});

test('unlisted origin keeps pre-patch behavior (403 ORIGIN_DENIED)', async () => {
  const denied = await get('/api/session', { origin: 'https://evil.example' });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error, 'ORIGIN_DENIED');
  const anonymous = await get('/api/session');
  assert.equal((await anonymous.json()).authenticated, false);
});

test('persistent per-origin session: second request reuses the same csrf', async () => {
  const a = await (await get('/api/session', { origin: EXT_ORIGIN })).json();
  const b = await (await get('/api/session', { origin: EXT_ORIGIN })).json();
  assert.equal(a.csrf, b.csrf, 'same origin → same persistent session');
});

test('default config (no silentOrigins) keeps behavior byte-identical', async () => {
  const bare = createServer({ access: new HttpAccess(), port: 0 });
  await new Promise((resolve, reject) => { bare.once('error', reject); bare.listen(0, '127.0.0.1', resolve); });
  const bareBase = `http://127.0.0.1:${bare.address().port}`;
  const r = await fetch(`${bareBase}/api/session`, { headers: { origin: EXT_ORIGIN } });
  assert.equal(r.status, 403, 'unconfigured: extension origin still denied');
  const anon = await (await fetch(`${bareBase}/api/session`)).json();
  assert.equal(anon.authenticated, false);
  await new Promise((resolve) => bare.close(resolve));
});
