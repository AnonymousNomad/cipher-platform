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
const { ROSTER } = await import('../src/models/roster.mjs');
const { MODEL_REGISTRY } = await import('../src/models/registry.mjs');

// The roster's artifacts live in the operator's local model root. Where none
// of them is on disk (a fresh CI runner), the disk-presence rules are
// NOT_TESTED with the named reason; the NAME rules (refusals below) still run.
const ROSTER_ON_DISK = ROSTER.some((tier) => { try { return fs.existsSync(tier.file); } catch { return false; } });

test('the shipped binding names a model the roster knows', { skip: ROSTER_ON_DISK ? false : 'no selectable-roster artifact is on disk on this machine; the shipped binding points at a local model root (E:/models/...) that only exists on the operator machine' }, () => {
  const binding = currentBinding();
  assert.equal(rosterKnowsModel(binding.model), true, 'the shipped binding must not be broken by this gate: ' + binding.model);
});

test('a model the roster does not name is refused', () => {
  assert.equal(rosterKnowsModel('E:/models/not-a-real-model/nobody-knows-this.gguf'), false);
  assert.equal(rosterKnowsModel(''), false);
  assert.equal(rosterKnowsModel(null), false);
  assert.equal(rosterKnowsModel(undefined), false);
});

// CHANGED 2026-12-23 (WS-3 item 9): the gate now consults the SELECTABLE
// roster (ROSTER), not the registry. This test used to iterate MODEL_REGISTRY,
// which let a registry-only artifact (historical / rejected / research
// records) pass the start gate. It now iterates ROSTER, and the next test
// pins the refusal of a registry-only model that exists on disk. The removed
// "missing > 0" assertion described registry entries whose files were gone;
// the selectable roster's five tiers all exist on disk, and "the name alone is
// not evidence" is still enforced by the existsSync check for every entry.
test('a selectable roster entry is known only when its file is actually on disk', { skip: ROSTER_ON_DISK ? false : 'no selectable-roster artifact is on disk on this machine; the known-exactly-when-on-disk rule is NOT_TESTED without a local artifact' }, () => {
  assert.ok(ROSTER.length > 0, 'the selectable roster names at least one artifact');

  let present = 0;
  for (const tier of ROSTER) {
    const onDisk = fs.existsSync(tier.file);
    assert.equal(rosterKnowsModel(tier.file), onDisk, tier.id + ' must be known exactly when its file exists');
    if (onDisk) present += 1;
  }
  assert.ok(present > 0, 'at least one roster artifact is on disk');
});

test('a registry-only model is refused: the selectable roster is the gate', () => {
  // The gate refuses by NAME, not by disk: a registry record whose file is not
  // a selectable tier's file is refused whether or not that file still exists.
  // (2026-12-24: the operator deleted the last registry-only artifacts on disk,
  // so requiring one made the fixture depend on a deleted file.)
  const rosterFiles = new Set(ROSTER.map((tier) => tier.file));
  const registryOnly = MODEL_REGISTRY.filter((r) => typeof r.file === 'string' && r.file && !rosterFiles.has(r.file));
  assert.ok(registryOnly.length > 0, 'fixture: the registry names artifacts that are not selectable tiers');
  for (const record of registryOnly) {
    assert.equal(rosterKnowsModel(record.file), false, record.id + ' is not a selectable tier; the start gate must refuse it');
  }
});

test('a different file in a known directory is NOT known', () => {
  const first = ROSTER.find((r) => typeof r.file === 'string' && r.file);
  const sibling = path.join(path.dirname(first.file), 'impostor.gguf');
  assert.equal(rosterKnowsModel(sibling), false, 'knowing a directory is not knowing an artifact');
});
