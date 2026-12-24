// DELEGATION MODE D1/ASK ON A REAL CLOUD SLOT - loopback gateway, fake key.
//
// Proves that once an operator-enabled cloud slot exists, the D1 reviewer is
// the cloud model through the product's own transport, meter and harness seam:
// the WHOLE conversation reaches the model as its prompt, the receipt keeps a
// generic objective (no transcript text), and the honesty block says
// REAL_MODEL_RESULT. The gateway is a loopback server and the key is a fake
// value this test invents; nothing leaves the machine.

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-cloud-'));
process.env.CIPHER_HOME = home;

const FAKE_KEY = 'FAKE-KEY-delegation-review-probe';
const seen = { chatCalls: 0, messages: [] };

const server = http.createServer((req, res) => {
  const url = String(req.url || '');
  if (url.endsWith('/models')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      object: 'list',
      data: [
        { id: 'probe/reviewer-model', object: 'model' },
        { id: 'qwen/qwen4-35b-a3b', object: 'model' },
      ],
    }));
    return;
  }
  if (url.endsWith('/chat/completions')) {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      seen.chatCalls += 1;
      try {
        const parsed = JSON.parse(body);
        if (Array.isArray(parsed.messages)) seen.messages.push(parsed.messages);
      } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: 'chatcmpl-probe-1',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'qwen/qwen4-35b-a3b',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: 'APPROVE\nLooks consistent; no further risk named.' },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 800, completion_tokens: 12, total_tokens: 812 },
      }));
    });
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const loopbackPort = server.address().port;

process.env.CIPHER_CLOUD_NVIDIA_KEY = FAKE_KEY;
process.env.CIPHER_CLOUD_NVIDIA_BASE_URL = 'http://127.0.0.1:' + loopbackPort + '/v1';

const { cloudRouteHandlers, cloudService } = await import(pathToFileURL('E:/pc-manager/src/cloud/routes.mjs').href);
const { runWithDelegation } = await import(pathToFileURL('E:/pc-manager/src/harness/delegation-turn.mjs').href);
const { selectCloudReviewTarget, parseCloudVerdict } = await import(pathToFileURL('E:/pc-manager/src/harness/cloud-delegation-reviewer.mjs').href);
const { appendChatTurn } = await import(pathToFileURL('E:/pc-manager/src/session.mjs').href);

test.after(() => { try { server.close(); } catch { /* already closed */ } });

