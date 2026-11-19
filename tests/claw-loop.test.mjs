// CIPHER CLAW - the loop's laws, pinned.
//
// The loop is pure: the model and the tool runner are injected. These tests
// therefore assert the LAWS, not the model's behaviour:
//   1. the model does not choose what is legal
//   2. the loop is bounded
//   3. the specialist gets no more than the task
//   4. a run that did not finish says so

import test from 'node:test';
import assert from 'node:assert/strict';

const { runClaw, extractIntent, CLAW_FINISH, CLAW_TOOLS } = await import('../src/delegation/claw-loop.mjs');

function scriptedModel(replies) {
  let i = 0;
  const calls = [];
  return {
    calls,
    model: async ({ messages }) => {
      calls.push(messages);
      const r = replies[Math.min(i, replies.length - 1)];
      i += 1;
      return { text: typeof r === 'function' ? r(messages) : r };
    },
  };
}

test('CLAW: a well-formed intent is extracted from prose around the JSON', () => {
  const r = extractIntent('Sure! {"tool":"fs_read","args":{"path":"a.txt"}} done', CLAW_TOOLS);
  assert.equal(r.ok, true);
  assert.equal(r.tool, 'fs_read');
  assert.equal(r.args.path, 'a.txt');
});

test('CLAW: the name-keyed shorthand is accepted by the canonical normaliser', () => {
  const r = extractIntent('{"fs_read":{"path":"a.txt"}}', CLAW_TOOLS);
  assert.equal(r.ok, true);
  assert.equal(r.tool, 'fs_read');
});

test('CLAW: a tool OUTSIDE the legal universe is REFUSED, never approximated', () => {
  const r = extractIntent('{"tool":"terminal_execute","args":{"argv":["rm","-rf"]}}', ['fs_read']);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'NO_SUCH_CAPABILITY');
});

test('CLAW: a reply with no JSON object is reported as no intent', () => {
  const r = extractIntent('I will now read the file for you.', CLAW_TOOLS);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'NO_TOOL_INTENT');
});

test('CLAW: the loop executes a tool and feeds the result back', async () => {
  const m = scriptedModel([
    '{"tool":"fs_read","args":{"path":"src/a.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"read it"}}`,
  ]);
  const seen = [];
  const out = await runClaw({
    objective: 'read the file', workspace: 'E:/w', acceptance: ['file exists: src/a.js'],
    model: m.model,
    runTool: async (name, args) => { seen.push([name, args]); return { ok: true, result: { text: 'file body' } }; },
  });
  assert.equal(out.stopReason, 'completed');
  assert.equal(out.ok, true);
  assert.deepEqual(seen, [['fs_read', { path: 'src/a.js' }]]);
  // the tool result went back to the model
  const last = m.calls[m.calls.length - 1];
  assert.ok(last.some((x) => String(x.content).includes('file body')), 'the tool result must reach the model');
});

test('CLAW: an illegal tool is never executed', async () => {
  const m = scriptedModel([
    '{"tool":"fs_write","args":{"path":"E:/w/x.txt"}}',
    `{"tool":"${CLAW_FINISH}","args":{}}`,
  ]);
  const ran = [];
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', tools: ['fs_read'],
    model: m.model,
    runTool: async (name, args) => { ran.push(name); return { ok: true }; },
  });
  assert.deepEqual(ran, [], 'an illegal tool must not reach the runner');
  assert.ok(out.trace.some((t) => t.reason === 'NO_SUCH_CAPABILITY' || t.kind === 'no_intent'));
});

test('CLAW: a model that never emits a tool call stops HONESTLY and bounded', async () => {
  const m = scriptedModel(['I will think about it.']);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', maxSteps: 5,
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.equal(out.ok, false);
  assert.equal(out.stopReason, 'no_tool_intent');
  assert.ok(out.steps <= 5, 'the loop must stop at the step budget');
});

test('CLAW: the step budget is enforced', async () => {
  let n = 0;
  const m = {
    model: async () => { n += 1; return { text: '{"tool":"fs_read","args":{"path":"f' + n + '"}}' }; },
  };
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', maxSteps: 4,
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.equal(out.steps, 4);
  assert.equal(out.stopReason, 'budget_exhausted');
  assert.equal(out.ok, false);
});

test('CLAW: the tool-call budget is enforced', async () => {
  let n = 0;
  const m = {
    model: async () => { n += 1; return { text: '{"tool":"fs_read","args":{"path":"f' + n + '"}}' }; },
  };
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', maxSteps: 50, maxToolCalls: 3,
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.equal(out.toolCalls, 3);
  assert.equal(out.stopReason, 'budget_exhausted');
});

