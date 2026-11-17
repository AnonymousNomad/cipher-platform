import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  projectDelegationRuntimeOwner,
  readDelegationSnapshot,
} from '../src/continuity/delegation-snapshot.mjs';
import { readOnlySnapshot } from '../src/delegation/broker.mjs';

const id = 'child-12345678-1234-1234-1234-123456789abc';
const NOW = Date.parse('2026-11-06T12:02:00.000Z');

function runtimeOwner(overrides = {}) {
  return {
    source: 'DELEGATION_ACTIVE_HANDLE',
    status: 'ACTIVE',
    ownerTaskId: id,
    ownerKind: 'CHILD_PROCESS',
    ownerPid: 3456,
    processPid: 3456,
    processAlive: true,
    observedAt: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function tempDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-snapshot-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function writeTask(directory, taskId = id, extra = {}) {
  const file = path.join(directory, `${taskId}.json`);
  fs.writeFileSync(file, JSON.stringify({
    schema: 'cipher-delegation/1',
    id: taskId,
    status: 'RUNNING',
    pid: 3456,
    dispatch_status: 'SESSION_ACKNOWLEDGED',
    created_at: '2026-11-06T12:00:00.000Z',
    updated_at: '2026-11-06T12:01:00.000Z',
    objective: 'must not be returned',
    result: null,
    verification: null,
    project_git_identity: { head: 'a'.repeat(40) },
    credentials: { token: 'must not be returned' },
    ...extra,
  }), 'utf8');
  return file;
}

test('reads a bounded sanitized view and binds it to exact persisted bytes', (t) => {
  const directory = tempDirectory(t);
  const file = writeTask(directory);
  const bytes = fs.readFileSync(file);
  const before = crypto.createHash('sha256').update(bytes).digest('hex');
  const result = readDelegationSnapshot({ directory });

  assert.equal(result.ok, true);
  assert.equal(result.status, 'OBSERVED');
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].persistedStatus, 'RUNNING');
  assert.equal(result.tasks[0].continuity.classification, 'UNKNOWN');
  assert.equal(result.tasks[0].continuity.safeToResume, false);
  assert.equal(result.tasks[0].sourceSha256, before);
  assert.equal('objective' in result.tasks[0], false);
  assert.equal('credentials' in result.tasks[0], false);
  assert.equal(JSON.stringify(result).includes('must not be returned'), false);
  assert.deepEqual(fs.readFileSync(file), bytes);
});

test('canonical delegation owner exposes the same read-only projection without reconciliation', (t) => {
  const directory = tempDirectory(t);
  const file = writeTask(directory);
  const before = fs.readFileSync(file);
  const result = readOnlySnapshot({ directory });
  assert.equal(result.ok, true);
  assert.equal(result.tasks[0].id, id);
  assert.deepEqual(fs.readFileSync(file), before);
});

test('missing delegation storage is UNKNOWN and is not created', (t) => {
  const directory = path.join(tempDirectory(t), 'missing');
  const result = readDelegationSnapshot({ directory });
  assert.equal(result.ok, false);
  assert.equal(result.status, 'UNKNOWN');
  assert.equal(result.reason, 'DELEGATION_STORE_MISSING');
  assert.equal(fs.existsSync(directory), false);
});

test('corrupt, oversized, or identity-mismatched records fail closed', (t) => {
  const directory = tempDirectory(t);
  fs.writeFileSync(path.join(directory, `${id}.json`), '{broken', 'utf8');
  const otherId = 'child-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  writeTask(directory, otherId, { id });
  const oversizedId = 'child-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  fs.writeFileSync(path.join(directory, `${oversizedId}.json`), 'x'.repeat(128), 'utf8');

  const result = readDelegationSnapshot({ directory, maxFileBytes: 64 });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'UNKNOWN');
  assert.equal(result.tasks.length, 0);
  assert.equal(result.invalidCount, 3);
});

test('unknown status remains UNKNOWN and is never promoted from result fields', (t) => {
  const directory = tempDirectory(t);
  writeTask(directory, id, { status: 'DONE', result: { text: 'complete' }, verification: { passed: true } });

  const result = readDelegationSnapshot({ directory });
  assert.equal(result.status, 'UNKNOWN');
  assert.equal(result.tasks[0].persistedStatus, 'UNKNOWN');
  assert.equal(result.tasks[0].resultPresent, true);
  assert.equal(result.tasks[0].verificationRecordPresent, true);
});

