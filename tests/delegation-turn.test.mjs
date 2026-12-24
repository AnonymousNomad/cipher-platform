import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const initialHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-turn-'));
process.env.CIPHER_HOME = initialHome;
process.env.CIPHER_COMPACTION = '0';

const { runWithDelegation, createFixtureDelegationReviewer } = await import('../src/harness/delegation-turn.mjs');
const { consultAdvisor, ADVISOR_TRIGGERS } = await import('../src/harness/advisor.mjs');
const { residentTurn } = await import('../src/resident.mjs');
const { appendChatTurn } = await import('../src/session.mjs');
const { ExecutionTrace } = await import('../src/execution-trace.mjs');
const { createHarnessService } = await import('../src/harness/service.mjs');
const { resetAffordanceSession } = await import('../src/harness/conversation-affordances.mjs');
const router = await import('../src/router.mjs');
import { liveSkipReason } from './isolation.mjs';

const PROJECTION = { generated_at: '2026-12-12T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

function home(label) {
  const value = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-' + label + '-'));
  process.env.CIPHER_HOME = value;
  resetAffordanceSession();
  return value;
}

function residentOptions(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }, { name: 'memory_retrieve', class: 0 }],
    noRemember: true,
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

test('D0 is the default and performs no delegation review', async () => {
  home('d0');
  delete process.env.CIPHER_DELEGATION_MODE;
  let mainCalls = 0;
  const out = await runWithDelegation({
    raw: 'do the work',
    ctx: {},
    run: async () => {
      mainCalls += 1;
      return { intent: 'model', state: 'observant', reply: 'done', data: { failure: null } };
    },
  });
  assert.equal(mainCalls, 1);
  assert.equal(out.reply, 'done');
  assert.equal(out.delegation, undefined);
});

test('D1 uses the no-egress fixture before acting and when work is believed done', async () => {
  home('d1');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const events = [];
  // 2026-12-23 (WS-2 item 9 / WS-5 item 4): the fixture runs only under an
  // explicit test switch and its verdict is tagged fixture/no-model; the
  // no-egress, zero-credit and unchanged-main-model guarantees still hold.
  const out = await runWithDelegation({
    raw: 'finish the bounded task',
    ctx: { mainModel: 'local-test-model', delegationFixture: true },
    run: async () => {
      events.push('main');
      return { intent: 'model', state: 'observant', reply: 'done', data: { failure: null } };
    },
  });
  assert.deepEqual(events, ['main']);
  assert.equal(out.delegation.reviewer, 'fixture');
  assert.deepEqual(out.delegation.reviews.map((review) => review.trigger), ['before_acting', 'work_believed_done']);
  assert.equal(out.delegation.main_model_unchanged, true);
  for (const review of out.delegation.reviews) {
    assert.equal(review.ok, true);
    assert.equal(review.verdict, 'FIXTURE_VERDICT');
    assert.equal(review.fixture, true, 'the fixture verdict must be tagged fixture');
    assert.equal(review.model, 'NO_MODEL');
    assert.equal(review.receipt.kind, 'FIXTURE_VERDICT_NOT_A_MODEL');
    assert.equal(review.main_model, 'local-test-model');
    assert.equal(review.delegation.honesty.real_model_gate, 'NOT_RUN');
    assert.equal(review.delegation.honesty.network_egress, 'NONE');
    assert.equal(review.delegation.honesty.credits_spent, 0);
    assert.equal(review.receipt.delegation.honesty.model_result, 'NOT_A_MODEL_RESULT');
  }
});

test('the fixture propagates review evidence but never persists transcript text', async () => {
  home('receipt-privacy');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const sensitive = 'SENSITIVE_SENTENCE_NEVER_PERSIST_78341';
  const service = createHarnessService({});
  const result = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.STUCK,
    conversation: [{ id: 'secret', kind: 'user', text: sensitive }, { id: 'error', kind: 'error', text: 'build failed' }],
    mainModel: 'local-main',
    reviewer: createFixtureDelegationReviewer({ service }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.delegation.honesty.real_model_gate, 'NOT_RUN');
  assert.equal(result.receipt.delegation.honesty.network_egress, 'NONE');
  assert.equal(JSON.stringify(result).includes(sensitive), false);
  assert.equal(JSON.stringify(service.receipts.read()).includes(sensitive), false);
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else files.push(file);
    }
  };
  walk(process.env.CIPHER_HOME);
  for (const file of files) assert.equal(fs.readFileSync(file, 'utf8').includes(sensitive), false, file);
});

