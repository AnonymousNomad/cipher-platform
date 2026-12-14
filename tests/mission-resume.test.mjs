// A mission interrupted at any step resumes from its last checkpoint with zero
// lost receipts.
//
// The interruption is real: a child process runs the mission and exits abruptly
// after a named step. A second process resumes it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { createMissionJournal, runMission } = await import('../src/harness/mission-journal.mjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures', 'mission-run.mjs');

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-mission-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

function runInChild(dir, missionId, dieAfterStep) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FIXTURE, dir, missionId, dieAfterStep], { windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code !== 0) return reject(new Error('child failed: ' + err));
      try { resolve(JSON.parse(out.trim())); } catch (e) { reject(new Error('unparseable: ' + out + ' ' + err)); }
    });
  });
}

test('a mission killed after step 2 resumes and loses no receipt', async () => {
  const dir = tmp();
  const missionId = 'm1';

  const first = await runInChild(dir, missionId, 'step-2');
  assert.equal(first.interrupted, true);
  assert.deepEqual(first.ran, ['step-1', 'step-2']);

  const journal = createMissionJournal({ dir, missionId });
  assert.deepEqual(journal.read().map((r) => r.step), ['step-1', 'step-2'], 'the receipts written before the kill survived it');

  const second = await runInChild(dir, missionId, 'none');
  assert.equal(second.interrupted, false);
  assert.deepEqual(second.ran, ['step-3', 'step-4'], 'only the unfinished steps ran');
  assert.deepEqual(second.skipped, ['step-1', 'step-2'], 'the receipted steps were not repeated');

  const receipts = journal.read();
  assert.deepEqual(receipts.map((r) => r.step), ['step-1', 'step-2', 'step-3', 'step-4'], 'exactly one receipt per step, in order');
  assert.equal(new Set(receipts.map((r) => r.step)).size, receipts.length, 'no duplicate receipts');
  for (const r of receipts) assert.equal(r.mission, missionId);
});

test('a completed mission is not re-run, and gains no receipts', async () => {
  const dir = tmp();
  const missionId = 'm2';
  await runInChild(dir, missionId, 'none');
  const before = createMissionJournal({ dir, missionId }).read().length;

  const again = await runInChild(dir, missionId, 'none');
  assert.deepEqual(again.ran, []);
  assert.equal(again.skipped.length, 4);
  assert.equal(createMissionJournal({ dir, missionId }).read().length, before, 'a finished mission adds nothing');
});

test('a step that throws leaves no receipt claiming it ran', () => {
  const dir = tmp();
  const journal = createMissionJournal({ dir, missionId: 'm3' });
  const steps = [
    { id: 'a', run: () => 'ok' },
    { id: 'b', run: () => { throw new Error('step failed'); } },
    { id: 'c', run: () => 'ok' },
  ];
  assert.throws(() => runMission({ journal, missionId: 'm3', steps }), /step failed/);
  assert.deepEqual(journal.read().map((r) => r.step), ['a'], 'only the completed step is receipted');

  // A resume re-runs the failed step and continues.
  const resumed = runMission({ journal, missionId: 'm3', steps: [
    { id: 'a', run: () => 'ok' },
    { id: 'b', run: () => 'now works' },
    { id: 'c', run: () => 'ok' },
  ] });
  assert.deepEqual(resumed.ran, ['b', 'c']);
  assert.deepEqual(journal.read().map((r) => r.step), ['a', 'b', 'c']);
});

test('a journal refuses to exist without an identity', () => {
  assert.throws(() => createMissionJournal({ missionId: 'm' }), /MISSION_DIR_REQUIRED/);
  assert.throws(() => createMissionJournal({ dir: tmp() }), /MISSION_ID_REQUIRED/);
  const journal = createMissionJournal({ dir: tmp(), missionId: 'm4' });
  assert.throws(() => runMission({ journal, missionId: 'm4', steps: [] }), /MISSION_STEPS_REQUIRED/);
  assert.deepEqual(journal.read(), [], 'a journal with no mission is empty, not missing');
});