test('CLAW: a model error is reported, not swallowed', async () => {
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: async () => { throw new Error('engine down'); },
    runTool: async () => ({ ok: true }),
  });
  assert.equal(out.stopReason, 'model_error');
  assert.equal(out.ok, false);
});

test('CLAW: the same tool with the same arguments is not repeated forever', async () => {
  const m = scriptedModel(['{"tool":"fs_read","args":{"path":"same.txt"}}']);
  const ran = [];
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', maxSteps: 5,
    model: m.model, runTool: async (name, args) => { ran.push(args.path); return { ok: true }; },
  });
  assert.ok(ran.length <= 2, `the identical call must not repeat, ran ${ran.length} times`);
});

test('CLAW: the objective, workspace, acceptance and constraints all reach the model', async () => {
  const m = scriptedModel([`{"tool":"${CLAW_FINISH}","args":{}}`]);
  await runClaw({
    objective: 'implement parseAmount', workspace: 'E:/w',
    acceptance: ['test passes'], constraints: ['do not modify the test'],
    model: m.model, runTool: async () => ({ ok: true }),
  });
  const first = m.calls[0][0].content + m.calls[0][1].content;
  assert.ok(first.includes('implement parseAmount'));
  assert.ok(first.includes('E:/w'));
  assert.ok(first.includes('test passes'));
  assert.ok(first.includes('do not modify the test'));
});

test('CLAW: the prompt states the tool contract and the no-cheat rule', async () => {
  const m = scriptedModel([`{"tool":"${CLAW_FINISH}","args":{}}`]);
  await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model, runTool: async () => ({ ok: true }),
  });
  const sys = m.calls[0][0].content;
  assert.ok(sys.includes('"tool"'));
  assert.ok(sys.includes(CLAW_FINISH));
  assert.ok(sys.includes('Do not modify a test file'));
  assert.ok(sys.includes('Reply with EXACTLY ONE JSON object'));
});

test('CLAW: a FAILED tool delivers the exact argument schema to the model', async () => {
  // MEASURED: the platform's tool errors carry no detail ("PATH_REQUIRED" and
  // nothing else), so a model that cannot guess argument names learns nothing
  // and repeats the same failure forever. The Claw must carry the boilerplate.
  const m = scriptedModel([
    '{"tool":"fs_read","args":{}}',
    '{"tool":"fs_read","args":{"path":"src/parse.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model,
    runTool: async () => ({ ok: false, error: 'PATH_REQUIRED', detail: '' }),
  });
  const secondTurn = m.calls[1].map((x) => String(x.content)).join('\n');
  assert.ok(secondTurn.includes('PATH_REQUIRED'), 'the failure must be reported');
  assert.ok(secondTurn.includes('"path"'), 'the schema must be delivered with the failure');
});

test('CLAW: a finish declared over a FAILED command is challenged once, not accepted', async () => {
  const m = scriptedModel([
    '{"tool":"test_execute","args":{}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`,
    `{"tool":"${CLAW_FINISH}","args":{"summary":"really done"}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model,
    runTool: async () => ({ ok: false, error: 'STORAGE_RESTRICTED', detail: 'volume degraded' }),
  });
  assert.ok(out.trace.some((t) => t.kind === 'premature_finish'),
    'the first declaration over a failure must be refused');
  assert.equal(out.stopReason, 'completed', 'the second declaration ends the loop');
});

test('CLAW: the loop does not report success while a failure is unresolved', async () => {
  // THE HOLE (found by this test): the challenge used to CLEAR the failure,
  // so a model that simply re-declared turned a red workspace green. The
  // failure is now forgiven only by a command that actually SUCCEEDS.
  const m = scriptedModel([
    '{"tool":"fs_write","args":{"path":"a.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model,
    runTool: async () => ({ ok: false, error: 'TEXT_REQUIRED' }),
  });
  assert.ok(out.trace.some((t) => t.kind === 'premature_finish'));
  assert.equal(out.ok, false, 'a declaration over a failing command is never a success');
  assert.equal(out.unresolvedFailure, true);
});

test('CLAW: a successful command forgives an earlier failure', async () => {
  const m = scriptedModel([
    '{"tool":"fs_write","args":{"path":"a.js"}}',
    '{"tool":"test_execute","args":{"repo":"E:/w"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`,
  ]);
  let n = 0;
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model,
    runTool: async () => ({ ok: (n += 1) > 1 }),
  });
  assert.equal(out.stopReason, 'completed');
  assert.equal(out.ok, true, 'a green command forgives the earlier failure');
  assert.equal(out.unresolvedFailure, false);
});

