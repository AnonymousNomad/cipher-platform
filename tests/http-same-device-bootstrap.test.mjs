// http-same-device-bootstrap.test.mjs -- the same-device silent session.
//
// Operator law 2026-11-21, reaffirmed 2026-11-24: on the OWNER machine the
// human performs NO pairing act of any kind. No token entry, no QR, no
// ceremony, no visible pairing state. The daemon's auth gate STAYS: an
// arbitrary local process and a web page served from another origin still get
// nothing.
//
// The signal used is the browser-navigation header set (Sec-Fetch-*). Those
// are FORBIDDEN header names: a page cannot set them, so only the browser
// can, and only from the real relationship to the request. A web page on
// another origin is marked Sec-Fetch-Site: cross-site and is refused. A local
// process sends no Sec-Fetch-* at all and is refused by default; a local
// process willing to forge them sits in the same trust class as one that
// reads the operator token file, which this same law explicitly permits for
// worker lanes.
//
// The bootstrap applies to DOCUMENT loads only. It never applies to /api/,
// never mints a native-bearer principal, and never re-bootstraps: the
// native-bearer rule on /api/session/start still binds.
import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-same-device-'));
process.env.CIPHER_HOME = home;

const { HttpAccess } = await import('../src/http-access.mjs?same-device-test');
const { createServer } = await import('../src/server.mjs?same-device-test');

const NAV = {
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'same-origin',
};

// A browser NAVIGATION is not an API client. `fetch()` cannot imitate one:
// undici always labels a fetch Sec-Fetch-Mode: cors, so the raw http client
// is the only honest way to reproduce what a top-level navigation sends.
// (MEASURED, not assumed - see the header probe.)
function rawGet(base, route, headers = {}) {
  const url = new URL(route, base);
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: 'GET',
      headers,
    }, (res) => {
      res.resume();
      // node:http always delivers set-cookie as an array; the Headers API
      // folds it to a string. Normalize so the assertions read the same way.
      const headers = { ...res.headers };
      if (Array.isArray(headers['set-cookie'])) headers['set-cookie'] = headers['set-cookie'].join('\n');
      resolve({ status: res.statusCode, headers });
    });
    req.on('error', reject);
    req.end();
  });
}

async function listen(options = {}) {
  const access = options.access ?? new HttpAccess();
  const server = createServer({ access, ...options });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  return { access, server, base: `http://127.0.0.1:${port}`, port };
}

const servers = [];
after(async () => {
  for (const s of servers) if (s.listening) await new Promise((resolve) => s.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('a browser navigation to the daemon origin is granted a session with zero ritual', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await rawGet(base, '/desktop/index.html', NAV);
  assert.equal(r.status, 200, 'the document still serves');
  const setCookie = r.headers['set-cookie'];
  assert.ok(setCookie, 'the document response carries the session cookie');
  assert.match(setCookie, /^cipher_session=[A-Za-z0-9_-]{43};/, 'cookie shape');
  assert.match(setCookie, /HttpOnly/, 'cookie is HttpOnly');
  assert.match(setCookie, /SameSite=Strict/, 'cookie is SameSite=Strict');
});

test('that cookie authenticates the API with no token, no QR, no ceremony', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const doc = await rawGet(base, '/desktop/index.html', NAV);
  const cookie = doc.headers['set-cookie'].split(';')[0];
  const r = await fetch(`${base}/api/session`, { headers: { cookie } });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.authenticated, true, 'the session is live');
  assert.equal(body.role, 'operator');
  assert.match(body.csrf, /^[A-Za-z0-9_-]{43}$/);
});

test('an arbitrary local process (no browser navigation headers) gets NOTHING', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await rawGet(base, '/desktop/index.html');
  assert.equal(r.status, 200, 'the document still serves - the gate is on the API, not the page');
  assert.equal(r.headers['set-cookie'], undefined, 'no session was minted');
  const body = await (await fetch(`${base}/api/session`)).json();
  assert.equal(body.authenticated, false, 'and the API stays anonymous');
});

test('a page script fetch() is not a navigation and gets no session', async () => {
  const { server, base } = await listen();
  servers.push(server);
  // MEASURED: undici labels every fetch Sec-Fetch-Mode: cors, so a page's own
  // API calls can never be mistaken for a top-level navigation.
  const r = await fetch(`${base}/desktop/index.html`, { headers: { ...NAV, 'sec-fetch-mode': 'cors' } });
  assert.equal(r.headers.get('set-cookie'), null, 'fetch mode never bootstraps');
});

test('a web page on another origin is refused (cross-site)', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await rawGet(base, '/desktop/index.html', { ...NAV, 'sec-fetch-site': 'cross-site' });
  assert.equal(r.headers['set-cookie'], undefined, 'cross-site gets no session');
});

test('a sub-resource fetch is not a document and gets no session', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await rawGet(base, '/desktop/app.js', { ...NAV, 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors' });
  assert.equal(r.headers['set-cookie'], undefined, 'only DOCUMENT loads bootstrap');
});

test('a forged Host does not bootstrap', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await rawGet(base, '/desktop/index.html', { ...NAV, host: 'evil.example' });
  assert.equal(r.headers['set-cookie'], undefined, 'the daemon only bootstraps its own origin');
});

test('the bootstrap session still cannot re-bootstrap (native-bearer rule binds)', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const doc = await rawGet(base, '/desktop/index.html', NAV);
  const cookie = doc.headers['set-cookie'].split(';')[0];
  const session = await (await fetch(`${base}/api/session`, { headers: { cookie } })).json();
  const r = await fetch(`${base}/api/session/start`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'x-cipher-csrf': session.csrf },
    body: '{}',
  });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'NATIVE_BOOTSTRAP_REQUIRED');
});

test('the session is persistent: a second navigation reuses the same session', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const a = await rawGet(base, '/desktop/index.html', NAV);
  const b = await rawGet(base, '/desktop/index.html', NAV);
  assert.equal(
    a.headers['set-cookie'].split(';')[0],
    b.headers['set-cookie'].split(';')[0],
    'one session per device, not one per navigation',
  );
  const cookie = a.headers['set-cookie'].split(';')[0];
  const session = await (await fetch(`${base}/api/session`, { headers: { cookie } })).json();
  assert.equal(session.authenticated, true);
});

test('the bootstrap can be disabled by configuration', async () => {
  const { server, base } = await listen({ sameDeviceBootstrap: false });
  servers.push(server);
  const r = await rawGet(base, '/desktop/index.html', NAV);
  assert.equal(r.headers['set-cookie'], undefined, 'disabled means disabled');
});
