import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-plan-draft-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const { draftGoalPlan, parseDraft } = await import('../src/plan/draft.mjs');
const { currentForGoal } = await import('../src/plan/store.mjs');
const { makeGoal, makeSteps, TEST_CAPABILITIES } = await import('./plan-fixtures.mjs');

after(() => fs.rmSync(home, { recursive: true, force: true }));

function replyFor(steps = makeSteps()) {
  return JSON.stringify({ steps });
}

test('a valid JSON draft becomes an awaiting plan without executing tools', async () => {
  const calls = [];
  const plan = await draftGoalPlan({
    goal: makeGoal({ id: 'g_valid_draft' }),
    instructions: 'Keep the mission small',
    capabilities: TEST_CAPABILITIES,
    chat: async (request) => {
      calls.push(request);
      return { available: true, reply: replyFor() };
    },
  });
  assert.equal(plan.status, 'awaiting_approval');
  assert.equal(plan.approval, null);
  assert.equal(plan.goal_id, 'g_valid_draft');
  assert.equal(plan.steps[0].tools[0].authority_class, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].stream, false);
  assert.equal(calls[0].thinking, false);
  assert.equal(calls[0].maxTokens, 2048);
  assert.equal(Object.hasOwn(calls[0], 'tools'), false);
  assert.equal(Object.hasOwn(calls[0], 'legalTools'), false);
  assert.equal(calls[0].messages.some((message) => message.content.includes('Keep the mission small')), true);
});

test('one fenced JSON object is accepted', async () => {
  const plan = await draftGoalPlan({
    goal: makeGoal({ id: 'g_fenced' }),
    capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: '```json\n' + replyFor() + '\n```' }),
  });
  assert.equal(plan.goal_id, 'g_fenced');
});

test('prose around the draft and malformed JSON are rejected without creating a plan', async () => {
  for (const text of ['Here is your plan\n' + replyFor(), '{not json}', replyFor() + '\nextra prose']) {
    await assert.rejects(() => draftGoalPlan({
      goal: makeGoal({ id: 'g_invalid' }),
      capabilities: TEST_CAPABILITIES,
      chat: async () => ({ reply: text }),
    }), (e) => {
      assert.equal(e.code, 'PLAN_DRAFT_INVALID');
      assert.equal(typeof e.detail?.draft, 'string');
      assert.equal(e.detail.draft.length <= 12000, true);
      return true;
    });
  }
  assert.equal(currentForGoal('g_invalid'), null);
});

test('an unavailable engine creates no draft and no fallback plan', async () => {
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_unavailable' }),
    capabilities: TEST_CAPABILITIES,
    chat: async () => ({ available: false, reason: 'ENGINE_UNAVAILABLE' }),
  }), (e) => e.code === 'PLAN_DRAFT_UNAVAILABLE');
  assert.equal(currentForGoal('g_unavailable'), null);
});

test('transport failure is reported as unavailable, not invalid operator input', async () => {
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_transport' }),
    capabilities: TEST_CAPABILITIES,
    chat: async () => { throw new Error('connection refused'); },
  }), (e) => e.code === 'PLAN_DRAFT_UNAVAILABLE');
});

test('an excessive or cyclic draft is refused', async () => {
  const many = Array.from({ length: 13 }, (_, index) => ({
    ...makeSteps()[0], id: `S${index + 1}`, depends_on: [],
  }));
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_many' }), capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: replyFor(many) }),
  }), (e) => e.code === 'INVALID_PLAN');

  const cyclic = makeSteps();
  cyclic[0].depends_on = ['S2'];
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_cyclic' }), capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: replyFor(cyclic) }),
  }), (e) => e.code === 'PLAN_DEPENDENCY_CYCLE');
});

test('unknown tools are rejected and claimed Authority classes are never trusted', async () => {
  const unknown = makeSteps();
  unknown[0].tools = [{ name: 'cloud_delete_everything', authority_class: 0 }];
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_unknown' }), capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: replyFor(unknown) }),
  }), (e) => e.code === 'UNKNOWN_CAPABILITY');

  const plan = await draftGoalPlan({
    goal: makeGoal({ id: 'g_classes' }), capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: replyFor() }),
  });
  assert.equal(plan.steps[0].tools[0].authority_class, 1);
  assert.equal(plan.steps[1].tools[0].authority_class, 0);
});

