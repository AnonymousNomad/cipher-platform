// DELEGATION MODE STAGE 2 - the model-initiated cloud ask (cloud_ask capability)
// AND THE OPERATOR'S MODEL PICKER.
//
// Proves:
//   * cloud_ask is a class-1 (action) capability: without an operator grant the
//     invoke gate refuses it AUTHORITY_REQUIRED;
//   * with a grant but D1/ASK off, the capability refuses DELEGATION_MODE_OFF;
//   * with a grant, D1/ASK and a ready cloud slot, the call opens a pending
//     'question' whose options list every model available (slot|model keys);
//     the operator's answer picks the model and the answer arrives with its
//     receipt and the whole conversation in the prompt;
//   * a denied question refuses DELEGATION_DENIED;
//   * an invalid choice refuses DELEGATION_CHOICE_INVALID;
//   * no answer within CIPHER_CLOUD_ASK_TIMEOUT_MS refuses DELEGATION_ASK_TIMEOUT
//     and expires the pending record.
// The gateway is a loopback server and the key is a fake value this test
// invents; nothing leaves the machine.

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-ask-'));
process.env.CIPHER_HOME = home;
delete process.env.CIPHER_DELEGATION_MODE;

const FAKE_KEY = 'FAKE-KEY-cloud-ask-probe';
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
        id: 'chatcmpl-ask-1',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'qwen/qwen4-35b-a3b',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: 'A durable ledger keeps a tamper-evident record that survives restarts.' },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 300, completion_tokens: 20, total_tokens: 320 },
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

const { cloudRouteHandlers } = await import(pathToFileURL('E:/pc-manager/src/cloud/routes.mjs').href);
const { invoke, listCapabilities } = await import(pathToFileURL('E:/pc-manager/src/workstation/index.mjs').href);
const authority = await import(pathToFileURL('E:/pc-manager/src/authority.mjs').href);
const pending = await import(pathToFileURL('E:/pc-manager/src/pending.mjs').href);
const { appendChatTurn } = await import(pathToFileURL('E:/pc-manager/src/session.mjs').href);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForOpenQuestion(part) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const open = pending.listPending({ status: 'open', limit: 50 })
      .filter((r) => r.kind === 'question' && r.options && r.options.type === 'cloud_model_choice');
    const hit = open.find((r) => !part || String(r.question || '').includes(part));
    if (hit) return hit;
    await sleep(40);
  }
  return null;
}

test.after(() => { try { server.close(); } catch { /* already closed */ } });

test('cloud_ask is a class-1 capability and is refused without an operator grant', async () => {
  const cap = listCapabilities().find((c) => c.name === 'cloud_ask');
  assert.ok(cap, 'cloud_ask is registered');
  assert.equal(cap.class, 1);
  const envelope = await invoke('cloud_ask', { question: 'What is a durable ledger for?' });
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'AUTHORITY_REQUIRED');
});

test('with a grant but D1 ASK off the capability refuses DELEGATION_MODE_OFF', async () => {
  const granted = authority.grant('cloud_ask', { note: 'test grant' });
  assert.equal(granted.ok, true);
  const envelope = await invoke('cloud_ask', { question: 'What is a durable ledger for?' });
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'DELEGATION_MODE_OFF');
});

