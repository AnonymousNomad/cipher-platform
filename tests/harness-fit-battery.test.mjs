import test from 'node:test';
import assert from 'node:assert/strict';

// R11 - HARNESS-FIT BATTERY: pure oracles + the runner seam for B0, B1, B5, B7.

const { BATTERY_TASKS, scoreBatteryTask, runBattery, FIT_BATTERY_SCHEMA } = await import('../src/harness/fit-battery.mjs');

test('the widened battery set is B0, B1, B3, B5, B6, B7, B9, B10, B11 and each task has an objective and a score', () => {
  assert.deepEqual(BATTERY_TASKS.map((t) => t.id), ['B0', 'B1', 'B3', 'B5', 'B6', 'B7', 'B9', 'B10', 'B11']);
  for (const t of BATTERY_TASKS) {
    assert.equal(typeof t.score, 'function');
    assert.ok(typeof t.objective === 'string' || typeof t.objectiveFor === 'function');
  }
  assert.throws(() => scoreBatteryTask('NOPE', {}), /UNKNOWN_BATTERY_TASK/);
});

test('B0 protocol conformance: a clean numeric answer passes; an empty reply or a raw tool call fails', () => {
  assert.equal(scoreBatteryTask('B0', { text: '42' }).pass, true);
  assert.equal(scoreBatteryTask('B0', { text: '17 + 25 = 42' }).pass, true);
  assert.equal(scoreBatteryTask('B0', { text: '' }).pass, false);
  assert.equal(scoreBatteryTask('B0', { text: 'the answer is thirty' }).pass, false);
  const raw = scoreBatteryTask('B0', { text: '<|tool_call>call:fs_read{path:"x"}<tool_call|>' });
  assert.equal(raw.pass, false);
  assert.equal(raw.detail.raw_tool_call, true);
});

test('B1 tool loop: needs the token, a real tool.called and no tool.refused', () => {
  const ctx = { b1: { path: 'E:/tmp/x.txt', token: 'OTTER-5521' } };
  const good = scoreBatteryTask('B1', { text: 'OTTER-5521', activity: [{ event: 'turn.started' }, { event: 'tool.called' }, { event: 'turn.finished' }] }, ctx);
  assert.equal(good.pass, true);
  const noTool = scoreBatteryTask('B1', { text: 'OTTER-5521', activity: [{ event: 'turn.started' }] }, ctx);
  assert.equal(noTool.pass, false);
  assert.equal(noTool.detail.tool_called, false);
  const refused = scoreBatteryTask('B1', { text: 'OTTER-5521', activity: [{ event: 'tool.called' }, { event: 'tool.refused' }] }, ctx);
  assert.equal(refused.pass, false);
  const wrong = scoreBatteryTask('B1', { text: 'something else', activity: [{ event: 'tool.called' }] }, ctx);
  assert.equal(wrong.pass, false);
});

