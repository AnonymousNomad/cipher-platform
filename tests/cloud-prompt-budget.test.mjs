// CLOUD PROMPT BUDGET - the whole conversation still travels, but an oversize
// tool output is archived behind a one-line path receipt instead of being
// re-sent (and re-billed) on every cloud review/ask.
//
// Laws pinned here:
//   1. every item stays present, in order, with its kind and id (whole-conversation law);
//   2. a tool_output over the limit is replaced by a one-line receipt naming the archive file;
//   3. error and control items are never touched, whatever their size;
//   4. the latest five tool rounds are protected;
//   5. a small conversation is byte-for-byte unchanged;
//   6. the archive file holds the full original bytes (loss-aware, not lossy).
import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-budget-'));
process.env.CIPHER_HOME = home;
const mod = await import(srcUrl('src/harness/cloud-delegation-reviewer.mjs').href);
const { budgetCloudConversation, buildCloudQuestionPrompt, buildCloudReviewPrompt, CLOUD_PROMPT_TOOL_OUTPUT_LIMIT_BYTES } = mod;
function pathToFileURL(p) { return new URL('file:///' + p.replace(/\\/g, '/')); }

const BIG = 30000; // > the 16 KiB cloud limit
const archiveDir = path.join(home, 'state', 'compaction', 'cloud-prompts');
fs.rmSync(archiveDir, { recursive: true, force: true });

test('a small conversation passes through byte-for-byte, in order, with kinds intact', () => {
  const items = [
    { id: 'u1', kind: 'user', text: 'hello' },
    { id: 'a1', kind: 'assistant', text: 'hi there' },
    { id: 't1', kind: 'tool_output', text: '{"ok":true}' },
    { id: 'e1', kind: 'error', text: 'boom' },
    { id: 'c1', kind: 'control', text: '{"stage":"verification"}' },
  ];
  const out = budgetCloudConversation(items);
  assert.equal(out.archived, 0);
  assert.deepEqual(out.items, items);
});

test('an oversize tool output is archived behind a one-line path receipt; the item stays in place and order is kept', () => {
  const big = 'x'.repeat(BIG);
  const items = [
    { id: 'u1', kind: 'user', text: 'question' },
    { id: 't1', kind: 'tool_output', text: big, round: 1 },
    { id: 'a1', kind: 'assistant', text: 'answer' },
    { id: 'e1', kind: 'error', text: 'BIG ERROR '.repeat(4000) },
    { id: 'c1', kind: 'control', text: 'CONTROL '.repeat(4000) },
  ];
  // push the tool round out of the protected latest-5 window with 5 later small rounds
  for (let i = 2; i <= 6; i += 1) items.push({ id: 't' + i, kind: 'tool_output', text: '{"ok":true}', round: i });
  const out = budgetCloudConversation(items, { archiveDir });
  assert.equal(out.archived, 1, 'exactly the one oversize tool output is archived');
  assert.equal(out.items.length, items.length, 'no item is dropped');
  assert.equal(out.items[1].id, 't1');
  assert.equal(out.items[1].kind, 'tool_output');
  assert.match(out.items[1].text, /^tool output archived: .+ \(\d+ bytes\)$/);
  assert.equal(out.items[1].text.includes('\n'), false, 'the receipt is ONE line');
  // the archive holds the original bytes
  const file = out.items[1].text.replace(/^tool output archived: (.+) \(\d+ bytes\)$/, '$1');
  assert.equal(fs.readFileSync(file, 'utf8'), big, 'the full bytes are kept on disk');
  // errors and control are untouched, whatever their size
  assert.equal(out.items[3].text, items[3].text);
  assert.equal(out.items[4].text, items[4].text);
  // order preserved: ids in the same sequence
  assert.deepEqual(out.items.map((i) => i.id), items.map((i) => i.id));
  assert.equal(out.model_calls, 0);
});

test('the latest five tool rounds are protected even when oversize', () => {
  const items = [];
  for (let i = 1; i <= 6; i += 1) items.push({ id: 't' + i, kind: 'tool_output', text: 'y'.repeat(BIG) });
  const out = budgetCloudConversation(items, { archiveDir });
  // six rounds: rounds 1..6; last five (2..6) protected -> only round 1 archived
  assert.equal(out.archived, 1);
  assert.match(out.items[0].text, /^tool output archived:/);
  for (let i = 1; i < 6; i += 1) assert.equal(out.items[i].text.length, BIG);
});

test('the builders render the receipt in the prompt and still carry every item kind', () => {
  const items = [{ id: 'u1', kind: 'user', text: 'MARKER_Q_123' }, { id: 'a1', kind: 'assistant', text: 'MARKER_A_456' }];
  for (let i = 1; i <= 6; i += 1) items.push({ id: 't' + i, kind: 'tool_output', text: i === 1 ? 'z'.repeat(BIG) : '{"ok":true}' });
  const q = buildCloudQuestionPrompt({ question: 'what next?', conversation: items });
  assert.match(q, /MARKER_Q_123/); assert.match(q, /MARKER_A_456/); assert.match(q, /what next\?/);
  assert.match(q, /tool output archived: /);
  const r = buildCloudReviewPrompt({ trigger: 'before_acting', main_model: 'local', conversation: items });
  assert.match(r, /MARKER_Q_123/); assert.match(r, /tool output archived: /);
});

test('an unwritable archive directory never breaks the prompt: the conversation comes back verbatim', () => {
  const items = [{ id: 't1', kind: 'tool_output', text: 'w'.repeat(BIG) }, { id: 'u1', kind: 'user', text: 'hi' }];
  // a file where the directory would be makes mkdir fail
  const bad = path.join(home, 'not-a-dir');
  fs.writeFileSync(bad, 'x');
  const out = budgetCloudConversation(items, { archiveDir: bad });
  assert.equal(out.items.length, 2);
  assert.equal(out.items[0].text, 'w'.repeat(BIG));
});
