// WS-10 item 3: durable compaction lock.
//
// start -> summary -> end written to the journal and released last. A crash
// mid-compaction leaves a detectable orphan; an unmatched lock blocks every
// compaction entry point.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dirs = [];
const ORIGINAL_ENV = { ...process.env };
function tempHome(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws10-lock-' + label + '-'));
  dirs.push(dir);
  return dir;
}
after(() => {
  process.env.CIPHER_HOME = ORIGINAL_ENV.CIPHER_HOME;
  process.env.CIPHER_COMPACTION = ORIGINAL_ENV.CIPHER_COMPACTION;
  process.env.CIPHER_CONTEXT_WINDOW = ORIGINAL_ENV.CIPHER_CONTEXT_WINDOW;
  for (const dir of dirs) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
});

const compaction = await import('../src/harness/compaction.mjs');
const adapter = await import('../src/harness/compaction-adapter.mjs');
const journal = await import('../src/journal.mjs');

const big = (marker) => marker + ' ' + 'x'.repeat(300 * 1024);
const toolResult = (tool, payload) => ({ role: 'user', content: 'TOOL RESULT (' + tool + '): ' + payload });
function items() {
  const list = [{ id: 'prefix-1', kind: 'prefix', text: 'SYSTEM PROMPT' }];
  for (let round = 1; round <= 8; round += 1) {
    list.push({ id: 'tool-' + round, round, kind: 'tool_output', text: round === 1 ? big('OLD') : 'small' });
  }
  return list;
}
function conversation() {
  const list = [{ role: 'system', content: 'SYSTEM PROMPT: you are the resident.' }];
  for (let round = 1; round <= 8; round += 1) {
    list.push(toolResult('fs_read', JSON.stringify({ ok: true, text: round === 1 ? big('OLD-OUTPUT') : 'small' })));
  }
  list.push({ role: 'user', content: 'what is running?' });
  return list;
}

test('a compaction records start -> summary -> end in order and releases the lock last', () => {
  const home = tempHome('order');
  process.env.CIPHER_HOME = home;
  const archiveDir = path.join(home, 'state', 'compaction');
  fs.mkdirSync(archiveDir, { recursive: true });
  const result = compaction.compactStage1({ items: items(), archiveDir });

  const events = journal.readCompactionJournal();
  assert.deepEqual(events.map((e) => e.event), ['compaction/start', 'compaction/summary', 'compaction/end']);
  assert.equal(new Set(events.map((e) => e.compaction_id)).size, 1, 'one compaction id across all three events');
  assert.equal(events[1].archived, 1);
  assert.deepEqual(events[1].archive_paths, [result.archived[0].path]);
  assert.equal(journal.compactionLockState().locked, false);
  assert.equal(compaction.compactionLockStatus().locked, false);
  assert.ok(events[0].at <= events[1].at && events[1].at <= events[2].at);
});

test('the adapter records the same lock lifecycle and releases only after the apply/callback', () => {
  const home = tempHome('adapter');
  process.env.CIPHER_HOME = home;
  const archiveDir = path.join(home, 'state', 'compaction');
  const messages = conversation();
  let applied = null;
  const result = adapter.compactResidentMessages({
    messages,
    archiveDir,
    latestUserRequest: 'what is running?',
    apply: (next) => { applied = next; },
  });
  assert.ok(Array.isArray(applied), 'apply ran inside the locked compaction');
  const events = journal.readCompactionJournal();
  assert.deepEqual(events.map((e) => e.event), ['compaction/start', 'compaction/summary', 'compaction/end']);
  assert.equal(events[1].backstop_appended, true);
  assert.equal(result.backstop_appended, true);
  assert.equal(journal.compactionLockState().locked, false);
});

test('a start with no end blocks compactStage1, compactResidentMessages and manualCompact', async () => {
  const home = tempHome('orphan');
  process.env.CIPHER_HOME = home;
  journal.appendCompactionEvent({ event: 'compaction/start', compaction_id: 'crashed-1' });
  const status = journal.compactionLockState();
  assert.equal(status.locked, true);
  assert.equal(status.compaction_id, 'crashed-1');

  const archiveDir = path.join(home, 'state', 'compaction');
  assert.throws(() => compaction.compactStage1({ items: items(), archiveDir }), (e) => e.code === 'COMPACTION_LOCKED');
  assert.equal(fs.existsSync(archiveDir) ? fs.readdirSync(archiveDir).length : 0, 0, 'no archive was written');

  const messages = conversation();
  const snapshot = JSON.stringify(messages);
  assert.throws(() => adapter.compactResidentMessages({ messages, archiveDir }), (e) => e.code === 'COMPACTION_LOCKED');
  assert.equal(JSON.stringify(messages), snapshot, 'messages untouched when blocked');
  assert.equal(fs.existsSync(archiveDir) ? fs.readdirSync(archiveDir).length : 0, 0, 'no archive was written by the adapter');

  const { manualCompact } = await import('../src/harness/session-affordances.mjs');
  const session = { id: 's1', live: false, items: [{ id: 'a', kind: 'user', text: 'hello' }], receipts: [], checkpoint: null };
  assert.throws(() => manualCompact(session, { archiveDir }), (e) => e.code === 'COMPACTION_LOCKED');
  assert.equal(session.receipts.length, 0, 'no checkpoint receipt was written');
});

