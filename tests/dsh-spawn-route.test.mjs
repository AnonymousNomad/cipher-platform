import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_DSH_HOME = path.join(os.tmpdir(), 'definitely-missing-dsh-home');
const adapter = await import(pathToFileURL('E:/pc-manager/src/delegation/specialist-adapter.mjs').href);
const dsh = await import(pathToFileURL('E:/pc-manager/src/delegation/dsh-adapter.mjs').href);

test('dsh: the resumed harness launches from its recorded cwd while add-dir stays scratch', () => {
  const workspace = path.join(os.tmpdir(), 'dsh-mission');
  const task = { specialist: { id: 'ds-41' }, workspace };
  assert.equal(dsh.launchCwdFor(task), 'C:/NomadicLabs/crew-mesh');
  assert.equal(task.workspace, workspace);
});

test('dsh: completed is a successful terminal reason, not an adapter error', () => {
  assert.equal(dsh.isDshCompletionReason('completed'), true);
  assert.equal(dsh.isDshCompletionReason('complete'), true);
  assert.equal(dsh.isDshCompletionReason('stop'), true);
  assert.equal(dsh.isDshCompletionReason('error'), false);
  assert.equal(dsh.isDshCompletionReason('cancelled'), false);
});

test('DS-41 spawn is handled by the DSH adapter, never the external model registry', () => {
  const events = [];
  const handle = adapter.spawnTask({
    task: {
      id: 'child-test-dsh-route',
      specialist: { id: 'ds-41' },
      objective: 'route-only test; do not launch the harness',
      workspace: path.join(os.tmpdir(), 'dsh-route-test'),
      acceptance_criteria: [],
    },
    onEvent: (event) => events.push(event),
  });
  assert.equal(handle.pid, null);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'error');
  assert.equal(events[0].error, 'DSH_EXECUTABLE_MISSING');
});
