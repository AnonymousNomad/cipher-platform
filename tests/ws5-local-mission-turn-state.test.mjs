// WS-5 ITEM 5 (item 3) — A LOCAL MISSION OPENS A LIVE TURNSTATE.
//
// The cloud mission route already opened a truth-layer turn so the pulse beat
// while the hosted model answered; the local mission route did not, so a local
// mission showed no live phase or token count. This locks the same wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-local-turnstate-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
process.env.CIPHER_LOCAL_RECEIPTS = path.join(DIR, 'local-receipts.jsonl');

const routes = await import('../src/harness/local-routes.mjs');
const { turnState } = await import('../src/engine/turn-state.mjs');
const { bus } = await import('../src/events.mjs');
const { createLocalModelProvider } = await import('../src/harness/local-provider.mjs');
const { parseToolMessage, sanitizeToolArgs } = await import('../src/resident.mjs');

const RESIDENT_FILE = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const MISSION = { objective: 'state the mission manifest', acceptance_criteria: ['the manifest names the objective'] };

function stubEngine({ certified = true } = {}) {
  let turn = 0;
  routes.localRouteInternals.createProvider = (options = {}) => createLocalModelProvider({
    ...options,
    chat: async () => {
      turn += 1;
      if (turn === 1) return { available: true, reply: '{"tool":"mission_manifest","args":{}}', usage: { prompt_tokens: 6, completion_tokens: 4 } };
      return { available: true, reply: 'The manifest names the objective.', usage: { prompt_tokens: 9, completion_tokens: 5 } };
    },
    gate: async () => (certified
      ? { certified: true, reason: 'CERTIFIED', model_file_name: RESIDENT_FILE, model_tie: { tier_id: 'cipher', label: 'Cipher (resident)', via: 'CERTIFIED_RESIDENT_PIN' } }
      : { certified: false, reason: 'ENGINE_UNREACHABLE' }),
    parse: parseToolMessage,
    sanitize: sanitizeToolArgs,
    endpoint: { host: '127.0.0.1', port: 8791 },
    now: () => 'AT',
  });
}

test('a local mission opens and closes a turnState with source local and measured tokens', async () => {
  const before = turnState.snapshot();
  assert.equal(before.turn_id, null, 'fresh process has no turn yet');
  const events = [];
  const onEvent = (event) => { if (event && event.type === 'turn') events.push(event); };
  bus.on('event', onEvent);
  let result = null;
  try {
    stubEngine();
    result = await routes.localRouteHandlers['local-mission']({ body: { ...MISSION, model: 'cipher' } });
  } finally {
    bus.off('event', onEvent);
  }
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.ok(events.some((e) => e.state === 'open' && e.source === 'local'), 'a local mission opens a live turn with source local');
  assert.ok(events.some((e) => e.state === 'closed' && e.source === 'local' && e.outcome === 'ok'), 'and closes it with the outcome');
  const snap = turnState.snapshot();
  assert.equal(snap.live, false);
  assert.equal(snap.source, 'local');
  assert.equal(snap.outcome, 'ok');
  const expected = Number(result.honesty && result.honesty.usage && result.honesty.usage.total);
  assert.ok(Number.isFinite(expected) && expected > 0, 'the provider reported a measured token total');
  assert.equal(snap.tokens, expected, 'the measured tokens reached the turnState');
});

test('a refused local mission closes its turnState as a fault', async () => {
  stubEngine({ certified: false });
  const result = await routes.localRouteHandlers['local-mission']({ body: { ...MISSION, model: 'cipher' } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'ENGINE_UNREACHABLE');
  const snap = turnState.snapshot();
  assert.equal(snap.live, false, 'a refused mission never leaves a turn open');
  assert.equal(snap.source, 'local');
  assert.equal(snap.outcome, 'fault');
});
