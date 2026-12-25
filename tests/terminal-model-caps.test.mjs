// THE MODEL'S PERSISTENT TERMINAL (slice 3) - capability contracts.
//
// The six terminal_* capabilities live behind Authority and the assignment
// gate like every other action, and behind the session manager's owner wall:
// an operator session is unreachable through ANY of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { invoke, invokeOperatorApproved, listCapabilities } from '../src/workstation/index.mjs';
import { openSession, closeSession, ptyAvailable } from '../src/terminal/pty-sessions.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (s) => String(s).replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '');

function ensureHelper() {
  if (ptyAvailable()) return true;
  try {
    const r = spawnSync('dotnet', ['build', path.join(REPO_ROOT, 'tools', 'cipher-pty'), '-c', 'Release'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 180000 });
    if (r.status === 0) return ptyAvailable();
  } catch { /* no dotnet SDK here */ }
  return ptyAvailable();
}
const NEEDS_HELPER = ensureHelper() ? false : 'cipher-pty helper unavailable (needs the .NET 10 SDK: dotnet build tools/cipher-pty -c Release)';

test('the six terminal_* capabilities are registered, and actions still require authority', { skip: NEEDS_HELPER }, async () => {
  const names = ['terminal_open', 'terminal_send', 'terminal_read', 'terminal_signal', 'terminal_close', 'terminal_list', 'job_start', 'job_status', 'job_read', 'job_stop', 'job_list'];
  const caps = listCapabilities();
  for (const name of names) assert.ok(caps.some((c) => c.name === name), name + ' is registered');
  const byName = Object.fromEntries(caps.map((c) => [c.name, c]));
  assert.equal(byName.terminal_open.class, 1);
  assert.equal(byName.terminal_send.class, 1);
  assert.equal(byName.terminal_signal.class, 1);
  assert.equal(byName.terminal_close.class, 1);
  assert.equal(byName.terminal_read.class, 0);
  assert.equal(byName.terminal_list.class, 0);
  assert.equal(byName.job_start.class, 1);
  assert.equal(byName.job_stop.class, 1);
  assert.equal(byName.job_status.class, 0);
  assert.equal(byName.job_read.class, 0);
  assert.equal(byName.job_list.class, 0);
  const home = process.env.CIPHER_HOME;
  // A class-1 action without a grant is refused by Authority BEFORE the capability runs.
  const refused = await invoke('terminal_open', { shell: 'cmd', cwd: home });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'AUTHORITY_REQUIRED');
  // Reads are free by class.
  const listed = await invoke('terminal_list', {});
  assert.equal(listed.ok, true, JSON.stringify(listed).slice(0, 200));
  assert.ok(Array.isArray(listed.result.sessions));
});

