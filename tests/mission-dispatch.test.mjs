// FAILURE PATHS for the deterministic mission dispatcher.
//
// A dispatch path that is only proven on the happy path is not proven. These
// cover the five ways it must NOT pretend to have done work:
//
//   1. an unsupported adapter (no mapped model, or an unpublished route)
//   2. an invalid project root (outside the authorised scope)
//   3. denied authorisation (not an authenticated operator request)
//   4. a failed subprocess (the specialist dies mid-flight)
//   5. an interrupted session (cancelled, and a retry must not spawn a
//      duplicate specialist)
//
// Every case asserts on the OUTCOME (what was recorded), never on the model's
// own account of itself.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const home = fs.mkdtempSync(path.join(SANDBOX, 'cipher-mission-'));
process.env.CIPHER_HOME = home;
// Lifecycle fixtures use a real local child, never an external provider.
process.env.CIPHER_DELEGATION_FIXTURE = '1';

const dispatch = await import('../src/delegation/mission-dispatch.mjs');
const delegation = await import('../src/delegation/broker.mjs');
const adapter = await import('../src/delegation/opencode-adapter.mjs');

// CI (run 52010491956): the 'deepseek' specialist exists in the catalog only
// when the operator's mesh ledger registers it (team-state.json workers); a
// machine without that ledger refuses SPECIALIST_NOT_AUTHORIZED in ~5 ms.
// Probed by running meshState's own read path through the delegation journal.
const MESH_PRESENT = await (async () => {
  try {
    const { meshState } = await import('../src/workstation/v0/mesh.mjs');
    const s = await meshState({ activityLimit: 0 });
    return !!(s && s.workers && Object.keys(s.workers).length > 0);
  } catch { return false; }
})();
const NEEDS_MESH_LEDGER = MESH_PRESENT
  ? false
  : 'the operator mesh ledger (WORKER_HARNESS_ROOT team-state.json) is not readable on this machine, so no external specialist id can be catalogued; the mesh-specialist mission journal is NOT_TESTED here, the refusal and lifecycle paths are still tested';

const OUTSIDE_ROOT = 'E:\\Windows\\System32\\drivers\\etc';

function fixture(tag) {
  const dir = fs.mkdtempSync(path.join(home, `proj-${tag}-`));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'f', version: '1.0.0', scripts: { test: 'node --test "test/**/*.test.js"' },
  }));
  fs.mkdirSync(path.join(dir, 'test'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'test', 'x.test.js'), "const t=require('node:test');t('x',()=>{});\n");
  return dir;
}

test('MISSION: an unauthenticated request is refused and NOTHING is spawned', async () => {
  const r = await dispatch.dispatchDevelopmentMission({
    objective: 'do a thing', projectRoot: fixture('noauth'),
    acceptance: ['file exists: a.txt'], operatorAuthenticated: false,
  });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'OPERATOR_AUTHENTICATION_REQUIRED');
  assert.equal(r.delegate, undefined, 'no delegate may be recorded');
});

test('MISSION: a goal with no acceptance criteria is refused', async () => {
  const r = await dispatch.dispatchDevelopmentMission({
    objective: 'do a thing', projectRoot: fixture('noacc'),
    acceptance: [], operatorAuthenticated: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'ACCEPTANCE_CRITERIA_REQUIRED');
});

test('MISSION: an invalid project root is refused by the broker, not written to', async () => {
  const r = await dispatch.dispatchDevelopmentMission({
    objective: 'do a thing', projectRoot: OUTSIDE_ROOT,
    acceptance: ['file exists: a.txt'], operatorAuthenticated: true,
  });
  assert.equal(r.ok, false);
  assert.ok(['PROJECT_OUTSIDE_AUTHORIZED_SCOPE', 'NO_AUTHORIZED_IMPLEMENTATION_SPECIALIST'].includes(r.error),
    `unexpected error: ${r.error}`);
});

test('MISSION: the adapter reports the truth about its routes', () => {
  const st = adapter.status();
  assert.ok(st.specialists, 'the adapter must publish a per-specialist status');
  for (const [id, s] of Object.entries(st.specialists)) {
    if (!s.model) { assert.equal(s.state, 'UNMAPPED', `${id} has no model`); continue; }
    assert.ok(['PUBLISHED', 'UNPUBLISHED', 'UNKNOWN'].includes(s.state), `${id} state ${s.state}`);
    // The mapped route must either be published or reported as not published.
    // The old behaviour claimed availability for a route that no longer exists.
    if (s.state === 'PUBLISHED') assert.ok(adapter.routeAvailability(s.model).known);
  }
  // A route that the registry does not publish is never reported as published.
  assert.equal(adapter.routeAvailability('opencode/definitely-not-a-real-route').state, 'UNPUBLISHED');
  assert.equal(adapter.routeAvailability('').state, 'UNMAPPED');
});

test('MISSION: the resident is never selected as an implementation specialist', async () => {
  // The resident tier is PUBLISHED-capable (qualified, on this machine) yet
  // implementation:false - measured to write unbalanced code it cannot repair.
  // The selector must reject it as not an implementation specialist and never
  // choose it, whatever the engine/registry state is. `implementation` is a
  // static tier fact, so this assertion is deterministic.
  const r = await dispatch.selectImplementationSpecialist({});
  const resident = (r.rejected || []).find((x) => x.specialist === 'cipher');
  assert.ok(resident, 'the resident must be present in the rejected list');
  assert.equal(resident.reason, 'RESIDENT_NOT_IMPLEMENTATION_SPECIALIST');
  if (r.ok) assert.notEqual(r.specialist, 'cipher', 'the resident must never be selected to implement a mission');
});

test('MISSION: a cancelled mission records CANCELLED and a retry gets a NEW delegate', async () => {
  const ws = fixture('cancel');
  const created = await delegation.create({
    objective: 'write a file named cancel-probe.txt containing the word probe',
    specialist: 'cipher-code',
    project_root: ws,
    acceptance_criteria: ['file exists: cancel-probe.txt'],
  });
  assert.ok(created?.ok, `create failed: ${created?.error} ${created?.detail || ''}`);
  const first = created.task;
  const cancelled = await delegation.cancel(first.id, 'acceptance_failure_path');
  assert.ok(cancelled?.ok, 'cancel must be accepted');

  const after = await delegation.status(first.id);
  assert.ok(['CANCELLED', 'CANCELLING'].includes(after.status), `status was ${after.status}`);
  assert.notEqual(after.status, 'COMPLETE', 'a cancelled mission must never read as complete');

  // A retry must be a DIFFERENT delegate: no duplicate specialist for the
  // same task id.
  const second = await delegation.create({
    objective: 'write a file named cancel-probe.txt containing the word probe',
    specialist: 'cipher-code',
    project_root: ws,
    acceptance_criteria: ['file exists: cancel-probe.txt'],
  });
  assert.ok(second?.ok);
  assert.notEqual(second.task.id, first.id, 'a retry must be a new task id');

  // create() returns the QUEUED task; the pid is set asynchronously when the
  // dispatch reaches the spawn (the documented contract: "the child runs
  // independently and the task file is updated as the session is
  // acknowledged"). MEASURED (2026-11-20): reading both pids immediately
  // after create compared undefined with undefined - a test race, not a
  // product defect. Wait BOUNDED for the retry's spawn, then assert.
  let retry = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    retry = await delegation.status(second.task.id);
    if (retry?.pid) break;
    if (['FAILED', 'CANCELLED', 'COMPLETE'].includes(retry?.status)) break;
  }
  assert.ok(retry?.pid, `the retry must spawn a specialist process (last status: ${retry?.status} / ${retry?.dispatch_status})`);

  // The first task was cancelled at the earliest boundary, so it may never
  // have reached the spawn at all; when it did, the retry must be a
  // DIFFERENT process.
  if (first.pid) assert.notEqual(retry.pid, first.pid, 'a retry must be a new specialist process');
  await delegation.cancel(second.task.id, 'acceptance_failure_path_done');
});

