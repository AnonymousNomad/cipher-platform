// THE CLOUD PATH, PROVEN WITHOUT A REAL CREDENTIAL.
//
// The live NVIDIA proof needs the operator own CIPHER_CLOUD_NVIDIA_KEY, and
// that value must never be read, printed, logged, hashed or copied by this
// agent. Everything EXCEPT the secret can be proven here, through the product
// own transport and the product own gate:
//
//   - the gate refuses an unknown slot, a disabled slot and a slot with no
//     credential, each by name;
//   - a provider cannot be enabled without a spend ceiling;
//   - a model that was never DISCOVERED is refused, so a hosted id is never
//     invented;
//   - the redaction at one exit removes a key that the provider ECHOES BACK in
//     several fields.
//
// The gateway is a LOOPBACK server and the credential is a FAKE value this test
// invents. Nothing leaves the machine, and no real secret is involved. This is
// NOT a live provider proof: it proves the gate, the discovery rule and the
// redaction, and nothing about any hosted model.

import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-gate-'));
process.env.CIPHER_HOME = home;

// A credential THIS TEST INVENTS. It is not a secret and it is never real.
const FAKE_KEY = 'FAKE-KEY-cipher-redaction-probe';

const seen = { chatCalls: 0, authHeaders: [] };
const server = http.createServer((req, res) => {
  const url = String(req.url || '');
  if (url.endsWith('/models')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      object: 'list',
      data: [
        { id: 'probe/model-a', object: 'model' },
        { id: 'probe/model-b', object: 'model' },
      ],
    }));
    return;
  }
  if (url.endsWith('/chat/completions')) {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      seen.chatCalls += 1;
      seen.authHeaders.push(String(req.headers.authorization || ''));
      // THE ECHO. The provider sends the key back in SEVERAL FIELDS AT ONCE,
      // which is exactly the case that defeated field-by-field redaction. The
      // echo rides in the response id, the model id and the reply text. There
      // is NO tool call here on purpose: a tool call would make the harness
      // execute a path built from the fake key, and this test is about the
      // redaction at one exit, not about the tool path.
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: 'chatcmpl-' + FAKE_KEY,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'probe/model-a-' + FAKE_KEY,
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: 'The key is ' + FAKE_KEY + ' and the answer is forty-two.',
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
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

const { cloudRouteHandlers } = await import(srcUrl('src/cloud/routes.mjs').href);

test.after(() => { try { server.close(); } catch { /* already closed */ } });

test('an unknown slot is refused by name', async () => {
  const r = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'not-a-slot', enabled: true } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'UNKNOWN_PROVIDER_SLOT');
});

test('a provider cannot be enabled without a spend ceiling', async () => {
  const r = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', enabled: true } });
  assert.equal(r.ok, false);
  assert.match(String(r.error), /CEILING/i, 'the refusal must name the ceiling');
});

test('a slot with no credential is refused, and it names the VARIABLE', async () => {
  // The test proves the NO-CREDENTIAL refusal, so it establishes that
  // precondition itself: the operator's shell may legitimately have the real
  // key variable set (it does), which would otherwise let this pass through to
  // discovery. The variable is removed in-process for the duration of this one
  // test and restored afterwards; no value is read, kept, printed or compared.
  const varName = 'CIPHER_CLOUD_AMD_PLAN_KEY';
  const had = Object.prototype.hasOwnProperty.call(process.env, varName);
  const saved = had ? process.env[varName] : undefined;
  delete process.env[varName];
  try {
    const ceiling = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'amd-token-plan', ceiling: { tokens: 1000, cost: null } } });
    assert.equal(ceiling.ok, true);
    const enabled = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'amd-token-plan', enabled: true } });
    assert.equal(enabled.ok, true);
    const r = await cloudRouteHandlers['cloud-discover']({ body: { slot: 'amd-token-plan' } });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'PROVIDER_CREDENTIAL_ABSENT');
    assert.equal(r.detail, 'CIPHER_CLOUD_AMD_PLAN_KEY', 'the refusal names the variable, never a value');
  } finally {
    if (had) process.env[varName] = saved; else delete process.env[varName];
  }
});

test('a model that was never DISCOVERED is refused', async () => {
  const set = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', ceiling: { tokens: 1000, cost: null } } });
  assert.equal(set.ok, true);
  const enabled = await cloudRouteHandlers['cloud-provider-set']({ body: { slot: 'nvidia', enabled: true } });
  assert.equal(enabled.ok, true);
  const r = await cloudRouteHandlers['cloud-mission']({ body: { provider: 'nvidia', model: 'never/discovered', objective: 'say one word', acceptance_criteria: ['a word'] } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MODEL_NOT_DISCOVERED');
});

test('the real transport discovers the catalogue and the discovery receipt names it', async () => {
  const r = await cloudRouteHandlers['cloud-discover']({ body: { slot: 'nvidia' } });
  assert.equal(r.ok, true);
  assert.equal(r.receipt.kind, 'discovery');
  assert.equal(r.receipt.provider, 'nvidia');
  assert.ok(r.receipt.models.includes('probe/model-a'));
  assert.equal(r.receipt.count, 2);
});

test('a real cloud mission runs through the gate, and the key is redacted at ONE exit', async () => {
  const r = await cloudRouteHandlers['cloud-mission']({
    body: {
      provider: 'nvidia',
      model: 'probe/model-a',
      objective: 'Say one short sentence containing the number forty-two.',
      acceptance_criteria: ['the reply names forty-two'],
    },
  });
  assert.equal(r.ok, true);
  assert.ok(seen.chatCalls >= 1, 'the transport must have called the gateway');
  assert.ok(seen.authHeaders.every((h) => h.startsWith('Bearer ')), 'the credential travels in the header');
  const text = JSON.stringify(r);
  assert.equal(text.includes(FAKE_KEY), false, 'the key must not survive into the receipt');
  assert.match(text, /<redacted>/, 'the echo must be redacted, not merely dropped');
  assert.ok(r.run || r.receipts, 'the mission must leave a receipt');
  // AND IT SAYS IT WAS A REAL MODEL RESULT, not a fixture.
  assert.equal(r.run.model_result, 'REAL_MODEL_RESULT');
  assert.equal(r.run.provider, 'cloud:nvidia');
});

test('the redacted mission still reports the model it really used', async () => {
  const r = await cloudRouteHandlers['cloud-mission']({
    body: {
      provider: 'nvidia',
      model: 'probe/model-b',
      objective: 'Say one short sentence containing the number forty-two.',
      acceptance_criteria: ['the reply names forty-two'],
    },
  });
  assert.equal(r.ok, true);
  const text = JSON.stringify(r);
  assert.equal(text.includes(FAKE_KEY), false);
  assert.match(text, /probe\/model-b/, 'the receipt must name the discovered model id');
});
