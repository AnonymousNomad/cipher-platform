// Two-stage loss-aware compaction.
//
// Every protection rule is its own proof, because each one is a way a
// compaction can quietly destroy evidence.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  ARCHIVE_THRESHOLD_BYTES,
  PROTECTED_TOOL_ROUNDS,
  compactStage1,
  compactionBudget,
  prefixDigest,
  protectedRounds,
  shouldCheckpoint,
} = await import('../src/harness/compaction.mjs');

const dirs = [];
function archiveDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-compaction-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

const big = (seed) => (seed + ' ').repeat(Math.ceil((ARCHIVE_THRESHOLD_BYTES + 1024) / (seed.length + 1)));
const small = 'a short tool output';

function items() {
  const list = [{ id: 'prefix-1', kind: 'prefix', text: 'SYSTEM PROMPT: you are Cipher.' }];
  for (let round = 1; round <= 8; round += 1) {
    list.push({ id: 'tool-' + round, round, kind: 'tool_output', text: round === 1 ? big('old-round') : small });
  }
  list.push({ id: 'error-1', round: 2, kind: 'error', text: big('error-evidence') });
  list.push({ id: 'control-1', kind: 'control', text: big('control-state') });
  return list;
}

test('an oversized tool output in an old round is archived behind a one-line receipt', () => {
  const dir = archiveDir();
  const result = compactStage1({ items: items(), archiveDir: dir });

  const archivedItem = result.items.find((i) => i.id === 'tool-1');
  assert.equal(archivedItem.archived, true);
  assert.equal(result.archived.length, 1, 'only the old oversized output is archived');

  const receipt = archivedItem.text;
  assert.equal(receipt.split('\n').length, 1, 'the receipt is exactly one line');
  assert.match(receipt, /^tool output archived: /);
  assert.ok(receipt.includes(path.join(dir, 'tool-1.txt')));

  const written = fs.readFileSync(path.join(dir, 'tool-1.txt'), 'utf8');
  assert.equal(Buffer.byteLength(written, 'utf8'), archivedItem.bytes_original, 'the bytes are moved, never destroyed');
});

test('the latest five tool rounds are never archived', () => {
  const dir = archiveDir();
  const list = items();
  // Make a LATE round oversized: it must still be protected.
  const late = list.find((i) => i.id === 'tool-8');
  late.text = big('late-round');

  const rounds = protectedRounds(list);
  assert.equal(rounds.size, PROTECTED_TOOL_ROUNDS);
  assert.ok(rounds.has(8) && rounds.has(4), 'rounds 4..8 are the latest five');

  const result = compactStage1({ items: list, archiveDir: dir });
  assert.equal(result.items.find((i) => i.id === 'tool-8').archived, false, 'a round in play is never archived');
  assert.equal(result.items.find((i) => i.id === 'tool-8').text, late.text);
});

test('an error result is never archived, however large', () => {
  const dir = archiveDir();
  const result = compactStage1({ items: items(), archiveDir: dir });
  const errorItem = result.items.find((i) => i.id === 'error-1');
  assert.equal(errorItem.archived, false, 'an error is evidence');
  assert.equal(errorItem.text, big('error-evidence'));
});

test('a control state is never archived, however large', () => {
  const dir = archiveDir();
  const result = compactStage1({ items: items(), archiveDir: dir });
  const control = result.items.find((i) => i.id === 'control-1');
  assert.equal(control.archived, false);
  assert.equal(control.text, big('control-state'));
});

test('the prefix does not move', () => {
  const dir = archiveDir();
  const before = items();
  const result = compactStage1({ items: before, archiveDir: dir });
  assert.equal(result.prefix_unchanged, true);
  assert.equal(result.prefix_sha256_before, prefixDigest(before));
  assert.equal(result.prefix_sha256_after, prefixDigest(result.items));
  assert.equal(result.items.find((i) => i.id === 'prefix-1').text, 'SYSTEM PROMPT: you are Cipher.');
});

test('nothing smaller than the threshold is touched', () => {
  const dir = archiveDir();
  const result = compactStage1({ items: items(), archiveDir: dir });
  for (const item of result.items) {
    if (item.id !== 'tool-1') assert.equal(item.archived, false, item.id + ' must be untouched');
  }
});

test('compaction makes no model call and only writes files', () => {
  const dir = archiveDir();
  const writes = [];
  const result = compactStage1({
    items: items(),
    archiveDir: dir,
    writeFile: (file, text) => { writes.push({ file, bytes: Buffer.byteLength(text, 'utf8') }); fs.writeFileSync(file, text, 'utf8'); },
  });
  assert.equal(result.model_calls, 0);
  assert.equal(writes.length, result.archived.length, 'the only side effect is one file write per archived output');
});

test('a quarter of the window is reserved for output, and the checkpoint sits at 95% of the rest', () => {
  const budget = compactionBudget({ windowTokens: 8192 });
  assert.equal(budget.outputReserveTokens, 2048);
  assert.equal(budget.usableTokens, 6144);
  assert.equal(budget.checkpointAtTokens, Math.floor(6144 * 0.95));

  assert.equal(shouldCheckpoint({ usedTokens: budget.checkpointAtTokens - 1, budget }), false);
  assert.equal(shouldCheckpoint({ usedTokens: budget.checkpointAtTokens, budget }), true);
  assert.equal(shouldCheckpoint({ usedTokens: 0, budget }), false);
});

test('the budget refuses to be invented', () => {
  assert.throws(() => compactionBudget({}), /COMPACTION_WINDOW_REQUIRED/);
  assert.throws(() => compactionBudget({ windowTokens: 0 }), /COMPACTION_WINDOW_REQUIRED/);
  assert.throws(() => compactStage1({ items: [] }), /COMPACTION_ARCHIVE_DIR_REQUIRED/);
});
test('an archive writer that refuses every name fails with a named error instead of spinning', () => {
  const dir = archiveDir();
  let attempts = 0;
  assert.throws(
    () => compactStage1({
      items: items(),
      archiveDir: dir,
      writeFile: () => { attempts += 1; const error = new Error('EEXIST'); error.code = 'EEXIST'; throw error; },
    }),
    (error) => error?.code === 'COMPACTION_ARCHIVE_NAME_EXHAUSTED',
  );
  assert.ok(attempts >= 10 && attempts <= 100, 'the writer is retried a bounded number of times: ' + attempts);
});