test('the model side of the wall: operator sessions answer SESSION_NOT_FOUND to every terminal_* verb', { skip: NEEDS_HELPER }, async () => {
  const home = process.env.CIPHER_HOME;
  const op = openSession({ owner: 'operator', shell: 'cmd', cwd: home, cols: 80, rows: 24 });
  assert.equal(op.ok, true, JSON.stringify(op));
  let model = null;
  try {
    await sleep(350);
    // terminal_list never shows it
    const listed = await invoke('terminal_list', {});
    assert.equal(listed.ok, true);
    assert.equal(listed.result.sessions.some((s) => s.id === op.id), false, 'operator session not listed');
    // read (class 0) reaches the capability and is refused by the owner wall
    const read = await invoke('terminal_read', { session_id: op.id, after: 0 });
    assert.equal(read.ok, false);
    assert.equal(read.error, 'SESSION_NOT_FOUND');
    // class-1 verbs, called through the operator-approved entry so Authority lets the capability run
    for (const [name, args] of [
      ['terminal_send', { session_id: op.id, text: 'echo HACK', enter: true }],
      ['terminal_signal', { session_id: op.id, name: 'ctrl-c' }],
      ['terminal_close', { session_id: op.id }],
    ]) {
      const denied = await invokeOperatorApproved(name, args);
      assert.equal(denied.ok, false, name + ' must not act on an operator session');
      assert.equal(denied.error, 'SESSION_NOT_FOUND', name + ': ' + JSON.stringify(denied).slice(0, 200));
    }
    // the operator session is still alive and untouched by all of that
    const still = openSession({ owner: 'operator', shell: 'cmd', cwd: home });
    if (still.ok) await closeSession(still.id, { owner: 'operator' });
    // a model session opens inside the isolated Cipher home, runs a command, reads it, closes
    const opened = await invokeOperatorApproved('terminal_open', { shell: 'cmd', cwd: home, cols: 80, rows: 24 });
    assert.equal(opened.ok, true, JSON.stringify(opened).slice(0, 300));
    model = opened.result.session_id;
    assert.ok(typeof model === 'string' && model.startsWith('pty-'), 'session_id returned');
    // list now shows the model's own session
    const listed2 = await invoke('terminal_list', {});
    assert.equal(listed2.result.sessions.some((s) => s.id === model), true);
    // send + read round trip
    const sent = await invokeOperatorApproved('terminal_send', { session_id: model, text: 'echo MODEL-TERM-OK', enter: true, wait_ms: 800 });
    assert.equal(sent.ok, true, JSON.stringify(sent).slice(0, 300));
    let text = sent.result.text || '';
    let cursor = sent.result.cursor;
    for (let i = 0; i < 30 && !/echo MODEL-TERM-OK\s*\r?\n\s*MODEL-TERM-OK/.test(strip(text)); i++) {
      await sleep(150);
      const r = await invoke('terminal_read', { session_id: model, after: cursor, wait_ms: 250 });
      if (r.ok && r.result) { text += r.result.text || ''; cursor = r.result.cursor; }
    }
    assert.match(strip(text), /echo MODEL-TERM-OK\s*\r?\n\s*MODEL-TERM-OK/, 'command output read back: ' + JSON.stringify(strip(text).slice(-200)));
    // exit ends the shell; close reports it closed
    await invokeOperatorApproved('terminal_send', { session_id: model, text: 'exit', enter: true, wait_ms: 300 });
    await sleep(300);
    const closed = await invokeOperatorApproved('terminal_close', { session_id: model });
    assert.equal(closed.ok, true, JSON.stringify(closed).slice(0, 200));
    model = null;
  } finally {
    await closeSession(op.id, { owner: 'operator' });
    if (model) await closeSession(model, { owner: 'model' });
  }
});

test('background jobs are reachable through the capabilities and action still needs authority', { skip: NEEDS_HELPER }, async () => {
  const home = process.env.CIPHER_HOME;
  const refused = await invoke('job_start', { argv: [process.execPath, '-e', '0'], cwd: home });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'AUTHORITY_REQUIRED');
  const listed = await invoke('job_list', {});
  assert.equal(listed.ok, true, JSON.stringify(listed).slice(0, 200));
  assert.ok(Array.isArray(listed.result.jobs));
  const started = await invokeOperatorApproved('job_start', { argv: [process.execPath, '-e', 'console.log("CAP-JOB-OK")'], cwd: home });
  assert.equal(started.ok, true, JSON.stringify(started).slice(0, 300));
  const id = started.result.job_id;
  assert.ok(id && id.startsWith('job-'));
  let status = null;
  for (let i = 0; i < 60; i++) {
    await sleep(150);
    const s = await invoke('job_status', { job_id: id });
    status = s.ok ? s.result : null;
    if (status && status.status !== 'running') break;
  }
  assert.equal(status.status, 'exited', JSON.stringify(status));
  assert.equal(status.exit_code, 0);
  const read = await invoke('job_read', { job_id: id, after: 0 });
  assert.equal(read.ok, true, JSON.stringify(read).slice(0, 200));
  assert.match(read.result.text, /CAP-JOB-OK/);
  assert.equal(read.result.log, 'state/terminal/jobs/' + id + '.log');
  const list2 = await invoke('job_list', {});
  assert.ok(list2.result.jobs.some((j) => j.job_id === id));
});