test('the model question opens a picker with every available model; the operator choice answers the call', async () => {
  const ceiling = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', ceiling: { tokens: 50000, cost: null } } });
  assert.equal(ceiling.ok, true);
  const enabled = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', enabled: true } });
  assert.equal(enabled.ok, true);
  const discovered = await cloudRouteHandlers['cloud-discover']({ body: { slot: 'nvidia' } });
  assert.equal(discovered.ok, true);
  appendChatTurn({ operator: 'SENSITIVE_ASK_CONTEXT_771', reply: 'SENSITIVE_ASK_REPLY_772' });
  process.env.CIPHER_DELEGATION_MODE = 'ASK';

  const question = 'What is a durable ledger for?';
  const pendingCall = invoke('cloud_ask', { question });
  const rec = await waitForOpenQuestion(question);
  assert.ok(rec, 'a pending cloud_model_choice question was opened');
  assert.equal(rec.capability, 'cloud_ask');
  const keys = rec.options.models.map((m) => m.key);
  assert.ok(keys.includes('nvidia|probe/reviewer-model'), 'all discovered models are listed');
  assert.ok(keys.includes('nvidia|qwen/qwen4-35b-a3b'));
  assert.equal(rec.options.recommended, 'nvidia|probe/reviewer-model', 'without the usual pick the first model is recommended');
  assert.match(String(rec.question), /Cloud delegation requested: What is a durable ledger for\?/);

  const decided = pending.decidePending(rec.id, { decision: 'answered', answer: 'nvidia|qwen/qwen4-35b-a3b', by: 'operator' });
  assert.equal(decided.status, 'answered');

  const envelope = await pendingCall;
  assert.equal(envelope.ok, true, JSON.stringify(envelope).slice(0, 400));
  const answer = envelope.result;
  assert.equal(answer.ok, true);
  assert.match(answer.answer, /tamper-evident record/);
  assert.equal(answer.provider, 'cloud:nvidia');
  assert.equal(answer.model, 'qwen/qwen4-35b-a3b');
  assert.equal(answer.usage.total, 320);
  assert.equal(answer.model_result, 'REAL_MODEL_RESULT');
  assert.ok(seen.chatCalls >= 1);
  const prompted = seen.messages.flat().map((message) => String(message.content || '')).join('\n');
  assert.match(prompted, /SENSITIVE_ASK_CONTEXT_771/, 'the whole conversation reaches the cloud model');
  assert.match(prompted, /SENSITIVE_ASK_REPLY_772/);
  assert.match(prompted, /What is a durable ledger for\?/);
  const after = pending.getPending(rec.id);
  assert.equal(after.status, 'answered');
  assert.equal(after.result && after.result.ok, true);
  assert.equal(after.result && after.result.model, 'qwen/qwen4-35b-a3b');
});

test('an operator denial refuses the delegation', async () => {
  const pendingCall = invoke('cloud_ask', { question: 'DENY_CASE_551' });
  const rec = await waitForOpenQuestion('DENY_CASE_551');
  assert.ok(rec);
  pending.decidePending(rec.id, { decision: 'denied', by: 'operator', reason: 'test deny' });
  const envelope = await pendingCall;
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'DELEGATION_DENIED');
});

test('an answer that names no available model refuses DELEGATION_CHOICE_INVALID', async () => {
  const pendingCall = invoke('cloud_ask', { question: 'INVALID_CASE_552' });
  const rec = await waitForOpenQuestion('INVALID_CASE_552');
  assert.ok(rec);
  pending.decidePending(rec.id, { decision: 'answered', answer: 'nope|nothing', by: 'operator' });
  const envelope = await pendingCall;
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'DELEGATION_CHOICE_INVALID');
  assert.equal(envelope.detail, 'nope|nothing');
});

test('no answer within the timeout refuses DELEGATION_ASK_TIMEOUT and expires the record', async () => {
  process.env.CIPHER_CLOUD_ASK_TIMEOUT_MS = '350';
  try {
    const envelope = await invoke('cloud_ask', { question: 'TIMEOUT_CASE_915' });
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error, 'DELEGATION_ASK_TIMEOUT');
    const rec = pending.listPending({ status: 'all', limit: 200 }).find((r) => String(r.question || '').includes('TIMEOUT_CASE_915'));
    assert.ok(rec);
    assert.equal(rec.status, 'expired');
  } finally {
    delete process.env.CIPHER_CLOUD_ASK_TIMEOUT_MS;
  }
});

test('the question is required and bounded', async () => {
  process.env.CIPHER_DELEGATION_MODE = 'ASK';
  const empty = await invoke('cloud_ask', {});
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'QUESTION_REQUIRED');
  const tooLong = await invoke('cloud_ask', { question: 'x'.repeat(8001) });
  assert.equal(tooLong.ok, false);
  assert.equal(tooLong.error, 'QUESTION_TOO_LONG');
});
