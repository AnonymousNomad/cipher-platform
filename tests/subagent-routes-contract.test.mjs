// R1 - THE SUBAGENT ROUTES CONTRACT. Drives the REAL server over REAL HTTP
// against the operator's own auth. No engine and no model: every call here is
// validation, an empty listing, or an unknown id.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-subagent-routes-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');

const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const operator = access.issueOperatorSession();
const HEADERS = {
  cookie: operator.cookie.split(';')[0],
  'x-cipher-csrf': operator.csrf,
  'content-type': 'application/json',
};

async function listen() {
  if (!server.listening) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  return 'http://127.0.0.1:' + server.address().port;
}
async function call(method, route, body, headers = HEADERS) {
  const base = await listen();
  const r = await fetch(base + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const textBody = await r.text();
  let json = null;
  try { json = JSON.parse(textBody); } catch { /* not json */ }
  return { status: r.status, json };
}

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
});

test('GET /api/subagents answers the task list, concurrency and recovery for the operator', async () => {
  const r = await call('GET', '/api/subagents');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.json.tasks), 'tasks must be an array');
  assert.equal(r.json.tasks.length, 0);
  assert.equal(typeof r.json.concurrency, 'number');
  assert.ok(r.json.concurrency >= 1);
  assert.ok(r.json.recovered && typeof r.json.recovered === 'object');
});

test('GET /api/subagents without operator auth is refused', async () => {
  const r = await call('GET', '/api/subagents', undefined, { 'content-type': 'application/json' });
  assert.notEqual(r.status, 200, 'an unauthenticated read must not return the task list');
  assert.equal(r.status, 401, 'the server refuses an unauthenticated request before the route');
});

test('POST /api/subagents/spawn validates with the service error codes and writes nothing', async () => {
  const empty = await call('POST', '/api/subagents/spawn', {});
  assert.equal(empty.status, 200);
  assert.equal(empty.json.ok, false);
  assert.equal(empty.json.error, 'SUBAGENT_ROLE_REQUIRED');
  const unknownRole = await call('POST', '/api/subagents/spawn', { role: 'nope', objective: 'x', acceptance_criteria: ['y'] });
  assert.equal(unknownRole.json.error, 'UNKNOWN_SUBAGENT_ROLE');
  const noCriteria = await call('POST', '/api/subagents/spawn', { role: 'explore', objective: 'x', acceptance_criteria: [] });
  assert.equal(noCriteria.json.error, 'ACCEPTANCE_CRITERIA_REQUIRED');
  const tasksDir = path.join(home, 'state', 'subagents', 'tasks');
  const files = fs.existsSync(tasksDir) ? fs.readdirSync(tasksDir) : [];
  assert.equal(files.length, 0, 'refusals never create a task file');
  const list = await call('GET', '/api/subagents');
  assert.equal(list.json.tasks.length, 0);
});

test('unknown ids answer honestly: status null, output null, stop and send and wait refuse by name', async () => {
  const status = await call('GET', '/api/subagents/status?id=sub-00000000-0000-0000-0000-000000000000');
  assert.equal(status.status, 200);
  assert.equal(status.json.task, null);
  const output = await call('GET', '/api/subagents/output?id=sub-00000000-0000-0000-0000-000000000000');
  assert.equal(output.json.output, null);
  const stop = await call('POST', '/api/subagents/stop', { id: 'sub-00000000-0000-0000-0000-000000000000' });
  assert.equal(stop.json.ok, false);
  assert.equal(stop.json.error, 'SUBAGENT_NOT_FOUND');
  const send = await call('POST', '/api/subagents/send', { id: 'sub-00000000-0000-0000-0000-000000000000', message: 'hi' });
  assert.equal(send.json.error, 'SUBAGENT_NOT_FOUND');
  const wait = await call('GET', '/api/subagents/wait?id=sub-00000000-0000-0000-0000-000000000000&timeout_ms=100');
  assert.equal(wait.json.ok, false);
  assert.equal(wait.json.error, 'SUBAGENT_NOT_FOUND');
});

test('a spawn POST without operator auth is refused before the service runs', async () => {
  const r = await call('POST', '/api/subagents/spawn', { role: 'explore', objective: 'x', acceptance_criteria: ['y'] }, { 'content-type': 'application/json' });
  assert.equal(r.status, 401, 'the server refuses an unauthenticated request before the route');
  const list = await call('GET', '/api/subagents');
  assert.equal(list.json.tasks.length, 0);
});
