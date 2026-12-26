import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const initialHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-manual-compact-'));
process.env.CIPHER_HOME = initialHome;

const affordances = await import('../src/harness/conversation-affordances.mjs');
const { appendChatTurn } = await import('../src/session.mjs');
const { residentTurn } = await import('../src/resident.mjs');
const { homePath } = await import('../src/home.mjs');

const PROJECTION = { generated_at: '2026-12-12T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const BASE_TS = Date.parse('2026-12-12T08:00:00.000Z');

function isolatedHome(label) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-manual-compact-' + label + '-'));
  process.env.CIPHER_HOME = home;
  affordances.resetAffordanceSession();
  process.env.CIPHER_COMPACTION = '0';
  process.env.CIPHER_CONTEXT_WINDOW = '6144';
  return home;
}

function record(id, at, operator, reply) {
  return { id, ts: new Date(at).toISOString(), operator, reply, intent: 'model', state: 'observant', mark: null, execution_trace: null };
}

function seed(home, count, prefix = 'cipher project', repetitions = 30) {
  const file = path.join(home, 'state', 'chat-session.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    rows.push(record(
      'turn-' + i,
      BASE_TS + i * 1000,
      prefix + ' question ' + i + ' ' + 'operator-detail-'.repeat(repetitions),
      prefix + ' answer ' + i + ' ' + 'answer-detail-'.repeat(repetitions),
    ));
  }
  fs.writeFileSync(file, rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
  return rows;
}