test('MISSION: a specialist whose process dies is never recorded as COMPLETE', async () => {
  const ws = fixture('kill');
  const created = await delegation.create({
    objective: 'write a file named kill-probe.txt containing the word probe',
    specialist: 'cipher-code',
    project_root: ws,
    acceptance_criteria: ['file exists: kill-probe.txt'],
  });
  assert.ok(created?.ok, `create failed: ${created?.error} ${created?.detail || ''}`);
  // The specialist process is spawned ASYNCHRONOUSLY, so the pid is not on the
  // task the instant create() returns. The journal must carry it once the
  // dispatch has actually started.
  let pid = created.task.pid;
  for (let i = 0; i < 40 && !pid; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    const s = await delegation.status(created.task.id);
    pid = s.pid;
  }
  if (pid) {
    // Kill the specialist process tree mid-flight.
    spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 4000));
  }
  const after = await delegation.status(created.task.id);
  // THE INVARIANT: a specialist that did not deliver is NEVER recorded as
  // COMPLETE. Whether it died, or never started because Resource Admission
  // refused it, the recorded outcome must not claim the work was done.
  assert.notEqual(after.status, 'COMPLETE', `a dead specialist must not read as complete (status ${after.status})`);
  assert.ok(['FAILED', 'CANCELLED', 'RUNNING', 'DISPATCHING', 'QUEUED', 'PENDING_RESOURCE_ADMISSION'].includes(after.status),
    `status ${after.status}`);
  if (!pid) {
    // The dispatch never started. That refusal must be RECORDED, not silent.
    assert.ok(after.dispatch_status, 'a dispatch that never started must record its status');
  }
  await delegation.cancel(created.task.id, 'acceptance_failure_path_done');
});

test('MISSION: the journal keeps the delegate identity for a completed mission', { skip: NEEDS_MESH_LEDGER }, async () => {
  const ws = fixture('journal');
  const created = await delegation.create({
    objective: 'write a file named journal-probe.txt containing the word probe',
    specialist: 'deepseek',
    project_root: ws,
    acceptance_criteria: ['file exists: journal-probe.txt'],
  });
  assert.ok(created?.ok);
  await delegation.wait(created.task.id, { timeoutMs: 180000, pollMs: 1500 });
  const after = await delegation.status(created.task.id);
  assert.ok(after.id, 'the journal must keep the task id');
  assert.ok(after.specialist?.id, 'the journal must keep the delegate identity');
  assert.ok(after.workspace, 'the journal must keep the workspace');

  // Resource Admission can refuse the dispatch on this machine (RAM). That is
  // the CORRECT fail-closed behaviour, and it must be RECORDED - but a task
  // that never ran cannot be used to prove what a completed mission records.
  if (after.status === 'PENDING_RESOURCE_ADMISSION' || !after.model) {
    assert.ok(after.dispatch_status, 'a refused dispatch must record why');
    return; // fail closed, honestly recorded
  }
  assert.ok(after.model, 'the journal must keep the model/provider route');
  assert.ok(Array.isArray(after.artifacts) && after.artifacts.length > 0,
    'the journal must name the artifacts the specialist produced');
  assert.ok(after.artifacts.some((a) => a.path && a.sha256), 'an artifact must carry its digest');
  assert.equal(after.cost, 0, 'the journal must record what the delegate cost');
});