test('CLAW: a finish over an UNVERIFIED change is challenged', async () => {
  // MEASURED: the resident wrote a file with an unbalanced brace and declared
  // the task finished WITHOUT running the test. No command had failed, so the
  // premature-finish guard could not fire. The change must be verified.
  const m = scriptedModel([
    '{"tool":"fs_write","args":{"path":"src/parse.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`,
    '{"tool":"test_execute","args":{"repo":"E:/w"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"verified"}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.ok(out.trace.some((t) => t.kind === 'unverified_finish'),
    'the declaration over an unverified change must be refused');
  assert.equal(out.stopReason, 'completed');
  assert.equal(out.ok, true, 'after a successful verification the run is a result');
  assert.equal(out.unverified, false);
});

test('CLAW: a re-declaration without verifying is still not a success', async () => {
  const m = scriptedModel([
    '{"tool":"fs_write","args":{"path":"a.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`,
    `{"tool":"${CLAW_FINISH}","args":{"summary":"done again"}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w',
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.equal(out.ok, false, 'an unverified change is never a success');
  assert.equal(out.unverified, true);
});

test('CLAW: a read-only task needs no verification', async () => {
  const m = scriptedModel([
    '{"tool":"fs_read","args":{"path":"a.js"}}',
    `{"tool":"${CLAW_FINISH}","args":{"summary":"read"}}`,
  ]);
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', requireVerification: false,
    model: m.model, runTool: async () => ({ ok: true }),
  });
  assert.equal(out.ok, true);
  assert.equal(out.unverified, false);
});

test('CLAW: the cost of the run is ACCUMULATED across every step', async () => {
  // The journal charges the task by `usage.tokens`. Taking the last step's
  // figure under-reports a multi-step run, so the loop accumulates.
  let i = 0;
  const usage = [
    { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
    { prompt_tokens: 140, completion_tokens: 30, total_tokens: 170 },
    null,
  ];
  const model = async () => {
    const u = usage[Math.min(i, usage.length - 1)];
    const text = i === 0
      ? '{"tool":"fs_read","args":{"path":"a.js"}}'
      : `{"tool":"${CLAW_FINISH}","args":{"summary":"done"}}`;
    i += 1;
    return { text, usage: u };
  };
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', requireVerification: false,
    model, runTool: async () => ({ ok: true }),
  });
  assert.deepEqual(out.usage, { tokens: 290, prompt_tokens: 240, completion_tokens: 50 });
});

test('CLAW: a cancelled run stops before any further work and says so', async () => {
  const controller = new AbortController();
  let calls = 0;
  const ran = [];
  const model = async () => {
    calls += 1;
    // The operator stops the task while the first model call is in flight.
    if (calls === 1) controller.abort(new Error('operator cancelled'));
    return { text: '{"tool":"fs_read","args":{"path":"a.js"}}' };
  };
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', requireVerification: false,
    model, runTool: async (name) => { ran.push(name); return { ok: true }; },
    signal: controller.signal,
  });
  assert.equal(out.stopReason, 'cancelled');
  assert.equal(out.ok, false, 'a cancelled run is never a result');
  assert.deepEqual(ran, [], 'no tool may run after a cancellation');
});

test('CLAW: a cancellation during a tool stops before the NEXT model turn', async () => {
  const controller = new AbortController();
  let calls = 0;
  const m = {
    model: async () => {
      calls += 1;
      return { text: '{"tool":"fs_read","args":{"path":"a.js"}}' };
    },
  };
  const ran = [];
  const out = await runClaw({
    objective: 'x', workspace: 'E:/w', requireVerification: false,
    model: m.model,
    runTool: async (name) => {
      ran.push(name);
      controller.abort(new Error('operator cancelled'));
      return { ok: true };
    },
    signal: controller.signal,
  });
  assert.equal(out.stopReason, 'cancelled');
  assert.equal(out.ok, false);
  assert.equal(calls, 1, 'the model must not be asked for another turn');
  assert.equal(ran.length, 1, 'the in-flight tool result is recorded');
  assert.ok(out.trace.some((t) => t.kind === 'tool'), 'the executed call stays in the trace');
});
