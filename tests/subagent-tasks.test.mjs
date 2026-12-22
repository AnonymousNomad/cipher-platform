import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

// R1 - SUBAGENTS AND BACKGROUND AGENTS: the durable background task service.
//
// A subagent here is a bounded background task with a role (explore / worker /
// verifier), its own context, a scoped tool set, a durable record, a queue with
// a concurrency limit, output and status, stop, a follow-up send, completion
// events and a receipt. The runner is a seam: the product wires the resident
// turn behind it, and these tests substitute a deterministic runner.

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-subagents-'));
let seq = 0;
const freshDir = () => path.join(ROOT, 'svc-' + (++seq));

const { createSubagentService, roleAllowedTools, SUBAGENT_ROLE_TABLE } = await import('../src/harness/subagents.mjs');

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
function tick(ms = 15) { return new Promise((r) => setTimeout(r, ms)); }
async function until(fn, ms = 1500) {
  const started = Date.now();
  while (Date.now() - started < ms) {
    if (fn()) return true;
    await tick(5);
  }
  throw new Error('until timed out');
}
function gatedRunner() {
  const gates = new Map();
  const signals = new Map();
  const calls = [];
  const runner = async (task, ctx) => {
    calls.push({ id: task.id, role: task.role, attempt: ctx.attempt, scope: task.scope, text: task.text, messages: task.messages });
    signals.set(task.id, ctx.signal);
    const gate = deferred();
    gates.set(task.id, gate);
    return gate.promise;
  };
  return { runner, gates, signals, calls };
}
const MANIFEST = { objective: 'state the manifest', acceptance_criteria: ['manifest names the objective'] };

test('the role table names explore, worker and verifier and derives scoped tool sets by capability class', () => {
  assert.deepEqual(Object.keys(SUBAGENT_ROLE_TABLE).sort(), ['explore', 'verifier', 'worker']);
  const caps = [
    { name: 'fs_read', class: 0 },
    { name: 'fs_write', class: 1 },
    { name: 'terminal_execute', class: 1 },
    { name: 'model_swap', class: 2 },
  ];
  assert.deepEqual(roleAllowedTools('explore', caps), ['fs_read']);
  assert.deepEqual(roleAllowedTools('verifier', caps), ['fs_read']);
  assert.deepEqual(roleAllowedTools('worker', caps).sort(), ['fs_read', 'fs_write', 'terminal_execute']);
  assert.deepEqual(roleAllowedTools('worker', caps).includes('model_swap'), false, 'a class-2 capability is never offered to a subagent');
  assert.equal(roleAllowedTools('nope', caps), null);
});

test('spawn validates role, objective and acceptance criteria and writes nothing on refusal', async () => {
  const svc = createSubagentService({ dir: freshDir(), runner: async () => ({ ok: true, text: 'x' }) });
  assert.equal((await svc.spawn({ objective: 'x', acceptance_criteria: ['y'] })).error, 'SUBAGENT_ROLE_REQUIRED');
  assert.equal((await svc.spawn({ role: 'nope', objective: 'x', acceptance_criteria: ['y'] })).error, 'UNKNOWN_SUBAGENT_ROLE');
  assert.equal((await svc.spawn({ role: 'explore', objective: '', acceptance_criteria: ['y'] })).error, 'OBJECTIVE_REQUIRED');
  assert.equal((await svc.spawn({ role: 'explore', objective: 'x', acceptance_criteria: [] })).error, 'ACCEPTANCE_CRITERIA_REQUIRED');
  assert.equal(svc.list().length, 0, 'a refused spawn must not leave a task behind');
});

test('a spawned task runs in the background and completes with output, receipt and history', async () => {
  const svc = createSubagentService({
    dir: freshDir(),
    runner: async (task) => { await tick(20); return { ok: true, text: 'done: ' + task.objective, summary: { calls: 2 } }; },
  });
  const spawned = await svc.spawn({ role: 'worker', ...MANIFEST, scope: { paths: ['C:/work/a'] } });
  assert.equal(spawned.ok, true, JSON.stringify(spawned));
  const id = spawned.task.id;
  assert.match(id, /^sub-[a-f0-9-]{36}$/);
  assert.equal(spawned.task.status === 'QUEUED' || spawned.task.status === 'RUNNING', true);
  const done = await svc.wait(id, { timeoutMs: 2000, pollMs: 5 });
  assert.equal(done.timed_out, false);
  assert.equal(done.task.status, 'COMPLETE');
  assert.equal(done.task.text, 'done: ' + MANIFEST.objective);
  assert.equal(done.task.error, null);
  assert.deepEqual(done.task.summary, { calls: 2 });
  assert.ok(done.task.receipt && done.task.receipt.id && done.task.receipt.sha256);
  const expect = crypto.createHash('sha256').update(JSON.stringify({
    id, role: 'worker', objective: MANIFEST.objective, attempt: 1, status: 'COMPLETE', text: 'done: ' + MANIFEST.objective,
  })).digest('hex');
  assert.equal(done.task.receipt.sha256, expect, 'the receipt hashes what actually finished');
  assert.deepEqual(done.task.scope, { paths: ['C:/work/a'] });
  assert.ok(svc.output(id).text === 'done: ' + MANIFEST.objective);
});

