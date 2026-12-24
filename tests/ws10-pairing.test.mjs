// WS-10 item 2: tool-call/result pairing validation.
//
// Derived history must never contain a tool call without its result, or a
// result without its call. The check runs BEFORE any range replacement or trim.

import test from 'node:test';
import assert from 'node:assert/strict';

const compaction = await import('../src/harness/compaction.mjs');
const adapter = await import('../src/harness/compaction-adapter.mjs');

const call = (id, tool = 'fs_read') => ({
  id,
  kind: 'tool_call',
  text: '<tool_call><function=' + tool + '><parameter=path>x</parameter></function></tool_call>',
});
const result = (id, tool = 'fs_read') => ({
  id,
  kind: 'tool_result',
  text: 'TOOL RESULT (' + tool + '): {"ok":true,"text":"small"}',
});

test('a paired call and result validates clean', () => {
  const report = compaction.validateToolPairing([call('c1'), result('r1')]);
  assert.equal(report.ok, true);
  assert.deepEqual(report.orphan_calls, []);
  assert.deepEqual(report.orphan_results, []);
});

test('an orphan tool call and an orphan tool result are both detected', () => {
  const missingResult = compaction.validateToolPairing([call('c1')]);
  assert.equal(missingResult.ok, false);
  assert.deepEqual(missingResult.orphan_calls, ['c1']);

  const missingCall = compaction.validateToolPairing([result('r1')]);
  assert.equal(missingCall.ok, false);
  assert.deepEqual(missingCall.orphan_results, ['r1']);
});

test('a range replacement that would orphan a tool result is refused before replacement', () => {
  const items = [call('c1'), result('r1')];
  const snapshot = JSON.stringify(items);
  assert.throws(
    () => compaction.replaceItemRange(items, { start: 1, end: 2, replacement: [] }),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN'
      && error.orphans.some((o) => o.kind === 'tool_call' && o.id === 'c1'),
  );
  assert.equal(JSON.stringify(items), snapshot, 'the original list is untouched after refusal');
});

test('a range replacement that would orphan a tool call is refused before replacement', () => {
  const items = [{ id: 'prefix', kind: 'prefix', text: 'SYS' }, call('c1'), result('r1')];
  const snapshot = JSON.stringify(items);
  assert.throws(
    () => compaction.replaceItemRange(items, { start: 1, end: 2, replacement: [] }),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN'
      && error.orphans.some((o) => o.kind === 'tool_result' && o.id === 'r1'),
  );
  assert.equal(JSON.stringify(items), snapshot);
});

test('removing a complete call/result pair is allowed', () => {
  const items = [{ id: 'prefix', kind: 'prefix', text: 'SYS' }, call('c1'), result('r1'), { id: 'm1', kind: 'message', text: 'after' }];
  const derived = compaction.replaceItemRange(items, { start: 1, end: 3, replacement: [] });
  assert.deepEqual(derived.map((i) => i.id), ['prefix', 'm1']);
  assert.deepEqual(compaction.validateToolPairing(derived).orphan_calls, []);
  assert.deepEqual(compaction.validateToolPairing(derived).orphan_results, []);
});

test('a trim that would split a pair is refused; a trim of an unrelated item is allowed', () => {
  const items = [call('c1'), result('r1'), { id: 'm1', kind: 'message', text: 'note' }];
  assert.throws(
    () => compaction.trimItems(items, [1]),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN',
  );
  assert.throws(
    () => compaction.trimItems(items, [0]),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN',
  );
  const ok = compaction.trimItems(items, [2]);
  assert.deepEqual(ok.map((i) => i.id), ['c1', 'r1']);
});

test('shortening a result text keeps the pair and is allowed', () => {
  const before = [call('c1'), result('r1')];
  const after = [call('c1'), { ...result('r1'), text: 'TOOL RESULT (fs_read): ...[trimmed]' }];
  const report = compaction.validateToolPairingChange(before, after);
  assert.equal(report.ok, true);
});

test('resident message shapes are classified and range replacement refuses orphans before mutating', () => {
  const messages = [
    { role: 'system', content: 'SYSTEM PROMPT' },
    { role: 'assistant', content: '<tool_call><function=fs_read><parameter=path>a</parameter></function></tool_call>' },
    { role: 'user', content: 'TOOL RESULT (fs_read): {"ok":true,"text":"small"}' },
  ];
  const items = adapter.toItems(messages);
  assert.equal(items[1].kind, 'tool_call');
  assert.equal(items[2].kind, 'tool_output');

  const snapshot = JSON.stringify(messages);
  assert.throws(
    () => adapter.replaceMessageRange(messages, { start: 2, end: 3, replacement: [] }),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN',
  );
  assert.throws(
    () => adapter.trimMessageIndexes(messages, [1]),
    (error) => error.code === 'COMPACTION_TOOL_PAIRING_ORPHAN',
  );
  assert.equal(JSON.stringify(messages), snapshot, 'messages are not mutated on refusal');

  const derived = adapter.replaceMessageRange(messages, { start: 1, end: 3, replacement: [] });
  assert.deepEqual(derived, [messages[0]]);
  const trimmed = adapter.trimMessageIndexes(messages, [1, 2]);
  assert.deepEqual(trimmed, [messages[0]]);
});

test('pre-existing legacy orphans do not block an unrelated trim', () => {
  const items = [result('r-legacy'), { id: 'm1', kind: 'message', text: 'note' }];
  const ok = compaction.trimItems(items, [1]);
  assert.deepEqual(ok.map((i) => i.id), ['r-legacy']);
});

test('explicit tool call ids are matched, and a mismatched result is an orphan', () => {
  const before = [{ id: 'c1', kind: 'tool_call', tool_call_id: 'call-a', text: '<tool_call><function=fs_read></function></tool_call>' }, { id: 'r1', kind: 'tool_result', tool_call_id: 'call-a', text: 'TOOL RESULT (fs_read): {}' }];
  assert.equal(compaction.validateToolPairing(before).ok, true);
  const mismatch = [before[0], { ...before[1], tool_call_id: 'call-b' }];
  const report = compaction.validateToolPairing(mismatch);
  assert.equal(report.ok, false);
  assert.deepEqual(report.orphan_calls, ['c1']);
  assert.deepEqual(report.orphan_results, ['r1']);
});
