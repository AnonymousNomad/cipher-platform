// THE CLOUD REVIEWER REQUIRES AN EXPLICIT SLOT AND REPORTS ITS OWN SETTINGS.
//
// 2026-12-23 (WS-5 item 4 / item 2 of the follow-up slice): runCloudPrompt and
// askCloudDelegation must never auto-select the first ready slot, and the
// reviewer's effort/context must travel to the transport when configured or be
// reported NOT_SET when not. A named slot that is not ready still refuses and
// never falls back to a fixture verdict (D119).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-reviewer-explicit-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
fs.mkdirSync(process.env.CIPHER_HOME, { recursive: true });
process.env.CIPHER_CLOUD_PROVIDER_STATE = path.join(DIR, 'providers.json');
process.env.CIPHER_CLOUD_RECEIPTS = path.join(DIR, 'receipts.jsonl');
process.env.CIPHER_CLOUD_RATES = path.join(DIR, 'rates.json');
delete process.env.CIPHER_DELEGATION_FIXTURE;
delete process.env.CIPHER_DELEGATION_SLOT;
delete process.env.CIPHER_DELEGATION_MODEL;
delete process.env.CIPHER_DELEGATION_EFFORT;
delete process.env.CIPHER_DELEGATION_CONTEXT;
delete process.env.CIPHER_DELEGATION_MAX_TOKENS;
delete process.env.CIPHER_HARNESS_FIXTURE;
// An invented test key for the isolated temp state; nothing leaves the machine.
process.env.CIPHER_CLOUD_NVIDIA_KEY = 'FAKE-KEY-reviewer-explicit-test';

const { createCloudDelegationReviewer, askCloudDelegation, selectCloudReviewTarget } = await import('../src/harness/cloud-delegation-reviewer.mjs');
const { consultAdvisor, ADVISOR_TRIGGERS } = await import('../src/harness/advisor.mjs');
const { setCeiling, setProviderEnabled } = await import('../src/cloud/state.mjs');
const { EvidenceWriter } = await import('../src/harness/evidence.mjs');

// A READY, DISCOVERED SLOT IN THE ISOLATED TEMP STATE. If selection happened
// without an explicit slot, it would pick nvidia from here; the test proves it
// does not.
setCeiling({ file: process.env.CIPHER_CLOUD_PROVIDER_STATE, slot: 'nvidia', ceiling: { tokens: 50000, cost: null }, actor: 'operator' });
setProviderEnabled({ file: process.env.CIPHER_CLOUD_PROVIDER_STATE, slot: 'nvidia', enabled: true, actor: 'operator' });
new EvidenceWriter(process.env.CIPHER_CLOUD_RECEIPTS).write({
  schema: 'cipher-cloud-discovery-receipt/1', kind: 'discovery', id: 'discovery-nvidia-explicit',
  at: '2026-12-23T00:00:00.000Z', provider: 'nvidia', models: ['probe/reviewer-model'], count: 1,
  state: 'CATALOGUE_READ', egress: { state: 'DECLARED', host: 'integrate.api.nvidia.com' }, status: 200,
});

function stubTransportFactory(calls, reply = 'APPROVE\nlooks consistent.') {
  return () => ({
    egress: () => ({ state: 'NONE', host: null }),
    base_url: () => 'http://127.0.0.1:1/v1',
    chat: async (args) => {
      calls.push(args);
      return {
        ok: true, kind: 'chat', provider: 'nvidia', model: args.model, text: reply,
        tool_calls: [], finish_reason: 'stop',
        usage: { prompt_tokens: 10, completion_tokens: 2 }, response_id: 'resp-stub',
        status: 200, at: '2026-12-23T00:00:00.000Z', egress: { state: 'NONE', host: null },
      };
    },
  });
}

const conversation = [
  { id: 'u1', kind: 'user', text: 'fix the build' },
  { id: 'a1', kind: 'assistant', text: 'trying' },
];

test('no slot named refuses by name with zero transport calls', async () => {
  assert.equal(selectCloudReviewTarget({}).reason, 'DELEGATION_SLOT_REQUIRED');
  const calls = [];
  const createTransport = stubTransportFactory(calls);
  const ask = await askCloudDelegation({ question: 'what next?', conversation, createTransport });
  assert.equal(ask.ok, false);
  assert.equal(ask.error, 'DELEGATION_SLOT_REQUIRED');
  const modelOnly = await askCloudDelegation({ question: 'what next?', conversation, model: 'probe/reviewer-model', createTransport });
  assert.equal(modelOnly.ok, false);
  assert.equal(modelOnly.error, 'DELEGATION_SLOT_REQUIRED', 'a model without a slot must not pick a slot');
  const reviewer = createCloudDelegationReviewer({ createTransport });
  const reviewed = await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation, mainModel: 'local-main', reviewer });
  assert.equal(reviewed.ok, false);
  assert.equal(reviewed.reason, 'ADVISOR_REVIEW_FAILED');
  assert.match(String(reviewed.error), /DELEGATION_SLOT_REQUIRED/);
  assert.equal(calls.length, 0, 'no transport call may be made without an explicit slot');
});

