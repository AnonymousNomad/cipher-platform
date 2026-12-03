/**
 * MEMORY RETRACTION - a withdrawn record must never enter a prompt again.
 *
 * The store stays append-only: retract() appends a tombstone and the original
 * line stays in the file, so the bytes remain auditable. What changes is
 * retrieval - a retracted record is EXCLUDED, not demoted like a superseded one.
 *
 * The withdrawal has to hold on the mirror path too: an event already mirrored
 * into the Helix sidecar must not come back through recall().
 *
 * CIPHER_HOME is redirected to a temp directory BEFORE any Cipher module is
 * imported, so this test never touches the live owner state.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const memory = await import('../src/memory.mjs');
const helix = await import('../src/memory/helix-adapter.mjs');

const WORKING = path.join(TMP_HOME, 'memory', 'working.jsonl');
const TOKEN_ONE = 'retract-one-token';
const TOKEN_TWO = 'retract-two-token';
const TOKEN_THREE = 'retract-three-token';
const TOKEN_MIRROR = 'retract-mirror-token';

test.after(() => {
  fs.rmSync(TMP_HOME, { recursive: true, force: true });
});

test('a retracted record is excluded from retrieval, not merely demoted', () => {
  const rec = memory.addMemory({ form: 'working', text: `note ${TOKEN_ONE}`, tags: ['probe'], source: 'test' });
  const before = memory.retrieve(TOKEN_ONE, 10);
  assert.equal(before.length, 1, 'the record must be retrievable before retraction');
  assert.equal(before[0].memory_id, rec.memory_id);

  const out = memory.retract(rec.memory_id, { reason: 'owner withdrew it', actor: 'nomad' });
  assert.equal(out.ok, true);
  assert.equal(out.form, 'working');

  assert.deepEqual(memory.retrieve(TOKEN_ONE, 10), [], 'a retracted record must never be retrieved');
});

test('retraction keeps the bytes and reports the withdrawal', () => {
  const rec = memory.addMemory({ form: 'working', text: `kept ${TOKEN_TWO}`, tags: ['probe'], source: 'test' });
  const linesBefore = fs.readFileSync(WORKING, 'utf8').split('\n').filter(Boolean).length;
  memory.retract(rec.memory_id, { reason: 'wrong note', actor: 'nomad' });
  const raw = fs.readFileSync(WORKING, 'utf8');
  const linesAfter = raw.split('\n').filter(Boolean).length;
  assert.equal(linesAfter, linesBefore + 1, 'retraction appends exactly one tombstone line');
  assert.ok(raw.includes(`kept ${TOKEN_TWO}`), 'the original bytes must still be in the file');

  const folded = memory.allMemories('working').find((r) => r.memory_id === rec.memory_id);
  assert.equal(folded.retracted, true);
  assert.equal(folded.retracted_reason, 'wrong note');
  assert.equal(folded.retracted_by, 'nomad');
  assert.ok(folded.retracted_at, 'the retraction must carry a timestamp');
  assert.equal(memory.isStale(folded).reason, 'retracted');
});

test('retraction is terminal: a later supersede does not resurrect the record', () => {
  const oldRec = memory.addMemory({ form: 'working', text: `terminal ${TOKEN_THREE}`, tags: ['probe'], source: 'test' });
  const newRec = memory.addMemory({ form: 'working', text: `replacement ${TOKEN_THREE}`, tags: ['probe'], source: 'test' });
  memory.retract(oldRec.memory_id, { reason: 'withdrawn' });
  memory.supersede(oldRec.memory_id, newRec.memory_id, 'working');

  const folded = memory.allMemories('working').find((r) => r.memory_id === oldRec.memory_id);
  assert.equal(folded.retracted, true, 'the retraction must survive a later supersede');
  const hits = memory.retrieve(`terminal ${TOKEN_THREE}`, 10).map((r) => r.memory_id);
  assert.equal(hits.includes(oldRec.memory_id), false);
  assert.equal(hits.includes(newRec.memory_id), true, 'the replacement must still be retrievable');
});

test('retracting an unknown id writes nothing', () => {
  const linesBefore = fs.readFileSync(WORKING, 'utf8').split('\n').filter(Boolean).length;
  const out = memory.retract('no-such-memory-id');
  assert.equal(out.ok, false);
  assert.equal(out.error, 'NOT_FOUND');
  const linesAfter = fs.readFileSync(WORKING, 'utf8').split('\n').filter(Boolean).length;
  assert.equal(linesAfter, linesBefore);
});

test('the mirror never recalls an event for a retracted memory', () => {
  const rec = memory.addMemory({ form: 'working', text: `mirrored ${TOKEN_MIRROR}`, tags: ['probe'], source: 'test' });
  const sync = helix.sync({});
  assert.equal(sync.ok, true);
  const before = helix.recall(TOKEN_MIRROR, { k: 20, budgetTokens: 4000 });
  assert.equal(
    before.selected.some((s) => String(s.text).includes(TOKEN_MIRROR)),
    true,
    'the mirrored event must be recallable before retraction',
  );

  memory.retract(rec.memory_id, { reason: 'withdrawn' });
  const after = helix.recall(TOKEN_MIRROR, { k: 20, budgetTokens: 4000 });
  assert.equal(
    after.selected.some((s) => String(s.text).includes(TOKEN_MIRROR)),
    false,
    'a retracted record must not come back through the mirror',
  );
  assert.ok(helix.status().hidden_retracted >= 1, 'the mirror status must report the hidden event');
});

test('memory reads report the lines they could not parse', () => {
  assert.deepEqual(memory.memorySkips(), {
    total: 0,
    by_form: { self: 0, operator: 0, relationship: 0, working: 0, device: 0, sensory: 0 },
    lines: [],
  });
  const bad = `${String.fromCharCode(0)}${String.fromCharCode(0)}not json at all`;
  fs.appendFileSync(WORKING, `${bad}\n`, 'utf8');
  const skips = memory.memorySkips();
  assert.equal(skips.total, 1);
  assert.equal(skips.by_form.working, 1);
  assert.equal(skips.lines[0].form, 'working');
  assert.equal(skips.lines[0].bytes, Buffer.byteLength(bad, 'utf8'));
  // memorySummary keeps its one-key-per-form contract (scripts/s3-regression.mjs)
  assert.equal(Object.keys(memory.memorySummary()).length, memory.FORMS.length);
});