function appendRaw(home, row) {
  const file = path.join(home, 'state', 'chat-session.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
}

async function captureResident(raw, window = '6144') {
  const previousWindow = process.env.CIPHER_CONTEXT_WINDOW;
  process.env.CIPHER_CONTEXT_WINDOW = window;
  try {
    let captured = null;
    const out = await residentTurn(raw, {
      projection: PROJECTION,
      legalTools: [{ name: 'fs_read', class: 0 }],
      noRemember: true,
      turns: affordances.affordanceHistory(4),
      actor: 'test',
      maxTools: 1,
      record: () => ({ id: 'stub' }),
      chat: async (request) => {
        captured = request;
        return { available: true, reply: 'done', usage: { prompt_tokens: 20, completion_tokens: 2 } };
      },
    });
    assert.ok(captured, 'the real resident must construct a model request');
    assert.equal(out.state, 'observant');
    // The H1 per-turn reminder is a separate injected user-role message, not
    // history: the history view excludes it so these tests keep measuring the
    // receipt and the recent rounds exactly.
    return captured.messages.slice(1, -1).filter((m) => !String(m.content || '').startsWith('<system-reminder>'));
  } finally {
    process.env.CIPHER_CONTEXT_WINDOW = previousWindow || '6144';
  }
}

test('each durable chat turn has a unique identity for checkpoint synchronization', () => {
  isolatedHome('durable-ids');
  const first = appendChatTurn({ operator: 'same words', reply: 'same answer' });
  const second = appendChatTurn({ operator: 'same words', reply: 'same answer' });
  assert.equal(typeof first.id, 'string');
  assert.ok(first.id.length > 0);
  assert.equal(typeof second.id, 'string');
  assert.notEqual(second.id, first.id, 'same-millisecond duplicate text still needs a distinct cursor');
});

test('manual Compact uses one lossless archive receipt and leaves the durable chat byte-identical', () => {
  const home = isolatedHome('single-archive');
  seed(home, 6);
  const chatFile = path.join(home, 'state', 'chat-session.jsonl');
  const durableBefore = fs.readFileSync(chatFile, 'utf8');

  const result = affordances.compactFor({ requestedBy: 'operator' });

  assert.equal(result.ok, true);
  assert.equal(result.conversation_archived_count, 1, 'one Compact writes one conversation archive');
  const projected = affordances.affordanceHistory(20);
  assert.equal(projected.length, 3, 'one receipt plus two recent rounds fits the resident history bound');
  assert.equal(projected[0].archived, true);
  assert.deepEqual(
    projected.slice(1).map((pair) => pair.user.split(' operator-detail')[0]),
    ['cipher project question 4', 'cipher project question 5'],
  );
  assert.equal(fs.readFileSync(chatFile, 'utf8'), durableBefore, 'Compact never rewrites the visible durable thread');

  const archive = JSON.parse(fs.readFileSync(result.conversation_archived[0].path, 'utf8'));
  assert.equal(archive.schema, 'cipher-conversation-archive/1');
  assert.deepEqual(archive.rounds.map((round) => round.source_id), ['turn-0', 'turn-1', 'turn-2', 'turn-3']);
  assert.equal(archive.rounds[0].items[0].text, seedText('cipher project question 0', 'operator-detail-'));
});

function seedText(prefix, repeated) {
  return prefix + ' ' + repeated.repeat(30);
}

test('the exact resident request keeps the receipt and latest two rounds while reducing history bytes', async () => {
  const home = isolatedHome('model-request');
  seed(home, 6, 'cipher project', 20);
  const before = await captureResident('continue the cipher project', '8191');
  const result = affordances.compactFor({ requestedBy: 'operator' });
  const after = await captureResident('continue the cipher project', '8191');

  assert.equal(after.length, 6, 'three user/assistant pairs reach the model');
  assert.equal(after[0].content, 'Earlier conversation context was archived.');
  assert.ok(after[1].content.includes(result.conversation_archived[0].path), 'the D86 receipt keeps the resolvable archive path');
  assert.match(after[2].content, /^cipher project question 4 /);
  assert.match(after[4].content, /^cipher project question 5 /);
  const beforeBytes = Buffer.byteLength(JSON.stringify(before), 'utf8');
  const afterBytes = Buffer.byteLength(JSON.stringify(after), 'utf8');
  assert.ok(
    afterBytes < beforeBytes,
    'the actual model history becomes smaller (before=' + beforeBytes + ', after=' + afterBytes + ')',
  );
});

test('the shipped 6144 default window preserves archive control and both recent rounds', async () => {
  const home = isolatedHome('default-window');
  seed(home, 6, 'cipher project', 10);
  const result = affordances.compactFor({ requestedBy: 'operator' });
  const history = await captureResident('continue the cipher project');
  assert.equal(history.length, 6, 'the default fit path cannot drop archive control or either recent round');
  assert.equal(history[0].content, 'Earlier conversation context was archived.');
  assert.ok(history[1].content.includes(result.conversation_archived[0].path));
  assert.match(history[2].content, /^cipher project question 4 /);
  assert.match(history[4].content, /^cipher project question 5 /);
});

test('the current delivered prompt is not duplicated as earlier model history after Compact', async () => {
  const home = isolatedHome('current-prompt');
  seed(home, 5);
  affordances.compactFor({ requestedBy: 'operator' });
  const current = 'the current unresolved prompt';
  affordances.deliverForTurn({ text: current });
  const token = affordances.beginTurn().token;
  let history;
  try {
    history = await captureResident(current);
  } finally {
    affordances.endTurn({ outcome: 'ok', token });
  }
  assert.equal(history.filter((message) => message.content === current).length, 0, 'history excludes the unresolved prompt');
});

test('new durable turns at the checkpoint timestamp append once by identity, not timestamp', () => {
  const home = isolatedHome('same-millisecond');
  seed(home, 4);
  const result = affordances.compactFor({ requestedBy: 'operator' });
  const at = Date.parse(result.checkpoint.at);
  appendRaw(home, record('same-ms-a', at, 'same millisecond question', 'same millisecond answer'));
  appendRaw(home, record('same-ms-b', at, 'same millisecond question', 'same millisecond answer'));

  const projected = affordances.affordanceHistory(20);
  assert.equal(projected.filter((pair) => pair.user === 'same millisecond question').length, 2);
});

test('a second Compact with no new rounds leaves the resident projection and archive unchanged', () => {
  const home = isolatedHome('idempotent');
  seed(home, 5);
  const firstResult = affordances.compactFor({ requestedBy: 'operator' });
  const before = affordances.affordanceHistory(20);
  const archivePath = firstResult.conversation_archived[0].path;
  const archiveBefore = fs.readFileSync(archivePath, 'utf8');

  const secondResult = affordances.compactFor({ requestedBy: 'operator' });

  assert.equal(secondResult.conversation_archived_count, 0);
  assert.deepEqual(affordances.affordanceHistory(20), before);
  assert.equal(fs.readFileSync(archivePath, 'utf8'), archiveBefore);
});

test('a later Compact never overwrites an earlier conversation archive', () => {
  const home = isolatedHome('archive-preservation');
  seed(home, 100, 'archive window', 1);
  const first = affordances.compactFor({ requestedBy: 'operator' });
  const firstPaths = first.conversation_archived.map((entry) => entry.path);
  const firstBytes = new Map(firstPaths.map((file) => [file, fs.readFileSync(file, 'utf8')]));
  const laterTs = Date.parse(first.checkpoint.at) + 1000;
  appendRaw(home, record('later-a', laterTs, 'later question A', 'later answer A'));
  appendRaw(home, record('later-b', laterTs + 1000, 'later question B', 'later answer B'));

  const second = affordances.compactFor({ requestedBy: 'operator' });
  const secondPaths = new Set(second.conversation_archived.map((entry) => entry.path));
  assert.ok(second.conversation_archived_count > 0, 'new older rounds are archived on the later Compact');
  for (const [file, bytes] of firstBytes) {
    assert.equal(secondPaths.has(file), false, 'a later archive gets a new path');
    assert.equal(fs.readFileSync(file, 'utf8'), bytes, 'the earlier archive remains byte-identical');
  }
});

test('the compacted resident projection survives a fresh process with subsequent turns intact', () => {
  const home = isolatedHome('restart');
  seed(home, 6);
  const result = affordances.compactFor({ requestedBy: 'operator' });
  appendRaw(home, record('after-restart', Date.parse(result.checkpoint.at) + 1000, 'question after Compact', 'answer after Compact'));
  const before = affordances.affordanceHistory(20);
  const moduleUrl = new URL('../src/harness/conversation-affordances.mjs', import.meta.url).href;
  const source = "import { affordanceHistory } from '" + moduleUrl + "'; console.log(JSON.stringify(affordanceHistory(20)));";
  const fresh = spawnSync(process.execPath, ['-e', source], {
    encoding: 'utf8',
    env: { ...process.env, CIPHER_HOME: home },
    timeout: 30000,
  });
  assert.equal(fresh.status, 0, fresh.stderr);
  const restored = JSON.parse(fresh.stdout);
  assert.deepEqual(restored, before);
  assert.equal(restored.length, 3);
  assert.equal(restored[2].user, 'question after Compact');
  assert.equal(fs.existsSync(result.conversation_archived[0].path), true);
});

test('restart rehydrates full-length retained rounds from the durable chat, not the truncated mirror', () => {
  const home = isolatedHome('restart-full-length');
  seed(home, 6, 'long restart', 100);
  affordances.compactFor({ requestedBy: 'operator' });
  const before = affordances.affordanceHistory(20);
  const moduleUrl = new URL('../src/harness/conversation-affordances.mjs', import.meta.url).href;
  const source = "import { affordanceHistory } from '" + moduleUrl + "'; console.log(JSON.stringify(affordanceHistory(20)));";
  const fresh = spawnSync(process.execPath, ['-e', source], {
    encoding: 'utf8',
    env: { ...process.env, CIPHER_HOME: home },
    timeout: 30000,
  });
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.deepEqual(JSON.parse(fresh.stdout), before);
});

test('a prompt naming a legal capability still uses the compacted durable history', async () => {
  const home = isolatedHome('named-capability-route');
  seed(home, 6, 'cipher project', 10);
  const compacted = affordances.compactFor({ requestedBy: 'operator' });
  const router = await import('../src/router.mjs');
  const message = 'fs_read: summarise our cipher project discussion in one short sentence.';
  assert.equal(router.namesLegalCapability(message), 'fs_read');
  const requests = [];
  await router.handleMessage(message, {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true,
    actor: 'test',
    maxTools: 1,
    record: () => ({ id: 'stub' }),
    chat: async (request) => {
      requests.push(request);
      return { available: true, reply: 'done', usage: { prompt_tokens: 20, completion_tokens: 2 } };
    },
  });
  assert.ok(requests.length > 0, 'the named-capability route must reach the resident');
  const history = requests[0].messages.slice(1, -1);
  assert.equal(history[0]?.content, 'Earlier conversation context was archived.');
  assert.ok(history[1]?.content.includes(compacted.conversation_archived[0].path));
});

test('an uncommitted inline tool payload becomes a protocol error, not a published answer', async () => {
  const { parseToolMessage } = await import('../src/resident.mjs');
  const parsed = parseToolMessage(
    'I need to inspect the available evidence.\n\n{"tool":"memory_retrieve","args":{"query":"cipher project"}}',
    [{ name: 'memory_retrieve', class: 0 }],
  );
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.normalized.ok, false);
  assert.equal(parsed.normalized.reason, 'INLINE_TOOL_INTENT');
});

