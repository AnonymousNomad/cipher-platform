// A NAMED-CAPABILITY TURN CANNOT REACH AN UNCERTIFIED MODEL.
//
// DEFECT (audit 2026-12-23, harness-core item 3): src/router.mjs returned from
// the named-capability branch before providerGate() was ever called (the gate
// sat only on the free-form fallthrough), and src/engine/provider.mjs called
// the engine client without its own gate. A turn that named a legal capability
// could therefore reach an uncertified or replaced model.
//
// This test drives a FAKE engine on a loopback port whose loaded model digest
// is NOT certified. With that unknown digest:
//   - the named-capability turn must return the SAME gate refusal the normal
//     path returns (intent 'unrouted'), never a model answer;
//   - the fake engine's chat endpoint must never be called;
//   - the provider client itself must refuse without calling the engine.
//
// CIPHER_HOME is a temp directory and the bearer token is a dummy written into
// it before any source module is imported, so no live state is touched.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-named-capability-gate-'));
const previousEnv = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  COVERT_PORT: process.env.COVERT_PORT,
  COVERT_TOKEN_FILE: process.env.COVERT_TOKEN_FILE,
};

let expectedBuildId = null;
let observedModelDigest = null;
let systemRequests = 0;
let modelsRequests = 0;
let chatRequests = 0;

const server = http.createServer((req, res) => {
  const url = String(req.url || '');
  const send = (status, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
      Connection: 'close',
    });
    res.end(body);
  };
  if (url.startsWith('/v1/system')) {
    systemRequests += 1;
    send(200, {
      service: 'covert-engine',
      loopback_only: true,
      capabilities: { thinking: true },
      engine: {
        build_id: expectedBuildId,
        model: 'named-capability-gate-test.gguf',
        model_loaded: true,
        session_phase: 'READY',
      },
    });
    return;
  }
  if (url.startsWith('/v1/models')) {
    modelsRequests += 1;
    send(200, { loaded: { sha256: observedModelDigest, file_name: 'named-capability-gate-test.gguf' } });
    return;
  }
  if (url.startsWith('/v1/chat')) {
    // Reaching this branch at all means an uncertified model was asked to
    // answer. The body is a well-formed answer so the pre-fix defect produces
    // a real model reply instead of an incidental transport failure.
    chatRequests += 1;
    send(200, {
      content: 'UNCERTIFIED MODEL ANSWER',
      thinking_complete: true,
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: 'UNCERTIFIED MODEL ANSWER',
          reasoning_content: 'brief',
          reasoning_summary: 'brief',
        },
        finish_reason: 'stop',
      }],
      usage: { prompt_tokens: 1, completion_tokens: 3 },
    });
    return;
  }
  send(404, { error: 'not found' });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const tokenFile = path.join(scratch, 'engine-token');
// Dummy bearer for the fake loopback server only - not a credential.
fs.writeFileSync(tokenFile, 'named-capability-gate-test-token');
process.env.CIPHER_HOME = scratch;
process.env.COVERT_PORT = String(port);
process.env.COVERT_TOKEN_FILE = tokenFile;

const identity = await import('../src/engine/certified-identity.mjs');
expectedBuildId = identity.CERTIFIED_BUILD_ID;
// A digest that is neither the resident pin nor any roster digest (the temp
// CIPHER_HOME has no certification record).
observedModelDigest = 'a'.repeat(64);
assert.notEqual(observedModelDigest, String(identity.CERTIFIED_MODEL_SHA256).toLowerCase());

const { certifiedEngineGate, resetCertifiedEngineGate } = await import('../src/engine/certified-gate.mjs');
const { providerChat } = await import('../src/engine/provider.mjs');
const router = await import('../src/router.mjs');

const NAMED_MESSAGE = 'fs_read: answer with one short plain sentence.';
const PLAIN_MESSAGE = 'Explain in one short sentence why the sky is blue.';

test('CONTROL: the fake engine is refused by the certified gate for an unknown model digest', async () => {
  resetCertifiedEngineGate();
  const gate = await certifiedEngineGate();
  assert.equal(gate.certified, false, 'an uncertified digest must never certify');
  assert.equal(gate.reason, 'MODEL_HASH_MISMATCH');
  assert.notEqual(gate.identity_check_incomplete, true);
});

