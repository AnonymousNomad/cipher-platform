import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-plan-routes-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_PORT = '1';

const goals = await import('../src/goals.mjs');
const store = await import('../src/plan/store.mjs');
const { makeSteps } = await import('./plan-fixtures.mjs');
const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs?plan-route-test');

const draftCalls = [];
const access = new HttpAccess();
const server = createServer({
  access,
  port: 0,
  planDraftChat: async (request) => {
    draftCalls.push(request);
    return { available: true, reply: JSON.stringify({ steps: makeSteps() }) };
  },
});
let base = null;
let operator = null;

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

function headers(extra = {}) {
  return {
    cookie: operator.cookie.split(';')[0],
    'x-cipher-csrf': operator.csrf,
    'content-type': 'application/json',
    origin: base,
    ...extra,
  };
}

async function request(method, route, body, extra = {}) {
  return fetch(`${base}${route}`, {
    method,
    headers: headers(extra),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test.before(async () => {
  base = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
  operator = access.issueOperatorSession();
});

test('plan mutations reject anonymous, guest, and missing-CSRF callers', async () => {
  const anonymous = await fetch(`${base}/api/goals/g_none/plan/approve`, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: '{}',
  });
  assert.equal(anonymous.status, 401);
  const guest = access.issueGuestSession('plan-guest');
  const guestResponse = await fetch(`${base}/api/goals/g_none/plan/approve`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, cookie: guest.cookie.split(';')[0], 'x-cipher-csrf': guest.csrf },
    body: '{}',
  });
  assert.equal(guestResponse.status, 403);
  const noCsrf = await request('POST', '/api/goals/g_none/plan/approve', { expected_version: 1 }, { 'x-cipher-csrf': '' });
  assert.equal(noCsrf.status, 403, await noCsrf.text());
});

test('operator draft, approve, modify, and reject form a fail-closed revision lifecycle', async () => {
  const createdResponse = await request('POST', '/api/goals', {
    objective: 'Lifecycle goal', acceptance: ['file exists: first.txt', 'file exists: second.txt'],
  });
  assert.equal(createdResponse.status, 201);
  const goal = (await createdResponse.json()).goal;

  const draftResponse = await request('POST', `/api/goals/${goal.id}/plan/draft`, { instructions: 'small steps' });
  assert.equal(draftResponse.status, 201);
  const draft = (await draftResponse.json()).plan;
  assert.equal(draft.status, 'awaiting_approval');
  assert.equal(draft.version, 1);
  assert.equal(draft.goal_id, goal.id);
  assert.equal(draft.steps[0].tools[0].authority_class, 1);
  assert.equal(draftCalls.length, 1);
  assert.equal(Object.hasOwn(draftCalls[0], 'tools'), false);
  assert.equal(Object.hasOwn(draftCalls[0], 'legalTools'), false);

  const locked = await request('POST', `/api/goals/${goal.id}/run`, {});
  assert.equal(locked.status, 409);
  assert.equal(goals.getGoal(goal.id).attempts.length, 0);

  const wrongApproval = await request('POST', `/api/goals/${goal.id}/plan/approve`, { expected_version: 99 });
  assert.equal(wrongApproval.status, 409);
  const smuggled = await request('POST', `/api/goals/${goal.id}/plan/approve`, { expected_version: 1, operatorApproved: true });
  assert.equal(smuggled.status, 400);

  const approvedResponse = await request('POST', `/api/goals/${goal.id}/plan/approve`, { expected_version: 1 });
  assert.equal(approvedResponse.status, 200);
  const approved = (await approvedResponse.json()).plan;
  assert.equal(approved.status, 'approved');
  assert.equal(goals.getGoal(goal.id).plan_binding.plan_version, 1);

  const readResponse = await request('GET', `/api/goals/${goal.id}/plan`);
  assert.equal(readResponse.status, 200);
  const readBody = await readResponse.json();
  assert.equal(readBody.plan.content_sha256, approved.content_sha256);
  assert.equal(readBody.can_approve, false);

  const modifiedResponse = await request('POST', `/api/goals/${goal.id}/plan/modify`, {
    expected_version: 1,
    steps: makeSteps().map((step, index) => index === 0 ? { ...step, objective: 'Tighter first step', tools: [{ name: 'fs_write', authority_class: 0 }] } : step),
    reason: 'tighten scope',
  });
  assert.equal(modifiedResponse.status, 201);
  const modified = (await modifiedResponse.json()).plan;
  assert.equal(modified.version, 2);
  assert.equal(modified.status, 'awaiting_approval');
  assert.equal(modified.steps[0].tools[0].authority_class, 1, 'DOM class is ignored');
  assert.equal(store.getPlan(goal.id && draft.id, 1).status, 'superseded');
  const staleRun = await request('POST', `/api/goals/${goal.id}/run`, {});
  assert.equal(staleRun.status, 409);

  const rejectedRevisionResponse = await request('POST', `/api/goals/${goal.id}/plan/modify`, {
    expected_version: 2, steps: makeSteps(), reason: 'one more review',
  });
  assert.equal(rejectedRevisionResponse.status, 201);
  const third = (await rejectedRevisionResponse.json()).plan;
  const rejectedResponse = await request('POST', `/api/goals/${goal.id}/plan/reject`, {
    expected_version: 3, reason: 'not ready',
  });
  assert.equal(rejectedResponse.status, 200);
  assert.equal((await rejectedResponse.json()).plan.status, 'rejected');
  assert.equal(store.getPlan(third.id, 2).status, 'superseded');
  assert.equal(store.getPlan(third.id, 3).status, 'rejected');
  const rejectedRun = await request('POST', `/api/goals/${goal.id}/run`, {});
  assert.equal(rejectedRun.status, 409);
});

test('malformed revisions and executable arguments never reach the plan store', async () => {
  const createdResponse = await request('POST', '/api/goals', { objective: 'Malformed revision goal', acceptance: ['file exists: first.txt'] });
  const goal = (await createdResponse.json()).goal;
  const draftResponse = await request('POST', `/api/goals/${goal.id}/plan/draft`, {});
  const draft = (await draftResponse.json()).plan;

  const empty = await request('POST', `/api/goals/${goal.id}/plan/modify`, { expected_version: 1, steps: [] });
  assert.equal(empty.status, 400);
  const smuggledSteps = makeSteps();
  smuggledSteps[0].tools[0].args = { path: 'E:/outside.txt' };
  const smuggled = await request('POST', `/api/goals/${goal.id}/plan/modify`, { expected_version: 1, steps: smuggledSteps });
  assert.equal(smuggled.status, 400);
  assert.equal(store.getPlan(draft.id, 1).status, 'awaiting_approval');
  assert.equal(store.currentForGoal(goal.id).version, 1);
});

test('current-plan projection is honest for missing plans and unavailable goals', async () => {
  const missing = await request('GET', '/api/plan/current?goal_id=g_does_not_exist');
  assert.equal(missing.status, 200);
  const body = await missing.json();
  assert.equal(body.plan, null);
  assert.equal(body.can_approve, false);
});