test('a schema failure preserves bounded draft evidence for diagnosis', async () => {
  const invalid = makeSteps();
  delete invalid[0].verify;
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_evidence' }),
    capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: replyFor(invalid), raw: { choices: [{ finish_reason: 'length' }] } }),
  }), (error) => {
    assert.equal(error.code, 'INVALID_PLAN');
    assert.equal(error.detail.validation_error, 'S1 requires deterministic verification');
    assert.match(error.detail.draft, /"id":"S1"/);
    assert.equal(error.detail.draft.length <= 12000, true);
    assert.equal(error.detail.finish_reason, 'length');
    return true;
  });
});

test('the drafting prompt includes the exact verification JSON grammar', async () => {
  let request = null;
  await draftGoalPlan({
    goal: makeGoal({ id: 'g_grammar' }), capabilities: TEST_CAPABILITIES,
    chat: async (input) => { request = input; return { reply: replyFor() }; },
  });
  assert.match(request.messages[0].content, /"verify":\["file exists: example\.txt"\]/);
  assert.match(request.messages[0].content, /Every step verify must be a non-empty array of strings/);
});

test('one malformed draft gets one bounded correction attempt', async () => {
  const requests = [];
  const plan = await draftGoalPlan({
    goal: makeGoal({ id: 'g_repair' }), capabilities: TEST_CAPABILITIES,
    chat: async (request) => {
      requests.push(request);
      if (requests.length === 1) return { reply: '{"steps":[{"id":"S1"}]}' };
      return { reply: replyFor() };
    },
  });
  assert.equal(plan.goal_id, 'g_repair');
  assert.equal(plan.status, 'awaiting_approval');
  assert.equal(requests.length, 2);
  assert.match(requests[1].messages.at(-1).content, /PLAN_DRAFT_INVALID|JSON|correct/i);
  assert.match(requests[1].messages.map((message) => message.content).join('\n'), /"id":"S1"/);
});

test('a second malformed response fails with both drafts preserved', async () => {
  await assert.rejects(() => draftGoalPlan({
    goal: makeGoal({ id: 'g_repair_twice' }), capabilities: TEST_CAPABILITIES,
    chat: async () => ({ reply: '{not json}' }),
  }), (error) => {
    assert.equal(error.code, 'PLAN_DRAFT_INVALID');
    assert.equal(error.detail.initial_draft, '{not json}');
    assert.equal(error.detail.draft, '{not json}');
    return true;
  });
});

test('duplicate closing braces between plan steps are normalized without accepting other malformed JSON', () => {
  const malformed = '{"steps":[\n'
    + '{"id":"S1","objective":"one","depends_on":[],"tools":[],"verify":["file exists: a.txt"],"risks":["x"],"rollback":"r"}\n'
    + '  },\n'
    + '{"id":"S2","objective":"two","depends_on":["S1"],"tools":[],"verify":["file exists: b.txt"],"risks":["x"],"rollback":"r"}\n'
    + '  }\n]}';
  const parsed = parseDraft(malformed);
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.steps[1].id, 'S2');
  assert.throws(() => parseDraft('{"steps":[{"id":"S1",}]}'), (e) => e.code === 'PLAN_DRAFT_INVALID');
});

test('nested objects inside a valid plan are not collapsed by brace normalization', () => {
  const valid = '{"steps":[{"id":"S1","rollback":"r","meta":{"a":1}}]}';
  const parsed = parseDraft(valid);
  assert.deepEqual(parsed.steps[0].meta, { a: 1 });
});

test('the parser accepts only one bounded object', () => {
  assert.deepEqual(parseDraft('{"steps":[]}').steps, []);
  assert.throws(() => parseDraft('[]'), (e) => e.code === 'PLAN_DRAFT_INVALID');
  assert.throws(() => parseDraft('{"steps":[]}{"steps":[]}'), (e) => e.code === 'PLAN_DRAFT_INVALID');
  assert.throws(() => parseDraft('x'.repeat(200001)), (e) => e.code === 'PLAN_DRAFT_INVALID');
});