test('the compacted turn recovers through a standalone call and ends in clean prose', async () => {
  const home = isolatedHome('inline-tool-recovery');
  seed(home, 6, 'cipher project', 10);
  affordances.compactFor({ requestedBy: 'operator' });
  const replies = [
    'I need to inspect the available evidence to summarize our project discussion.\n\n{"tool":"memory_retrieve","args":{"query":"cipher project discussion summary"}}',
    '{"tool":"memory_retrieve","args":{"query":"cipher project discussion summary"}}',
    'No relevant earlier discussion was found in memory.',
  ];
  const requests = [];
  const out = await residentTurn('Write one short sentence summarising our cipher project discussion.', {
    projection: PROJECTION,
    legalTools: [{ name: 'memory_retrieve', class: 0 }, { name: 'fs_read', class: 0 }],
    noRemember: true,
    turns: affordances.affordanceHistory(4),
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    chat: async (request) => {
      if (request.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 20, completion_tokens: 1 } };
      requests.push(request);
      const reply = replies[Math.min(requests.length - 1, replies.length - 1)];
      return { available: true, reply, usage: { prompt_tokens: 20, completion_tokens: 2 } };
    },
  });
  assert.equal(requests.length, 3, 'protocol correction, standalone call, then clean answer');
  assert.equal(out.data.failure, null, 'the completed turn envelope records no failure');
  assert.equal(out.reply, 'No relevant earlier discussion was found in memory.');
  assert.deepEqual(out.data.tool_calls.map((call) => call.tool), ['memory_retrieve']);
  assert.doesNotMatch(out.reply, /"tool"\s*:/);
});

test('an explicit refusal with an embedded tool payload never executes the capability', async () => {
  const { parseToolMessage } = await import('../src/resident.mjs');
  const parsed = parseToolMessage(
    'I will not call memory_retrieve. {"tool":"memory_retrieve","args":{"query":"private"}}',
    [{ name: 'memory_retrieve', class: 0 }],
  );
  assert.equal(parsed.kind, 'answer', 'a refusal must never become an execution');
});

test('a tool call suggested to the operator never executes from inline prose', async () => {
  const { parseToolMessage } = await import('../src/resident.mjs');
  const parsed = parseToolMessage(
    'You could call memory_retrieve. {"tool":"memory_retrieve","args":{"query":"private"}}',
    [{ name: 'memory_retrieve', class: 0 }],
  );
  assert.equal(parsed.kind, 'answer', 'an operator suggestion must never become an execution');
});
