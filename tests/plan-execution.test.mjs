import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-plan-execution-'));
const missionRoot = path.join(home, 'missions');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = missionRoot;
process.env.COVERT_PORT = '1';
fs.mkdirSync(missionRoot, { recursive: true });

const goals = await import('../src/goals.mjs');
const store = await import('../src/plan/store.mjs');
const binding = await import('../src/plan/goal-binding.mjs');
const authority = await import('../src/authority.mjs');
const receipt = await import('../src/workstation/v0/receipt.mjs');
const { TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');

authority.grant('fs_write', { scope: 'standing', by: 'operator', note: 'isolated plan execution test' });
after(() => fs.rmSync(home, { recursive: true, force: true }));

function workspace(name) {
  const root = path.join(missionRoot, name);
  fs.mkdirSync(root, { recursive: true });
  return root;
}

function writeStep(id, file, text) {
  return {
    id,
    objective: `ACTIVE PLAN STEP ${id}: write ${file}`,
    depends_on: id === 'S1' ? [] : ['S1'],
    tools: [{ name: 'fs_write', args_summary: `only ${file}` }],
    verify: [`file contains: ${file} :: ${text}`],
    risks: ['wrong file or wrong workspace'],
    rollback: 'leave existing files untouched and record the failed step',
  };
}

function createMission(name, steps, acceptance, extra = {}) {
  const root = workspace(name);
  const goal = goals.createGoal({
    objective: `Execute ${name}`,
    acceptance,
    workspace: root,
    operator_requested: true,
    budget: { max_steps: 6, max_tool_calls: 12, max_defers: 0, max_ms: 60000 },
    ...extra,
  });
  const approved = binding.createAndApprovePlan({ goal, steps, capabilities: TEST_CAPABILITIES });
  return { root, goal: approved.goal, approved };
}

function toolReply(file, text) {
  return {
    available: true,
    reply: JSON.stringify({ tool: 'fs_write', args: { path: file, text } }),
    usage: { prompt_tokens: 10, completion_tokens: 4 },
    timings: { tokens_per_sec: 10, ttft_ms: 1, decode_ms: 10 },
    engine: { run_id: 'test-engine', build_id: 'test-build', model: 'test-model' },
  };
}

test('two approved steps execute in order with real files, traces, and receipts', async () => {
  const { root, goal, approved } = createMission('ordered', [
    writeStep('S1', 'first.txt', 'CIPHER_PLAN_S1'),
    writeStep('S2', 'second.txt', 'CIPHER_PLAN_S2'),
  ], ['file exists: first.txt', 'file exists: second.txt']);
  let calls = 0;
  const chat = async (request) => {
    if (request?.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 10, completion_tokens: 1 } };
    calls += 1;
    if (calls === 1) return toolReply(path.join(root, 'first.txt'), 'CIPHER_PLAN_S1');
    if (calls === 2) return { available: true, reply: 'The first file is written.' };
    if (calls === 3) return toolReply(path.join(root, 'second.txt'), 'CIPHER_PLAN_S2');
    return { available: true, reply: 'The second file is written.' };
  };
  const result = await goals.runGoal(goal.id, { chat });
  assert.equal(result.status, 'done', result.stopped_reason);
  assert.equal(fs.readFileSync(path.join(root, 'first.txt'), 'utf8'), 'CIPHER_PLAN_S1');
  assert.equal(fs.readFileSync(path.join(root, 'second.txt'), 'utf8'), 'CIPHER_PLAN_S2');
  assert.deepEqual(result.attempts.map((attempt) => attempt.step_id), ['S1', 'S2']);
  assert.deepEqual(result.plan_state.completed_step_ids, ['S1', 'S2']);
  assert.equal(result.plan_state.trace_ids.length, 2);
  for (const attempt of result.attempts) {
    assert.equal(attempt.plan_id, approved.plan.id);
    assert.equal(attempt.plan_version, 1);
    assert.ok(attempt.trace_id);
    const relevant = attempt.execution_trace.events.filter((event) => event.kind.startsWith('tool.execution'));
    assert.ok(relevant.length > 0);
    for (const event of relevant) {
      assert.equal(event.data.plan_id, approved.plan.id);
      assert.equal(event.data.plan_version, 1);
      assert.equal(event.data.step_id, attempt.step_id);
    }
  }
  const actionReceipts = receipt.recentReceipts(100).filter((entry) => entry.receipt_id
    && result.attempts.some((attempt) => attempt.execution_trace.events.some((event) => event.data?.receipt_id === entry.receipt_id)));
  assert.equal(actionReceipts.length, 2);
  for (const entry of actionReceipts) {
    assert.equal(entry.plan.plan_id, approved.plan.id);
    assert.equal(entry.plan.plan_version, 1);
    assert.ok(['S1', 'S2'].includes(entry.plan.step_id));
  }
  assert.equal(store.getPlan(approved.plan.id, 1).status, 'done');
});

