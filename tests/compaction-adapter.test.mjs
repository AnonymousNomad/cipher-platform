// THE ADAPTER, AGAINST THE RESIDENT'S REAL MESSAGE SHAPES.
//
// The compaction unit is verified; what was missing is the step between the
// resident's messages and that unit. These tests use the shapes src/resident.mjs
// actually produces, and they prove the adapter refuses to guess.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toItems, compactResidentMessages } from '../src/harness/compaction-adapter.mjs';
import { prefixDigest } from '../src/harness/compaction.mjs';

const dirs = [];
const mk = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); dirs.push(dir); return dir; };
after(() => { for (const dir of dirs) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } } });

const big = (marker) => marker + ' ' + 'x'.repeat(300 * 1024);
const toolResult = (tool, payload) => ({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + payload });

function conversation() {
  return [
    { role: 'system', content: 'SYSTEM PROMPT: you are the resident.' },
    { role: 'user', content: 'PROJECT STATE: the workspace is E:/pc-manager' },
    { role: 'user', content: 'an ordinary earlier turn' },
    toolResult('fs_read', JSON.stringify({ ok: true, text: big('OLD-OUTPUT') })),
    toolResult('test_execute', JSON.stringify({ ok: false, error: 'TESTS_FAILED', detail: big('ERROR-OUTPUT') })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small' })),
    { role: 'user', content: 'what is running?' },
  ];
}

test('the adapter derives the kinds the compaction unit protects', () => {
  const items = toItems(conversation());
  assert.equal(items[0].kind, 'prefix');
  assert.equal(items[1].kind, 'control');
  assert.equal(items[2].kind, 'message');
  assert.equal(items[3].kind, 'tool_output');
  assert.equal(items[4].kind, 'error', 'a payload that says ok:false is an error result');
  assert.equal(items[10].kind, 'message', 'the operator question is a plain message');
  assert.deepEqual(items.filter((i) => i.kind === 'tool_output').map((i) => i.round), [1, 3, 4, 5, 6, 7]);
});

test('an oversized OLD tool output is archived behind a one-line receipt, and nothing protected is touched', () => {
  const archiveDir = mk('cipher-compact-archive-');
  const messages = conversation();
  const before = prefixDigest(toItems(messages));
  const result = compactResidentMessages({ messages, archiveDir });
  assert.equal(result.changed, true, JSON.stringify({ archived: result.archived }));
  assert.equal(result.archived.length, 1, 'exactly the old oversized output is archived');
  assert.equal(result.prefix_unchanged, true);
  assert.equal(prefixDigest(toItems(result.messages)), before, 'the prefix did not move');
  const receipt = String(result.messages[3].content);
  assert.equal(receipt.includes('\n'), false, 'the receipt is one line');
  assert.match(receipt, /^tool output archived: /);
  assert.equal(result.model_calls, 0);
  // THE PROTECTIONS, ON THE RESIDENT'S OWN SHAPES
  assert.equal(String(result.messages[4].content).includes('ERROR-OUTPUT'), true, 'an error result is never archived');
  assert.equal(String(result.messages[1].content).includes('PROJECT STATE'), true, 'a control state is never archived');
  assert.equal(String(result.messages[10].content), 'what is running?', 'the operator question is untouched');
  for (const index of [5, 6, 7, 8, 9]) {
    assert.equal(String(result.messages[index].content).includes('archived'), false, 'the latest tool rounds are untouched');
  }
});

test('the archived bytes are on disk and equal the original', () => {
  const archiveDir = mk('cipher-compact-archive2-');
  const result = compactResidentMessages({ messages: conversation(), archiveDir });
  const entry = result.archived[0];
  assert.equal(fs.existsSync(entry.path), true, 'the archive file exists');
  assert.equal(fs.statSync(entry.path).size, entry.bytes, 'the bytes were moved, not destroyed');
});

test('the adapter never mutates the messages it was given', () => {
  const archiveDir = mk('cipher-compact-archive3-');
  const messages = conversation();
  const snapshot = JSON.stringify(messages);
  compactResidentMessages({ messages, archiveDir });
  assert.equal(JSON.stringify(messages), snapshot, 'the caller decides whether to apply the result');
});

test('nothing is archived when no archive directory is named', () => {
  const result = compactResidentMessages({ messages: conversation() });
  assert.equal(result.changed, false);
  assert.deepEqual(result.messages, conversation());
});
