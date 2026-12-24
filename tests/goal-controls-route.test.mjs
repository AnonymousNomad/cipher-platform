// GOAL PAUSE ROUTE — operator gate and truthful refusal.
// POST /api/goals/<id>/pause is operator-gated like the other goal routes and
// only pauses a goal that is actually running.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-goal-pause-route-'));
const missionRoot = path.join(home, 'missions');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = missionRoot;
process.env.COVERT_PORT = '1';
fs.mkdirSync(missionRoot, { recursive: true });

const goals = await import('../src/goals.mjs');
const binding = await import('../src/plan/goal-binding.mjs');
const authority = await import('../src/authority.mjs');
const { TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');
const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs?goal-pause-route-test');

authority.grant('fs_write', { scope: 'standing', by: 'operator', note: 'isolated pause route test' });
const access = new HttpAccess();
const server = createServer({ access, port: 0 });
let base = null;
let operator = null;

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test.before(async () => {
  base = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
  operator = access.issueOperatorSession();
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

test('pause rejects anonymous, guest and missing-CSRF callers', async () => {
  const goal = goals.createGoal({ objective: 'pause gate goal' });
  const route = `${base}/api/goals/${encodeURIComponent(goal.id)}/pause`;
  const anonymous = await fetch(route, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: '{}',
  });
  assert.equal(anonymous.status, 401);
  const guest = access.issueGuestSession('pause-guest');
  const guestResponse = await fetch(route, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, cookie: guest.cookie.split(';')[0], 'x-cipher-csrf': guest.csrf },
    body: '{}',
  });
  assert.equal(guestResponse.status, 403);
  const noCsrf = await fetch(route, {
    method: 'POST', headers: operatorHeaders({ 'x-cipher-csrf': '' }), body: '{}',
  });
  assert.equal(noCsrf.status, 403, await noCsrf.text());
  assert.equal(goals.getGoal(goal.id).status, 'open', 'no refused caller may change the goal');
});

test('pause refuses a goal that is not running', async () => {
  const goal = goals.createGoal({ objective: 'not running goal' });
  const response = await fetch(`${base}/api/goals/${encodeURIComponent(goal.id)}/pause`, {
    method: 'POST', headers: operatorHeaders(), body: '{}',
  });
  assert.equal(response.status, 409, await response.clone().text());
  const body = await response.json();
  assert.equal(body.error, 'GOAL_NOT_RUNNING');
  assert.equal(goals.getGoal(goal.id).status, 'open');
});

test('the operator pauses a running goal and the loop ends paused at the attempt boundary', async () => {
  const root = path.join(missionRoot, 'http-pause');
  fs.mkdirSync(root, { recursive: true });
  const goal = goals.createGoal({
    objective: 'HTTP pause running goal',
    acceptance: ['file exists: first.txt'],
    workspace: root,
    operator_requested: true,
    budget: { max_steps: 3, max_tool_calls: 12, max_defers: 0, max_ms: 60000 },
  });
  binding.createAndApprovePlan({
    goal,
    steps: [{
      id: 'S1',
      objective: 'ACTIVE PLAN STEP S1: write first.txt',
      depends_on: [],
      tools: [{ name: 'fs_write', args_summary: 'only first.txt' }],
      verify: ['file contains: first.txt :: CIPHER_PAUSE'],
      risks: ['wrong file'],
      rollback: 'record the failed step',
    }],
    capabilities: TEST_CAPABILITIES,
  });
  let release = null;
  const inFlight = new Promise((resolve) => { release = resolve; });
  let entered = null;
  const started = new Promise((resolve) => { entered = resolve; });
  let calls = 0;
  const running = goals.runGoal(goal.id, {
    chat: async (request) => {
      if (request?.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 10, completion_tokens: 1 } };
      calls += 1;
      entered();
      await inFlight;
      return { available: true, reply: 'I have not written the file yet.' };
    },
  });
  await started;
  assert.equal(goals.getGoal(goal.id).status, 'running');
  const response = await fetch(`${base}/api/goals/${encodeURIComponent(goal.id)}/pause`, {
    method: 'POST', headers: operatorHeaders(), body: '{}',
  });
  assert.equal(response.status, 200, await response.clone().text());
  const body = await response.json();
  assert.equal(body.goal.status, 'paused');
  release();
  const result = await running;
  assert.equal(result.status, 'paused', result.stopped_reason);
  assert.equal(calls, 1, 'the in-flight call finished first and no further call was made');
  assert.match(String(result.stopped_reason), /paus/i);
  assert.equal(goals.getGoal(goal.id).status, 'paused');
});
