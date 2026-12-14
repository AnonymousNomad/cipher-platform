// memory-retract-route.test.mjs -- POST /api/memory/retract over real HTTP.
//
// memory-retraction.test.mjs covers the library. This file locks the route:
// the status codes, the auth gate, and the two promises the operator decided
// on - a withdrawn memory leaves retrieval, and its bytes stay in the ledger.
import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-retract-route-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const { HttpAccess } = await import('../src/http-access.mjs?retract-route-test');
const { createServer } = await import('../src/server.mjs?retract-route-test');

const TOKEN = 'ab'.repeat(32);
const AUTH = { authorization: `Bearer ${TOKEN}` };
const LEDGER = path.join(home, 'memory', 'working.jsonl');
const servers = [];

function call(base, method, route, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(route, base);
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = http.request({
      host: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        ...(payload ? { 'content-type': 'application/json', 'content-length': String(payload.length) } : {}),
        ...headers,
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not json */ }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function listen() {
  const server = createServer({ access: new HttpAccess({ operatorToken: TOKEN }) });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  return { base: `http://127.0.0.1:${server.address().port}` };
}

function ledgerRecords() {
  if (!fs.existsSync(LEDGER)) return [];
  return fs.readFileSync(LEDGER, 'utf8').split('\n').filter((l) => l.trim().length > 0).map((l) => JSON.parse(l));
}

after(async () => {
  for (const s of servers) if (s.listening) await new Promise((resolve) => s.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('a withdrawn memory leaves retrieval and keeps its bytes', async () => {
  const { base } = await listen();
  const added = await call(base, 'POST', '/api/memory', { form: 'working', text: 'http retract probe record', kind: 'observation' }, AUTH);
  assert.equal(added.status, 200);
  const id = added.json.memory_id;
  assert.match(id, /^[0-9a-f-]{36}$/);

  const pre = await call(base, 'GET', '/api/memory?q=probe', undefined, AUTH);
  assert.equal(pre.status, 200);
  assert.equal(pre.json.records.some((r) => r.memory_id === id), true);

  const out = await call(base, 'POST', '/api/memory/retract', { memory_id: id, reason: 'route test' }, AUTH);
  assert.equal(out.status, 200);
  assert.equal(out.json.ok, true);
  assert.equal(out.json.form, 'working');
  assert.equal(out.json.memory_id, id);
  assert.ok(out.json.retracted_at);

  const post = await call(base, 'GET', '/api/memory?q=probe', undefined, AUTH);
  assert.equal(post.status, 200);
  assert.equal(post.json.records.some((r) => r.memory_id === id), false);

  const recs = ledgerRecords();
  assert.equal(recs.length, 2);
  assert.equal(recs.some((r) => r.memory_id === id && r.content === 'http retract probe record'), true);
  assert.equal(recs.some((r) => r._retraction === true), true);
});

test('an unknown id answers 404 and writes nothing', async () => {
  const { base } = await listen();
  const before = ledgerRecords().length;
  const out = await call(base, 'POST', '/api/memory/retract', { memory_id: 'does-not-exist' }, AUTH);
  assert.equal(out.status, 404);
  assert.equal(out.json.error, 'NOT_FOUND');
  assert.equal(ledgerRecords().length, before);
});

test('a missing id answers 400', async () => {
  const { base } = await listen();
  const out = await call(base, 'POST', '/api/memory/retract', {}, AUTH);
  assert.equal(out.status, 400);
  assert.equal(out.json.error, 'MEMORY_ID_REQUIRED');
});

test('the route is behind the auth gate', async () => {
  const { base } = await listen();
  const out = await call(base, 'POST', '/api/memory/retract', { memory_id: 'anything' });
  assert.equal(out.status, 401);
});

test('memory reads report the lines they skip', async () => {
  const { base } = await listen();
  const out = await call(base, 'GET', '/api/memory?form=working', undefined, AUTH);
  assert.equal(out.status, 200);
  assert.equal(Object.prototype.hasOwnProperty.call(out.json, 'skipped'), true);
  assert.equal(out.json.skipped.total, 0);
});
