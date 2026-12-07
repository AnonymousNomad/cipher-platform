// THE PAIRING GRANT CONTRACT.
//
// MEASURED DEFECT (2026-12-05): GET /api/pairing/offer read the operator's
// standing credential out of state/http-auth/operator.token and drew it into a
// QR code. A QR is a photographable artefact: anything in the room, any
// screenshot, any camera roll could capture a credential that never expires
// and is never rotated. The route was operator-gated, so the exposure was
// bounded - the defect is the credential in the picture, not a CSRF hole.
//
// THE LAW
//   A pairing code carries a single-use, short-lived GRANT - never a standing
//   credential. The grant is redeemed exactly once, on exactly one route, and
//   opens an operator session through the same trusted issuance the native
//   bearer already uses.
//
// WIRE COMPATIBILITY (a decision, not an accident)
//   The tablet app cannot be changed or tested from here. Its deep link keeps
//   cipher-pair://v1?a=<base64url address>&t=<value>, and it keeps POSTing
//   that value as a Bearer to /api/session/start. Only the VALUE changes: the
//   same 64-lowercase-hex shape, now a grant.
//
// NO ORACLE
//   Unknown, expired, spent and malformed collapse into ONE code. A caller that
//   could tell them apart would hold an oracle over the grant table.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const OPERATOR_TOKEN = 'd'.repeat(64);
const INVALID = 'PAIRING_GRANT_INVALID';

