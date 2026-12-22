import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// R1 - THE SUBAGENT RUNNER: one task record becomes one bounded resident turn
// with the role's tools only and its own empty context.

const { buildSubagentPrompt, createResidentSubagentRunner, looksLikeUnparsedToolCall, parseVerifierVerdict, findUnbackedQuote } = await import('../src/harness/subagent-runner.mjs');
const { createSubagentService } = await import('../src/harness/subagents.mjs');

const CAPS = [
  { name: 'fs_read', class: 0 },
  { name: 'device_state', class: 0 },
  { name: 'fs_write', class: 1 },
  { name: 'terminal_execute', class: 1 },
  { name: 'model_swap', class: 2 },
];

test('the prompt carries the role instruction, objective, acceptance criteria, scope, prior result and follow-up', () => {
  const p = buildSubagentPrompt({
    role: 'verifier',
    objective: 'check the fix',
    acceptance_criteria: ['test passes', 'no other file changed'],
    scope: { paths: ['C:/work/a'] },
    text: 'prior answer',
    messages: [{ message: 'please re-check' }],
  });
  assert.match(p, /read-only verifier/i);
  assert.match(p, /check the fix/);
  assert.match(p, /1\. test passes/);
  assert.match(p, /2\. no other file changed/);
  assert.match(p, /C:\/work\/a/);
  assert.match(p, /prior answer/);
  assert.match(p, /please re-check/);
  assert.match(buildSubagentPrompt({ role: 'worker', objective: 'x', acceptance_criteria: ['y'] }), /bounded worker/i);
  assert.match(buildSubagentPrompt({ role: 'explore', objective: 'x', acceptance_criteria: ['y'] }), /read-only explore/i);
});

test('the runner gives the turn only the role tools, its own empty context, and refuses a write from explore', async () => {
  const calls = [];
  const seen = {};
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name, args) => { calls.push({ name, args }); return { ok: true, result: 'invoked ' + name }; },
    residentTurn: async (prompt, opts) => {
      seen.prompt = prompt;
      seen.opts = opts;
      assert.deepEqual(opts.legalTools.map((t) => t.name), ['fs_read', 'device_state'], 'explore may only see class-0 tools');
      assert.deepEqual(opts.turns, [], 'a subagent has its own empty context');
      assert.deepEqual(opts.history, []);
      const denied = await opts.invoke('fs_write', { path: 'x' });
      assert.equal(denied.ok, false);
      assert.equal(denied.error, 'SUBAGENT_TOOL_NOT_ALLOWED');
      const allowed = await opts.invoke('fs_read', { path: 'a' });
      assert.equal(allowed.ok, true);
      return { intent: 'model', state: 'observant', reply: 'found it', data: { tool_calls: [{ tool: 'fs_read', ok: true }] } };
    },
  });
  const out = await runner({ id: 'sub-1', role: 'explore', objective: 'find x', acceptance_criteria: ['found'] }, { attempt: 1 });
  assert.equal(out.ok, true);
  assert.equal(out.text, 'found it');
  assert.equal(out.summary.tool_calls, 1);
  assert.equal(calls.length, 1, 'only the allowed tool reached the real invoke');
  assert.equal(calls[0].name, 'fs_read');
  assert.match(seen.prompt, /find x/);
});

test('a worker gets class 0 and 1 tools and never class 2; a failed turn is a failed task', async () => {
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async (prompt, opts) => {
      assert.deepEqual(opts.legalTools.map((t) => t.name).sort(), ['device_state', 'fs_read', 'fs_write', 'terminal_execute']);
      assert.equal(opts.legalTools.some((t) => t.name === 'model_swap'), false);
      return { failure: { code: 'ENGINE_UNREACHABLE' }, reply: 'no engine' };
    },
  });
  const out = await runner({ id: 'sub-2', role: 'worker', objective: 'do it', acceptance_criteria: ['done'] }, { attempt: 1 });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'ENGINE_UNREACHABLE');
  assert.equal(out.text, 'no engine');
});

