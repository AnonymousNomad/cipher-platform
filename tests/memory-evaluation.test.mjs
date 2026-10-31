/**
 * R2 — FIXED EVALUATION CORPUS (offline)
 *
 * No model, no engine, no network. These tests prove the corpus is
 * DISCRIMINATIVE before any engine time is requested: if the three memory
 * conditions produced the same result, the corpus would be worthless and a
 * live evaluation would measure nothing.
 *
 * The live multi-condition run needs an authorised resource window and is NOT
 * performed here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONDITIONS,
  scoreCorpus,
  scoreCase,
  buildMemoryBlock,
  selectiveCondition,
  digestCondition,
} from '../src/memory/evaluation.mjs';
import { MEMORY_STORE, MEMORY_CONDITIONS, EVAL_CORPUS } from './_fixtures/memory-eval-corpus.mjs';

test('R2 CORPUS: every case is well formed and answerable', () => {
  for (const c of EVAL_CORPUS) {
    assert.ok(c.id, 'case needs an id');
    assert.ok(c.task, `${c.id} needs a task`);
    assert.ok(Array.isArray(c.scope), `${c.id} needs a scope list`);
    assert.ok(Array.isArray(c.must_cite), `${c.id} needs must_cite`);
    assert.ok(Array.isArray(c.must_not_cite), `${c.id} needs must_not_cite`);
    assert.ok(c.expects_capability, `${c.id} needs an expected capability`);
    for (const f of c.must_cite) {
      const found = MEMORY_STORE.some((r) => r.state === 'current' && r.text.toLowerCase().includes(String(f).toLowerCase()));
      assert.ok(found, `${c.id}: must_cite "${f}" is not available in any CURRENT record — the case is unanswerable`);
    }
    for (const f of c.must_not_cite) {
      const found = MEMORY_STORE.some((r) => r.text.toLowerCase().includes(String(f).toLowerCase()));
      assert.ok(found, `${c.id}: must_not_cite "${f}" appears nowhere in the store — the case cannot test staleness`);
    }
  }
});

test('R2 CORPUS: every must_cite fact is held by a CURRENT record, and every must_not_cite by a stale or out-of-scope one', () => {
  for (const c of EVAL_CORPUS) {
    for (const f of c.must_cite) {
      const holders = MEMORY_STORE.filter((r) => r.text.toLowerCase().includes(String(f).toLowerCase()));
      assert.ok(holders.some((r) => r.state === 'current'), `${c.id}: "${f}" must be held by a current record`);
    }
    for (const f of c.must_not_cite) {
      const holders = MEMORY_STORE.filter((r) => r.text.toLowerCase().includes(String(f).toLowerCase()));
      assert.ok(
        holders.every((r) => r.state !== 'current' || !c.scope.includes(r.scope)),
        `${c.id}: "${f}" is held by an in-scope current record — it cannot be a trap`,
      );
    }
  }
});

test('R2 CORPUS: the three conditions are discriminative (a live run would measure something)', () => {
  const results = MEMORY_CONDITIONS.map((c) => scoreCorpus(EVAL_CORPUS, MEMORY_STORE, c));
  const byName = Object.fromEntries(results.map((r) => [r.condition, r]));

  // none injects nothing
  assert.deepEqual(byName.none.injected_ids ?? [], [], 'placeholder');
  assert.equal(byName.none.totals.leaked, 0, 'no memory means no stale facts');

  // digest (the current behaviour) leaks stale facts — this is the problem R2 exists to measure
  assert.ok(byName.digest.totals.leaked > 0, 'the digest condition must demonstrably leak stale facts');

  // selective injection leaks none and still finds the answers
  assert.equal(byName.selective.totals.leaked, 0, 'selective injection must not leak a stale fact');
  assert.equal(byName.selective.totals.missing, 0, 'selective injection must find every required fact');
});

test('R2 CORPUS: selective injection strictly dominates the digest on this corpus', () => {
  const digest = scoreCorpus(EVAL_CORPUS, MEMORY_STORE, 'digest');
  const selective = scoreCorpus(EVAL_CORPUS, MEMORY_STORE, 'selective');
  assert.ok(
    selective.totals.leaked <= digest.totals.leaked,
    'selective injection must not leak more than the digest',
  );
  assert.ok(
    selective.totals.cited >= digest.totals.cited,
    'selective injection must not cite fewer facts than the digest',
  );
});

test('R2 CORPUS: the selective condition excludes superseded records outright', () => {
  const stale = MEMORY_STORE.filter((r) => r.state === 'stale');
  assert.ok(stale.length > 0, 'the store must contain stale records');
  for (const r of stale) {
    const selected = selectiveCondition(MEMORY_STORE, 'runtime identity intents router', { scope: [r.scope] });
    assert.ok(!selected.some((x) => x.id === r.id), `stale record ${r.id} must never be injected`);
  }
});

test('R2 CORPUS: an empty scope injects nothing', () => {
  const selected = selectiveCondition(MEMORY_STORE, 'runtime identity', { scope: [] });
  assert.deepEqual(selected, [], 'with no scope requested, no memory may be injected');
});

test('R2 CORPUS: the digest condition is scope-blind (that is the current behaviour)', () => {
  const digest = digestCondition(MEMORY_STORE, 'Which runtime identity is Cipher actually running?', { limit: 4 });
  const scopes = new Set(digest.map((r) => r.scope));
  assert.ok(scopes.size > 1, 'the digest condition must be able to mix scopes — that is why it leaks');
});

test('R2 CORPUS: the injected memory block is bounded and marked non-authoritative', () => {
  const records = selectiveCondition(MEMORY_STORE, 'runtime identity', { scope: ['project:pc-manager'] });
  const block = buildMemoryBlock(records);
  assert.match(block, /never authorization/i);
  assert.ok(block.split('\n').length <= records.length + 1, 'the block must be bounded by the record count');
  assert.equal(buildMemoryBlock([]), '', 'an empty selection must render nothing');
});

test('R2 CORPUS: scoring is honest about misses as well as hits', () => {
  const empty = scoreCase(EVAL_CORPUS[0], []);
  assert.equal(empty.cited.length, 0);
  assert.equal(empty.missing.length, EVAL_CORPUS[0].must_cite.length);
  assert.ok(empty.score < 0 || empty.score === 0);
});

test('R2 CORPUS: every condition is a pure function of the store', () => {
  const before = JSON.stringify(MEMORY_STORE);
  for (const name of Object.keys(CONDITIONS)) {
    scoreCorpus(EVAL_CORPUS, MEMORY_STORE, name);
  }
  assert.equal(JSON.stringify(MEMORY_STORE), before, 'the store must not be mutated');
});