test('the concurrency limit queues the second task until a slot frees', async () => {
  const g = gatedRunner();
  const svc = createSubagentService({ dir: freshDir(), concurrency: 1, runner: g.runner });
  const a = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  const b = (await svc.spawn({ role: 'explore', ...MANIFEST })).task.id;
  await until(() => g.calls.some((c) => c.id === a));
  await tick(20);
  assert.equal(svc.status(a).status, 'RUNNING');
  assert.equal(svc.status(b).status, 'QUEUED', 'no slot means the second task waits');
  g.gates.get(a).resolve({ ok: true, text: 'a done' });
  await svc.wait(a, { timeoutMs: 1500, pollMs: 5 });
  await until(() => g.calls.some((c) => c.id === b));
  assert.equal(svc.status(b).status, 'RUNNING');
  g.gates.get(b).resolve({ ok: true, text: 'b done' });
  const wb = await svc.wait(b, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(wb.task.status, 'COMPLETE');
  assert.equal(g.calls.length, 2);
});

test('two parallel children on disjoint scopes both run at once under concurrency 2', async () => {
  const g = gatedRunner();
  const svc = createSubagentService({ dir: freshDir(), concurrency: 2, runner: g.runner });
  const a = (await svc.spawn({ role: 'worker', ...MANIFEST, scope: { paths: ['C:/work/a'] } })).task.id;
  const b = (await svc.spawn({ role: 'worker', ...MANIFEST, scope: { paths: ['C:/work/b'] } })).task.id;
  await until(() => g.calls.length === 2);
  assert.equal(svc.status(a).status, 'RUNNING');
  assert.equal(svc.status(b).status, 'RUNNING');
  const sa = g.calls.find((c) => c.id === a).scope.paths;
  const sb = g.calls.find((c) => c.id === b).scope.paths;
  assert.equal(sa.some((p) => sb.includes(p)), false, 'the two scopes are disjoint');
  g.gates.get(a).resolve({ ok: true, text: 'a' });
  g.gates.get(b).resolve({ ok: true, text: 'b' });
  const done = await Promise.all([svc.wait(a, { timeoutMs: 1500 }), svc.wait(b, { timeoutMs: 1500 })]);
  assert.deepEqual(done.map((d) => d.task.status), ['COMPLETE', 'COMPLETE']);
});

test('a failing runner fails the task and keeps the error', async () => {
  const svc = createSubagentService({ dir: freshDir(), runner: async () => { throw new Error('BOOM'); } });
  const id = (await svc.spawn({ role: 'verifier', ...MANIFEST })).task.id;
  const done = await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(done.task.status, 'FAILED');
  assert.equal(done.task.error, 'BOOM');
  assert.equal(done.task.text, null);
});

test('stop cancels a queued task and a running task; a late result cannot overwrite CANCELLED', async () => {
  const g = gatedRunner();
  const svc = createSubagentService({ dir: freshDir(), concurrency: 1, runner: g.runner });
  const a = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  const b = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  await until(() => g.calls.some((c) => c.id === a));
  const stopB = await svc.stop(b);
  assert.equal(stopB.ok === true || stopB.task.ok === true, true);
  assert.equal(svc.status(b).status, 'CANCELLED');
  const stopA = await svc.stop(a);
  assert.equal(svc.status(a).status, 'CANCELLED');
  assert.equal(g.signals.get(a).aborted, true, 'the runner sees its abort signal');
  g.gates.get(a).resolve({ ok: true, text: 'late result' });
  await tick(25);
  assert.equal(svc.status(a).status, 'CANCELLED', 'a late result never overwrites CANCELLED');
  assert.equal(svc.status(a).text, null);
  assert.equal((await svc.stop(a)).ok, false, 'stopping a terminal task is refused');
});

test('send continues a finished task in the same record and the runner receives prior text and the message', async () => {
  const calls = [];
  const svc = createSubagentService({
    dir: freshDir(),
    runner: async (task, ctx) => {
      calls.push({ attempt: ctx.attempt, prior: task.text, messages: task.messages.map((m) => m.message) });
      return { ok: true, text: ctx.attempt === 1 ? 'first result' : 'second result' };
    },
  });
  const id = (await svc.spawn({ role: 'explore', ...MANIFEST })).task.id;
  await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  const busy = await svc.send(id, { message: 'keep going' });
  const done = await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(busy.ok, true);
  assert.equal(done.task.status, 'COMPLETE');
  assert.equal(done.task.text, 'second result');
  assert.equal(done.task.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].attempt, 2);
  assert.equal(calls[1].prior, 'first result', 'the follow-up sees the task own prior result');
  assert.deepEqual(calls[1].messages, ['keep going']);
  assert.equal(svc.status(id).attempts, 2);
  assert.equal((await svc.send(id, { message: '' })).error, 'MESSAGE_REQUIRED');
});