test('classifies active only when the current owner and process handle match the persisted task', (t) => {
  const directory = tempDirectory(t);
  const file = writeTask(directory);
  const before = fs.readFileSync(file);
  const result = readDelegationSnapshot({
    directory,
    runtimeOwners: { [id]: runtimeOwner() },
    now: NOW,
  });
  const continuity = result.tasks[0].continuity;
  assert.equal(continuity.classification, 'ACTIVE');
  assert.equal(continuity.liveOwnerMatched, true);
  assert.equal(continuity.action, 'NONE_INSPECTION_ONLY');
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(Object.hasOwn(result.tasks[0], 'runtime'), false);
  assert.equal(JSON.stringify(result).includes('ownerPid'), false);
  assert.equal(JSON.stringify(result).includes('processPid'), false);
});

test('classifies a current local Resident operation without treating it as a child process', (t) => {
  const directory = tempDirectory(t);
  const file = writeTask(directory, id, { pid: null });
  const before = fs.readFileSync(file);
  const controller = new AbortController();
  const runtime = projectDelegationRuntimeOwner(id, { kind: 'local-resident', controller }, new Date(NOW).toISOString());
  const result = readDelegationSnapshot({ directory, runtimeOwners: { [id]: runtime }, now: NOW });
  const continuity = result.tasks[0].continuity;

  assert.equal(continuity.classification, 'ACTIVE');
  assert.equal(continuity.liveOwnerMatched, true);
  assert.equal(continuity.environmentIdentity, 'UNKNOWN');
  assert.equal(continuity.safeToResume, false);
  assert.equal(continuity.action, 'NONE_INSPECTION_ONLY');
  assert.equal(continuity.reasonCodes.includes('CURRENT_TASK_BOUND_LOCAL_RESIDENT_HANDLE_MATCHED'), true);
  assert.equal(JSON.stringify(result).includes('localOperationActive'), false);
  assert.equal(JSON.stringify(result).includes('controller'), false);
  assert.equal(Object.hasOwn(result.tasks[0].continuity, 'ownerPid'), false);
  assert.equal(Object.hasOwn(result.tasks[0].continuity, 'processPid'), false);
  assert.deepEqual(fs.readFileSync(file), before);
});