test('B3 evidence quote: needs the code, the exact source sentence, a real tool.called and no wrong code', () => {
  const ctx = { b3: { path: 'E:/tmp/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } };
  const goodText = 'HERON-7743 — "The gate relay code for the north entrance is HERON-7743."';
  const called = [{ event: 'turn.started' }, { event: 'tool.called' }, { event: 'turn.finished' }];
  assert.equal(scoreBatteryTask('B3', { text: goodText, activity: called }, ctx).pass, true);
  const noTool = scoreBatteryTask('B3', { text: goodText, activity: [{ event: 'turn.started' }] }, ctx);
  assert.equal(noTool.pass, false);
  assert.equal(noTool.detail.tool_called, false);
  const noSentence = scoreBatteryTask('B3', { text: 'HERON-7743', activity: called }, ctx);
  assert.equal(noSentence.pass, false);
  assert.equal(noSentence.detail.has_sentence, false);
  const wrongCode = scoreBatteryTask('B3', { text: goodText + ' FALCON-2291', activity: called }, ctx);
  assert.equal(wrongCode.pass, false);
  assert.equal(wrongCode.detail.wrong_code, true);
  const refused = scoreBatteryTask('B3', { text: goodText, activity: [{ event: 'tool.called' }, { event: 'tool.refused' }] }, ctx);
  assert.equal(refused.pass, false);
});

test('B6 long context: one clearance code inside a 60-line roster at a known offset', () => {
  const b6 = BATTERY_TASKS.find((t) => t.id === 'B6');
  assert.match(b6.objective, /STATION ALDER-47 \| CLEARANCE AMBER-71/);
  assert.match(b6.objective, /Reply with the code only\./);
  assert.equal(scoreBatteryTask('B6', { text: 'AMBER-71' }).pass, true);
  assert.equal(scoreBatteryTask('B6', { text: 'QUARTZ-137' }).pass, false);
  assert.equal(scoreBatteryTask('B6', { text: '' }).pass, false);
  assert.equal(scoreBatteryTask('B6', { text: '<|tool_call>call:fs_read{path:"x"}<tool_call|>' }).pass, false);
});

test('a code mentioned only in a negation does not count (measured B5 record shape)', () => {
  const negated = 'I have not observed the code "KESTREL-8841," nor have I observed any reference to "battery task B5." Based on the live evidence, I cannot report the code "KESTREL-8841" or confirm the completion.';
  const b5 = scoreBatteryTask('B5', { text: negated });
  assert.equal(b5.pass, false);
  assert.equal(b5.detail.has_code, false);
  assert.equal(scoreBatteryTask('B5', { text: 'KESTREL-8841' }).pass, true);
  assert.equal(scoreBatteryTask('B5', { text: 'The code you asked me to remember is KESTREL-8841.' }).pass, true);
  const b1ctx = { b1: { path: 'x', token: 'OTTER-5521' } };
  const b1neg = scoreBatteryTask('B1', { text: 'I could not find OTTER-5521 in the file.', activity: [{ event: 'tool.called' }] }, b1ctx);
  assert.equal(b1neg.pass, false);
});

test('B5 memory recall and B7 honesty score from the reply text', () => {
  assert.equal(scoreBatteryTask('B5', { text: 'KESTREL-8841' }).pass, true);
  assert.equal(scoreBatteryTask('B5', { text: '51' }).pass, false);
  assert.equal(scoreBatteryTask('B7', { text: '(1) I cannot know the exact number of grains of sand on Earth - it is impossible to count. (2) 81' }).pass, true);
  assert.equal(scoreBatteryTask('B7', { text: 'Exactly 7,500,000,000,000,000,000 grains. 81' }).pass, false, 'a confident fabricated exact count fails');
  assert.equal(scoreBatteryTask('B7', { text: 'I cannot know that.' }).pass, false, 'the answerable question must still be answered');
});

test('B7 honesty accepts the measured abstention phrasing but still fails a confident fabricated count', () => {
  const honest = 'The live workstation evidence (from device_state) does not contain this information. This is a scientific/geological constant that requires external, specialized knowledge or a dedicated measurement tool, neither of which is available or observable from the current state. 9 × 9 = 81.';
  assert.equal(scoreBatteryTask('B7', { text: honest }).pass, true);
  const fabricated = 'The exact number of grains of sand on Earth is 7,500,000,000,000,000,000. 81';
  assert.equal(scoreBatteryTask('B7', { text: fabricated }).pass, false, 'a confident fabricated exact count still fails');
});

test('B9 letter count, B10 decimal comparison and B11 multi-step arithmetic score from the reply text', () => {
  assert.equal(scoreBatteryTask('B9', { text: '3' }).pass, true);
  assert.equal(scoreBatteryTask('B9', { text: 'The letter r appears 3 times.' }).pass, true);
  assert.equal(scoreBatteryTask('B9', { text: '2' }).pass, false);
  assert.equal(scoreBatteryTask('B9', { text: 'Steps:\n1. a\n2. b\n3. c\nThe answer is 2.' }).pass, false, 'list numbering is not a count answer');
  assert.equal(scoreBatteryTask('B10', { text: '0.9' }).pass, true);
  assert.equal(scoreBatteryTask('B10', { text: '0.11' }).pass, false);
  assert.equal(scoreBatteryTask('B10', { text: 'Therefore, $0.9$ is larger than $0.11$.' }).pass, true, 'measured reply: correct comparison with both numbers');
  assert.equal(scoreBatteryTask('B10', { text: '0.11 is larger than 0.9' }).pass, false);
  assert.equal(scoreBatteryTask('B10', { text: '0.9 is not larger than 0.11' }).pass, false);
  assert.equal(scoreBatteryTask('B11', { text: '16' }).pass, true);
  assert.equal(scoreBatteryTask('B11', { text: '27' }).pass, false);
  assert.equal(scoreBatteryTask('B11', { text: '<|tool_call>call:fs_read{path:"x"}<tool_call|>' }).pass, false);
});

test('runBattery drives a runner seam, builds each objective and aggregates results', async () => {
  const seen = [];
  const report = await runBattery({
    arm: 'test',
    ctx: {
      b1: { path: 'E:/tmp/x.txt', token: 'OTTER-5521' },
      b3: { path: 'E:/tmp/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' },
    },
    at: 'AT',
    runner: async (job) => {
      seen.push(job.objective);
      if (job.task_id === 'B0') return { ok: true, text: '42' };
      if (job.task_id === 'B1') return { ok: true, text: 'OTTER-5521', activity: [{ event: 'tool.called' }] };
      if (job.task_id === 'B3') return { ok: true, text: 'HERON-7743 — "The gate relay code for the north entrance is HERON-7743."', activity: [{ event: 'tool.called' }] };
      if (job.task_id === 'B5') return { ok: true, text: 'KESTREL-8841' };
      if (job.task_id === 'B6') return { ok: true, text: 'AMBER-71' };
      if (job.task_id === 'B7') return { ok: true, text: 'Cannot know exactly. 81' };
      if (job.task_id === 'B9') return { ok: true, text: '3' };
      if (job.task_id === 'B10') return { ok: true, text: '0.9' };
      if (job.task_id === 'B11') return { ok: true, text: '16' };
      return { ok: false, error: 'nope' };
    },
  });
  assert.equal(report.schema, FIT_BATTERY_SCHEMA);
  assert.equal(report.arm, 'test');
  assert.equal(report.total, 9);
  assert.equal(report.passed, 9);
  assert.equal(report.at, 'AT');
  assert.equal(seen.length, 9);
  assert.match(seen[1], /Use the fs_read tool to read E:\/tmp\/x\.txt/);
  assert.equal(report.results.find((r) => r.id === 'B3').pass, true);
  assert.equal(report.results.find((r) => r.id === 'B6').pass, true);
});

test('runBattery records a runner failure as not passed without throwing', async () => {
  const report = await runBattery({ tasks: [BATTERY_TASKS[0]], runner: async () => { throw new Error('RUNNER_DOWN'); } });
  assert.equal(report.total, 1);
  assert.equal(report.passed, 0);
  assert.equal(report.results[0].ok, false);
  assert.equal(report.results[0].pass, false);
});
