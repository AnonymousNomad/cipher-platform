// TURN CANCELLATION — THE IN-FLIGHT TURN REGISTRY AND /api/chat/cancel ROUTE.
// The registry owns which turns are live; cancelling aborts the controller, a
// finished turn cannot be cancelled, and the route answers 409 NO_LIVE_TURN
// when nothing is live.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTurnCancelRegistry } from '../src/turn-cancel-registry.mjs';

test('the registry cancels a named turn and forgets it after the abort', () => {
  const registry = createTurnCancelRegistry();
  const controller = new AbortController();
  registry.register('turn-token-1', controller, { operator: true });
  const result = registry.cancel({ token: 'turn-token-1' });
  assert.equal(result.ok, true);
  assert.equal(result.cancelled, true);
  assert.equal(result.token, 'turn-token-1');
  assert.equal(controller.signal.aborted, true, 'the named turn controller must be aborted');
  const again = registry.cancel({ token: 'turn-token-1' });
  assert.equal(again.ok, false);
  assert.equal(again.status, 409);
  assert.equal(again.error, 'NO_LIVE_TURN');
});

test('the registry cancels the single live operator turn when no token is given', () => {
  const registry = createTurnCancelRegistry();
  const controller = new AbortController();
  registry.register('turn-token-live', controller, { operator: true });
  const result = registry.cancel({});
  assert.equal(result.ok, true);
  assert.equal(result.token, 'turn-token-live');
  assert.equal(controller.signal.aborted, true);
  assert.equal(registry.size(), 0);
});

test('nothing live answers 409 NO_LIVE_TURN', () => {
  const registry = createTurnCancelRegistry();
  for (const request of [{}, { token: 'missing' }]) {
    const result = registry.cancel(request);
    assert.equal(result.ok, false);
    assert.equal(result.status, 409);
    assert.equal(result.error, 'NO_LIVE_TURN');
  }
});

test('a finished turn cannot be cancelled', () => {
  const registry = createTurnCancelRegistry();
  const controller = new AbortController();
  registry.register('turn-token-done', controller, { operator: true });
  assert.equal(registry.finish('turn-token-done'), true);
  const result = registry.cancel({ token: 'turn-token-done' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'NO_LIVE_TURN');
  assert.equal(controller.signal.aborted, false);
});

// ---- the route, driven through createCovertOperatorApi with an injected registry ----

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-turn-cancel-route-'));
const previous = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  CIPHER_MISSION_ROOT: process.env.CIPHER_MISSION_ROOT,
  CIPHER_PRODUCTION: process.env.CIPHER_PRODUCTION,
  CIPHER_ACTOR_WORKER: process.env.CIPHER_ACTOR_WORKER,
};
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;

const { createCovertOperatorApi } = await import('../src/server.mjs');
const { bindPrincipal } = await import('../src/http-access.mjs');

after(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(home, { recursive: true, force: true });
});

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

async function callCancel(api, body) {
  const req = fakeRequest('/api/chat/cancel', JSON.stringify(body));
  bindPrincipal(req, { role: 'operator', subject: 'operator', via: 'native-bearer', session: null });
  const { res, out } = fakeResponse();
  await api(req, res, new URL('http://127.0.0.1/api/chat/cancel'));
  return out;
}

test('/api/chat/cancel aborts a live named turn and answers 200', async () => {
  const registry = createTurnCancelRegistry();
  const api = createCovertOperatorApi({ turnCancel: registry, covertStatus: { getStatus: async () => ({}) } });
  const controller = new AbortController();
  registry.register('turn-live-1', controller, { operator: true });
  const out = await callCancel(api, { token: 'turn-live-1' });
  assert.equal(out.status, 200);
  assert.equal(out.body.ok, true);
  assert.equal(out.body.cancelled, true);
  assert.equal(controller.signal.aborted, true);
});

test('/api/chat/cancel answers 409 NO_LIVE_TURN when nothing is live', async () => {
  const registry = createTurnCancelRegistry();
  const api = createCovertOperatorApi({ turnCancel: registry, covertStatus: { getStatus: async () => ({}) } });
  const out = await callCancel(api, {});
  assert.equal(out.status, 409);
  assert.equal(out.body.error, 'NO_LIVE_TURN');
});
