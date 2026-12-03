import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-plan-store-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const store = await import('../src/plan/store.mjs');
const { makeGoal, makeSteps, TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');

function create(overrides = {}) {
  return store.createRevision({
    goal: makeGoal(),
    steps: makeSteps(),
    capabilities: TEST_CAPABILITIES,
    ...overrides,
  });
}

after(() => fs.rmSync(home, { recursive: true, force: true }));

test('a valid plan is immutable, hashed, and derives Authority from the registry', () => {
  const plan = create();
  assert.equal(plan.schema, 'cipher.plan/1');
  assert.equal(plan.status, 'awaiting_approval');
  assert.equal(plan.version, 1);
  assert.equal(plan.goal_id, 'g_plan_fixture');
  assert.match(plan.objective_sha256, /^[a-f0-9]{64}$/);
  assert.match(plan.content_sha256, /^[a-f0-9]{64}$/);
  assert.equal(plan.steps[0].tools[0].authority_class, 1, 'model class 0 must not weaken fs_write');
  assert.equal(plan.steps[1].tools[0].authority_class, 0, 'model class 99 must not strengthen fs_read');
  assert.equal(plan.approval, null);
  assert.equal('args' in plan.steps[0].tools[0], false);
  assert.deepEqual(store.currentForGoal(plan.goal_id).content_sha256, plan.content_sha256);
});

test('content hashing is deterministic and independent plans have distinct identities', () => {
  const a = create();
  const b = create();
  assert.notEqual(a.id, b.id);
  assert.equal(store.contentHash(a), store.contentHash({ ...a }));
  assert.notEqual(a.content_sha256, b.content_sha256);
});

test('objective hashing is whitespace-normalized and acceptance remains exact', () => {
  const goal = makeGoal({ objective: '  Create   two\nevidence files  ' });
  const plan = create({ goal });
  assert.equal(plan.objective_sha256, store.objectiveHash(makeGoal().objective));
  assert.deepEqual(plan.acceptance, makeGoal().acceptance);
});

test('duplicate step ids and dependency cycles are invalid', () => {
  const duplicate = makeSteps();
  duplicate[1].id = 'S1';
  assert.throws(() => create({ steps: duplicate }), (e) => e.code === 'INVALID_PLAN');

  const cyclic = makeSteps();
  cyclic[0].depends_on = ['S2'];
  assert.throws(() => create({ steps: cyclic }), (e) => e.code === 'PLAN_DEPENDENCY_CYCLE');
});

test('unknown capabilities and smuggled executable arguments are refused', () => {
  const unknown = makeSteps();
  unknown[0].tools = [{ name: 'not_a_capability' }];
  assert.throws(() => create({ steps: unknown }), (e) => e.code === 'UNKNOWN_CAPABILITY');

  const smuggled = makeSteps();
  smuggled[0].tools[0].args = { path: 'E:/outside.txt' };
  assert.throws(() => create({ steps: smuggled }), (e) => e.code === 'PLAN_EXECUTABLE_ARGS_FORBIDDEN');
});

test('a delegated resident step must permit the required mission read', () => {
  const steps = makeSteps();
  steps[0].tools = [{ name: 'delegate_create' }, { name: 'delegate_wait' }];
  assert.throws(() => create({ steps }), (e) => e.code === 'PLAN_MISSION_READ_REQUIRED');
  steps[0].tools.push({ name: 'fs_read' });
  assert.equal(create({ steps }).steps[0].tools.length, 3);
});

test('approval binds the exact goal, version, and content hash', () => {
  const goal = makeGoal();
  const plan = create({ goal });
  const approved = store.approvePlan({ id: plan.id, expectedVersion: 1, goal, by: 'operator' });
  assert.equal(approved.status, 'approved');
  assert.equal(approved.approval.content_sha256, plan.content_sha256);
  assert.equal(approved.approval.approved_version, 1);
  assert.equal(store.assertApprovedForGoal({
    ...goal,
    plan_binding: {
      plan_id: plan.id,
      plan_version: 1,
      content_sha256: plan.content_sha256,
      objective_sha256: plan.objective_sha256,
      approved_by: 'operator',
      approved_at: approved.approval.decided_at,
    },
  }).id, plan.id);
});

test('unbound, stale, wrong-goal, and rejected plans fail closed', () => {
  const goal = makeGoal();
  const plan = create({ goal });
  assert.throws(() => store.assertApprovedForGoal(goal), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  store.approvePlan({ id: plan.id, expectedVersion: 1, goal, by: 'operator' });
  const bound = {
    ...goal,
    plan_binding: {
      plan_id: plan.id, plan_version: 1, content_sha256: plan.content_sha256,
      objective_sha256: plan.objective_sha256,
    },
  };
  assert.throws(() => store.assertApprovedForGoal({ ...bound, objective: 'another objective' }), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  assert.throws(() => store.assertApprovedForGoal({ ...bound, plan_binding: { ...bound.plan_binding, plan_version: 99 } }), (e) => e.code === 'PLAN_APPROVAL_REQUIRED');
  const other = create({ goal: makeGoal({ id: 'g_other' }) });
  store.rejectPlan({ id: other.id, expectedVersion: 1, reason: 'not now', by: 'operator' });
  assert.throws(() => store.approvePlan({ id: other.id, expectedVersion: 1, goal: makeGoal({ id: 'g_other' }), by: 'operator' }), (e) => e.code === 'PLAN_TRANSITION_INVALID');
});

test('modify creates a new unapproved revision and supersedes the old approval', () => {
  const goal = makeGoal();
  const first = create({ goal });
  store.approvePlan({ id: first.id, expectedVersion: 1, goal, by: 'operator' });
  const changed = makeSteps();
  changed[0].objective = 'Write the first evidence file with tighter scope';
  const second = create({ goal, steps: changed, revisionOf: store.getPlan(first.id, 1) });
  assert.equal(second.id, first.id);
  assert.equal(second.version, 2);
  assert.equal(second.revision_of, 1);
  assert.equal(second.status, 'awaiting_approval');
  assert.equal(second.approval, null);
  assert.notEqual(second.content_sha256, first.content_sha256);
  assert.equal(store.getPlan(first.id, 1).status, 'superseded');
  assert.equal(store.currentForGoal(goal.id).version, 2);
  assert.throws(() => store.approvePlan({ id: first.id, expectedVersion: 1, goal, by: 'operator' }), (e) => e.code === 'PLAN_VERSION_MISMATCH');
});

test('the ledger retains the original revision and every decision', () => {
  const goal = makeGoal({ id: 'g_history' });
  const first = create({ goal });
  store.approvePlan({ id: first.id, expectedVersion: 1, goal, by: 'operator' });
  const second = create({ goal, steps: makeSteps(), revisionOf: store.getPlan(first.id, 1) });
  store.rejectPlan({ id: first.id, expectedVersion: 2, reason: 'needs work', by: 'operator' });
  const rows = fs.readFileSync(path.join(home, 'state', 'plans.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const history = rows.filter((row) => row.id === first.id);
  assert.equal(history.length, 5);
  assert.equal(history[0].status, 'awaiting_approval');
  assert.equal(history[1].status, 'approved');
  assert.equal(history[2].status, 'superseded');
  assert.equal(history[3].status, 'awaiting_approval');
  assert.equal(history[3].version, 2);
  assert.equal(history[4].status, 'rejected');
  assert.equal(second.version, 2);
});

test('plan execution states allow recovery but never resurrect a terminal revision', () => {
  const goal = makeGoal({ id: 'g_states' });
  const plan = create({ goal });
  store.approvePlan({ id: plan.id, expectedVersion: 1, goal, by: 'operator' });
  assert.equal(store.recordPlanStatus({ id: plan.id, version: 1, status: 'running' }).status, 'running');
  assert.equal(store.recordPlanStatus({ id: plan.id, version: 1, status: 'blocked' }).status, 'blocked');
  assert.equal(store.recordPlanStatus({ id: plan.id, version: 1, status: 'running' }).status, 'running');
  assert.equal(store.recordPlanStatus({ id: plan.id, version: 1, status: 'done' }).status, 'done');
  assert.throws(() => store.recordPlanStatus({ id: plan.id, version: 1, status: 'running' }), (e) => e.code === 'PLAN_TRANSITION_INVALID');
});
