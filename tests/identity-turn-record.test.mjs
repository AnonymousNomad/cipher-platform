// Every resident turn names the identity version it ran under, and the model
// was actually given it. No engine is needed: the chat function is a double.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-turn-'));
process.env.CIPHER_HOME = home;

const { createIdentityChain } = await import('../src/harness/identity-chain.mjs');
const { residentTurn } = await import('../src/resident.mjs');
const { buildResidentProjection, IDENTITY_SECTION_TITLE } = await import('../src/resident-projection.mjs');

const chain = createIdentityChain({ file: path.join(home, 'state', 'identity', 'chain.jsonl') });
process.on('exit', () => { try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ } });

function double(captured) {
  return async ({ messages }) => {
    captured.push(messages);
    return { reply: 'I am Cipher.', available: true, usage: { completion_tokens: 4, prompt_tokens: 10 }, timings: {} };
  };
}
const turnOpts = (captured) => ({
  chat: double(captured), turns: [], maxTools: 1, maxTokens: 64, timeoutMs: 5000, turnTimeoutMs: 20000,
});

test('a turn reports the version it ran under and the model received that version', async () => {
  const appended = chain.append({ payload: { source: 'test', profile: { name: 'Cipher' } }, by: 'operator', reason: 'initial identity' });
  const captured = [];
  const out = await residentTurn('Who are you?', turnOpts(captured));
  assert.equal(out.identity.state, 'RECORDED');
  assert.equal(out.identity.version, 1);
  assert.equal(out.identity.sha256, appended.entry.sha256);
  const system = captured[0][0];
  assert.equal(system.role, 'system');
  assert.ok(system.content.includes(IDENTITY_SECTION_TITLE), 'the identity section is in the system prompt');
  assert.ok(system.content.includes(appended.entry.sha256.slice(0, 16)));
});

test('a caller-supplied projection cannot carry a different identity into the turn', async () => {
  const captured = [];
  // Built with NO chain: its own section reads UNKNOWN.
  const projection = buildResidentProjection({ compact: true, runtimeIdentity: { model: 'other' } });
  assert.match(projection.text, /state: UNKNOWN/);
  const out = await residentTurn('Who are you?', { ...turnOpts(captured), projection });
  assert.equal(out.identity.state, 'RECORDED', 'the chain is the authority');
  const system = captured[0][0];
  assert.match(system.content, /state: RECORDED · version 1 ·/);
  assert.doesNotMatch(system.content, /state: UNKNOWN/);
  assert.equal(system.content.split(IDENTITY_SECTION_TITLE).length, 2, 'exactly one identity section');
});

test('a second version is what the next turn reports - identity changes only by receipt', async () => {
  const second = chain.append({ payload: { source: 'test', profile: { name: 'Cipher', voice: 'quieter' } }, by: 'operator', reason: 'adds a facet' });
  assert.equal(second.entry.version, 2);
  const captured = [];
  const out = await residentTurn('Who are you?', turnOpts(captured));
  assert.equal(out.identity.version, 2);
  assert.equal(out.identity.sha256, second.entry.sha256);
  assert.ok(captured[0][0].content.includes('quieter'));
  assert.equal(out.identity.by, 'operator');
});
