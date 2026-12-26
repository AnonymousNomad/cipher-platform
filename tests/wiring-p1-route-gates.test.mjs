// P1 WIRING CLOSURE — HTTP-level gates and contracts for routes the P1 scan flagged as
// having no operator caller, no script caller and no test reference. Guests are denied
// every route except chat by the transport; anonymous is 401; the operator reads answer.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-wiring-p1-routes-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_PORT = '1';
fs.mkdirSync(process.env.CIPHER_MISSION_ROOT, { recursive: true });

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs?wiring-p1-routes');

const access = new HttpAccess();
const server = createServer({ access, port: 0, scheduler: false });
let base = null;
let operator = null;
let guest = null;

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test.before(async () => {
  base = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
  operator = access.issueOperatorSession();
  guest = access.issueGuestSession('wiring-p1-guest');
});

function operatorHeaders(extra = {}) {
  return {
    cookie: operator.cookie.split(';')[0],
    'x-cipher-csrf': operator.csrf,
    'content-type': 'application/json',
    origin: base,
    ...extra,
  };
}
function guestHeaders() {
  return {
    cookie: guest.cookie.split(';')[0],
    'x-cipher-csrf': guest.csrf,
    'content-type': 'application/json',
    origin: base,
  };
}

const READS = ['/api/image/status', '/api/plugins', '/api/games/catalog', '/api/scratchpad'];

test('P1 orphan GET routes: anonymous 401, guest 403, operator 200', async () => {
  for (const route of READS) {
    const anon = await fetch(base + route, { headers: { origin: base } });
    assert.equal(anon.status, 401, route + ' anonymous must be 401');
    const g = await fetch(base + route, { headers: guestHeaders() });
    assert.equal(g.status, 403, route + ' guest must be 403');
    await g.text();
    const op = await fetch(base + route, { headers: operatorHeaders() });
    assert.equal(op.status, 200, route + ' operator must be 200: ' + await op.clone().text());
    const body = await op.json();
    assert.equal(typeof body, 'object', route + ' operator body must be JSON object');
    assert.ok(body !== null, route + ' operator body must not be null');
  }
});

test('image/status answers the runtime state honestly (not configured in a fresh home)', async () => {
  const res = await fetch(base + '/api/image/status', { headers: operatorHeaders() });
  const body = await res.json();
  // The handler awaits the async status(): a Promise serialised as {} was the bug this pins.
  assert.equal(body.ok, true);
  assert.equal(body.configured, false);
  assert.equal(body.ready, false);
  assert.equal(body.reason, 'IMAGE_RUNTIME_NOT_CONFIGURED');
  assert.ok(body.config_path, 'the status names where the runtime record is expected');
});

test('plugins GET carries the plugin list, presets and policy', async () => {
  const body = await (await fetch(base + '/api/plugins', { headers: operatorHeaders() })).json();
  assert.ok(Array.isArray(body.plugins));
  assert.ok(Array.isArray(body.presets));
  assert.equal(typeof body.policy, 'string');
  assert.ok(body.policy.length > 20, 'the policy text is carried');
});

test('plugins/trust POST: anonymous 401, guest 403, operator without CSRF 403, empty body refused', async () => {
  const route = base + '/api/plugins/trust';
  const anon = await fetch(route, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: '{}' });
  assert.equal(anon.status, 401);
  const g = await fetch(route, { method: 'POST', headers: guestHeaders(), body: '{}' });
  assert.equal(g.status, 403);
  const noCsrf = await fetch(route, { method: 'POST', headers: operatorHeaders({ 'x-cipher-csrf': '' }), body: '{}' });
  assert.equal(noCsrf.status, 403);
  const empty = await fetch(route, { method: 'POST', headers: operatorHeaders(), body: '{}' });
  assert.ok(empty.status === 400 || (await empty.json()).ok === false, 'an empty trust request must be refused, not accepted');
});

test('orphan POST mutation routes refuse anonymous and guest (transport denies guests outside chat)', async () => {
  for (const route of ['/api/camera/disable', '/api/assessment/action', '/api/commission/refresh', '/api/browser/fetch', '/api/vision/inspect', '/api/workshop/resolve']) {
    const anon = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: '{}' });
    assert.equal(anon.status, 401, route + ' anonymous must be 401');
    const g = await fetch(base + route, { method: 'POST', headers: guestHeaders(), body: '{}' });
    assert.equal(g.status, 403, route + ' guest must be 403');
    await g.text();
  }
});
