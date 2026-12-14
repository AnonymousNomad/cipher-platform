import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-plan-gate-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_PORT = '1';

const goals = await import('../src/goals.mjs');
const store = await import('../src/plan/store.mjs');
const binding = await import('../src/plan/goal-binding.mjs');
const { makeSteps, TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');
const { HttpAccess } = await import('../src/http-access.mjs?plan-gate-test');
const { createServer } = await import('../src/server.mjs?plan-gate-test');

const access = new HttpAccess();
const server = createServer({ access, port: 0 });
let base = null;

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

function goal(objective = 'run an approved local step', extra = {}) {
  return goals.createGoal({ objective, acceptance: ['reply contains: never-disclosed'], ...extra });
}

function approve(goalRecord) {
  return binding.createAndApprovePlan({
    goal: goalRecord,
    steps: makeSteps().slice(0, 1).map((step) => ({ ...step, verify: goalRecord.acceptance })),
    capabilities: TEST_CAPABILITIES,
  });
}

test('an unbound legacy goal remains readable but cannot run', async () => {
  const legacy = goal('legacy unbound goal');
  assert.equal(goals.getGoal(legacy.id).status, 'open');
  assert.throws(() => goals.startGoal(legacy.id), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  const result = await goals.runGoal(legacy.id);
  assert.equal(result.status, 'blocked_plan');
  assert.equal(result.attempts.length, 0);
  assert.equal(result.started_at, undefined);
  assert.throws(() => goals.assertPlanApproved(legacy.id), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
});

test('goal creation cannot smuggle a plan binding or execution state', () => {
  const created = goals.createGoal({
    objective: 'no smuggled binding', acceptance: [],
    plan_binding: { plan_id: 'pl_fake', plan_version: 1 },
    plan_state: { current_step_index: 99 },
  });
  assert.equal(created.plan_binding, undefined);
  assert.equal(created.plan_state, undefined);
});

test('an approved binding passes and MODIFY invalidates the old approval', () => {
  const record = goal('revision binding');
  const first = approve(record);
  const bound = goals.getGoal(record.id);
  assert.equal(bound.plan_binding.plan_id, first.plan.id);
  assert.equal(bound.plan_binding.plan_version, 1);
  assert.equal(goals.assertPlanApproved(record.id).content_sha256, first.plan.content_sha256);

  const second = store.createRevision({
    goal: bound,
    steps: makeSteps(),
    capabilities: TEST_CAPABILITIES,
    revisionOf: store.getPlan(first.plan.id, 1),
  });
  assert.equal(second.version, 2);
  assert.throws(() => goals.assertPlanApproved(record.id), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  assert.throws(() => goals.startGoal(record.id), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');

  binding.bindApprovedPlan({ goalId: record.id, id: first.plan.id, expectedVersion: 2, by: 'operator' });
  assert.equal(goals.assertPlanApproved(record.id).version, 2);
});

test('wrong goal, content hash, and rejected revision cannot pass the gate', () => {
  const record = goal('wrong binding inputs');
  const approved = approve(record);
  const bound = goals.getGoal(record.id);
  assert.throws(() => store.assertApprovedForGoal({ ...bound, objective: 'changed objective' }), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  assert.throws(() => store.assertApprovedForGoal({
    ...bound,
    plan_binding: { ...bound.plan_binding, content_sha256: '0'.repeat(64) },
  }), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');

  const rejected = goal('rejected plan');
  const draft = store.createRevision({ goal: rejected, steps: makeSteps(), capabilities: TEST_CAPABILITIES });
  store.rejectPlan({ id: draft.id, expectedVersion: 1, by: 'operator' });
  assert.throws(() => binding.bindApprovedPlan({ goalId: rejected.id, id: draft.id, expectedVersion: 1, by: 'operator' }), (e) => e.code === 'PLAN_TRANSITION_INVALID');
  assert.throws(() => goals.assertPlanApproved(rejected.id), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  assert.equal(approved.plan.approval.state, 'approved');
});

test('an approved goal enters the governed engine wait instead of being plan-blocked', async () => {
  const record = goal('approved but engine unavailable', { budget: { max_defers: 0, max_steps: 1 } });
  approve(record);
  const result = await goals.runGoal(record.id);
  assert.equal(result.status, 'exhausted');
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0].verdict, 'DEFERRED');
  assert.match(result.stopped_reason, /stayed unavailable/);
});

test('HTTP run refuses an unapproved goal before scheduling work', async () => {
  base = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
  const operator = access.issueOperatorSession();
  const headers = {
    cookie: operator.cookie.split(';')[0],
    'x-cipher-csrf': operator.csrf,
    'content-type': 'application/json',
    origin: base,
  };
  const createdResponse = await fetch(`${base}/api/goals`, {
    method: 'POST', headers,
    body: JSON.stringify({ objective: 'HTTP unbound goal', acceptance: ['reply contains: none'] }),
  });
  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).goal;
  const runResponse = await fetch(`${base}/api/goals/${encodeURIComponent(created.id)}/run`, {
    method: 'POST', headers, body: '{}',
  });
  assert.equal(runResponse.status, 409);
  const body = await runResponse.json();
  assert.equal(body.error, 'PLAN_APPROVAL_REQUIRED');
  assert.equal(body.goal_id, created.id);
  const persisted = goals.getGoal(created.id);
  assert.equal(persisted.status, 'open');
  assert.equal(persisted.attempts.length, 0);
});
