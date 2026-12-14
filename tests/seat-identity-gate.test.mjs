// A SEAT THAT CANNOT NAME THE BYTES ANSWERING IT DOES NOT GET TO ANSWER.
//
// Hermetic: no engine, no network, no production port, no production token. The
// engine endpoint is pointed at a fake port and a fixture token file BEFORE the
// product modules are imported, and every request is answered by a stub, so
// nothing here can reach 8741, 8788 or a real credential.
import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seat-identity-'));
const FAKE_ENGINE_PORT = 8799;
const SEAT_PORT = 8798;
const ENGINE_TOKEN = path.join(HOME, 'engine-token.txt');
const SEAT_TOKEN = path.join(HOME, 'seat-token.txt');

process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = path.join(HOME, 'missions');
process.env.COVERT_HOST = '127.0.0.1';
process.env.COVERT_PORT = String(FAKE_ENGINE_PORT);
process.env.COVERT_TOKEN_FILE = ENGINE_TOKEN;
process.env.CIPHER_SEAT_DISTILL_CPU_HOST = '127.0.0.1';
process.env.CIPHER_SEAT_DISTILL_CPU_PORT = String(SEAT_PORT);
process.env.CIPHER_SEAT_DISTILL_CPU_TOKEN_FILE = SEAT_TOKEN;

fs.writeFileSync(ENGINE_TOKEN, 'x'.repeat(32), 'utf8');
fs.writeFileSync(SEAT_TOKEN, 'y'.repeat(32), 'utf8');

const { seatChat } = await import('../src/engine/seat-client.mjs?seat-identity-test');
const { seatEntry } = await import('../src/models/seats.mjs');
const { runLocalHelper } = await import('../src/delegation/local-helper.mjs');

const SEAT = seatEntry('distill-cpu');
const RESIDENT = seatEntry('resident');

let systemBody = null;
const calls = [];

globalThis.fetch = async (url) => {
  const target = String(url);
  calls.push(target);
  if (target.includes('/v1/system')) {
    return { ok: true, status: 200, text: async () => JSON.stringify(systemBody) };
  }
  // No chat endpoint exists in this fixture: reaching here proves the identity
  // gate let the request through, which is the whole point of the positive case.
  return { ok: false, status: 503, text: async () => 'stub' };
};

const withDigest = (digest) => ({
  engine: { model_loaded: true, session_phase: 'READY', model_sha256: digest },
});
const withoutDigest = () => ({ engine: { model_loaded: true, session_phase: 'READY' } });

const chatCalls = () => calls.filter((url) => !url.includes('/v1/system'));

beforeEach(() => {
  calls.length = 0;
  systemBody = withoutDigest();
});

after(() => {
  try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* scratch only */ }
});

test('a sidecar seat whose engine reports no digest is refused, and no chat request is made', async () => {
  const result = await seatChat(SEAT, { message: 'ping' });
  assert.equal(result.available, false);
  assert.equal(result.reason, 'SEAT_MODEL_IDENTITY_UNPROVEN');
  assert.equal(result.seat, 'distill-cpu');
  assert.equal(chatCalls().length, 0, 'the gate must refuse before any chat request');
});

test('a sidecar seat whose bytes are the wrong model is still refused as a mismatch', async () => {
  systemBody = withDigest('0'.repeat(64));
  const result = await seatChat(SEAT, { message: 'ping' });
  assert.equal(result.available, false);
  assert.equal(result.reason, 'SEAT_MODEL_IDENTITY_MISMATCH');
  assert.equal(chatCalls().length, 0);
});

test('a sidecar seat that proves the pinned digest passes the gate', async () => {
  systemBody = withDigest(SEAT.identity.sha256);
  const result = await seatChat(SEAT, { message: 'ping' });
  assert.notEqual(result.reason, 'SEAT_MODEL_IDENTITY_UNPROVEN');
  assert.notEqual(result.reason, 'SEAT_MODEL_IDENTITY_MISMATCH');
  const posted = chatCalls();
  assert.ok(posted.length >= 1, 'the pinned seat reaches the chat request');
  assert.equal(posted[0].includes('/v1/chat'), true);
  assert.equal(posted[0].includes(':' + SEAT_PORT), true);
});

test('the production seat is NOT refused by this gate: it keeps its own path', async () => {
  const result = await seatChat(RESIDENT, { message: 'ping' });
  assert.notEqual(result.reason, 'SEAT_MODEL_IDENTITY_UNPROVEN');
  const posted = chatCalls();
  assert.ok(posted.length >= 1, 'production is not gated by the sidecar law');
  assert.equal(posted[0].includes(':' + FAKE_ENGINE_PORT), true);
});

test('the delegation lane refuses an unproven sidecar seat before any model call', async () => {
  const result = await runLocalHelper({
    id: 'child-11111111-2222-4333-8444-555555555555',
    specialist: { id: 'cipher-local-planner' },
    objective: 'State in one sentence what a Python list comprehension does. Do not write code.',
    context: '',
    acceptance_criteria: ['Exactly one sentence, no code block.'],
    constraints: ['No code.'],
    seat: 'distill-cpu',
  }, {});
  assert.equal(result.ok, false);
  assert.equal(result.error, 'LOCAL_HELPER_SEAT_IDENTITY_UNPROVEN');
  assert.equal(chatCalls().length, 0);
});

test('no request in this fixture ever names a production port', () => {
  const offending = calls.filter((url) => url.includes(':8741') || url.includes(':8788'));
  assert.deepEqual(offending, []);
});
