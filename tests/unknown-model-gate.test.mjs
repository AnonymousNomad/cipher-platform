// An unknown model is never started.
//
// The roster is the platform's record of which artifacts it knows, and the
// start gate refuses a model it does not name. This tests the RULE.
//
// It deliberately does not call startSupervisor(): the supervisor's poll timer
// is not unref'd, so a test that starts it keeps the process alive and has to
// be killed. That was measured twice in this session, so the lifecycle is left
// to the tests that already own it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const { rosterKnowsModel, currentBinding } = await import('../src/engine/supervisor.mjs');
const { MODEL_REGISTRY } = await import('../src/models/registry.mjs');

test('the shipped binding names a model the roster knows', () => {
  const binding = currentBinding();
  assert.equal(rosterKnowsModel(binding.model), true, 'the shipped binding must not be broken by this gate: ' + binding.model);
});

test('a model the roster does not name is refused', () => {
  assert.equal(rosterKnowsModel('E:/models/not-a-real-model/nobody-knows-this.gguf'), false);
  assert.equal(rosterKnowsModel(''), false);
  assert.equal(rosterKnowsModel(null), false);
  assert.equal(rosterKnowsModel(undefined), false);
});

test('a roster entry is known only when its file is actually on disk', () => {
  const withFiles = MODEL_REGISTRY.filter((r) => typeof r.file === 'string' && r.file);
  assert.ok(withFiles.length > 0, 'the roster names at least one artifact');

  let present = 0;
  let missing = 0;
  for (const record of withFiles) {
    const onDisk = fs.existsSync(record.file);
    assert.equal(rosterKnowsModel(record.file), onDisk, record.id + ' must be known exactly when its file exists');
    if (onDisk) present += 1; else missing += 1;
  }
  // MEASURED 2026-12-08: this roster carries entries whose files are gone.
  assert.ok(present > 0, 'at least one roster artifact is on disk');
  assert.ok(missing > 0, 'the roster names artifacts that are not on disk, and the gate must not trust the name alone');
});

test('a different file in a known directory is NOT known', () => {
  const first = MODEL_REGISTRY.find((r) => typeof r.file === 'string' && r.file);
  const sibling = path.join(path.dirname(first.file), 'impostor.gguf');
  assert.equal(rosterKnowsModel(sibling), false, 'knowing a directory is not knowing an artifact');
});
