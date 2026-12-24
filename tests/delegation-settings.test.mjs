import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const initialHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-settings-'));
process.env.CIPHER_HOME = initialHome;
process.env.CIPHER_COMPACTION = '0';
delete process.env.CIPHER_DELEGATION_MODE;
delete process.env.CIPHER_DELEGATION_SLOT;
delete process.env.CIPHER_DELEGATION_MODEL;

const {
  readSettings, writeSettings, resolveDelegation, delegationState,
  DEFAULT_CONSULTATION_TIMEOUT_MS, DEFAULT_REVIEW_MODE, DEFAULT_SCOPE, DELEGATION_NOTICE,
} = await import('../src/harness/delegation-settings.mjs');
const { consultAdvisor, ADVISOR_TRIGGERS } = await import('../src/harness/advisor.mjs');
const { runWithDelegation } = await import('../src/harness/delegation-turn.mjs');

function home(label) {
  const value = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-' + label + '-'));
  process.env.CIPHER_HOME = value;
  delete process.env.CIPHER_DELEGATION_MODE;
  return value;
}

const CONVERSATION = [{ id: 'u1', kind: 'user', text: 'do the work' }];

test('the defaults are off, regular reviews, five minutes, no conversations', () => {
  home('defaults');
  const s = readSettings();
  assert.equal(s.global.enabled, false);
  assert.equal(s.review_mode, DEFAULT_REVIEW_MODE);
  assert.equal(s.timeout_ms, DEFAULT_CONSULTATION_TIMEOUT_MS);
  assert.deepEqual(s.conversations, {});
  const r = resolveDelegation({ env: {} });
  assert.equal(r.mode, 'OFF');
  assert.equal(r.source, 'default');
  assert.equal(r.scope, DEFAULT_SCOPE);
});

test('a setting survives a round trip, and a bad value falls back instead of throwing', () => {
  home('roundtrip');
  writeSettings({ global: { enabled: true, default_slot: 'nvidia' }, review_mode: 'when_asked', timeout_ms: 45000 });
  const s = readSettings();
  assert.equal(s.global.enabled, true);
  assert.equal(s.global.default_slot, 'nvidia');
  assert.equal(s.review_mode, 'when_asked');
  assert.equal(s.timeout_ms, 45000);

  const bad = writeSettings({ review_mode: 'sometimes', timeout_ms: 'soon' });
  assert.equal(bad.review_mode, DEFAULT_REVIEW_MODE);
  assert.equal(bad.timeout_ms, DEFAULT_CONSULTATION_TIMEOUT_MS);

  const clamped = writeSettings({ timeout_ms: 1 });
  assert.equal(clamped.timeout_ms, 1000);
});

test('precedence: ctx beats env beats the durable setting beats the default', () => {
  home('precedence');
  writeSettings({ global: { enabled: true } });
  assert.equal(resolveDelegation({ env: {} }).mode, 'ASK');
  assert.equal(resolveDelegation({ env: {} }).source, 'settings');
  assert.equal(resolveDelegation({ env: { CIPHER_DELEGATION_MODE: 'OFF' } }).mode, 'OFF');
  assert.equal(resolveDelegation({ env: { CIPHER_DELEGATION_MODE: 'OFF' } }).source, 'env');
  assert.equal(resolveDelegation({ ctx: { delegationMode: 'ASK' }, env: { CIPHER_DELEGATION_MODE: 'OFF' } }).mode, 'ASK');
  assert.equal(resolveDelegation({ ctx: { delegationMode: 'ASK' }, env: { CIPHER_DELEGATION_MODE: 'OFF' } }).source, 'ctx');
  // An unknown mode is kept verbatim so the turn refuses it by name.
  assert.equal(resolveDelegation({ ctx: { delegationMode: 'D9' }, env: {} }).mode, 'D9');
});

test('a per-conversation None turns the advisor off for that scope only', () => {
  home('scope');
  writeSettings({ global: { enabled: true }, conversations: { side: { advisor: 'none' } } });
  assert.equal(resolveDelegation({ env: {}, scope: 'main' }).mode, 'ASK');
  const off = resolveDelegation({ env: {}, scope: 'side' });
  assert.equal(off.mode, 'OFF');
  assert.equal(off.scope_override, 'none');
  // An explicit override still wins over the scope choice.
  assert.equal(resolveDelegation({ ctx: { delegationMode: 'ASK' }, env: {}, scope: 'side' }).mode, 'ASK');
});

