import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloudTaskClass,
  cloudTaskId,
  cloudTaskReply,
  isCloudTerminalStatus,
  waitForCloudTask,
} from '../src/ui/desktop/cloud-task.mjs';

test('the delegation envelope unwraps result.task.id and legacy task.id', () => {
  assert.equal(cloudTaskId({ result: { task: { id: 'child-nested' } } }), 'child-nested');
  assert.equal(cloudTaskId({ task: { id: 'child-legacy' } }), 'child-legacy');
  assert.equal(cloudTaskId({ result: { ok: false } }), null);
});

test('task replies preserve text objects and terminal result classes', () => {
  assert.equal(cloudTaskReply({ result: { text: 'CLOUD_LIVE_OK' } }), 'CLOUD_LIVE_OK');
  assert.equal(cloudTaskReply({ result: 'plain' }), 'plain');
  assert.equal(cloudTaskReply({}), 'no reply field in the response');
  assert.equal(cloudTaskClass({ status: 'COMPLETE' }), 'ok');
  assert.equal(cloudTaskClass({ status: 'FAILED' }), 'bad');
  assert.equal(cloudTaskClass({ status: 'CANCELLED' }), 'warn');
  assert.equal(isCloudTerminalStatus('COMPLETE'), true);
  assert.equal(isCloudTerminalStatus('RUNNING'), false);
});

test('a queued task is read until its real completion', async () => {
  let calls = 0;
  const task = await waitForCloudTask({
    id: 'child-test',
    pollMs: 0,
    sleep: async () => {},
    read: async () => {
      calls += 1;
      return calls === 1 ? { status: 'RUNNING' } : { status: 'COMPLETE', result: { text: 'CLOUD_LIVE_OK' } };
    },
  });
  assert.equal(calls, 2);
  assert.equal(task.status, 'COMPLETE');
  assert.equal(cloudTaskReply(task), 'CLOUD_LIVE_OK');
});

test('a timeout invokes the bounded cancel hook and never fabricates completion', async () => {
  let cancelled = false;
  await assert.rejects(waitForCloudTask({
    id: 'child-test',
    timeoutMs: 1,
    pollMs: 0,
    sleep: async () => {},
    onTimeout: async () => { cancelled = true; },
    read: async () => ({ status: 'RUNNING' }),
  }), (error) => error.code === 'CLOUD_MISSION_TIMEOUT');
  assert.equal(cancelled, true);
});
