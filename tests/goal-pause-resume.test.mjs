// GOAL PAUSE / RESUME.
// PAUSE stops a running goal at the NEXT attempt boundary with status `paused`
// (a model call already in flight finishes first) and RESUME continues through
// the same run entry point. STOP still stops the goal and is never reported as
// a pause.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-goal-pause-'));
const missionRoot = path.join(home, 'missions');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = missionRoot;
process.env.COVERT_PORT = '1';
fs.mkdirSync(missionRoot, { recursive: true });

const goals = await import('../src/goals.mjs');
const binding = await import('../src/plan/goal-binding.mjs');
const authority = await import('../src/authority.mjs');
const { TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');

authority.grant('fs_write', { scope: 'standing', by: 'operator', note: 'isolated pause/resume test' });
after(() => fs.rmSync(home, { recursive: true, force: true }));

function mission(name) {
  const root = path.join(missionRoot, name);
  fs.mkdirSync(root, { recursive: true });
  const goal = goals.createGoal({
    objective: `Execute ${name}`,
    acceptance: ['file exists: first.txt'],
    workspace: root,
    operator_requested: true,
    budget: { max_steps: 3, max_tool_calls: 12, max_defers: 0, max_ms: 60000 },
  });
  const approved = binding.createAndApprovePlan({
    goal,
    steps: [{
      id: 'S1',
      objective: 'ACTIVE PLAN STEP S1: write first.txt',
      depends_on: [],
      tools: [{ name: 'fs_write', args_summary: 'only first.txt' }],
      verify: ['file contains: first.txt :: CIPHER_PAUSE'],
      risks: ['wrong file or wrong workspace'],
      rollback: 'leave existing files untouched and record the failed step',
    }],
    capabilities: TEST_CAPABILITIES,
  });
  return { root, goal: approved.goal };
}

const probe = { available: true, reply: 'X', usage: { prompt_tokens: 10, completion_tokens: 1 } };
const toolReply = (file) => ({
  available: true,
  reply: JSON.stringify({ tool: 'fs_write', args: { path: file, text: 'CIPHER_PAUSE' } }),
  usage: { prompt_tokens: 10, completion_tokens: 4 },
  timings: { tokens_per_sec: 10, ttft_ms: 1, decode_ms: 10 },
  engine: { run_id: 'test-engine', build_id: 'test-build', model: 'test-model' },
});

test('a pause during an in-flight model call stops at the next attempt boundary, and resume continues to done', async () => {
  const { root, goal } = mission('pause-resume');
  let calls = 0;
  const chat = async (request) => {
    if (request?.maxTokens === 1) return probe;
    calls += 1;
    if (calls === 1) {
      // The operator clicks PAUSE while the first model call is in flight.
      goals.pauseGoal(goal.id, { reason: 'paused by operator' });
      return { available: true, reply: 'I have not written the file yet.' };
    }
    if (calls === 2) return toolReply(path.join(root, 'first.txt'));
    return { available: true, reply: 'The file is written.' };
  };
  const first = await goals.runGoal(goal.id, { chat });
  assert.equal(first.status, 'paused', 'the loop must end paused at the next attempt boundary');
  assert.equal(calls, 1, 'no further model call may be made after the pause');
  assert.match(String(first.stopped_reason), /paus/i, 'the reason names the pause');
  assert.equal(goals.getGoal(goal.id).status, 'paused', 'the ledger records paused');
  assert.equal(goals.getGoal(goal.id).attempts.length, 1);
  assert.equal(fs.existsSync(path.join(root, 'first.txt')), false);

  const resumed = await goals.runGoal(goal.id, { chat });
  assert.equal(resumed.status, 'done', resumed.stopped_reason);
  assert.equal(fs.readFileSync(path.join(root, 'first.txt'), 'utf8'), 'CIPHER_PAUSE');
  assert.equal(calls, 3);
});

test('a pause is refused when the goal is not running, and a stopped goal is never a pause', async () => {
  const open = goals.createGoal({ objective: 'open and not running' });
  assert.throws(() => goals.pauseGoal(open.id), (e) => e.code === 'GOAL_NOT_RUNNING');
  assert.equal(goals.getGoal(open.id).status, 'open');
  assert.throws(() => goals.pauseGoal('g_missing'), (e) => e.code === 'GOAL_NOT_FOUND');

  const { goal } = mission('stopped-not-paused');
  let calls = 0;
  const chat = async (request) => {
    if (request?.maxTokens === 1) return probe;
    calls += 1;
    if (calls === 1) {
      // The operator clicks STOP while the first model call is in flight.
      goals.stopGoal(goal.id, { reason: 'stopped by operator' });
      return { available: true, reply: 'I have not written the file yet.' };
    }
    return { available: true, reply: 'I have not written the file yet.' };
  };
  const result = await goals.runGoal(goal.id, { chat });
  assert.equal(result.status, 'stopped');
  assert.equal(calls, 1, 'a stop also makes no further model call');
  assert.equal(goals.getGoal(goal.id).status, 'stopped');
  assert.throws(() => goals.pauseGoal(goal.id), (e) => e.code === 'GOAL_NOT_RUNNING');
});

test('the shipped route table exposes an operator-gated pause route next to stop and run', () => {
  const server = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  assert.match(server, /p\.endsWith\('\/pause'\) && req\.method === 'POST'/);
  assert.match(server, /goals\.pauseGoal\(id/);
});
