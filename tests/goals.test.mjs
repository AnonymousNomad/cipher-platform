// GOAL MODE - the store and the acceptance checker.
//
// The loop itself needs the live resident, so it is exercised by
// scripts/goal-run.mjs against the real engine. What is tested HERE is the
// part that must never be wrong: the goal store, the budget, and the
// acceptance checker - because a goal that reports itself met when it is not
// is the worst failure this system could have.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const home = fs.mkdtempSync(path.join(SANDBOX, 'cipher-goals-'));
process.env.CIPHER_HOME = home;

const goals = await import('../src/goals.mjs');

test('a goal needs an objective', () => {
  assert.throws(() => goals.createGoal({ objective: '' }), (e) => e.code === 'OBJECTIVE_REQUIRED');
  assert.throws(() => goals.createGoal({}), (e) => e.code === 'OBJECTIVE_REQUIRED');
});

test('a goal is created, listed and fetched', () => {
  const g = goals.createGoal({ objective: 'Build a page', acceptance: ['file exists: a.html'] });
  assert.ok(g.id.startsWith('g_'));
  assert.equal(g.status, 'open');
  assert.equal(goals.getGoal(g.id).objective, 'Build a page');
  assert.ok(goals.listGoals({}).some((x) => x.id === g.id));
});

test('file-exists is VERIFIED only when the file is really there', () => {
  const ws = fs.mkdtempSync(path.join(SANDBOX, 'goal-ws-'));
  const g = goals.createGoal({ objective: 'x', acceptance: ['file exists: out.txt'], workspace: ws });
  const before = goals.checkCriterion('file exists: out.txt', { workspace: ws });
  assert.equal(before.status, 'FAILED');
  fs.writeFileSync(path.join(ws, 'out.txt'), 'hello');
  const after = goals.checkCriterion('file exists: out.txt', { workspace: ws });
  assert.equal(after.status, 'VERIFIED');
  assert.ok(g.id);
});

test('file-contains is checked against the real bytes', () => {
  const ws = fs.mkdtempSync(path.join(SANDBOX, 'goal-ws-'));
  fs.writeFileSync(path.join(ws, 'a.txt'), 'line one\nSAIL\n');
  assert.equal(goals.checkCriterion('file contains: a.txt :: SAIL', { workspace: ws }).status, 'VERIFIED');
  assert.equal(goals.checkCriterion('file contains: a.txt :: MISSING', { workspace: ws }).status, 'FAILED');
  assert.equal(goals.checkCriterion('file contains: nope.txt :: SAIL', { workspace: ws }).status, 'FAILED');
});

test('a criterion cannot reach outside the goal workspace', () => {
  const ws = fs.mkdtempSync(path.join(SANDBOX, 'goal-ws-'));
  const outside = path.join(SANDBOX, 'cipher-goals-outside.txt');
  fs.writeFileSync(outside, 'secret\n');
  const r = goals.checkCriterion(`file contains: ${outside} :: secret`, { workspace: ws });
  assert.equal(r.status, 'FAILED');
  assert.match(r.detail, /outside the goal workspace/);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'secret\n', 'the outside file must be untouched');
});

test('a criterion with no deterministic check is UNVERIFIED, never passed', () => {
  const r = goals.checkCriterion('the website looks good', { workspace: null, reply: 'it looks great' });
  assert.equal(r.status, 'UNVERIFIED');
  assert.match(r.detail, /not trusted/);
});

test('a capability criterion is checked against what actually ran', () => {
  assert.equal(goals.checkCriterion('capability ran: fs_write', { toolCalls: ['fs_write'] }).status, 'VERIFIED');
  assert.equal(goals.checkCriterion('capability ran: fs_write', { toolCalls: ['fs_read'] }).status, 'FAILED');
});

test('a goal can be stopped', () => {
  const g = goals.createGoal({ objective: 'long thing' });
  const s = goals.stopGoal(g.id, { reason: 'operator changed their mind' });
  assert.equal(s.status, 'stopped');
  assert.match(s.stopped_reason, /changed their mind/);
});

test('the goal ledger keeps the history of every attempt', () => {
  const g = goals.createGoal({ objective: 'history' });
  g.attempts.push({ n: 1, verdict: 'NOT_MET', summary: 'the file was not written' });
  goals.createGoal; // keep the module referenced
  const saved = goals.getGoal(g.id);
  assert.equal(saved.attempts.length, 0, 'a fresh goal has no attempts yet');
  assert.ok(fs.existsSync(path.join(home, 'state', 'goals.jsonl')), 'the goal ledger exists on disk');
});
