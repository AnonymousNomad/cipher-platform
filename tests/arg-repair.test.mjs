// Ranked change #2 — schema-guided argument validation with lossless repair.
//
// Everything here is offline: the schema validator is pure and the resident
// integration uses an injected chat and an injected exec (no engine, no live
// pending queue, no side effects).
import test from 'node:test';
import assert from 'node:assert/strict';

import { validateToolArgs, repairInstruction } from '../src/harness/arg-repair.mjs';
import { residentTurn } from '../src/resident.mjs';

const NUMBER_SCHEMA = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
};

const INTEGER_SCHEMA = {
  type: 'object',
  properties: { count: { type: 'integer' } },
  required: ['count'],
};

const MIXED_SCHEMA = {
  type: 'object',
  properties: { x: { type: 'number' }, count: { type: 'integer' } },
  required: ['x', 'count'],
};

const PROJECTION = { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const PROSE = 'A short answer that actually addresses what the operator asked for, in plain prose.';

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: [
      { name: 'fs_read', class: 0 },
      { name: 'git_status', class: 0 },
    ],
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 3,
    record: () => ({ id: 'stub' }),
    pendingQueue: false,
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });

function scriptChat(replies) {
  let i = 0;
  const msgs = [];
  const chat = async (payload) => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    msgs.push((payload?.messages || []).map((m) => ({ role: m.role, content: m.content })));
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.msgs = msgs;
  chat.calls = () => i;
  return chat;
}

function scriptExec(result) {
  const calls = [];
  const exec = async (name, args) => {
    calls.push({ tool: name, args });
    return typeof result === 'function' ? result(name, args) : result;
  };
  exec.calls = calls;
  return exec;
}

const lastUser = (messages) => String(messages?.[messages.length - 1]?.content || '');

test('validateToolArgs repairs a required number sent as a string, losslessly and without mutating input', () => {
  const input = { x: '4', y: '5' };
  const out = validateToolArgs(NUMBER_SCHEMA, input);

  assert.equal(out.ok, true);
  assert.deepEqual(out.issues, []);
  assert.strictEqual(out.args.x, 4);
  assert.strictEqual(typeof out.args.x, 'number');
  assert.strictEqual(out.args.y, 5);
  assert.deepEqual(out.repairs.find((r) => r.path === 'x'), { path: 'x', from: '4', to: 4 });
  assert.equal(input.x, '4', 'the caller input must not be mutated');
});

test('validateToolArgs repairs booleans and JSON object strings, and reports nested repairs', () => {
  const schema = {
    type: 'object',
    properties: {
      label: { type: 'string' },
      flag: { type: 'boolean' },
      meta: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] },
    },
    required: ['label'],
  };
  const out = validateToolArgs(schema, { label: 'hi', flag: 'true', meta: '{"n":"3"}' });

  assert.equal(out.ok, true);
  assert.deepEqual(out.args, { label: 'hi', flag: true, meta: { n: 3 } });
  assert.ok(out.repairs.some((r) => r.path === 'flag' && r.to === true));
  assert.ok(out.repairs.some((r) => r.path === 'meta.n' && r.to === 3));
});

test('validateToolArgs refuses "2.5" for an integer with an issue string (lossy coercion never accepted)', () => {
  const out = validateToolArgs(INTEGER_SCHEMA, { count: '2.5' });

  assert.equal(out.ok, false);
  assert.equal(out.issues.length, 1);
  assert.equal(out.issues[0].path, 'count');
  assert.equal(out.issues[0].expected, 'integer');
  assert.match(String(out.issues[0].problem), /2\.5/);
  assert.match(String(out.issues[0].problem), /integer/);
  assert.deepEqual(out.repairs, []);
});

test('validateToolArgs repairs a canonical integer string but refuses a non-canonical "4.0"', () => {
  assert.deepEqual(validateToolArgs(INTEGER_SCHEMA, { count: '4' }).args, { count: 4 });
  const trailing = validateToolArgs(INTEGER_SCHEMA, { count: '4.0' });
  assert.equal(trailing.ok, false);
  assert.equal(trailing.issues[0].path, 'count');
  assert.equal(trailing.issues[0].expected, 'integer');
});

test('validateToolArgs refuses an unknown extra key and a missing required argument', () => {
  const extra = validateToolArgs(NUMBER_SCHEMA, { x: '4', y: 5, extra: 'nope' });
  assert.equal(extra.ok, false);
  assert.equal(extra.issues.length, 1, 'only the remaining issue is reported; x is repairable');
  assert.equal(extra.issues[0].path, 'extra');
  assert.equal(extra.issues[0].problem, 'unknown argument');

  const missing = validateToolArgs(NUMBER_SCHEMA, { x: 1 });
  assert.equal(missing.ok, false);
  assert.equal(missing.issues[0].path, 'y');
  assert.equal(missing.issues[0].problem, 'missing required argument');
  assert.equal(missing.issues[0].expected, 'number');
});

test('validateToolArgs leaves a tool with no schema unchanged', () => {
  const args = { anything: ['goes', 1] };
  const out = validateToolArgs(null, args);
  assert.equal(out.ok, true);
  assert.equal(out.args, args);
  assert.deepEqual(out.issues, []);
  assert.deepEqual(out.repairs, []);
});

test('repairInstruction names only the remaining issues passed to it', () => {
  const message = repairInstruction('counter_step', [
    { path: 'count', problem: 'cannot losslessly convert "2.5" to integer', expected: 'integer' },
  ]);

  assert.match(message, /ARGUMENT VALIDATION FAILED for counter_step/);
  assert.match(message, /count/);
  assert.match(message, /2\.5/);
  assert.match(message, /integer/);
  assert.doesNotMatch(message, /\bx\b/, 'a field that is not an issue must not be named');
  assert.doesNotMatch(message, /"path":"x"/);
});

