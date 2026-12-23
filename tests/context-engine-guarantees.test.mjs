// CONTEXT-ENGINE GUARANTEES: the fit loop honors compaction's protections,
// and compaction archives never overwrite each other.
//
// Both tests drive the real product paths (residentTurn's fit pass and the
// shared compaction adapter) in a temporary CIPHER_HOME. No live state is
// written.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dirs = [];
const ORIGINAL_ENV = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  CIPHER_COMPACTION: process.env.CIPHER_COMPACTION,
  CIPHER_CONTEXT_WINDOW: process.env.CIPHER_CONTEXT_WINDOW,
};

const initialHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-context-guarantees-'));
dirs.push(initialHome);
process.env.CIPHER_HOME = initialHome;

const { residentTurn } = await import('../src/resident.mjs');
const { rawEstimate } = await import('../src/harness/prompt-estimate.mjs');
const { compactResidentMessages } = await import('../src/harness/compaction-adapter.mjs');
const { compactStage1, compactionBudget } = await import('../src/harness/compaction.mjs');

after(() => {
  for (const key of Object.keys(ORIGINAL_ENV)) {
    if (ORIGINAL_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL_ENV[key];
  }
  for (const dir of dirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

const PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const toolResult = (tool, payload) => ({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + payload });

function archiveDir(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-guarantee-' + label + '-'));
  dirs.push(dir);
  return dir;
}

async function runResident(history, window) {
  const previousWindow = process.env.CIPHER_CONTEXT_WINDOW;
  const previousCompaction = process.env.CIPHER_COMPACTION;
  process.env.CIPHER_CONTEXT_WINDOW = String(window);
  process.env.CIPHER_COMPACTION = '1';
  try {
    let captured = null;
    const out = await residentTurn('what is running?', {
      projection: PROJECTION,
      legalTools: [{ name: 'fs_read', class: 0 }, { name: 'test_execute', class: 0 }],
      history,
      noRemember: true,
      actor: 'test',
      maxTools: 1,
      record: () => ({ id: 'stub' }),
      chat: async (request) => {
        if (request.maxTokens === 1) {
          return { available: true, reply: 'X', usage: { prompt_tokens: 20, completion_tokens: 1 } };
        }
        captured = request;
        return { available: true, reply: 'done', usage: { prompt_tokens: 20, completion_tokens: 2 } };
      },
    });
    assert.ok(captured, 'the resident must construct a model request');
    assert.equal(out.state, 'observant');
    return captured.messages;
  } finally {
    if (previousWindow === undefined) delete process.env.CIPHER_CONTEXT_WINDOW;
    else process.env.CIPHER_CONTEXT_WINDOW = previousWindow;
    if (previousCompaction === undefined) delete process.env.CIPHER_COMPACTION;
    else process.env.CIPHER_COMPACTION = previousCompaction;
  }
}

function windowForUsableTokens(target) {
  for (let window = 4; window <= 8191; window += 1) {
    if (compactionBudget({ windowTokens: window }).usableTokens === target) return window;
  }
  return null;
}

function payload(text) {
  return JSON.stringify({ ok: true, text });
}

async function runCompactionThenFit({ errorChars, midChars, lateChars }) {
  const home = archiveDir('fit');
  const previousHome = process.env.CIPHER_HOME;
  process.env.CIPHER_HOME = home;
  try {
    const oldPayload = payload('OLD-OUTPUT ' + 'o'.repeat(300 * 1024));
    const errorPayload = JSON.stringify({ ok: false, error: 'TESTS_FAILED', detail: 'ERROR-OUTPUT ' + 'e'.repeat(errorChars) });
    const midPayload = payload('MID-OUTPUT ' + 'm'.repeat(midChars));
    const roundPayload = (label) => payload(label + '-OUTPUT ' + 'r'.repeat(800));
    const latePayload = payload('LATE-OUTPUT ' + 'l'.repeat(lateChars));
    const history = [
      toolResult('fs_read', oldPayload),
      toolResult('test_execute', errorPayload),
      toolResult('fs_read', midPayload),
      toolResult('fs_read', roundPayload('ROUND-4')),
      toolResult('fs_read', roundPayload('ROUND-5')),
      toolResult('fs_read', roundPayload('ROUND-6')),
      toolResult('fs_read', roundPayload('ROUND-7')),
      toolResult('fs_read', latePayload),
    ];
    // First pass: a wide window so compaction runs and the fit loop stays idle.
    const compacted = await runResident(history, 8191);
    const estimate = rawEstimate(compacted);
    const target = estimate - 20;
    const window = windowForUsableTokens(target);
    assert.ok(window, 'a window yielding usable tokens ' + target + ' must exist (estimate=' + estimate + ')');
    const fitted = await runResident(history, window);
    return { fitted, errorPayload, midPayload, roundPayload, latePayload };
  } finally {
    if (previousHome === undefined) delete process.env.CIPHER_HOME;
    else process.env.CIPHER_HOME = previousHome;
  }
}

function assertProtectedSurvive({ fitted, errorPayload, midPayload, roundPayload, latePayload }) {
  const contents = fitted.map((message) => String(message?.content ?? ''));
  const receiptIndex = contents.findIndex((text) => text.startsWith('tool output archived: '));
  assert.ok(receiptIndex >= 0, 'compaction archived the old oversized output behind a receipt');
  const receiptMatch = /^tool output archived: (.+) \(\d+ bytes\)$/.exec(contents[receiptIndex]);
  assert.ok(receiptMatch, 'the receipt is one line with a resolvable path');
  assert.equal(fs.existsSync(receiptMatch[1]), true, 'the archived bytes exist on disk');

  const errorMessage = contents.find((text) => text.startsWith('TOOL RESULT (test_execute)'));
  assert.ok(errorMessage, 'the error result is present');
  assert.ok(errorMessage.includes(errorPayload), 'the error result is intact after compaction and fitting');
  assert.equal(errorMessage.includes('[trimmed'), false, 'the error result is never trimmed');
  assert.ok(errorMessage.includes('ERROR-OUTPUT'));

  const protectedOutputs = [
    roundPayload('ROUND-4'),
    roundPayload('ROUND-5'),
    roundPayload('ROUND-6'),
    roundPayload('ROUND-7'),
    latePayload,
  ];
  for (const expected of protectedOutputs) {
    const marker = expected.slice(0, 34);
    const message = contents.find((text) => text.startsWith('TOOL RESULT (fs_read)') && text.includes(marker));
    assert.ok(message, 'a latest-five tool round is present: ' + marker);
    assert.ok(message.includes(expected), 'a latest-five tool round is intact after fitting');
    assert.equal(message.includes('[trimmed'), false, 'a latest-five tool round is never trimmed');
  }

  const midMessage = contents.find((text) => text.includes('MID-OUTPUT'));
  assert.ok(midMessage, 'the unprotected old output is still present as a trimmed receipt');
  assert.ok(midMessage.includes('[trimmed'), 'the fit loop trims the unprotected output instead');
  assert.ok(midMessage.length < midPayload.length, 'the unprotected output was shortened');
}

test('after compaction and a fit pass, an error result and the latest five tool rounds survive (error is the largest output)', async () => {
  const result = await runCompactionThenFit({ errorChars: 2500, midChars: 600, lateChars: 800 });
  assertProtectedSurvive(result);
});

test('after compaction and a fit pass, the latest five tool rounds survive even when a late round is largest', async () => {
  const result = await runCompactionThenFit({ errorChars: 1200, midChars: 600, lateChars: 2600 });
  assertProtectedSurvive(result);
});

test('two turns archiving the same index leave two files and both receipts resolve', () => {
  const dir = archiveDir('unique');
  const bigText = 'OLD-ARCHIVE ' + 'z'.repeat(300 * 1024);
  const conversation = () => [
    { role: 'system', content: 'SYSTEM PROMPT: you are the resident.' },
    toolResult('fs_read', JSON.stringify({ ok: true, text: bigText })),
    toolResult('fs_read', payload('small-1')),
    toolResult('fs_read', payload('small-2')),
    toolResult('fs_read', payload('small-3')),
    toolResult('fs_read', payload('small-4')),
    toolResult('fs_read', payload('small-5')),
    { role: 'user', content: 'what is running?' },
  ];
  const archivedText = conversation()[1].content;
  const first = compactResidentMessages({ messages: conversation(), archiveDir: dir });
  const firstBytes = fs.readFileSync(first.archived[0].path, 'utf8');
  const second = compactResidentMessages({ messages: conversation(), archiveDir: dir });

  assert.equal(first.archived.length, 1);
  assert.equal(second.archived.length, 1);
  const firstPath = first.archived[0].path;
  const secondPath = second.archived[0].path;
  assert.notEqual(secondPath, firstPath, 'a later turn must not reuse the earlier archive path');
  assert.equal(fs.existsSync(firstPath), true, 'the first archive still exists');
  assert.equal(fs.existsSync(secondPath), true, 'the second archive exists');
  assert.equal(fs.readFileSync(firstPath, 'utf8'), firstBytes, 'the earlier archive is not overwritten');
  assert.equal(fs.readFileSync(firstPath, 'utf8'), archivedText);
  assert.equal(fs.readFileSync(secondPath, 'utf8'), archivedText);

  const receiptPath = (messages) => {
    const content = String(messages[1].content);
    const match = /^tool output archived: (.+) \(\d+ bytes\)$/.exec(content);
    return match ? match[1] : null;
  };
  assert.equal(receiptPath(first.messages), firstPath);
  assert.equal(receiptPath(second.messages), secondPath);
  assert.equal(fs.existsSync(receiptPath(first.messages)), true, 'the first receipt still resolves');
  assert.equal(fs.existsSync(receiptPath(second.messages)), true, 'the second receipt resolves');
});

test('archive filenames sanitise ids and stay inside the archive directory', () => {
  const dir = archiveDir('sanitise');
  const result = compactStage1({
    items: [
      { id: '../nested/tool-output', kind: 'tool_output', round: 1, text: 'x'.repeat(4096) },
      { id: 'later-round', kind: 'tool_output', round: 2, text: 'small' },
    ],
    archiveDir: dir,
    thresholdBytes: 1024,
    protectedRoundCount: 1,
  });
  assert.equal(result.archived.length, 1);
  const file = result.archived[0].path;
  assert.equal(path.dirname(file), dir, 'a path-like id must not escape the archive directory');
  assert.equal(fs.existsSync(file), true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'x'.repeat(4096));
});