test('whole-conversation review exceeds 100 turns and includes tool, error and control items in order', async () => {
  home('whole-conversation');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  for (let i = 0; i < 101; i += 1) appendChatTurn({ operator: 'question ' + i, reply: 'answer ' + i });
  const seen = [];
  const executionTrace = new ExecutionTrace();
  executionTrace.add('progress.update', { stage: 'verification', status: 'completed' });
  await runWithDelegation({
    raw: 'review the current mission',
    ctx: {
      executionTrace,
      mainModel: 'local-main',
      delegationReviewer: async (request) => {
        seen.push(...request.conversation);
        return { verdict: 'REVIEWED' };
      },
    },
    run: async () => ({
      intent: 'model',
      state: 'observant',
      reply: 'done',
      data: {
        failure: null,
        tool_calls: [{ tool: 'fs_read', ok: true, args: { path: 'MISSION.md' }, result: { text: 'observed' } }],
        guard_refusals: [{ error: 'DENIED_EXAMPLE' }],
      },
    }),
  });
  assert.ok(seen.length >= 205, 'all 101 durable turns, current input and observed items are present');
  assert.equal(seen[0].text, 'question 0');
  assert.equal(seen[1].text, 'answer 0');
  assert.ok(seen.some((item) => item.kind === 'tool_output' && item.text.includes('MISSION.md')));
  assert.ok(seen.some((item) => item.kind === 'error' && item.text.includes('DENIED_EXAMPLE')));
  assert.ok(seen.some((item) => item.kind === 'control' && item.text.includes('verification')));
  assert.equal(seen.at(-1).text, 'done');
});

test('before_changing_approach fires between the rejected first reply and the recovery call', async () => {
  home('trigger-order');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const events = [];
  const replies = [
    'The file was written. {"result":{"invented":true}}',
    'The first reply was discarded; no tool result was observed.',
  ];
  const out = await runWithDelegation({
    raw: 'summarize what you know',
    ctx: {
      mainModel: 'local-main',
      delegationReviewer: async (request) => {
        events.push('review:' + request.trigger);
        return { verdict: 'PROCEED' };
      },
    },
    run: async (ctx) => residentTurn('summarize what you know', residentOptions({
      ...ctx,
      chat: async () => {
        const call = events.filter((event) => event.startsWith('main:')).length + 1;
        events.push('main:' + call);
        const reply = replies[Math.min(call - 1, 1)];
        return { available: true, reply, usage: { prompt_tokens: 20, completion_tokens: 4 } };
      },
    })),
  });
  assert.equal(out.data.failure, null);
  assert.deepEqual(events, [
    'review:before_acting',
    'main:1',
    'review:before_changing_approach',
    'main:2',
    'review:work_believed_done',
  ]);
});

test('stuck and reviewer failures are receipts, not a fake review or a second main-model failure', async () => {
  home('stuck');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const out = await runWithDelegation({
    raw: 'try the unavailable model',
    ctx: {
      mainModel: 'local-main',
      delegationReviewer: async () => { throw new Error('fixture reviewer unavailable'); },
    },
    run: async () => ({
      intent: 'model', state: 'concerned', reply: 'model unavailable',
      failure: { kind: 'ENGINE_BUSY' }, data: { failure: { kind: 'ENGINE_BUSY' } },
    }),
  });
  assert.equal(out.failure.kind, 'ENGINE_BUSY');
  assert.deepEqual(out.delegation.reviews.map((review) => review.trigger), ['before_acting', 'stuck']);
  assert.ok(out.delegation.reviews.every((review) => review.ok === false));
  assert.ok(out.delegation.reviews.every((review) => review.reason === 'ADVISOR_REVIEW_FAILED'));
  assert.ok(out.delegation.reviews.every((review) => review.main_model === 'local-main'));
});

test('the actual named-capability router path attaches fixture reviews without switching the main model', async () => {
  home('router');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  // 2026-12-23 (WS-2 item 9 / WS-5 item 4): the fixture lane runs only under
  // the explicit test switch; the attached reviews are tagged fixture/no-model
  // while the no-egress, zero-credit and unchanged-main-model checks stay.
  const savedFixture = process.env.CIPHER_DELEGATION_FIXTURE;
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  try {
    const message = 'fs_read: answer with one short plain sentence.';
    assert.equal(router.namesLegalCapability(message), 'fs_read');
    const out = await router.handleMessage(message, residentOptions({
      mainModel: 'local-main',
      chat: async () => ({ available: true, reply: 'done', usage: { prompt_tokens: 10, completion_tokens: 2 } }),
    }));
    assert.equal(out.intent, 'model');
    assert.equal(out.delegation.reviewer, 'fixture');
    assert.equal(out.delegation.main_model_unchanged, true);
    assert.deepEqual(out.delegation.reviews.map((review) => review.trigger), ['before_acting', 'work_believed_done']);
    assert.ok(out.delegation.reviews.every((review) => review.fixture === true && review.model === 'NO_MODEL'));
    assert.ok(out.delegation.reviews.every((review) => review.delegation.honesty.network_egress === 'NONE'));
    assert.ok(out.delegation.reviews.every((review) => review.delegation.honesty.credits_spent === 0));
  } finally {
    if (savedFixture === undefined) delete process.env.CIPHER_DELEGATION_FIXTURE; else process.env.CIPHER_DELEGATION_FIXTURE = savedFixture;
  }
});

test('a plain conversation turn routed through the router consults no delegation reviewer', { skip: liveSkipReason() }, async () => {
  home('router-conversation');
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  let calls = 0;
  const out = await router.handleMessage('In one short sentence, explain what a variable is.', residentOptions({
    mainModel: 'local-main',
    chat: async () => { calls += 1; return { available: true, reply: 'A name bound to a value.', usage: { prompt_tokens: 12, completion_tokens: 7 } }; },
  }));
  assert.equal(out.intent, 'model');
  assert.equal(calls, 1, 'the local model answered the question itself');
  assert.equal(out.delegation, undefined, 'no cloud reviewer is consulted for a prose answer');
});