test('a start + summary with no end is still an unmatched lock that blocks every entry point', () => {
  const home = tempHome('orphan-summary');
  process.env.CIPHER_HOME = home;
  journal.appendCompactionEvent({ event: 'compaction/start', compaction_id: 'crashed-2' });
  journal.appendCompactionEvent({ event: 'compaction/summary', compaction_id: 'crashed-2', archived: 1 });
  const status = compaction.compactionLockStatus();
  assert.equal(status.locked, true);
  assert.equal(status.compaction_id, 'crashed-2');
  assert.throws(() => compaction.compactStage1({ items: items(), archiveDir: path.join(home, 'state', 'compaction') }), (e) => e.code === 'COMPACTION_LOCKED');
  assert.throws(() => adapter.compactResidentMessages({ messages: conversation(), archiveDir: path.join(home, 'state', 'compaction') }), (e) => e.code === 'COMPACTION_LOCKED');
});

test('a failure inside a locked compaction leaves a detectable orphan, not a silent complete swap', () => {
  const home = tempHome('failure');
  process.env.CIPHER_HOME = home;
  assert.throws(
    () => compaction.withCompactionLock({
      run: ({ recordSummary }) => {
        recordSummary({ archived: 0 });
        throw new Error('SIMULATED_CRASH');
      },
    }),
    /SIMULATED_CRASH/,
  );
  const events = journal.readCompactionJournal();
  assert.deepEqual(events.map((e) => e.event), ['compaction/start', 'compaction/summary']);
  assert.equal(journal.compactionLockState().locked, true);
  assert.throws(() => compaction.compactStage1({ items: items(), archiveDir: path.join(home, 'state', 'compaction') }), (e) => e.code === 'COMPACTION_LOCKED');
});

test('after a completed lock is released, a later compaction runs normally', () => {
  const home = tempHome('released');
  process.env.CIPHER_HOME = home;
  const archiveDir = path.join(home, 'state', 'compaction');
  fs.mkdirSync(archiveDir, { recursive: true });
  const first = compaction.compactStage1({ items: items(), archiveDir });
  const second = compaction.compactStage1({ items: items(), archiveDir });
  assert.equal(first.archived.length, 1);
  assert.equal(second.archived.length, 1);
  assert.notEqual(first.archived[0].path, second.archived[0].path);
  const events = journal.readCompactionJournal();
  assert.equal(events.length, 6);
  assert.equal(journal.compactionLockState().locked, false);
});

test('the resident compaction entry point is blocked by an unmatched lock and records no fake archive', async () => {
  const home = tempHome('resident');
  process.env.CIPHER_HOME = home;
  process.env.CIPHER_COMPACTION = '1';
  process.env.CIPHER_CONTEXT_WINDOW = '8191';
  journal.appendCompactionEvent({ event: 'compaction/start', compaction_id: 'crashed-resident' });

  const { residentTurn } = await import('../src/resident.mjs');
  const PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
  const history = [
    toolResult('fs_read', JSON.stringify({ ok: true, text: big('OLD-OUTPUT') })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small-1' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small-2' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small-3' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small-4' })),
    toolResult('fs_read', JSON.stringify({ ok: true, text: 'small-5' })),
  ];
  let captured = null;
  const out = await residentTurn('what is running?', {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    history,
    noRemember: true,
    actor: 'test',
    maxTools: 1,
    record: () => ({ id: 'stub' }),
    chat: async (request) => {
      if (request.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 20, completion_tokens: 1 } };
      captured = request;
      return { available: true, reply: 'done', usage: { prompt_tokens: 20, completion_tokens: 2 } };
    },
  });
  assert.ok(captured, 'the turn still runs with compaction blocked');
  assert.equal(out.state, 'observant');
  const contents = captured.messages.map((m) => String(m.content));
  assert.equal(contents.some((c) => c.startsWith('tool output archived: ')), false, 'no fake archive receipt');
  assert.equal(captured.messages.some((m) => adapter.isCompactionBackstopMessage(m)), false, 'no backstop from a blocked compaction');
  const archiveDir = path.join(home, 'state', 'compaction');
  assert.equal(fs.existsSync(archiveDir) ? fs.readdirSync(archiveDir).length : 0, 0, 'no archive files were written');
  assert.equal(journal.compactionLockState().locked, true, 'the unmatched lock is still detectable after the blocked attempt');
});
