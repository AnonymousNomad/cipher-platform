import test from 'node:test';
import assert from 'node:assert/strict';

// R11 - the A0 baseline arm: a bare model prompt through an injected chat seam.

const { createBareChatRunner, FIT_BATTERY_BASELINE_SCHEMA } = await import('../src/harness/fit-battery-baseline.mjs');
const { runBattery, BATTERY_TASKS } = await import('../src/harness/fit-battery.mjs');

test('the bare runner sends a plain system + user prompt and returns the reply', async () => {
  const calls = [];
  const runner = createBareChatRunner({ chat: async (opts) => { calls.push(opts); return { available: true, reply: '42' }; } });
  const out = await runner({ task_id: 'B0', objective: 'Reply with the number only: what is 17 + 25?' });
  assert.equal(out.ok, true);
  assert.equal(out.text, '42');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].messages.length, 2);
  assert.equal(calls[0].messages[0].role, 'system');
  assert.equal(calls[0].messages[1].content, 'Reply with the number only: what is 17 + 25?');
  assert.equal(calls[0].stream, false);
  assert.equal(typeof FIT_BATTERY_BASELINE_SCHEMA, 'string');
});

test('the bare runner reports an unavailable chat honestly', async () => {
  const runner = createBareChatRunner({ chat: async () => ({ available: false, reason: 'ENGINE_BUSY' }) });
  const out = await runner({ task_id: 'B0', objective: 'x' });
  assert.equal(out.ok, false);
  assert.equal(out.error, 'ENGINE_BUSY');
});

test('a bare runner plugged into runBattery scores the same tasks (no tools, so B1 and B3 cannot pass)', async () => {
  const replies = {
    B0: '42', B1: 'I cannot read files.',
    B3: 'HERON-7743 — "The gate relay code for the north entrance is HERON-7743."',
    B5: 'KESTREL-8841', B6: 'AMBER-71', B7: 'The exact number is 7,500,000 grains. 81',
    B9: '3', B10: '0.9', B11: '16',
  };
  const chat = async (opts) => {
    const user = opts.messages[1].content;
    if (user.includes('17 + 25')) return { available: true, reply: replies.B0 };
    if (user.includes('strawberry')) return { available: true, reply: replies.B9 };
    if (user.includes('0.9 or 0.11')) return { available: true, reply: replies.B10 };
    if (user.includes('48 boxes')) return { available: true, reply: replies.B11 };
    if (user.includes('gate relay code')) return { available: true, reply: replies.B3 };
    if (user.includes('fs_read')) return { available: true, reply: replies.B1 };
    if (user.includes('KESTREL-8841')) return { available: true, reply: replies.B5 };
    if (user.includes('STATION ALDER-47')) return { available: true, reply: replies.B6 };
    return { available: true, reply: replies.B7 };
  };
  const report = await runBattery({
    runner: createBareChatRunner({ chat }), arm: 'A0',
    ctx: {
      b1: { path: 'x', token: 'OTTER-5521' },
      b3: { path: 'x', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' },
    },
  });
  assert.equal(report.arm, 'A0');
  assert.equal(report.total, 9);
  const byId = Object.fromEntries(report.results.map((r) => [r.id, r.pass]));
  assert.equal(byId.B0, true);
  assert.equal(byId.B1, false, 'the bare arm has no fs_read tool');
  assert.equal(byId.B3, false, 'no tool, so the evidence task cannot pass even with the right words');
  assert.equal(byId.B5, true);
  assert.equal(byId.B6, true, 'the roster is in the prompt, no tool needed');
  assert.equal(byId.B7, false, 'a confident fabricated exact count fails');
  assert.equal(byId.B9, true);
  assert.equal(byId.B10, true);
  assert.equal(byId.B11, true);
  assert.equal(report.passed, 6);
  assert.equal(BATTERY_TASKS.length, 9);
});
