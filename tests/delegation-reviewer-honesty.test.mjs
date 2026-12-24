// The reviewer must be truthful: no silent fixture verdict in production, no
// silent auto-selection of the first ready cloud slot, effort/context explicit
// or NOT_SET, and a fixture verdict tagged fixture / NO_MODEL rather than
// recorded as a model review.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-honesty-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
fs.mkdirSync(process.env.CIPHER_HOME, { recursive: true });
process.env.CIPHER_CLOUD_PROVIDER_STATE = path.join(DIR, 'providers.json');
process.env.CIPHER_CLOUD_RECEIPTS = path.join(DIR, 'receipts.jsonl');
process.env.CIPHER_CLOUD_RATES = path.join(DIR, 'rates.json');
delete process.env.CIPHER_DELEGATION_FIXTURE;
delete process.env.CIPHER_DELEGATION_SLOT;
delete process.env.CIPHER_DELEGATION_MODEL;
delete process.env.CIPHER_HARNESS_FIXTURE;

const { runWithDelegation } = await import('../src/harness/delegation-turn.mjs');
const { consultAdvisor, ADVISOR_TRIGGERS } = await import('../src/harness/advisor.mjs');
const { setCeiling, setProviderEnabled } = await import('../src/cloud/state.mjs');
const { EvidenceWriter } = await import('../src/harness/evidence.mjs');

const doneTurn = async () => ({ intent: 'model', state: 'observant', reply: 'done', data: { failure: null } });

test('ASK with no reviewer target and no test flag refuses by name instead of using the fixture', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  let ran = 0;
  const out = await runWithDelegation({
    raw: 'do the bounded task',
    ctx: { mainModel: 'local-main' },
    run: async () => { ran += 1; return doneTurn(); },
  });
  assert.equal(ran, 1);
  assert.equal(out.delegation.reviewer, 'no-reviewer');
  assert.ok(out.delegation.reviews.length >= 1);
  for (const review of out.delegation.reviews) {
    assert.equal(review.ok, false);
    assert.equal(review.verdict, null);
    assert.equal(review.reason, 'ADVISOR_REVIEW_FAILED');
    assert.match(String(review.error), /DELEGATION_REVIEWER_NOT_CONFIGURED/);
  }
  assert.equal(out.delegation.reviews.some((review) => review.verdict === 'FIXTURE_VERDICT'), false);
});

test('the fixture runs only under the explicit test flag and its verdict is tagged fixture/no-model, never a review', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  try {
    const out = await runWithDelegation({
      raw: 'finish the bounded task',
      ctx: { mainModel: 'local-main' },
      run: doneTurn,
    });
    assert.equal(out.delegation.reviewer, 'fixture');
    assert.ok(out.delegation.reviews.length >= 1);
    for (const review of out.delegation.reviews) {
      assert.equal(review.ok, true);
      assert.equal(review.verdict, 'FIXTURE_VERDICT');
      assert.equal(review.fixture, true);
      assert.equal(review.model, 'NO_MODEL');
      assert.equal(review.receipt.kind, 'FIXTURE_VERDICT_NOT_A_MODEL');
      assert.notEqual(review.receipt.kind, 'ADVISOR_REVIEW');
      assert.equal(review.receipt.fixture, true);
      assert.equal(review.receipt.reviewer_model, 'NO_MODEL');
      assert.equal(review.delegation.honesty.model_result, 'NOT_A_MODEL_RESULT');
    }
  } finally {
    delete process.env.CIPHER_DELEGATION_FIXTURE;
  }
});

test('a ready cloud slot is never auto-selected as reviewer when no slot or model was named', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  // A loopback closed port and an invented test key: if selection happened the
  // call fails locally and fast; nothing leaves the machine.
  process.env.CIPHER_CLOUD_NVIDIA_BASE_URL = 'http://127.0.0.1:1/v1';
  process.env.CIPHER_CLOUD_NVIDIA_KEY = 'FAKE-KEY-honesty-test-only';
  setCeiling({ file: process.env.CIPHER_CLOUD_PROVIDER_STATE, slot: 'nvidia', ceiling: { tokens: 1000, cost: null }, actor: 'operator' });
  setProviderEnabled({ file: process.env.CIPHER_CLOUD_PROVIDER_STATE, slot: 'nvidia', enabled: true, actor: 'operator' });
  new EvidenceWriter(process.env.CIPHER_CLOUD_RECEIPTS).write({
    schema: 'cipher-cloud-discovery-receipt/1', kind: 'discovery', id: 'discovery-nvidia-honesty',
    at: '2026-12-23T00:00:00.000Z', provider: 'nvidia', models: ['probe/model-a'], count: 1,
    state: 'CATALOGUE_READ', egress: { state: 'DECLARED', host: 'integrate.api.nvidia.com' }, status: 200,
  });
  try {
    const out = await runWithDelegation({
      raw: 'continue the task',
      ctx: { mainModel: 'local-main' },
      run: doneTurn,
    });
    assert.equal(out.delegation.reviewer, 'no-reviewer', 'a ready slot is not chosen unless the operator named it');
    assert.match(String(out.delegation.reviews[0].error), /DELEGATION_REVIEWER_NOT_CONFIGURED/);
  } finally {
    delete process.env.CIPHER_CLOUD_NVIDIA_KEY;
    delete process.env.CIPHER_CLOUD_NVIDIA_BASE_URL;
  }
});

const conversation = [
  { id: 'u1', kind: 'user', text: 'fix the build' },
  { id: 'a1', kind: 'assistant', text: 'trying' },
];

test('effort and context are sent when configured and reported NOT_SET when they are not', async () => {
  let configuredRequest = null;
  const configured = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.STUCK,
    conversation,
    mainModel: 'm',
    reviewer: (request) => { configuredRequest = request.reviewer; return { verdict: 'PROCEED' }; },
    effort: 'high',
    context: 'full',
  });
  assert.equal(configuredRequest.effort, 'high');
  assert.equal(configuredRequest.context, 'full');
  assert.equal(configured.receipt.reviewer_effort, 'high');
  assert.equal(configured.receipt.reviewer_context, 'full');
  assert.equal(configured.receipt.kind, 'ADVISOR_REVIEW');

  let bareRequest = null;
  const bare = await consultAdvisor({
    trigger: ADVISOR_TRIGGERS.STUCK,
    conversation,
    mainModel: 'm',
    reviewer: (request) => { bareRequest = request.reviewer; return { verdict: 'PROCEED' }; },
  });
  assert.equal(bareRequest.effort, 'NOT_SET');
  assert.equal(bareRequest.context, 'NOT_SET');
  assert.equal(bare.receipt.reviewer_effort, 'NOT_SET');
  assert.equal(bare.receipt.reviewer_context, 'NOT_SET');
});