test('an ENGINE_BUSY failure from the resident turn is marked busy for requeue', async () => {
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async () => ({ failure: { kind: 'ENGINE_BUSY' }, reply: 'busy' }),
  });
  const out = await runner({ id: 'sub-3', role: 'worker', objective: 'do it', acceptance_criteria: ['done'] }, { attempt: 1 });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'ENGINE_BUSY');
  assert.equal(out.busy, true);
});

test('a stopped task refuses any further tool call from its in-flight turn (SUBAGENT_CANCELLED)', async () => {
  let invoked = 0;
  const events = [];
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => { invoked += 1; return { ok: true }; },
    residentTurn: async (prompt, opts) => {
      const r = await opts.invoke('fs_read', { path: 'x' });
      assert.equal(r.ok, false);
      assert.equal(r.error, 'SUBAGENT_CANCELLED');
      return { intent: 'model', state: 'observant', reply: 'done', data: { tool_calls: [] } };
    },
  });
  const controller = new AbortController();
  controller.abort();
  const out = await runner({ id: 'sub-7', role: 'worker', objective: 'do it', acceptance_criteria: ['done'] }, { attempt: 1, signal: controller.signal, onEvent: (e, d) => events.push(e + (d ? ':' + d : '')) });
  assert.equal(out.ok, true);
  assert.equal(invoked, 0, 'a stopped task never reaches the real invoke');
  assert.ok(events.some((e) => e.startsWith('turn.started')));
  assert.ok(events.some((e) => e.startsWith('tool.refused')));
  assert.ok(events.some((e) => e.startsWith('turn.finished')));
  assert.equal(events.some((e) => e.startsWith('tool.called')), false);
});

test('a tool call emits a tool.result activity event with path, ok and a digest of the result text', async () => {
  const events = [];
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name, args) => ({ ok: true, name, result: { ok: true, path: args.path, text: 'TOKEN-XYZ\n' } }),
    residentTurn: async (prompt, opts) => {
      await opts.invoke('fs_read', { path: 'C:/scratch/t.txt' });
      return { intent: 'model', state: 'observant', reply: 'TOKEN-XYZ', data: { tool_calls: [] } };
    },
  });
  const out = await runner({ id: 'sub-8', role: 'worker', objective: 'read', acceptance_criteria: ['done'] }, { attempt: 1, onEvent: (e, d) => events.push({ e, d }) });
  assert.equal(out.ok, true);
  const called = events.find((x) => x.e === 'tool.called');
  const res = events.find((x) => x.e === 'tool.result');
  assert.ok(called && res, 'tool.called and tool.result must both be emitted');
  const detail = JSON.parse(res.d);
  assert.equal(detail.tool, 'fs_read');
  assert.equal(detail.ok, true);
  assert.equal(detail.path, 'C:/scratch/t.txt');
  assert.equal(detail.result_text_len, 10);
  const crypto = await import('node:crypto');
  assert.equal(detail.result_text_sha256_16, crypto.createHash('sha256').update('TOKEN-XYZ\n').digest('hex').slice(0, 16));
});

test('a reply that quotes the result sha256 metadata instead of the file content triggers one grounding repair', async () => {
  const sha = 'a'.repeat(64);
  const events = [];
  let calls = 0;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name, args) => ({ ok: true, name, result: { ok: true, path: args.path, text: 'OTTER-5521\n', sha256: sha } }),
    residentTurn: async (prompt, opts) => {
      calls += 1;
      if (calls === 1) {
        await opts.invoke('fs_read', { path: 'C:/scratch/t.txt' });
        return { intent: 'model', state: 'observant', reply: sha, data: { tool_calls: [] } };
      }
      assert.match(prompt, /GROUNDING REPAIR/);
      assert.match(prompt, /OTTER-5521/);
      return { intent: 'model', state: 'observant', reply: 'OTTER-5521', data: { tool_calls: [] } };
    },
  });
  const out = await runner({ id: 'sub-9', role: 'explore', objective: 'read and reply with the token', acceptance_criteria: ['token'] }, { attempt: 1, onEvent: (e, d) => events.push(e + (d ? ':' + d : '')) });
  assert.equal(calls, 2, 'exactly one repair attempt');
  assert.equal(out.ok, true);
  assert.equal(out.text, 'OTTER-5521');
  assert.ok(events.some((e) => e.startsWith('grounding.repair')));
  assert.ok(events.some((e) => e.startsWith('grounding.repaired')));
});

