// WS-2 ITEM 10: SIDE CHAT IS A REAL CONVERSATION, FORK IS A SNAPSHOT.
//
// DEFECT (audit 2026-12-23, harness-core item 10):
//   - sideChatFor pushed one user item and ran NO model, so Side Chat was a
//     record, not a conversation;
//   - forkFor created a child transcript with no way to select, send to or
//     resume it, so Fork was a snapshot that read like a live session.
//
// Owner decision recorded: Side Chat real [default]; Fork labelled as a
// snapshot until continuation exists.
//
// These tests drive the real governed seam. No live state is touched:
// CIPHER_HOME is a temp directory and the model is a caller-supplied seam (the
// same seam the harness tests already use) or a fake loopback engine serving an
// uncertified digest, exactly as tests/named-capability-gate.test.mjs does.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws2-side-fork-'));
const previousEnv = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  COVERT_PORT: process.env.COVERT_PORT,
  COVERT_TOKEN_FILE: process.env.COVERT_TOKEN_FILE,
};

let expectedBuildId = null;
const observedModelDigest = 'f'.repeat(64); // not the pin, not any roster digest
let engineChatRequests = 0;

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
    send(200, {
      service: 'covert-engine',
      loopback_only: true,
      capabilities: { thinking: true },
      engine: {
        build_id: expectedBuildId,
        model: 'ws2-side-fork-test.gguf',
        model_loaded: true,
        session_phase: 'READY',
      },
    });
    return;
  }
  if (url.startsWith('/v1/models')) {
    send(200, { loaded: { sha256: observedModelDigest, file_name: 'ws2-side-fork-test.gguf' } });
    return;
  }
  if (url.startsWith('/v1/chat')) {
    engineChatRequests += 1;
    send(200, {
      content: 'UNCERTIFIED MODEL ANSWER',
      thinking_complete: true,
      choices: [{ index: 0, message: { role: 'assistant', content: 'UNCERTIFIED MODEL ANSWER' }, finish_reason: 'stop' }],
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
fs.writeFileSync(tokenFile, 'ws2-side-fork-test-token');
process.env.CIPHER_HOME = scratch;
process.env.COVERT_PORT = String(port);
process.env.COVERT_TOKEN_FILE = tokenFile;

const identity = await import('../src/engine/certified-identity.mjs');
expectedBuildId = identity.CERTIFIED_BUILD_ID;

const { resetCertifiedEngineGate } = await import('../src/engine/certified-gate.mjs');
const affordances = await import('../src/harness/conversation-affordances.mjs');
const sessionAffordances = await import('../src/harness/session-affordances.mjs');
const { appendChatTurn, recentChatTurns } = await import('../src/session.mjs');
const router = await import('../src/router.mjs');
const { ExecutionTrace } = await import('../src/execution-trace.mjs');

after(async () => {
  resetCertifiedEngineGate();
  for (const key of Object.keys(previousEnv)) {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  }
  await new Promise((resolve) => server.close(resolve));
});

const PROJECTION = { generated_at: '2026-12-23T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

function sideOptions(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

function seam(replyText, onCapture = () => {}) {
  return async (request) => {
    onCapture(request);
    if (request?.maxTokens === 1) {
      return { available: true, reply: 'X', usage: { prompt_tokens: 1, completion_tokens: 1 } };
    }
    return { available: true, reply: replyText, usage: { prompt_tokens: 12, completion_tokens: 6 } };
  };
}

function storedStore() {
  return JSON.parse(fs.readFileSync(path.join(scratch, 'state', 'conversation-affordances.json'), 'utf8'));
}

test('a side message runs a real model turn on its own transcript; the main transcript does not move', async () => {
  affordances.resetAffordanceSession();
  appendChatTurn({ operator: 'MAIN-ONLY question', reply: 'MAIN-ONLY answer' });
  const mainBefore = affordances.affordanceState();
  const mainTurnsBefore = recentChatTurns(10);

  let captured = null;
  const r = await affordances.sideChatFor({
    text: 'side question one',
    ...sideOptions({ chat: seam('side answer one', (request) => { captured = request; }) }),
  });

  assert.ok(captured, 'a side message must actually ask the model');
  assert.equal(r.intent, 'model');
  assert.equal(r.reply, 'side answer one');
  assert.ok(r.state, 'the turn carries its state receipt');
  assert.equal(r.main_unchanged, true);
  assert.equal(r.main_digest_before, mainBefore.transcript_sha256);
  assert.equal(r.main_digest_after, mainBefore.transcript_sha256);

  const mainAfter = affordances.affordanceState();
  assert.equal(mainAfter.transcript_sha256, mainBefore.transcript_sha256, 'the main affordance transcript is byte-identical');
  const mainTurnsAfter = recentChatTurns(10);
  assert.equal(mainTurnsAfter.length, mainTurnsBefore.length, 'the durable main chat log did not gain a turn');
  assert.equal(mainTurnsAfter[0].operator, 'MAIN-ONLY question');

  const sideEntry = mainAfter.side_chats.find((s) => s.id === r.side.id);
  assert.ok(sideEntry, 'the side chat is listed in the state projection');
  assert.equal(sideEntry.parent, 'main');
  assert.equal(sideEntry.items, 2, 'the side transcript holds the operator message and the model reply');

  const saved = storedStore().side_chats.find((s) => s.id === r.side.id);
  assert.deepEqual(saved.items.map((i) => [i.kind, i.text]), [
    ['user', 'side question one'],
    ['assistant', 'side answer one'],
  ]);
});

test('a side chat continues its own transcript and never sees the main conversation', async () => {
  affordances.resetAffordanceSession();
  appendChatTurn({ operator: 'MAIN-ONLY secret', reply: 'MAIN-ONLY reply' });
  const mainBefore = affordances.affordanceState().transcript_sha256;

  const requests = [];
  const first = await affordances.sideChatFor({
    text: 'side question one',
    ...sideOptions({ chat: seam('side answer one', (request) => requests.push(request)) }),
  });
  const second = await affordances.sideChatFor({
    text: 'side question two',
    ...sideOptions({ chat: seam('side answer two', (request) => requests.push(request)) }),
  });

  assert.equal(second.side.id, first.side.id, 'the second message continues the same side chat');
  assert.equal(second.side.items.length, 4, 'user, assistant, user, assistant');
  assert.equal(second.reply, 'side answer two');

  const contents = (requests[1]?.messages || []).map((m) => String(m?.content ?? ''));
  assert.ok(contents.some((c) => c.includes('side question one')), 'the earlier side question is in the side transcript sent to the model');
  assert.ok(contents.some((c) => c.includes('side answer one')), 'the earlier side answer is in the side transcript sent to the model');
  assert.equal(contents.some((c) => c.includes('MAIN-ONLY')), false, 'the main conversation never enters the side transcript');
  assert.equal(affordances.affordanceState().transcript_sha256, mainBefore, 'the main transcript never moves');
});

test('a side-chat reply carries the same receipt shape as a main turn', async () => {
  affordances.resetAffordanceSession();
  const side = await affordances.sideChatFor({
    text: 'side question for receipt shape',
    ...sideOptions({ chat: seam('SIDE ANSWER') }),
  });
  const main = await router.handleMessage('main question for receipt shape', {
    ...sideOptions({ chat: seam('MAIN ANSWER') }),
    executionTrace: new ExecutionTrace(),
  });

  for (const key of ['intent', 'state', 'reply', 'mark', 'mode', 'engine_gate', 'execution_trace']) {
    assert.ok(key in side, 'the side reply must carry ' + key + ', as a main turn does');
    assert.ok(key in main, 'the main turn carries ' + key);
  }
  assert.deepEqual(Object.keys(side.engine_gate).sort(), Object.keys(main.engine_gate).sort());
  assert.equal(side.engine_gate.certified, null, 'a caller-supplied seam must not claim a certified engine');
  assert.equal(side.engine_gate.reason, 'CALLER_MODEL_SEAM');
  assert.equal(side.mode, main.mode);
  assert.equal(typeof side.mark.fingerprint, 'string');
  assert.equal(side.execution_trace.schema, main.execution_trace.schema);
  assert.equal(side.execution_trace.status, main.execution_trace.status);
  assert.equal(side.intent, 'model');
  assert.equal(side.state, 'observant');
});

test('side chat crosses the governed seam: chat mode narrowing reaches the resident', async () => {
  affordances.resetAffordanceSession();
  let captured = null;
  const r = await affordances.sideChatFor({
    text: 'tell me a short joke about cats',
    chatMode: 'talk',
    ...sideOptions({ chat: seam('A short joke.', (request) => { captured = request; }) }),
  });
  assert.equal(r.mode, 'talk');
  assert.ok(captured, 'the model seam was called');
  const system = String((captured.messages || [])[0]?.content ?? '');
  assert.match(system, /### MODE: TALK \(binding\)/, 'the resident received the same mode instruction as a main turn');
  assert.match(system, /Do not call tools\. Do not output tool JSON\./);
});

test('side chat crosses the governed seam: an uncertified engine is refused and never called', async () => {
  affordances.resetAffordanceSession();
  resetCertifiedEngineGate();
  engineChatRequests = 0;
  const mainBefore = affordances.affordanceState().transcript_sha256;

  const r = await affordances.sideChatFor({
    text: 'answer this from an uncertified model',
    ...sideOptions(),
  });

  assert.equal(r.intent, 'unrouted', 'an uncertified model must refuse, not answer');
  assert.equal(r.state, 'concerned');
  assert.equal(r.engine_gate?.certified, false);
  assert.equal(r.engine_gate?.reason, 'MODEL_HASH_MISMATCH');
  assert.equal(r.failure?.kind, 'ENGINE_UNAVAILABLE');
  assert.match(String(r.reply), /can't reach my certified local model/);
  assert.equal(engineChatRequests, 0, 'the uncertified engine chat endpoint must never be called');
  assert.equal(r.main_unchanged, true);
  assert.equal(affordances.affordanceState().transcript_sha256, mainBefore, 'a refused side chat leaves the main transcript alone');
  assert.equal(r.side.items.length, 2, 'the side transcript records the operator message and the refusal');
  resetCertifiedEngineGate();
});

test('a fork is labelled a snapshot everywhere the product reports it, and cannot be continued', () => {
  affordances.resetAffordanceSession();
  appendChatTurn({ operator: 'fork source question', reply: 'fork source answer' });
  const before = affordances.affordanceState().transcript_sha256;

  const fork = affordances.forkFor({});
  assert.equal(fork.snapshot, true);
  assert.equal(fork.continuable, false);
  assert.match(String(fork.label), /snapshot/i);
  assert.match(String(fork.label), /not continuable/i);
  assert.equal(fork.child.snapshot, true);
  assert.equal(fork.child.continuable, false);
  assert.equal(fork.parent_unchanged, true);

  const state = affordances.affordanceState();
  assert.equal(state.forks.length, 1);
  assert.equal(state.forks[0].snapshot, true, 'the state projection labels the fork a snapshot');
  assert.equal(state.forks[0].continuable, false, 'the state projection says the fork cannot be continued');
  assert.match(String(state.forks[0].label), /snapshot/i);

  const itemsBefore = fork.child.items.length;
  const refusedSend = sessionAffordances.sendMessage(fork.child, { text: 'continue this fork' });
  assert.equal(refusedSend.ok, false);
  assert.equal(refusedSend.reason, 'SNAPSHOT_NOT_CONTINUABLE');
  assert.equal(fork.child.items.length, itemsBefore, 'the snapshot was not extended');
  const refusedStart = sessionAffordances.startTurn(fork.child);
  assert.equal(refusedStart.ok, false);
  assert.equal(refusedStart.reason, 'SNAPSHOT_NOT_CONTINUABLE');
  assert.equal(affordances.affordanceState().transcript_sha256, before, 'the parent transcript did not move');

  const unit = sessionAffordances.forkSession(sessionAffordances.createSession({
    id: 'ws2-parent',
    items: [{ id: 'u1', kind: 'user', text: 'unit parent question' }],
  }));
  assert.equal(unit.snapshot, true);
  assert.equal(unit.continuable, false);
  assert.match(String(unit.label), /snapshot/i);
  assert.equal(unit.child.snapshot, true);
});
