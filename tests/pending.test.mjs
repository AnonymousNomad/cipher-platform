// PENDING — the suspended state.
//
// The resident must be able to hold a turn OPEN: to ask the operator a
// question and wait, and for an action to sit blocked until the operator
// decides. Before this there was no such state - a clarifying question ended
// the turn and was lost, and a refused action simply disappeared.
//
// Every rule here is about being HONEST about what is waiting:
//   * the ledger is append-only, so the history of what was asked and what
//     was decided is itself evidence;
//   * nothing is silently expired without saying so;
//   * a pending thing cannot be decided twice.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const home = fs.mkdtempSync(path.join(SANDBOX, 'cipher-pending-'));
process.env.CIPHER_HOME = home;   // config.mjs reads this at import time

const pending = await import('../src/pending.mjs');

test('a question can be suspended and then found', () => {
  const rec = pending.openPending({ kind: 'question', question: 'Which project should I patch?', run_id: 'run-1' });
  assert.equal(rec.status, 'open');
  assert.equal(rec.kind, 'question');
  assert.ok(rec.id.startsWith('p_'));
  assert.ok(pending.listPending({ status: 'open' }).some((x) => x.id === rec.id), 'the suspended question must be listed as open');
  const open = pending.listPending({ status: 'open' });
  assert.equal(open.length, 1);
  assert.equal(open[0].question, 'Which project should I patch?');
  assert.equal(pending.getPending(rec.id).run_id, 'run-1');
});

test('an approval can be suspended and decided', () => {
  const rec = pending.openPending({ kind: 'approval', capability: 'fs_patch', args_summary: 'src/a.js', reason: 'AUTHORITY_REQUIRED' });
  const decided = pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  assert.equal(decided.status, 'approved');
  assert.ok(decided.decided_at);
  assert.ok(!pending.listPending({ status: 'open' }).some((x) => x.id === rec.id), 'a decided thing is no longer open');
  assert.equal(pending.getPending(rec.id).status, 'approved');
});

test('a pending thing cannot be decided twice', () => {
  const rec = pending.openPending({ kind: 'question', question: 'again?' });
  pending.decidePending(rec.id, { decision: 'answered', answer: 'yes' });
  assert.throws(() => pending.decidePending(rec.id, { decision: 'approved' }), (e) => e.code === 'PENDING_ALREADY_DECIDED');
});

test('an unknown pending id is refused by name', () => {
  assert.throws(() => pending.decidePending('p_does_not_exist', { decision: 'approved' }), (e) => e.code === 'PENDING_NOT_FOUND');
});

test('an invalid decision is refused', () => {
  const rec = pending.openPending({ kind: 'approval', capability: 'x' });
  assert.throws(() => pending.decidePending(rec.id, { decision: 'maybe' }), (e) => e.code === 'INVALID_DECISION');
});

test('the operator answering closes the open question', () => {
  const rec = pending.openPending({ kind: 'question', question: 'Which one?' });
  const closed = pending.resolveByAnswer({ answer: 'the second one' });
  assert.ok(closed);
  assert.equal(closed.id, rec.id);
  assert.equal(closed.status, 'answered');
  assert.equal(closed.answer, 'the second one');
  assert.ok(!pending.listPending({ status: 'open' }).some((x) => x.id === rec.id), 'the answered question is no longer open');
});

test('the ledger is append-only: the history of decisions is kept', () => {
  const rec = pending.openPending({ kind: 'approval', capability: 'git_commit' });
  pending.decidePending(rec.id, { decision: 'denied', reason: 'not now' });
  const raw = fs.readFileSync(path.join(home, 'state', 'pending.jsonl'), 'utf8').trim().split('\n');
  const lines = raw.map((l) => JSON.parse(l));
  const forThis = lines.filter((l) => l.id === rec.id);
  assert.equal(forThis.length, 2, 'both the opening and the decision are on the ledger');
  assert.equal(forThis[0].status, 'open');
  assert.equal(forThis[1].status, 'denied');
});

test('a stale pending thing expires and says why', () => {
  const rec = pending.openPending({ kind: 'question', question: 'stale?' });
  // rewrite its timestamp to be older than the TTL
  const ledger = path.join(home, 'state', 'pending.jsonl');
  const lines = fs.readFileSync(ledger, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  for (const l of lines) if (l.id === rec.id) l.created_at = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  fs.writeFileSync(ledger, lines.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
  const expired = pending.expireStale();
  assert.ok(expired.includes(rec.id));
  const now = pending.getPending(rec.id);
  assert.equal(now.status, 'expired');
  assert.equal(now.reason, 'TTL_EXPIRED');
});
