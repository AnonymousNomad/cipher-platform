// WRITE OWNERSHIP - two subagents must not clobber one file.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

const { checkWriteOwnership, releaseTask, writePathsOf, ownerOf } = await import('../src/harness/write-ownership.mjs');

const P = (name) => path.join('E:/work', name);

test('R1: a path another live task owns is refused and the owner is named', () => {
  const first = checkWriteOwnership({ taskId: 'task-a', role: 'worker', tool: 'fs_write', args: { path: P('shared.txt'), text: 'a' } });
  assert.equal(first.ok, true);
  const second = checkWriteOwnership({ taskId: 'task-b', role: 'worker', tool: 'fs_write', args: { path: P('shared.txt'), text: 'b' } });
  assert.equal(second.ok, false);
  assert.equal(second.error, 'SUBAGENT_WRITE_NOT_OWNED');
  assert.equal(second.owner.task_id, 'task-a');
});

test('R2: the owning task may write its own path again', () => {
  const again = checkWriteOwnership({ taskId: 'task-a', role: 'worker', tool: 'fs_patch', args: { path: P('shared.txt') } });
  assert.equal(again.ok, true);
});

test('R3: a different path is not blocked', () => {
  const other = checkWriteOwnership({ taskId: 'task-b', role: 'worker', tool: 'fs_write', args: { path: P('other.txt'), text: 'b' } });
  assert.equal(other.ok, true);
});

test('R4: releasing the owner frees the path', () => {
  const released = releaseTask('task-a');
  assert.ok(released >= 1);
  const after = checkWriteOwnership({ taskId: 'task-b', role: 'worker', tool: 'fs_write', args: { path: P('shared.txt'), text: 'b' } });
  assert.equal(after.ok, true);
});

test('R5: a tool that names no written file is never refused', () => {
  assert.deepEqual(writePathsOf('fs_read', { path: P('shared.txt') }), []);
  const read = checkWriteOwnership({ taskId: 'task-c', role: 'explore', tool: 'fs_read', args: { path: P('shared.txt') } });
  assert.equal(read.ok, true);
});

test('R6: a claim that has seen no write for the lease window is reclaimable', () => {
  const now = Date.now();
  assert.equal(checkWriteOwnership({ taskId: 'task-d', role: 'worker', tool: 'fs_write', args: { path: P('leased.txt') }, now }).ok, true);
  const later = now + 31 * 60 * 1000;
  assert.equal(ownerOf(writePathsOf('fs_write', { path: P('leased.txt') })[0], later), null);
  const reclaim = checkWriteOwnership({ taskId: 'task-e', role: 'worker', tool: 'fs_write', args: { path: P('leased.txt') }, now: later });
  assert.equal(reclaim.ok, true);
});