test('a failed step retries that step and never borrows later-step evidence', async () => {
  const { root, goal } = createMission('retry', [
    writeStep('S1', 'first.txt', 'CIPHER_PLAN_S1'),
    writeStep('S2', 'second.txt', 'CIPHER_PLAN_S2'),
  ], ['file exists: first.txt', 'file exists: second.txt'], { budget: { max_steps: 3, max_defers: 0 } });
  let calls = 0;
  const chat = async (request) => {
    if (request?.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 10, completion_tokens: 1 } };
    calls += 1;
    if (calls === 1) return { available: true, reply: 'I have not written the file yet.' };
    if (calls === 2) return toolReply(path.join(root, 'first.txt'), 'CIPHER_PLAN_S1');
    if (calls === 3) return { available: true, reply: 'The first file is written.' };
    if (calls === 4) return toolReply(path.join(root, 'second.txt'), 'CIPHER_PLAN_S2');
    return { available: true, reply: 'The second file is written.' };
  };
  const result = await goals.runGoal(goal.id, { chat });
  assert.equal(result.status, 'done', result.stopped_reason);
  assert.deepEqual(result.attempts.map((attempt) => attempt.step_id), ['S1', 'S1', 'S2']);
  assert.equal(result.attempts[0].checks[0].status, 'FAILED');
  assert.equal(result.attempts[1].checks[0].status, 'VERIFIED');
  assert.equal(calls, 5);
});

test('an out-of-plan tool is refused before invocation', async () => {
  const { root, goal } = createMission('out-of-plan', [writeStep('S1', 'first.txt', 'CIPHER_PLAN_S1')], ['file exists: first.txt'], { budget: { max_steps: 1, max_defers: 0 } });
  let invocations = 0;
  let calls = 0;
  const result = await goals.runGoal(goal.id, {
    chat: async (request) => {
      if (request?.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 10, completion_tokens: 1 } };
      calls += 1;
      if (calls === 1) return { available: true, reply: JSON.stringify({ tool: 'fs_read', args: { path: path.join(root, 'first.txt') } }) };
      return { available: true, reply: 'The requested tool is outside the approved step.' };
    },
    invoke: async () => { invocations += 1; return { ok: true, result: {} }; },
  });
  assert.equal(result.status, 'exhausted');
  assert.equal(invocations, 0);
  assert.equal(fs.existsSync(path.join(root, 'first.txt')), false);
  const blocked = result.attempts[0].execution_trace.events.find((event) => event.kind === 'tool.execution.blocked');
  assert.equal(blocked.data.error, 'PLAN_TOOL_NOT_IN_STEP');
  assert.equal(blocked.data.step_id, 'S1');
});

test('delegated early success advances to the next step instead of finishing the goal', async () => {
  const steps = ['S1', 'S2'].map((id, index) => ({
    id,
    objective: `ACTIVE PLAN STEP ${id}: delegated verification`,
    depends_on: index === 0 ? [] : ['S1'],
    tools: [{ name: 'delegate_create' }, { name: 'fs_read' }],
    verify: ['test passes'],
    risks: ['delegate returns unverified output'],
    rollback: 'retain the failed delegation record; no source deletion',
  }));
  const { root, goal } = createMission('delegated-order', steps, ['file exists: first.txt', 'file exists: second.txt'], { verify: true, storage_approval: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'plan-fixture', version: '1.0.0', scripts: { test: 'node -e "process.exit(0)"' } }));
  const dispatched = [];
  const result = await goals.runGoal(goal.id, {
    dispatch: async ({ objective }) => {
      const index = dispatched.length;
      dispatched.push(objective);
      const file = index === 0 ? 'first.txt' : 'second.txt';
      fs.writeFileSync(path.join(root, file), index === 0 ? 'first' : 'second');
      return {
        ok: true,
        delegate: { task_id: `child-${index}`, specialist: 'fixture-specialist', model_route: 'local/fixture' },
        status: 'COMPLETE', dispatch_status: 'RETURNED', result_text: 'fixture returned', artifacts: [file],
      };
    },
  });
  assert.equal(result.status, 'done', result.stopped_reason);
  assert.equal(dispatched.length, 2);
  assert.match(dispatched[0], /S1/);
  assert.match(dispatched[1], /S2/);
  assert.deepEqual(result.attempts.map((attempt) => attempt.step_id), ['S1', 'S2']);
  assert.equal(result.attempts[0].dispatch.delegate.specialist, 'fixture-specialist');
});

test('a revision created mid-run stops the next step before dispatch', async () => {
  const steps = ['S1', 'S2'].map((id, index) => ({
    id, objective: `ACTIVE PLAN STEP ${id}: delegated verification`, depends_on: index === 0 ? [] : ['S1'],
    tools: [{ name: 'delegate_create' }, { name: 'fs_read' }], verify: ['test passes'],
    risks: ['stale approval'], rollback: 'stop without creating the next delegate',
  }));
  const { root, goal, approved } = createMission('mid-run-revision', steps, ['file exists: first.txt', 'file exists: second.txt'], { verify: true, storage_approval: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'plan-fixture', version: '1.0.0', scripts: { test: 'node -e "process.exit(0)"' } }));
  let dispatches = 0;
  const result = await goals.runGoal(goal.id, {
    dispatch: async () => {
      dispatches += 1;
      fs.writeFileSync(path.join(root, 'first.txt'), 'first');
      store.createRevision({ goal: goals.getGoal(goal.id), steps, capabilities: TEST_CAPABILITIES, revisionOf: store.getPlan(approved.plan.id, 1) });
      return { ok: true, delegate: { specialist: 'fixture-specialist' }, result_text: 'returned' };
    },
  });
  assert.equal(result.status, 'blocked_plan');
  assert.equal(dispatches, 1);
  assert.equal(fs.existsSync(path.join(root, 'second.txt')), false);
});
