// The advisor: a second model reviews the whole conversation, and the main
// model is never switched.

import test from 'node:test';
import assert from 'node:assert/strict';

const { consultAdvisor, ADVISOR_TRIGGERS } = await import('../src/harness/advisor.mjs');

const conversation = [
  { id: 'p', kind: 'prefix', text: 'SYSTEM' },
  { id: 'u1', kind: 'user', text: 'fix the build' },
  { id: 't1', kind: 'tool_output', text: 'error: cannot find module' },
  { id: 'a1', kind: 'assistant', text: 'I will try a different approach' },
];

const reviewer = (request) => ({ verdict: 'PROCEED', notes: 'saw ' + request.conversation_items + ' items' });

test('all four triggers are accepted, and nothing else is', async () => {
  for (const trigger of Object.values(ADVISOR_TRIGGERS)) {
    const r = await consultAdvisor({ trigger, conversation, mainModel: 'minimax-m4', reviewer });
    assert.equal(r.ok, true, trigger + ' must be a real trigger');
  }
  const bad = await consultAdvisor({ trigger: 'whenever_i_feel_like_it', conversation, reviewer });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'ADVISOR_TRIGGER_UNKNOWN');
});

test('the main model is never switched', async () => {
  const r = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.STUCK,
    conversation,
    mainModel: 'minimax-m4',
    reviewer: () => ({ verdict: 'CHANGE_APPROACH' }),
  });
  assert.equal(r.main_model, 'minimax-m4', 'the working model survives the review');
  assert.equal(r.receipt.main_model, 'minimax-m4');
});

test('the advisor sees the whole conversation, in order, unprojected', async () => {
  let seen = null;
  await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.BEFORE_ACTING,
    conversation,
    mainModel: 'm',
    reviewer: (request) => { seen = request.conversation; return { verdict: 'PROCEED' }; },
  });
  assert.equal(seen.length, conversation.length);
  assert.deepEqual(seen.map((i) => i.id), conversation.map((i) => i.id));
  assert.equal(seen[2].text, 'error: cannot find module', 'the error is visible to the reviewer');
});

test('the advisor has its own effort and its own context', async () => {
  const r = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.WORK_BELIEVED_DONE,
    conversation,
    mainModel: 'm',
    reviewer,
    effort: 'high',
    context: 'full',
  });
  assert.equal(r.reviewer.effort, 'high');
  assert.equal(r.reviewer.context, 'full');
  assert.equal(r.receipt.reviewer_effort, 'high');
  // Nothing is borrowed from the main model.
  const bare = await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation, mainModel: 'm', reviewer });
  assert.equal(bare.reviewer.effort, null);
});

test('a reviewer that throws or says nothing is a refusal, never a silent pass', async () => {
  const threw = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.STUCK,
    conversation,
    mainModel: 'm',
    reviewer: () => { throw new Error('model unavailable'); },
  });
  assert.equal(threw.ok, false);
  assert.equal(threw.reason, 'ADVISOR_REVIEW_FAILED');
  assert.equal(threw.verdict, null);
  assert.equal(threw.main_model, 'm', 'the main model is reported unchanged even on a refusal');

  const silent = await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation, reviewer: () => ({}) });
  assert.equal(silent.ok, false);
  assert.equal(silent.reason, 'ADVISOR_VERDICT_MISSING');
});

test('a missing reviewer or conversation is refused', async () => {
  assert.equal((await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation })).reason, 'ADVISOR_REVIEWER_REQUIRED');
  assert.equal((await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, reviewer })).reason, 'ADVISOR_CONVERSATION_REQUIRED');
});

test('the receipt records what was reviewed and by whom', async () => {
  const r = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.BEFORE_CHANGING_APPROACH,
    conversation,
    mainModel: 'm',
    reviewer,
    effort: 'max',
    context: 'full',
  });
  assert.equal(r.receipt.kind, 'ADVISOR_REVIEW');
  assert.equal(r.receipt.trigger, ADVISOR_TRIGGERS.BEFORE_CHANGING_APPROACH);
  assert.equal(r.receipt.conversation_items, 4);
  assert.equal(r.receipt.verdict, 'PROCEED');
});
