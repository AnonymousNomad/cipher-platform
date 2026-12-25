// WS-1 ITEM 1 + 2: THE AUTHOR OF AN APPROVAL IS THE AUTHENTICATED PRINCIPAL.
//
// The body of POST /api/pending/decide, /api/models/swap and
// /api/memory/retract may try to name an actor ("by": "root", "actor": "root").
// The server must record the authenticated principal's subject instead, refuse
// a caller that is not an operator, and never write a body value into the
// record. The clients no longer send these fields at all.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws1-provenance-'));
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

const { HttpAccess, bindPrincipal } = await import('../src/http-access.mjs');
const { createServer, createCovertOperatorApi } = await import('../src/server.mjs');
const { openPending } = await import('../src/pending.mjs');

const TOKEN = 'ab'.repeat(32);
const ORIGIN = 'http://ws1-origin.test';
const ORIGIN_SUBJECT = ('origin:' + ORIGIN).slice(0, 119);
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

async function listen(extra = {}) {
  const server = createServer({ access: new HttpAccess({ operatorToken: TOKEN }), ...extra });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  return 'http://127.0.0.1:' + server.address().port;
}

async function post(base, route, body, headers = {}) {
  const r = await fetch(base + route, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

function pendingLedger() {
  const file = path.join(home, 'state', 'pending.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
}

function latestPending(id) {
  const lines = pendingLedger().filter((r) => r.id === id);
  return lines.length ? lines[lines.length - 1] : null;
}

function fakeRequest(route, body = '{}') {
  const listeners = new Map();
  const payload = Buffer.from(body);
  const req = {
    method: 'POST',
    url: route,
    headers: { 'content-type': 'application/json', 'content-length': String(payload.length) },
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); return req; },
    pause() {},
  };
  setImmediate(() => {
    for (const fn of listeners.get('data') || []) fn(payload);
    for (const fn of listeners.get('end') || []) fn();
  });
  return req;
}

function fakeResponse() {
  const out = { status: null, body: null };
  return {
    out,
    res: {
      writeHead(status) { out.status = status; },
      end(text) { out.body = text ? JSON.parse(text) : null; },
      setHeader() {}, once() {}, on() {},
    },
  };
}

test('a decide that posts by: root records the authenticated principal, not root', async () => {
  const base = await listen();
  const rec = openPending({ kind: 'question', question: 'ws1 provenance fixture' });
  const r = await post(base, '/api/pending/decide', { id: rec.id, decision: 'denied', by: 'root', reason: 'ws1' },
    { authorization: 'Bearer ' + TOKEN });
  assert.equal(r.status, 200, 'the operator decision must succeed: ' + JSON.stringify(r.json));
  const stored = latestPending(rec.id);
  assert.equal(stored.decided_by, 'operator', 'the native-bearer principal subject is recorded');
  assert.notEqual(stored.decided_by, 'root', 'the body field must never become the author');
  assert.equal(r.json?.pending?.decided_by, 'operator');
});

test('an origin-trust principal is recorded by its own subject, not the body by', async () => {
  const base = await listen({ silentOrigins: [ORIGIN] });
  const rec = openPending({ kind: 'question', question: 'ws1 origin principal fixture' });
  const r = await post(base, '/api/pending/decide', { id: rec.id, decision: 'denied', by: 'root' }, { origin: ORIGIN });
  assert.equal(r.status, 200, 'the origin-trust operator decision must succeed: ' + JSON.stringify(r.json));
  const stored = latestPending(rec.id);
  assert.equal(stored.decided_by, ORIGIN_SUBJECT, 'the record names the authenticated principal subject');
  assert.notEqual(stored.decided_by, 'root');
});

test('a caller with no operator principal is refused by the decide route itself', async () => {
  const api = createCovertOperatorApi();
  const { res } = fakeResponse();
  const req = fakeRequest('/api/pending/decide', '{}');
  await assert.rejects(
    () => api(req, res, new URL('http://127.0.0.1/api/pending/decide')),
    (error) => error?.status === 403 && error?.code === 'OPERATOR_REQUIRED',
  );
});

test('memory retraction records the principal, never the body actor', async () => {
  const base = await listen({ silentOrigins: [ORIGIN] });
  const added = await post(base, '/api/memory', { form: 'working', text: 'ws1 provenance probe record', kind: 'observation' }, { origin: ORIGIN });
  assert.equal(added.status, 200, 'the memory add must succeed: ' + JSON.stringify(added.json));
  const id = added.json.memory_id;
  const out = await post(base, '/api/memory/retract', { memory_id: id, reason: 'ws1 probe', actor: 'root' }, { origin: ORIGIN });
  assert.equal(out.status, 200, 'the retraction must succeed: ' + JSON.stringify(out.json));
  const ledger = path.join(home, 'memory', 'working.jsonl');
  const lines = fs.readFileSync(ledger, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
  const tombstone = lines.reverse().find((line) => line._retraction === true && line.memory_id === id);
  assert.ok(tombstone, 'the retraction tombstone is in the append-only ledger');
  assert.equal(tombstone.retracted_by, ORIGIN_SUBJECT, 'the retraction names the authenticated principal');
  assert.notEqual(tombstone.retracted_by, 'root', 'the body actor must never become the retraction author');
});

test('the swap route derives its actor from the principal and never reads body.actor', () => {
  const source = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  const start = source.indexOf("p === '/api/models/swap'");
  assert.ok(start > -1, 'the swap branch must exist');
  const end = source.indexOf("p === '/api/cyber-sop'", start);
  assert.ok(end > start, 'the swap branch must end before the next route');
  const branch = source.slice(start, end);
  assert.equal(/body\?\.actor|body\.actor/.test(branch), false, 'the swap route must not read actor from the body');
  assert.match(branch, /actor:\s*principalSubject\(req\)/, 'the swap route must write the principal subject as actor');
});

test('a caller with no operator principal is refused by the swap and retract routes', async () => {
  const api = createCovertOperatorApi();
  for (const route of ['/api/models/swap', '/api/memory/retract']) {
    const { res } = fakeResponse();
    const req = fakeRequest(route, '{}');
    await assert.rejects(
      () => api(req, res, new URL('http://127.0.0.1' + route)),
      (error) => error?.status === 403 && error?.code === 'OPERATOR_REQUIRED',
      route,
    );
  }
});
test('a caller with no operator principal is refused by the authority grant and revoke routes', async () => {
  const api = createCovertOperatorApi();
  for (const route of ['/api/authority/grant', '/api/authority/revoke']) {
    const { res } = fakeResponse();
    const req = fakeRequest(route, '{"name":"terminal_execute"}');
    await assert.rejects(
      () => api(req, res, new URL('http://127.0.0.1' + route)),
      (error) => error?.status === 403 && error?.code === 'OPERATOR_REQUIRED',
      route,
    );
  }
});