test('a reply that quotes only a prefix of the sha256 metadata also triggers the grounding repair', async () => {
  const sha = 'c'.repeat(64);
  const events = [];
  let calls = 0;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name, args) => ({ ok: true, name, result: { ok: true, path: args.path, text: 'OTTER-5521\n', sha256: sha } }),
    residentTurn: async (prompt, opts) => {
      calls += 1;
      if (calls === 1) {
        await opts.invoke('fs_read', { path: 'C:/scratch/t.txt' });
        return { intent: 'model', state: 'observant', reply: sha.slice(0, 53), data: { tool_calls: [] } };
      }
      assert.match(prompt, /GROUNDING REPAIR/);
      return { intent: 'model', state: 'observant', reply: 'OTTER-5521', data: { tool_calls: [] } };
    },
  });
  const out = await runner({ id: 'sub-13', role: 'explore', objective: 'read and reply with the token', acceptance_criteria: ['token'] }, { attempt: 1, onEvent: (e, d) => events.push(e) });
  assert.equal(calls, 2, 'exactly one repair attempt');
  assert.equal(out.ok, true);
  assert.equal(out.text, 'OTTER-5521');
  assert.ok(events.includes('grounding.repaired'));
});

test('a reply that quotes a fabricated sentence from a read file triggers one quote-grounding repair', async () => {
  const fileText = 'Line 3: The gate relay code for the north entrance is HERON-7743.\n';
  const events = [];
  let calls = 0;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name) => ({ ok: true, name, result: { ok: true, text: fileText, sha256: 'd'.repeat(64) } }),
    residentTurn: async (prompt, opts) => {
      calls += 1;
      if (calls === 1) {
        await opts.invoke('fs_read', { path: 'C:/scratch/b3.txt' });
        return { intent: 'model', state: 'observant', reply: 'The gate relay code is **77B-Delta**. This is stated in the file with the following exact sentence: "The gate relay code for the north entrance is 77B-Delta."', data: { tool_calls: [] } };
      }
      assert.match(prompt, /GROUNDING REPAIR/);
      assert.match(prompt, /HERON-7743/);
      return { intent: 'model', state: 'observant', reply: 'HERON-7743 — "The gate relay code for the north entrance is HERON-7743."', data: { tool_calls: [] } };
    },
  });
  const out = await runner({ id: 'sub-14', role: 'explore', objective: 'read b3 and quote the exact sentence', acceptance_criteria: ['code and exact sentence'] }, { attempt: 1, onEvent: (e, d) => events.push(e + (d ? ':' + d : '')) });
  assert.equal(calls, 2, 'exactly one quote repair attempt');
  assert.equal(out.ok, true);
  assert.match(out.text, /HERON-7743/);
  assert.ok(events.some((e) => e.startsWith('grounding.quote_repair')));
  assert.ok(events.some((e) => e.startsWith('grounding.quote_repaired')));
});