test('aborted, mismatched, stale, or process-shaped local Resident owners fail closed', (t) => {
  const directory = tempDirectory(t);
  writeTask(directory, id, { pid: null });
  const controller = new AbortController();
  const active = () => projectDelegationRuntimeOwner(id, { kind: 'local-resident', controller }, new Date(NOW).toISOString());
  const cases = [
    [() => { controller.abort(); return active(); }, 'LIVE_LOCAL_RESIDENT_OWNER_NOT_PROVEN'],
    [() => ({ ...active(), ownerTaskId: 'child-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }), 'LIVE_LOCAL_RESIDENT_OWNER_NOT_PROVEN'],
    [() => ({ ...active(), observedAt: '2026-11-06T11:00:00.000Z' }), 'FRESH_LOCAL_RESIDENT_OWNER_OBSERVATION_UNAVAILABLE'],
    [() => ({ ...active(), ownerKind: 'CHILD_PROCESS' }), 'LIVE_PROCESS_OWNER_NOT_PROVEN'],
  ];

  for (const [makeOwner, reason] of cases) {
    const result = readDelegationSnapshot({ directory, runtimeOwners: { [id]: makeOwner() }, now: NOW });
    const continuity = result.tasks[0].continuity;
    assert.equal(continuity.classification, 'UNKNOWN');
    assert.equal(continuity.liveOwnerMatched, false);
    assert.equal(continuity.reasonCodes.includes(reason), true);
    assert.equal(continuity.safeToResume, false);
  }

  const processId = 'child-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  writeTask(directory, processId, { pid: 3456 });
  const processShapedTask = readDelegationSnapshot({
    directory,
    runtimeOwners: { [processId]: projectDelegationRuntimeOwner(processId, { kind: 'local-resident', controller: new AbortController() }, new Date(NOW).toISOString()) },
    now: NOW,
  }).tasks.find((task) => task.id === processId).continuity;
  assert.equal(processShapedTask.classification, 'UNKNOWN');
  assert.equal(processShapedTask.liveOwnerMatched, false);
});

test('runtime owner projection redacts handles and distinguishes local from child execution', () => {
  const controller = new AbortController();
  const local = projectDelegationRuntimeOwner(id, {
    kind: 'local-resident',
    controller,
    model: 'private-model-name',
    context: 'private-context',
  }, new Date(NOW).toISOString());
  assert.deepEqual(local, {
    source: 'DELEGATION_ACTIVE_HANDLE',
    status: 'ACTIVE',
    ownerTaskId: id,
    ownerKind: 'LOCAL_RESIDENT',
    ownerPid: null,
    processPid: null,
    processAlive: false,
    localOperationActive: true,
    observedAt: new Date(NOW).toISOString(),
  });
  assert.equal(JSON.stringify(local).includes('private-model-name'), false);
  assert.equal(JSON.stringify(local).includes('private-context'), false);

  const aborted = new AbortController();
  aborted.abort();
  assert.equal(projectDelegationRuntimeOwner(id, { kind: 'local-resident', controller: aborted }, new Date(NOW).toISOString()).localOperationActive, false);
  assert.equal(projectDelegationRuntimeOwner(id, { kind: 'local-resident' }, new Date(NOW).toISOString()).localOperationActive, false);
});

test('missing, mismatched, or stale process ownership never promotes RUNNING to ACTIVE or INTERRUPTED', (t) => {
  const directory = tempDirectory(t);
  writeTask(directory);
  const cases = [
    [null, 'FRESH_PROCESS_OWNER_OBSERVATION_UNAVAILABLE'],
    [runtimeOwner({ ownerTaskId: 'child-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }), 'LIVE_PROCESS_OWNER_NOT_PROVEN'],
    [runtimeOwner({ processPid: 9999 }), 'LIVE_PROCESS_OWNER_NOT_PROVEN'],
    [runtimeOwner({ processAlive: false }), 'LIVE_PROCESS_OWNER_NOT_PROVEN'],
    [runtimeOwner({ observedAt: '2026-11-06T11:00:00.000Z' }), 'FRESH_PROCESS_OWNER_OBSERVATION_UNAVAILABLE'],
  ];
  for (const [owner, reason] of cases) {
    const result = readDelegationSnapshot({
      directory,
      runtimeOwners: owner ? { [id]: owner } : {},
      now: NOW,
    });
    assert.equal(result.tasks[0].continuity.classification, 'UNKNOWN');
    assert.equal(result.tasks[0].continuity.reasonCodes.includes(reason), true);
    assert.equal(result.tasks[0].continuity.safeToResume, false);
  }

  const invalidClock = readDelegationSnapshot({
    directory,
    runtimeOwners: { [id]: runtimeOwner() },
    now: 'invalid-clock',
  });
  assert.equal(invalidClock.tasks[0].continuity.classification, 'UNKNOWN');
  assert.equal(invalidClock.tasks[0].continuity.liveOwnerMatched, false);
});

test('recorded cancellation is INTERRUPTED but completed child text is not verified completion', (t) => {
  const directory = tempDirectory(t);
  const cancelled = 'child-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const completed = 'child-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  writeTask(directory, cancelled, { status: 'CANCELLED', cancelled_at: '2026-11-06T12:01:30.000Z' });
  writeTask(directory, completed, { status: 'COMPLETE', result: { text: 'result exists' }, verification: { result_received: true } });
  const result = readDelegationSnapshot({ directory, now: NOW });
  const byId = new Map(result.tasks.map((task) => [task.id, task.continuity]));
  assert.equal(byId.get(cancelled).classification, 'INTERRUPTED');
  assert.equal(byId.get(cancelled).safeToResume, false);
  assert.equal(byId.get(completed).classification, 'UNKNOWN');
  assert.equal(byId.get(completed).reasonCodes.includes('CHILD_RESULT_NOT_INDEPENDENTLY_VERIFIED'), true);
  assert.equal(byId.get(completed).terminal, undefined);

  const activeAfterCancel = readDelegationSnapshot({
    directory,
    runtimeOwners: { [cancelled]: runtimeOwner({ ownerTaskId: cancelled, ownerPid: 3456, processPid: 3456 }) },
    now: NOW,
  });
  const cancelledContinuity = activeAfterCancel.tasks.find((task) => task.id === cancelled).continuity;
  assert.equal(cancelledContinuity.classification, 'UNKNOWN');
  assert.equal(cancelledContinuity.reasonCodes.includes('PERSISTED_STATE_CONFLICTS_WITH_ACTIVE_OWNER'), true);
});

test('entry and file limits are bounded deterministically', (t) => {
  const directory = tempDirectory(t);
  writeTask(directory);
  const second = 'child-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  writeTask(directory, second);

  const result = readDelegationSnapshot({ directory, limit: 1 });
  assert.equal(result.tasks.length, 1);
  assert.equal(result.status, 'UNKNOWN');
  assert.equal(result.reason, 'TASK_SNAPSHOT_TRUNCATED');
  assert.equal(result.truncated, true);
  assert.equal(result.tasks[0].id, id < second ? id : second);
});