test('an enabled cloud slot turns D1 into the hosted reviewer: whole conversation, generic receipt objective', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const ceiling = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', ceiling: { tokens: 50000, cost: null } } });
  assert.equal(ceiling.ok, true);
  const enabled = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', enabled: true } });
  assert.equal(enabled.ok, true);
  const discovered = await cloudRouteHandlers['cloud-discover']({ body: { slot: 'nvidia' } });
  assert.equal(discovered.ok, true);

  appendChatTurn({ operator: 'SENSITIVE_OPERATOR_SENTENCE_441', reply: 'SENSITIVE_REPLY_SENTENCE_442' });

  // 2026-12-23 (WS-5 item 4 / WS-2 item 9): the reviewer no longer auto-selects
  // the first ready cloud slot. With no slot named the review is refused by
  // name and the transport is never called; naming the slot explicitly is what
  // selects the hosted reviewer below.
  delete process.env.CIPHER_DELEGATION_SLOT;
  delete process.env.CIPHER_DELEGATION_MODEL;
  const callsBefore = seen.chatCalls;
  const unnamed = await runWithDelegation({
    raw: 'continue the task',
    ctx: { mainModel: 'local-test-model' },
    run: async () => ({ intent: 'model', state: 'observant', reply: 'done', data: { failure: null } }),
  });
  assert.equal(unnamed.delegation.reviewer, 'no-reviewer', 'no slot named means a refusal, never a ready-slot pick');
  assert.ok(unnamed.delegation.reviews.length >= 1);
  for (const review of unnamed.delegation.reviews) {
    assert.equal(review.ok, false);
    assert.equal(review.verdict, null);
    assert.equal(review.reason, 'ADVISOR_REVIEW_FAILED');
    assert.match(String(review.error), /DELEGATION_REVIEWER_NOT_CONFIGURED/);
  }
  assert.equal(seen.chatCalls, callsBefore, 'a refusal takes no cloud transport call');

  const out = await runWithDelegation({
    raw: 'continue the task',
    ctx: { mainModel: 'local-test-model', delegationSlot: 'nvidia' },
    run: async () => ({ intent: 'model', state: 'observant', reply: 'done', data: { failure: null } }),
  });

  assert.equal(out.delegation.reviewer, 'cloud:nvidia');
  assert.deepEqual(out.delegation.reviews.map((review) => review.trigger), ['before_acting', 'work_believed_done']);
  for (const review of out.delegation.reviews) {
    assert.equal(review.ok, true);
    assert.equal(review.verdict, 'APPROVE');
    assert.equal(review.main_model, 'local-test-model');
    assert.equal(review.delegation.honesty.provider, 'cloud:nvidia');
    assert.equal(review.delegation.honesty.model_result, 'REAL_MODEL_RESULT');
    assert.equal(review.delegation.honesty.real_model_gate, 'RUN');
  }
  assert.ok(seen.chatCalls >= 2, 'the cloud model answers each review');
  const prompted = seen.messages.flat().map((message) => String(message.content || '')).join('\n');
  assert.match(prompted, /SENSITIVE_OPERATOR_SENTENCE_441/, 'the whole conversation reaches the cloud model');
  assert.match(prompted, /SENSITIVE_REPLY_SENTENCE_442/);
  assert.match(prompted, /continue the task/, 'the current request is part of the conversation');
  const receiptsText = JSON.stringify(cloudService.receipts.read());
  assert.ok(receiptsText.includes('Review the whole conversation'), 'the receipt records the review mission');
  assert.equal(receiptsText.includes('SENSITIVE_OPERATOR_SENTENCE_441'), false, 'the receipt objective stays generic');
  assert.equal(receiptsText.includes('SENSITIVE_REPLY_SENTENCE_442'), false);
});

test('the reviewer picks a preferred discovered model and never an undiscovered one', () => {
  const target = selectCloudReviewTarget({ slotId: 'nvidia' });
  assert.equal(target.ok, true);
  assert.equal(target.model, 'qwen/qwen4-35b-a3b');
  const missing = selectCloudReviewTarget({ slotId: 'nvidia', model: 'never/discovered' });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'MODEL_NOT_DISCOVERED');
});

test('a named cloud slot that is not ready refuses the review; it never falls back to the fixture verdict', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const out = await runWithDelegation({
    raw: 'continue',
    ctx: { mainModel: 'local-test-model', delegationSlot: 'minimax' },
    run: async () => ({ intent: 'model', state: 'observant', reply: 'done', data: { failure: null } }),
  });
  assert.equal(out.delegation.reviewer, 'cloud-refused');
  assert.ok(out.delegation.reviews.length >= 1);
  for (const review of out.delegation.reviews) {
    assert.equal(review.ok, false);
    assert.equal(review.verdict, null);
    assert.equal(review.reason, 'ADVISOR_REVIEW_FAILED');
  }
  assert.equal(out.delegation.reviews.some((review) => review.verdict === 'FIXTURE_VERDICT'), false);
});

test('the verdict parser reads the three words and otherwise keeps the model text', () => {
  assert.equal(parseCloudVerdict('APPROVE\nfine').verdict, 'APPROVE');
  assert.equal(parseCloudVerdict('concern: check the test').verdict, 'CONCERN');
  assert.equal(parseCloudVerdict('BLOCK').verdict, 'BLOCK');
  assert.equal(parseCloudVerdict('Verdict: APPROVE - ok').verdict, 'APPROVE');
  assert.equal(parseCloudVerdict('The plan looks fine to me.').verdict, 'The plan looks fine to me.');
  assert.equal(parseCloudVerdict('   ').verdict, null);
});