test('send refuses a running task (no steering yet) with SUBAGENT_BUSY', async () => {
  const g = gatedRunner();
  const svc = createSubagentService({ dir: freshDir(), runner: g.runner });
  const id = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  await until(() => g.calls.some((c) => c.id === id));
  const r = await svc.send(id, { message: 'steer' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'SUBAGENT_BUSY');
  g.gates.get(id).resolve({ ok: true, text: 'done' });
  await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
});

test('completion events are appended to the log and subscribers are notified', async () => {
  const dir = freshDir();
  const svc = createSubagentService({ dir, runner: async () => ({ ok: true, text: 'ok' }) });
  const seen = [];
  const off = svc.onEvent((e) => seen.push(e));
  const id = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  await until(() => seen.some((e) => e.type === 'subagent.completed' && e.task_id === id));
  off();
  const lines = fs.readFileSync(path.join(dir, 'events.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  assert.ok(lines.some((e) => e.type === 'subagent.completed' && e.task_id === id && e.role === 'worker'));
});

test('a restart marks a RUNNING task interrupted and a later start runs the queued one', async () => {
  const dir = freshDir();
  const g1 = gatedRunner();
  const svc1 = createSubagentService({ dir, concurrency: 1, runner: g1.runner });
  const a = (await svc1.spawn({ role: 'worker', ...MANIFEST })).task.id;
  const b = (await svc1.spawn({ role: 'explore', ...MANIFEST })).task.id;
  await until(() => g1.calls.some((c) => c.id === a));
  assert.equal(svc1.status(a).status, 'RUNNING');
  assert.equal(svc1.status(b).status, 'QUEUED');
  const svc2 = createSubagentService({ dir, concurrency: 1, runner: async () => ({ ok: true, text: 'recovered run' }) });
  assert.equal(svc2.status(a).status, 'FAILED');
  assert.equal(svc2.status(a).error, 'SUBAGENT_INTERRUPTED');
  assert.equal(svc2.status(b).status, 'QUEUED', 'a queued task survives the restart');
  svc2.start();
  const done = await svc2.wait(b, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(done.task.status, 'COMPLETE');
  assert.equal(done.task.text, 'recovered run');
  assert.equal(svc2.list().length, 2);
});

test('an ENGINE_BUSY outcome requeues the task until the engine is free instead of failing it', async () => {
  let n = 0;
  const svc = createSubagentService({
    dir: freshDir(), busyRetryMs: 5,
    runner: async () => { n += 1; if (n < 3) return { ok: false, error: 'ENGINE_BUSY', busy: true }; return { ok: true, text: 'after busy' }; },
  });
  const id = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  const done = await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(done.task.status, 'COMPLETE');
  assert.equal(done.task.text, 'after busy');
  assert.equal(done.task.busy_retries, 2);
  assert.equal(done.task.attempts, 3);
  assert.equal(n, 3);
  svc.close();
});

test('busy requeues are bounded and end as FAILED ENGINE_BUSY', async () => {
  let n = 0;
  const svc = createSubagentService({
    dir: freshDir(), busyRetryMs: 5, maxBusyRetries: 2,
    runner: async () => { n += 1; return { ok: false, error: 'ENGINE_BUSY' }; },
  });
  const id = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  const done = await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
  assert.equal(done.task.status, 'FAILED');
  assert.equal(done.task.error, 'ENGINE_BUSY');
  assert.equal(done.task.busy_retries, 2);
  assert.equal(n, 3);
  svc.close();
});

test('wait times out honestly without touching the task', async () => {
  const g = gatedRunner();
  const svc = createSubagentService({ dir: freshDir(), runner: g.runner });
  const id = (await svc.spawn({ role: 'worker', ...MANIFEST })).task.id;
  await until(() => g.calls.some((c) => c.id === id));
  const w = await svc.wait(id, { timeoutMs: 30, pollMs: 5 });
  assert.equal(w.timed_out, true);
  assert.equal(w.task.status, 'RUNNING');
  g.gates.get(id).resolve({ ok: true, text: 'done' });
  await svc.wait(id, { timeoutMs: 1500, pollMs: 5 });
});