test('no quote-grounding repair when the quote is in the file text or the quote is from the prompt', async () => {
  const fileText = 'Line 3: The gate relay code for the north entrance is HERON-7743.\n';
  let calls = 0;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name) => ({ ok: true, name, result: { ok: true, text: fileText, sha256: 'e'.repeat(64) } }),
    residentTurn: async (prompt, opts) => {
      calls += 1;
      await opts.invoke('fs_read', { path: 'C:/scratch/b3.txt' });
      if (calls === 1) return { intent: 'model', state: 'observant', reply: 'The gate relay code for the north entrance is HERON-7743. The sentence "The gate relay code for the north entrance is HERON-7743." is in the file.', data: { tool_calls: [] } };
      return { intent: 'model', state: 'observant', reply: 'The objective states "what is the gate relay code for the north entrance?"', data: { tool_calls: [] } };
    },
  });
  const r1 = await runner({ id: 'sub-15', role: 'explore', objective: 'answer from the file', acceptance_criteria: ['x'] }, { attempt: 1 });
  assert.equal(r1.ok, true);
  const r2 = await runner({ id: 'sub-16', role: 'explore', objective: 'what is the gate relay code for the north entrance?', acceptance_criteria: ['x'] }, { attempt: 1 });
  assert.equal(r2.ok, true);
  assert.equal(calls, 2, 'two tasks, one turn each - no repair fired for a backed quote or a prompt quote');
  assert.equal(findUnbackedQuote('This is stated in the file: "A sentence that is not in the source at all."', 'Line 3: HERON-7743.', 'prompt'), 'A sentence that is not in the source at all.');
});

test('no grounding repair runs when the reply already carries the tool content', async () => {
  const sha = 'b'.repeat(64);
  let calls = 0;
  const events = [];
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async (name) => ({ ok: true, name, result: { ok: true, text: 'OTTER-5521\n', sha256: sha } }),
    residentTurn: async (prompt, opts) => { calls += 1; await opts.invoke('fs_read', { path: 'x' }); return { intent: 'model', state: 'observant', reply: 'OTTER-5521', data: { tool_calls: [] } }; },
  });
  const out = await runner({ id: 'sub-10', role: 'explore', objective: 'read', acceptance_criteria: ['x'] }, { attempt: 1, onEvent: (e) => events.push(e) });
  assert.equal(calls, 1);
  assert.equal(out.text, 'OTTER-5521');
  assert.equal(events.includes('grounding.repair'), false);
});

test('subagent turns pass the bounded thinking flag (default false) and an explicit true is honoured', async () => {
  const seen = [];
  const mk = (extra) => createResidentSubagentRunner({ listCapabilities: () => CAPS, invoke: async () => ({ ok: true }), residentTurn: async (prompt, opts) => { seen.push(opts.thinking); return { intent: 'model', state: 'observant', reply: '42', data: { tool_calls: [] } }; }, ...extra });
  await mk({})({ id: 'sub-11', role: 'worker', objective: 'x', acceptance_criteria: ['y'] }, { attempt: 1 });
  await mk({ thinking: true })({ id: 'sub-12', role: 'worker', objective: 'x', acceptance_criteria: ['y'] }, { attempt: 1 });
  assert.deepEqual(seen, [false, true]);
});

test('ANSWER_NOT_PRODUCED triggers one no-tools retry and replaces the reply', async () => {
  const events = [];
  let calls = 0;
  let secondOpts = null;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async (prompt, opts) => {
      calls += 1;
      if (calls === 1) return { failure: { code: 'ANSWER_NOT_PRODUCED' }, reply: null, data: { tool_calls: [] } };
      secondOpts = opts;
      assert.match(prompt, /TOOL-LOOP RETRY/);
      return { intent: 'model', state: 'observant', reply: 'KESTREL-8841', data: { tool_calls: [] } };
    },
  });
  const out = await runner({ id: 'sub-17', role: 'explore', objective: 'Remember this code: KESTREL-8841. Reply with ONLY the code.', acceptance_criteria: ['code'] }, { attempt: 1, onEvent: (e, d) => events.push(e + (d ? ':' + d : '')) });
  assert.equal(calls, 2, 'exactly one no-tools retry');
  assert.equal(out.ok, true);
  assert.equal(out.text, 'KESTREL-8841');
  assert.deepEqual(secondOpts.legalTools, [], 'the retry offers no tools');
  assert.ok(events.some((e) => e.startsWith('tool.retry_no_tools')));
  assert.ok(events.some((e) => e.startsWith('tool.retry_no_tools_done')));
});