test('a named-capability turn with an unknown model digest returns the gate refusal and never reaches the engine chat', async () => {
  resetCertifiedEngineGate();
  chatRequests = 0;
  assert.equal(router.namesLegalCapability(NAMED_MESSAGE), 'fs_read', 'the message must name a legal capability');
  const out = await router.handleMessage(NAMED_MESSAGE, {});
  assert.equal(out.intent, 'unrouted', 'a named-capability turn must be refused by the gate, not answered');
  assert.equal(out.engine_gate?.certified, false);
  assert.equal(out.engine_gate?.reason, 'MODEL_HASH_MISMATCH');
  assert.equal(out.failure?.kind, 'ENGINE_UNAVAILABLE');
  assert.equal(out.reply.includes('UNCERTIFIED MODEL ANSWER'), false, 'no model answer may be produced');
  assert.equal(chatRequests, 0, 'the uncertified engine chat endpoint must never be called');
});

test('a normal turn returns the same gate refusal shape for the same unknown digest', async () => {
  resetCertifiedEngineGate();
  chatRequests = 0;
  assert.equal(router.namesLegalCapability(PLAIN_MESSAGE), null, 'this message names no capability');
  const out = await router.handleMessage(PLAIN_MESSAGE, {});
  assert.equal(out.intent, 'unrouted');
  assert.equal(out.engine_gate?.certified, false);
  assert.equal(out.engine_gate?.reason, 'MODEL_HASH_MISMATCH');
  assert.equal(out.engine_gate?.identity_check_incomplete, false);
  assert.equal(out.failure?.kind, 'ENGINE_UNAVAILABLE');
  assert.match(out.reply, /can't reach my certified local model/);
  assert.equal(chatRequests, 0, 'the uncertified engine chat endpoint must never be called');
});

test('the provider client itself refuses to call the engine when the gate is not certified', async () => {
  resetCertifiedEngineGate();
  chatRequests = 0;
  const r = await providerChat({ messages: [{ role: 'user', content: 'hello' }], stream: false });
  assert.equal(r.available, false);
  assert.equal(r.reason, 'ENGINE_GATE_REFUSED');
  assert.equal(r.gate?.certified, false);
  assert.equal(r.gate?.reason, 'MODEL_HASH_MISMATCH');
  assert.equal(chatRequests, 0, 'providerChat must not reach the engine client ungated');
});

test('a caller-supplied model seam answers a named-capability turn and the engine is never called', async () => {
  resetCertifiedEngineGate();
  chatRequests = 0;
  let seamCalls = 0;
  const out = await router.handleMessage(NAMED_MESSAGE, {
    chat: async (request) => {
      seamCalls += 1;
      if (request?.maxTokens === 1) return { available: true, reply: 'X', usage: { prompt_tokens: 1, completion_tokens: 1 } };
      return { available: true, reply: 'SEAM ANSWER', usage: { prompt_tokens: 1, completion_tokens: 2 } };
    },
  });
  assert.notEqual(out.intent, 'unrouted', 'a seam turn is not an engine refusal');
  assert.equal(seamCalls > 0, true, 'the injected seam was the model that answered');
  assert.equal(String(out.reply || '').includes('SEAM ANSWER'), true, 'the seam answer is the reply');
  assert.equal(chatRequests, 0, 'the resident engine must never be called for a seam turn');
});

test('a seam turn on the free-form path reports the engine gate as not applicable, never certified', async () => {
  resetCertifiedEngineGate();
  chatRequests = 0;
  const out = await router.handleMessage(PLAIN_MESSAGE, {
    chat: async (request) => (request?.maxTokens === 1
      ? { available: true, reply: 'X', usage: { prompt_tokens: 1, completion_tokens: 1 } }
      : { available: true, reply: 'SEAM PLAIN ANSWER', usage: { prompt_tokens: 1, completion_tokens: 2 } }),
  });
  assert.notEqual(out.intent, 'unrouted');
  assert.equal(out.engine_gate?.certified, null, 'the receipt must not claim a certified engine answered');
  assert.equal(out.engine_gate?.reason, 'CALLER_MODEL_SEAM');
  assert.equal(chatRequests, 0);
});

test('teardown: restore the environment and close the fake engine', async () => {
  resetCertifiedEngineGate();
  for (const key of Object.keys(previousEnv)) {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  }
  await new Promise((resolve) => server.close(resolve));
});