test('resident: a required-number schema repairs "4" to 4 and the executed call carries the number', async () => {
  const chat = scriptChat([
    toolCall('computer_click', { x: '4', y: '5', count: '2' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { clicked: true } });

  const out = await residentTurn('click at 4, 5 on the desktop', opts({
    chat,
    invoke: exec,
    legalTools: [{ name: 'computer_click', class: 0 }],
  }));

  assert.equal(exec.calls.length, 1, 'the repaired call executes once');
  assert.strictEqual(exec.calls[0].args.x, 4);
  assert.strictEqual(typeof exec.calls[0].args.x, 'number');
  assert.strictEqual(exec.calls[0].args.y, 5);
  assert.strictEqual(exec.calls[0].args.count, 2);
  assert.equal(out.data.failure, null);
  assert.equal(out.reply, PROSE);

  const entry = out.data.tool_calls[0];
  assert.equal(entry.ok, true);
  assert.ok(Array.isArray(entry.arg_repairs), 'the repair is recorded on the tool entry');
  assert.deepEqual(entry.arg_repairs.find((r) => r.path === 'x'), { path: 'x', from: '4', to: 4 });
});

test('resident: "2.5" for an integer is refused with an issue string and nothing executes', async () => {
  const chat = scriptChat([
    toolCall('counter_step', { count: '2.5' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { ok: true } });

  const out = await residentTurn('step the counter', opts({
    chat,
    invoke: exec,
    legalTools: [{ name: 'counter_step', class: 0 }],
    toolSchemas: { counter_step: INTEGER_SCHEMA },
  }));

  assert.equal(exec.calls.length, 0, 'an unrepairable argument set executes NOTHING');
  assert.equal(out.data.failure, null);
  assert.equal(out.reply, PROSE);
  const entry = out.data.tool_calls[0];
  assert.equal(entry.ok, false);
  assert.equal(entry.error, 'ARG_SCHEMA_INVALID');
  assert.equal(entry.arg_issues[0].path, 'count');
  assert.equal(entry.arg_issues[0].expected, 'integer');
  const toolResult = lastUser(chat.msgs[1]);
  assert.match(toolResult, /ARG_SCHEMA_INVALID/);
  assert.match(toolResult, /count/);
  assert.match(toolResult, /2\.5/);
  assert.match(toolResult, /integer/);
});

test('resident: an unknown extra key is refused, then a corrected retry executes', async () => {
  const chat = scriptChat([
    toolCall('computer_click', { x: 4, y: 5, extra: 'nope' }),
    toolCall('computer_click', { x: 4, y: 5 }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { clicked: true } });

  const out = await residentTurn('click at 4, 5 on the desktop', opts({
    chat,
    invoke: exec,
    legalTools: [{ name: 'computer_click', class: 0 }],
  }));

  assert.equal(chat.calls(), 3, 'model sees the refusal, retries once, then answers');
  assert.equal(exec.calls.length, 1, 'only the corrected call executes');
  assert.deepEqual(exec.calls[0].args, { x: 4, y: 5 });
  const refused = out.data.tool_calls[0];
  assert.equal(refused.error, 'ARG_SCHEMA_INVALID');
  assert.equal(refused.arg_issues[0].path, 'extra');
  assert.equal(refused.arg_issues[0].problem, 'unknown argument');
  const toolResult = lastUser(chat.msgs[1]);
  assert.match(toolResult, /unknown argument/);
  assert.match(toolResult, /extra/);
  assert.equal(out.data.tool_calls[1].ok, true);
  assert.equal(out.reply, PROSE);
});

test('resident: a tool without a schema is unchanged (extra keys and types pass through)', async () => {
  const chat = scriptChat([
    toolCall('fs_read', { path: 'E:/notes.txt', extra: 'kept' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { text: 'ok' } });

  const out = await residentTurn('read the notes file', opts({ chat, invoke: exec }));

  assert.equal(exec.calls.length, 1);
  assert.equal(exec.calls[0].args.path, 'E:/notes.txt');
  assert.equal(exec.calls[0].args.extra, 'kept');
  const entry = out.data.tool_calls[0];
  assert.equal(entry.error, null);
  assert.equal('arg_repairs' in entry, false);
  assert.equal('arg_issues' in entry, false);
  assert.equal(out.reply, PROSE);
});

test('resident: the repair message names only the remaining issue after a mixed repair/refusal', async () => {
  const chat = scriptChat([
    toolCall('counter_step', { x: '4', count: '2.5' }),
    PROSE,
  ]);
  const exec = scriptExec({ ok: true, result: { ok: true } });

  const out = await residentTurn('step the counter', opts({
    chat,
    invoke: exec,
    legalTools: [{ name: 'counter_step', class: 0 }],
    toolSchemas: { counter_step: MIXED_SCHEMA },
  }));

  assert.equal(exec.calls.length, 0, 'nothing executes while any issue remains');
  const toolResult = lastUser(chat.msgs[1]);
  assert.match(toolResult, /"path":"count"/);
  assert.match(toolResult, /2\.5/);
  assert.doesNotMatch(toolResult, /"path":"x"/, 'the repairable field is not named as a remaining issue');
  assert.match(toolResult, /ARGUMENT VALIDATION FAILED/);
  assert.equal(out.data.tool_calls[0].error, 'ARG_SCHEMA_INVALID');
});