test('the state a route shows names the advisor and never a credential', () => {
  home('state');
  writeSettings({ global: { enabled: true, default_slot: 'nvidia', default_model: 'qwen/qwen4-35b-a3b' } });
  const d = delegationState({ env: {} });
  assert.equal(d.enabled, true);
  assert.equal(d.default_slot, 'nvidia');
  assert.equal(d.notice, DELEGATION_NOTICE);
  assert.equal(d.effort, null);
  assert.equal(d.context, null);
  const serialised = JSON.stringify(d);
  assert.equal(/token|secret|api[_-]?key/i.test(serialised), false);
});

test('a consultation that does not answer in time is SKIPPED, never passed', async () => {
  const never = () => new Promise(() => {});
  const r = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.BEFORE_ACTING,
    conversation: CONVERSATION,
    mainModel: 'cipher/test',
    reviewer: never,
    timeoutMs: 25,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'ADVISOR_TIMEOUT_SKIPPED');
  assert.equal(r.verdict, null);
  assert.equal(r.main_model, 'cipher/test');
  assert.equal(r.kind, 'ADVISOR_SKIPPED_TIMEOUT');
  assert.equal(r.receipt.kind, 'ADVISOR_SKIPPED_TIMEOUT');
  assert.equal(r.receipt.timeout_ms, 25);
});

test('a reviewer that answers inside the timeout is still a review', async () => {
  const r = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.WORK_BELIEVED_DONE,
    conversation: CONVERSATION,
    mainModel: 'cipher/test',
    reviewer: async () => ({ verdict: 'APPROVE', model: 'test-reviewer' }),
    timeoutMs: 5000,
  });
  assert.equal(r.ok, true);
  assert.equal(r.verdict, 'APPROVE');
  assert.equal(r.main_model, 'cipher/test');
});

async function turnWith(reviewMode) {
  home('mode-' + reviewMode);
  writeSettings({ global: { enabled: true }, review_mode: reviewMode, timeout_ms: 5000 });
  const seen = [];
  const out = await runWithDelegation({
    raw: 'do the work',
    ctx: { delegationRelevant: true, delegationReviewer: async () => ({ verdict: 'APPROVE', model: 'test-reviewer' }) },
    run: async () => {
      seen.push('ran');
      return { intent: 'model', state: 'observant', reply: 'done', data: { failure: null } };
    },
  });
  return { out, seen };
}

test('regular reviews consult at the checkpoints; when_asked waits for the model', async () => {
  const regular = await turnWith('regular');
  assert.equal(regular.seen.length, 1);
  assert.equal(regular.out.delegation.review_mode, 'regular');
  assert.equal(regular.out.delegation.reviews.length, 2);
  assert.equal(regular.out.delegation.main_model_unchanged, true);

  const asked = await turnWith('when_asked');
  assert.equal(asked.seen.length, 1);
  assert.equal(asked.out.delegation.review_mode, 'when_asked');
  assert.equal(asked.out.delegation.reviews.length, 0);
  assert.equal(asked.out.reply, 'done');
});

test('in when_asked mode a resident that asks is answered', async () => {
  home('asked-run');
  writeSettings({ global: { enabled: true }, review_mode: 'when_asked', timeout_ms: 5000 });
  const out = await runWithDelegation({
    raw: 'do the work',
    ctx: { delegationRelevant: true, delegationReviewer: async () => ({ verdict: 'CONCERN', model: 'test-reviewer' }) },
    run: async (runCtx) => {
      await runCtx.onDelegationTrigger?.('before_changing_approach', { step: 2 });
      return { intent: 'model', state: 'observant', reply: 'done', data: { failure: null } };
    },
  });
  assert.equal(out.delegation.reviews.length, 1);
  assert.equal(out.delegation.reviews[0].trigger, 'before_changing_approach');
  assert.equal(out.delegation.reviews[0].verdict, 'CONCERN');
});

test('the switch off means no review at all, whatever the review mode says', async () => {
  home('off');
  writeSettings({ global: { enabled: false }, review_mode: 'regular' });
  let ran = 0;
  const out = await runWithDelegation({
    raw: 'do the work',
    ctx: { delegationRelevant: true, delegationReviewer: async () => ({ verdict: 'APPROVE', model: 'test-reviewer' }) },
    run: async () => { ran += 1; return { intent: 'model', state: 'observant', reply: 'done', data: { failure: null } }; },
  });
  assert.equal(ran, 1);
  assert.equal(out.delegation, undefined);
});