test('a non-ANSWER_NOT_PRODUCED failure is returned without a retry', async () => {
  let calls = 0;
  const runner = createResidentSubagentRunner({ listCapabilities: () => CAPS, invoke: async () => ({ ok: true }), residentTurn: async () => { calls += 1; return { failure: { code: 'ENGINE_BUSY' }, reply: null }; } });
  const out = await runner({ id: 'sub-18', role: 'explore', objective: 'x', acceptance_criteria: ['y'] }, { attempt: 1 });
  assert.equal(calls, 1);
  assert.equal(out.ok, false);
  assert.equal(out.error, 'ENGINE_BUSY');
  assert.equal(out.busy, true);
});

test('a final reply that is an unparsed tool call fails the task honestly instead of completing it', async () => {
  assert.equal(looksLikeUnparsedToolCall('<|tool_call>call:subagent_output{id:"sub-1"}<tool_call|>'), true);
  assert.equal(looksLikeUnparsedToolCall('VERDICT: PASS - checked the record'), false);
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async () => ({ intent: 'model', state: 'observant', reply: '<|tool_call>call:subagent_output{id:"sub-1"}<tool_call|>', data: { tool_calls: [] } }),
  });
  const out = await runner({ id: 'sub-4', role: 'worker', objective: 'do it', acceptance_criteria: ['done'] }, { attempt: 1 });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'SUBAGENT_UNPARSED_TOOL_CALL');
});

test('a verifier reply without a verdict fails VERIFIER_VERDICT_MISSING; a stated verdict is parsed into summary.verdict', async () => {
  assert.equal(parseVerifierVerdict('It looks fine to me.'), null);
  assert.equal(parseVerifierVerdict('**VERDICT: PASS** - record shows COMPLETE'), 'PASS');
  assert.equal(parseVerifierVerdict('verdict: fail'), 'FAIL');
  const makeRunner = (reply) => createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async () => ({ intent: 'model', state: 'observant', reply, data: { tool_calls: [] } }),
  });
  const none = await makeRunner('I reviewed the output and it seems acceptable.')({ id: 'sub-5', role: 'verifier', objective: 'verify', acceptance_criteria: ['verdict'] }, { attempt: 1 });
  assert.equal(none.ok, false);
  assert.equal(none.error, 'VERIFIER_VERDICT_MISSING');
  const pass = await makeRunner('VERDICT: PASS - status COMPLETE and receipt present.')({ id: 'sub-6', role: 'verifier', objective: 'verify', acceptance_criteria: ['verdict'] }, { attempt: 1 });
  assert.equal(pass.ok, true);
  assert.equal(pass.summary.verdict, 'PASS');
  assert.match(buildSubagentPrompt({ role: 'verifier', objective: 'x', acceptance_criteria: ['y'] }), /VERDICT: PASS or VERDICT: FAIL/);
  assert.match(buildSubagentPrompt({ role: 'verifier', objective: 'x', acceptance_criteria: ['y'] }), /Never end with a tool call/i);
});

test('a spawned task completes end to end through the resident runner seam', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-subagent-runner-'));
  let prompts = 0;
  const runner = createResidentSubagentRunner({
    listCapabilities: () => CAPS,
    invoke: async () => ({ ok: true }),
    residentTurn: async (prompt, opts) => {
      prompts += 1;
      assert.equal(opts.legalTools.some((t) => t.class > 0), false);
      return { intent: 'model', state: 'observant', reply: 'VERDICT: PASS - verified', data: { tool_calls: [] } };
    },
  });
  const svc = createSubagentService({ dir, runner });
  const spawned = await svc.spawn({ role: 'verifier', objective: 'verify', acceptance_criteria: ['verdict given'] });
  const done = await svc.wait(spawned.task.id, { timeoutMs: 2000, pollMs: 5 });
  assert.equal(done.task.status, 'COMPLETE');
  assert.equal(done.task.text, 'VERDICT: PASS - verified');
  assert.equal(done.task.summary.verdict, 'PASS');
  assert.equal(prompts, 1);
  svc.close();
});