// The pairing feature region of the route table - the same span the port
// contract already pins, so the two contracts cannot drift apart silently.
function pairingRegion(source) {
  const start = source.indexOf('// SCANNING PAIRING');
  assert.ok(start > -1, 'pairing comment not found');
  const end = source.indexOf("if (p === '/api/chat' && req.method === 'POST')", start);
  assert.ok(end > start, 'pairing region end not found');
  return source.slice(start, end);
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-pairing-grant-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_VISION_EXE = path.join(home, 'no-such-vision-cli.exe');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_DOC_ROOTS;

// The grant module does not exist yet. It is loaded defensively so a missing
// module is an ASSERTION FAILURE naming what is missing, not a file that
// cannot load and reports nothing.
//
// MEASURED 2026-12-05, the defect this file had first: these imports MUST NOT
// carry a query string. '?x' makes Node load a SECOND copy of the module, so
// the HttpAccess constructed here threw HttpError from copy A while
// http-server.mjs tested instanceof against copy B - and a correct 403
// CSRF_REQUIRED surfaced as a 500. Three laws failed for a reason that had
// nothing to do with the product.
let pairing = null;
let pairingLoadError = null;
try { pairing = await import('../src/pairing.mjs'); }
catch (error) { pairingLoadError = error; }

function requirePairing() {
  assert.ok(pairing, 'src/pairing.mjs must exist and load: ' + String(pairingLoadError));
  return pairing;
}

const codeOf = (run) => {
  try { run(); } catch (error) { return error && error.code; }
  return 'NO_THROW';
};

/* ------------------------------------------------------------- the module */

test('a pairing grant has the shape the native bearer already accepts', () => {
  const { PairingGrants } = requirePairing();
  const { grant } = new PairingGrants().issue();
  assert.match(grant, /^[a-f0-9]{64}$/);
});

test('two grants are never the same value', () => {
  const { PairingGrants } = requirePairing();
  const grants = new PairingGrants();
  assert.notEqual(grants.issue().grant, grants.issue().grant);
});

test('a grant is spent by its first redemption', () => {
  const { PairingGrants } = requirePairing();
  const grants = new PairingGrants();
  const { grant } = grants.issue();
  assert.equal(grants.redeem(grant), true);
  assert.equal(codeOf(() => grants.redeem(grant)), INVALID);
});

test('an expired grant and a spent grant are refused with the same code', () => {
  const { PairingGrants } = requirePairing();
  let clock = 1000000;
  const expiring = new PairingGrants({ now: () => clock, ttlMs: 1000 });
  const stale = expiring.issue().grant;
  clock += 1001;
  const spent = new PairingGrants();
  const once = spent.issue().grant;
  spent.redeem(once);
  assert.equal(codeOf(() => expiring.redeem(stale)), INVALID);
  assert.equal(codeOf(() => expiring.redeem(stale)), codeOf(() => spent.redeem(once)),
    'an expired grant must not be distinguishable from a spent one');
});

test('an unknown grant and a malformed grant are refused with that same code', () => {
  const { PairingGrants } = requirePairing();
  const grants = new PairingGrants();
  grants.issue();
  assert.equal(codeOf(() => grants.redeem('c'.repeat(64))), INVALID);
  assert.equal(codeOf(() => grants.redeem('not-a-grant')), INVALID);
  assert.equal(codeOf(() => grants.redeem(undefined)), INVALID);
});

test('the daemon keeps no plaintext copy of a grant', () => {
  const { PairingGrants } = requirePairing();
  const grants = new PairingGrants();
  const { grant } = grants.issue();
  const dump = [
    JSON.stringify(grants),
    String(grants),
    Object.getOwnPropertyNames(grants).map((k) => String(grants[k])).join('|'),
  ].join('|');
  assert.equal(dump.includes(grant), false, 'the plaintext grant is reachable from the instance');
});

test('issuing past the capacity is refused instead of growing without bound', () => {
  const { PairingGrants } = requirePairing();
  const grants = new PairingGrants({ capacity: 2 });
  grants.issue();
  grants.issue();
  assert.equal(codeOf(() => grants.issue()), 'PAIRING_GRANT_CAPACITY');
});

test('the grant module has no access to the operator credential', () => {
  const source = fs.existsSync(path.join(REPO, 'src/pairing.mjs')) ? read('src/pairing.mjs') : '';
  assert.ok(source, 'src/pairing.mjs must exist');
  for (const forbidden of ['operator.token', 'httpTokenPath', 'ensureHttpToken', 'http-credential']) {
    assert.equal(source.includes(forbidden), false, 'the grant module reaches for ' + forbidden);
  }
});

/* ---------------------------------------------------------- the QR payload */

test('the QR payload carries the grant and never a standing credential', () => {
  const { pairingPayload } = requirePairing();
  const grant = 'b'.repeat(64);
  const payload = pairingPayload({ address: 'http://127.0.0.1:8741', grant });
  const url = new URL(payload);
  assert.equal(url.protocol, 'cipher-pair:');
  assert.equal(Buffer.from(url.searchParams.get('a'), 'base64url').toString('utf8'), 'http://127.0.0.1:8741');
  assert.equal(url.searchParams.get('t'), grant, 'the tablet reads t; the value is now a grant');
  assert.equal(payload.includes(OPERATOR_TOKEN), false);
});

test('the pairing offer no longer reads the operator token file', () => {
  const region = pairingRegion(read('src/server.mjs'));
  assert.equal(/operator\.token/.test(region), false, 'the route still names the credential file');
  assert.equal(/readFileSync/.test(region), false, 'the route still reads a file from disk');
});

/* -------------------------------------------------------------- over HTTP */

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');

const servers = [];
after(async () => {
  for (const s of servers) {
    if (!s.listening) continue;
    s.closeAllConnections?.();
    await new Promise((resolve) => s.close(resolve));
  }
  fs.rmSync(home, { recursive: true, force: true });
});

async function boot() {
  const { PairingGrants } = requirePairing();
  const access = new HttpAccess({ operatorToken: OPERATOR_TOKEN });
  const grants = new PairingGrants();
  const server = createServer({ access, pairingGrants: grants });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  const operator = access.issueOperatorSession();
  return {
    access, grants, base: 'http://127.0.0.1:' + server.address().port,
    operatorHeaders: {
      cookie: operator.cookie.split(';')[0],
      'x-cipher-csrf': operator.csrf,
      'content-type': 'application/json',
    },
  };
}

const start = (base, grant) => fetch(base + '/api/session/start', {
  method: 'POST',
  headers: { authorization: 'Bearer ' + grant, 'content-type': 'application/json' },
  body: '{}',
});

test('a live grant opens exactly one operator session', async () => {
  const { base, grants } = await boot();
  const r = await start(base, grants.issue().grant);
  assert.equal(r.status, 200, 'the grant must open a session');
  const body = await r.json();
  assert.equal(body.authenticated, true);
  assert.equal(body.role, 'operator');
  assert.ok(r.headers.get('set-cookie'), 'the session cookie rides back');
});

test('the spent grant is refused with the grant code, not as an anonymous caller', async () => {
  const { base, grants } = await boot();
  const { grant } = grants.issue();
  assert.equal((await start(base, grant)).status, 200);
  const second = await start(base, grant);
  assert.equal(second.status, 401);
  assert.equal((await second.json()).error, INVALID);
});

test('an expired grant over HTTP answers the same code as a spent one', async () => {
  const { PairingGrants } = requirePairing();
  const access = new HttpAccess({ operatorToken: OPERATOR_TOKEN });
  let clock = 5000000;
  const grants = new PairingGrants({ now: () => clock, ttlMs: 1000 });
  const server = createServer({ access, pairingGrants: grants });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  const base = 'http://127.0.0.1:' + server.address().port;
  const { grant } = grants.issue();
  clock += 1001;
  const r = await start(base, grant);
  assert.equal(r.status, 401);
  assert.equal((await r.json()).error, INVALID);
});

test('a grant authenticates nothing but the session route, and probing does not burn it', async () => {
  const { base, grants } = await boot();
  const { grant } = grants.issue();
  const probe = await fetch(base + '/api/session', { headers: { authorization: 'Bearer ' + grant } });
  assert.equal(probe.status, 200);
  assert.equal((await probe.json()).authenticated, false, 'a grant is not a session');
  const denied = await fetch(base + '/api/chat/history', { headers: { authorization: 'Bearer ' + grant } });
  assert.equal(denied.status, 401, 'a grant must not open any other route');
  assert.equal((await start(base, grant)).status, 200, 'probing must not spend the grant');
});

test('a cookie session still cannot re-bootstrap (the native-bearer rule binds)', async () => {
  const { base, operatorHeaders } = await boot();
  const r = await fetch(base + '/api/session/start', { method: 'POST', headers: operatorHeaders, body: '{}' });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'NATIVE_BOOTSTRAP_REQUIRED');
});

test('the offer is refused to a GET: minting a credential is never a safe method', async () => {
  const { base, operatorHeaders } = await boot();
  const r = await fetch(base + '/api/pairing/offer', { headers: { cookie: operatorHeaders.cookie } });
  assert.equal(r.status, 405);
  assert.equal((await r.json()).error, 'PAIRING_OFFER_REQUIRES_POST');
});

test('the offer POST is CSRF-protected', async () => {
  const { base, operatorHeaders } = await boot();
  const r = await fetch(base + '/api/pairing/offer', {
    method: 'POST',
    headers: { cookie: operatorHeaders.cookie, 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'CSRF_REQUIRED');
});

test('the offer POST needs an operator session', async () => {
  const { base } = await boot();
  const r = await fetch(base + '/api/pairing/offer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(r.status, 401);
});

test('the offer answer never carries the operator credential', async () => {
  const { base, operatorHeaders } = await boot();
  const r = await fetch(base + '/api/pairing/offer', { method: 'POST', headers: operatorHeaders, body: '{}' });
  const text = await r.text();
  assert.equal(text.includes(OPERATOR_TOKEN), false, 'the standing credential appeared in an HTTP body');
});