test('a named slot is used and effort/context/max_tokens reach the transport, or NOT_SET when unset', async () => {
  const calls = [];
  const createTransport = stubTransportFactory(calls);
  const reviewer = createCloudDelegationReviewer({ slotId: 'nvidia', createTransport, maxTokens: 512 });
  const configured = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.BEFORE_ACTING, conversation, mainModel: 'local-main',
    reviewer, effort: 'high', context: 'full',
  });
  assert.equal(configured.ok, true, String(configured.error || ''));
  assert.equal(configured.verdict, 'APPROVE');
  assert.equal(configured.delegation.honesty.provider, 'cloud:nvidia');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'probe/reviewer-model');
  assert.equal(calls[0].effort, 'high');
  assert.equal(calls[0].context, 'full');
  assert.equal(calls[0].max_tokens, 512);
  assert.equal(configured.notes.reviewer_effort, 'high');
  assert.equal(configured.notes.reviewer_context, 'full');
  assert.equal(configured.notes.reviewer_effort_state, 'SET');
  assert.equal(configured.notes.reviewer_context_state, 'SET');

  const bare = await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation, mainModel: 'local-main', reviewer });
  assert.equal(bare.ok, true, String(bare.error || ''));
  assert.equal(calls.length, 2);
  assert.equal(calls[1].effort, 'NOT_SET');
  assert.equal(calls[1].context, 'NOT_SET');
  assert.equal(bare.notes.reviewer_effort, 'NOT_SET');
  assert.equal(bare.notes.reviewer_context, 'NOT_SET');
  assert.equal(bare.notes.reviewer_effort_state, 'NOT_SET');
  assert.equal(bare.notes.reviewer_context_state, 'NOT_SET');

  // askCloudDelegation carries the same explicit rule and settings seam.
  const bareAsk = await askCloudDelegation({ slotId: 'nvidia', question: 'what next?', conversation, createTransport });
  assert.equal(bareAsk.ok, true, JSON.stringify(bareAsk.error || null));
  assert.equal(bareAsk.answer.startsWith('APPROVE'), true);
  assert.equal(bareAsk.reviewer_effort, 'NOT_SET');
  assert.equal(bareAsk.reviewer_context, 'NOT_SET');
  assert.equal(calls.length, 3);
  assert.equal(calls[2].model, 'probe/reviewer-model');
  assert.equal(calls[2].effort, 'NOT_SET');
  assert.equal(calls[2].context, 'NOT_SET');
  assert.equal(calls[2].max_tokens, undefined);

  const setAsk = await askCloudDelegation({
    slotId: 'nvidia', question: 'what next?', conversation, createTransport,
    effort: 'low', context: 'compact', maxTokens: 256,
  });
  assert.equal(setAsk.ok, true, JSON.stringify(setAsk.error || null));
  assert.equal(calls.length, 4);
  assert.equal(calls[3].effort, 'low');
  assert.equal(calls[3].context, 'compact');
  assert.equal(calls[3].max_tokens, 256);
  assert.equal(setAsk.reviewer_effort_state, 'SET');
  assert.equal(setAsk.reviewer_context_state, 'SET');
});

test('a named slot that is not ready refuses; it never falls back to the fixture verdict', async () => {
  const calls = [];
  const reviewer = createCloudDelegationReviewer({ slotId: 'minimax', createTransport: stubTransportFactory(calls) });
  const out = await consultAdvisor({ trigger: ADVISOR_TRIGGERS.STUCK, conversation, mainModel: 'local-main', reviewer });
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'ADVISOR_REVIEW_FAILED');
  assert.equal(out.verdict, null);
  assert.notEqual(out.verdict, 'FIXTURE_VERDICT');
  assert.match(String(out.error), /PROVIDER_DISABLED|PROVIDER_CREDENTIAL_ABSENT/);
  assert.equal(calls.length, 0);
  const ask = await askCloudDelegation({ slotId: 'minimax', question: 'q', conversation, createTransport: stubTransportFactory(calls) });
  assert.equal(ask.ok, false);
  assert.match(String(ask.error), /PROVIDER_DISABLED|PROVIDER_CREDENTIAL_ABSENT/);
  assert.equal(calls.length, 0);
});
