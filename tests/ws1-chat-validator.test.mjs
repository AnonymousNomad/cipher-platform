// WS-1 ITEM 5: ONE CHAT VALIDATOR, USED BY BOTH CALL SITES.
//
// /api/chat is validated by the transport gate (http-server.mjs) and again by
// the operator route (server.mjs). Both call one exported validateChatRequest,
// so a new body key is added once. A real HTTP server proves the three bad
// bodies (unknown key, missing message, oversize message) each take one 400
// path; a direct call into the operator route proves the route uses the same
// validator and keeps the INVALID_MODE shape clients already read.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws1-chat-'));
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

const httpServer = await import('../src/http-server.mjs');
const { createAuthenticatedServer, validateChatRequest } = httpServer;
const { HttpAccess, bindPrincipal } = await import('../src/http-access.mjs');
const { createCovertOperatorApi } = await import('../src/server.mjs');

const TOKEN = 'ce'.repeat(32);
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

function requireValidator() {
  assert.equal(typeof validateChatRequest, 'function', 'http-server.mjs must export validateChatRequest');
  return validateChatRequest;
}

function fakeRequest(route, body) {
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

test('one exported validator exists and both call sites call it', () => {
  requireValidator();
  const serverSource = fs.readFileSync(new URL('../src/http-server.mjs', import.meta.url), 'utf8');
  const routeSource = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  assert.match(serverSource, /export function validateChatRequest\(/, 'the validator is defined and exported in http-server.mjs');
  assert.match(serverSource, /validateChatRequest\(body\)/, 'the transport gate calls the shared validator');
  assert.match(routeSource, /validateChatRequest\(body\)/, 'the operator route calls the same shared validator');
  assert.equal(/INVALID_DELIVERY_MODE/.test(routeSource), false, 'the route no longer keeps its own delivery rule');
  assert.equal(/INVALID_MESSAGE/.test(routeSource), false, 'the route no longer keeps its own message rule');
});

test('the validator owns the whole chat body contract in one place', () => {
  const validate = requireValidator();
  assert.equal(validate({ message: 'hello', extra: true }).code, 'INVALID_MESSAGE');
  assert.equal(validate({}).code, 'INVALID_MESSAGE');
  assert.equal(validate({ message: '   ' }).code, 'INVALID_MESSAGE');
  assert.equal(validate({ message: 'x'.repeat(32001) }).code, 'INVALID_MESSAGE');
  assert.equal(validate({ message: 'hello', delivery: 'later' }).code, 'INVALID_DELIVERY_MODE');
  const badMode = validate({ message: 'hello', mode: 'yolo' });
  assert.equal(badMode.code, 'INVALID_MODE');
  assert.deepEqual(badMode.extra.allowed, ['talk', 'plan', 'build']);
  const good = validate({ message: 'hello', mode: 'Plan', delivery: 'steer' });
  assert.equal(good.ok, true);
  assert.equal(good.mode, 'plan');
  assert.equal(good.delivery, 'steer');
  const plain = validate({ message: 'hello' });
  assert.equal(plain.ok, true);
  assert.equal(plain.mode, null);
  assert.equal(plain.delivery, null);
});

test('over HTTP, an unknown body key, a missing message and an oversize message each take one 400 path', async () => {
  let calls = 0;
  const operatorApi = (req, res) => {
    calls += 1;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
  };
  const server = createAuthenticatedServer({
    host: '127.0.0.1', port: 0, access: new HttpAccess({ operatorToken: TOKEN }),
    operatorApi, sameDeviceBootstrap: false,
    serveStatic: (res) => { res.writeHead(404); res.end(); },
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  const base = 'http://127.0.0.1:' + server.address().port;
  const cases = [
    { label: 'unknown body key', body: { message: 'hello', extra: true }, error: 'INVALID_MESSAGE' },
    { label: 'missing message', body: {}, error: 'INVALID_MESSAGE' },
    { label: 'oversize message', body: { message: 'x'.repeat(32001) }, error: 'INVALID_MESSAGE' },
    { label: 'invalid delivery', body: { message: 'hello', delivery: 'later' }, error: 'INVALID_DELIVERY_MODE' },
    { label: 'invalid mode', body: { message: 'hello', mode: 'yolo' }, error: 'INVALID_MODE' },
  ];
  for (const entry of cases) {
    const response = await fetch(base + '/api/chat', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify(entry.body),
    });
    assert.equal(response.status, 400, entry.label);
    assert.deepEqual(await response.json(), { error: entry.error }, entry.label);
  }
  assert.equal(calls, 0, 'no malformed chat body may reach the operator route');
});

test('the operator route itself refuses the same bodies with the same codes', async () => {
  requireValidator();
  const api = createCovertOperatorApi();
  async function invoke(body) {
    const req = fakeRequest('/api/chat', JSON.stringify(body));
    bindPrincipal(req, { role: 'operator', subject: 'operator', via: 'native-bearer', session: null });
    const { res, out } = fakeResponse();
    await api(req, res, new URL('http://127.0.0.1/api/chat'));
    return out;
  }
  const cases = [
    { label: 'unknown body key', body: { message: 'hello', extra: true }, error: 'INVALID_MESSAGE' },
    { label: 'missing message', body: {}, error: 'INVALID_MESSAGE' },
    { label: 'oversize message', body: { message: 'x'.repeat(32001) }, error: 'INVALID_MESSAGE' },
    { label: 'invalid delivery', body: { message: 'hello', delivery: 'later' }, error: 'INVALID_DELIVERY_MODE' },
  ];
  for (const entry of cases) {
    const out = await invoke(entry.body);
    assert.equal(out.status, 400, entry.label);
    assert.deepEqual(out.body, { error: entry.error }, entry.label);
  }
  const badMode = await invoke({ message: 'hello', mode: 'yolo' });
  assert.equal(badMode.status, 400);
  assert.deepEqual(badMode.body, { error: 'INVALID_MODE', allowed: ['talk', 'plan', 'build'], detail: 'mode must be talk, plan or build' });
});
