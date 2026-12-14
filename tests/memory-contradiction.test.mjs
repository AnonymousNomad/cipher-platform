// A memory may contradict the operator's recollection, and must say why.

import test from 'node:test';
import assert from 'node:assert/strict';

const { reportContradiction } = await import('../src/harness/memory-layers.mjs');

const ENTRY = {
  at: '2026-12-01T10:00:00Z',
  source: '/home/memory/working.jsonl',
  sha256: 'a'.repeat(64),
  text: 'the build was red on main',
};

test('a contradiction cites the entry it disagrees with, and rewrites nothing', () => {
  const r = reportContradiction({
    entry: ENTRY,
    operatorClaim: 'the build was green all week',
    by: 'model',
    at: '2026-12-08T00:00:00Z',
  });
  assert.equal(r.ok, true);
  assert.equal(r.receipt.kind, 'MEMORY_CONTRADICTION');
  assert.equal(r.receipt.entry_sha256, ENTRY.sha256);
  assert.equal(r.receipt.entry_source, ENTRY.source);
  assert.equal(r.receipt.entry_at, ENTRY.at);
  assert.equal(r.receipt.memory_text, ENTRY.text);
  assert.equal(r.receipt.operator_claim, 'the build was green all week');
  assert.equal(r.receipt.by, 'model');
  assert.equal(r.receipt.memory_rewritten, false, 'the memory is never edited by a contradiction');
});

test('a contradiction that cannot cite its entry is refused', () => {
  assert.equal(reportContradiction({ entry: { text: 'x' }, operatorClaim: 'no', by: 'model' }).reason, 'CONTRADICTION_NEEDS_PROVENANCE');
  assert.equal(reportContradiction({ entry: { sha256: 'a'.repeat(64), text: 'x' }, operatorClaim: 'no', by: 'model' }).reason, 'CONTRADICTION_NEEDS_PROVENANCE');
  assert.equal(reportContradiction({ entry: { source: '/x', text: 'x' }, operatorClaim: 'no', by: 'model' }).reason, 'CONTRADICTION_NEEDS_PROVENANCE');
});

test('an empty claim or an anonymous report is refused', () => {
  assert.equal(reportContradiction({ entry: ENTRY, operatorClaim: '   ', by: 'model' }).reason, 'CONTRADICTION_CLAIM_REQUIRED');
  assert.equal(reportContradiction({ entry: ENTRY, operatorClaim: 'the build was green', by: '' }).reason, 'CONTRADICTION_AUTHOR_REQUIRED');
});

test('no entry at all is a hard error, not a quiet refusal', () => {
  assert.throws(() => reportContradiction({ operatorClaim: 'x', by: 'model' }), /CONTRADICTION_ENTRY_REQUIRED/);
});
