// turn-state.test.mjs - the truth layer's contract.
//
// Every rule here is a rule the operator can SEE on the face. A panel that
// says "the model is working" has to be backed by a real engine event; a turn
// that never closes must not read as alive; and a number nobody measured has
// to be null rather than zero.
//
// CIPHER_HOME is set to scratch BEFORE any src import. A harness that leaks
// into the operator's real memory store is a class of bug, not a detail.

import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-turn-state-'));
process.env.CIPHER_HOME = home;

// No import query suffixes here. A suffixed specifier is a DIFFERENT module
// instance, so the router would publish its turn events on a different bus
// than the one this file listens to - a green test that proved nothing.
const { createTurnState } = await import('../src/engine/turn-state.mjs');
const { bus } = await import('../src/events.mjs');
const { handleMessage } = await import('../src/router.mjs');
const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');

// The exact key set the owner's contract names, plus the measured-rate
// provenance and the activity dimension. Nothing here may pretend to be a
// measurement.
const EVENT_KEYS = ['activity', 'at', 'outcome', 'phase', 'reason', 'source', 'state', 'tokens', 'tps', 'tps_source', 'ttft_ms', 'turn_id', 'type'];
// The bus stamps every event it carries with `ts`. That is the bus-wide
// convention, so an event read off the wire has one extra key - and only one.
const BUS_EVENT_KEYS = [...EVENT_KEYS, 'ts'];

function collector() {
  const events = [];
  return { events, publish: (event) => events.push(event) };
}

function rawGet(base, route, headers = {}) {
  const url = new URL(route, base);
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: 'GET',
      headers,
    }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, headers: { ...res.headers } });
    });
    req.on('error', reject);
    req.end();
  });
}

const NAV = {
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'same-origin',
};

async function listen() {
  const access = new HttpAccess();
  const server = createServer({ access });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const doc = await rawGet(base, '/desktop/index.html', NAV);
  const cookie = String(doc.headers['set-cookie']).split(';')[0];
  return { server, base, cookie };
}

const servers = [];
after(async () => {
  for (const s of servers) if (s.listening) await new Promise((resolve) => s.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

// ---------------------------------------------------------------- module

test('an open turn publishes the contract shape and nothing else', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({ source: 'chat' });
  assert.equal(c.events.length, 1);
  const ev = c.events[0];
  assert.deepEqual(Object.keys(ev).sort(), EVENT_KEYS);
  assert.equal(ev.type, 'turn');
  assert.equal(ev.state, 'open');
  assert.equal(ev.phase, null);
  assert.equal(ev.tokens, null);
  assert.equal(ev.tps, null);
  assert.equal(ev.outcome, null);
  assert.equal(ev.turn_id, id);
  assert.ok(ev.at && !Number.isNaN(Date.parse(ev.at)), 'at is a real timestamp');
});

test('a live turn reads live, and a closed turn never reads live again', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  const live = ts.snapshot();
  assert.equal(live.live, true);
  assert.equal(live.phase, null);
  assert.equal(live.tokens, null);
  assert.equal(live.tps, null);
  assert.equal(live.active_turns, 1);
  ts.close(id, { outcome: 'ok' });
  const done = ts.snapshot();
  assert.equal(done.live, false);
  assert.equal(done.phase, null);
  assert.equal(done.active_turns, 0);
  assert.equal(done.outcome, 'ok');
});

test('the phase vocabulary is exactly prefill, decode and null', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  assert.equal(ts.setPhase('prefill', id), true);
  assert.equal(ts.snapshot().phase, 'prefill');
  assert.equal(ts.setPhase('decode', id), true);
  assert.equal(ts.snapshot().phase, 'decode');
  assert.equal(ts.setPhase(null, id), true);
  assert.equal(ts.snapshot().phase, null);
  assert.throws(() => ts.setPhase('tool', id), /TURN_PHASE_INVALID/);
});

test('a phase for a turn that is not open changes nothing', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  assert.equal(ts.setPhase('decode', 'turn-that-never-existed'), false);
  assert.equal(c.events.length, 0, 'no event is published for a turn that does not exist');
});

test('tokens and tps are null until the engine reports them', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.setPhase('prefill', id);
  const live = ts.snapshot();
  assert.equal(live.tokens, null, 'an unmeasured count is null, never zero');
  assert.equal(live.tps, null, 'an unmeasured rate is null, never zero');
  const closed = ts.close(id, { outcome: 'ok' });
  assert.equal(closed.tokens, null);
  assert.equal(closed.tps, null);
});

test('a closed turn carries the engine-reported tokens and a derived rate', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.addTokens(id, 256);
  ts.addDecodeMs(id, 1000);
  const closed = ts.close(id, { outcome: 'ok' });
  assert.equal(closed.tokens, 256);
  assert.equal(closed.tps, 256, '256 tokens in one second');
  const ev = c.events[c.events.length - 1];
  assert.equal(ev.state, 'closed');
  assert.equal(ev.phase, null);
  assert.equal(ev.tokens, 256);
  assert.equal(ev.tps, 256);
});

test('tokens accumulate across the model calls of one turn', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.addTokens(id, 100);
  ts.addTokens(id, 150);
  ts.addDecodeMs(id, 500);
  const closed = ts.close(id, {});
  assert.equal(closed.tokens, 250);
  assert.equal(closed.tps, 500, '250 tokens in half a second');
  assert.equal(closed.model_calls, 2);
});

test('a turn that fails closes as a fault and keeps its reason', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.close(id, { outcome: 'fault', reason: 'ENGINE_UNAVAILABLE' });
  const snap = ts.snapshot();
  assert.equal(snap.live, false);
  assert.equal(snap.outcome, 'fault');
  assert.equal(snap.reason, 'ENGINE_UNAVAILABLE');
  const ev = c.events[c.events.length - 1];
  assert.equal(ev.state, 'closed');
  assert.equal(ev.outcome, 'fault');
  assert.equal(ev.reason, 'ENGINE_UNAVAILABLE');
});

test('closing twice cannot invent a second receipt', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  assert.ok(ts.close(id, { outcome: 'ok' }));
  assert.equal(ts.close(id, { outcome: 'ok' }), null);
  assert.equal(c.events.filter((e) => e.state === 'closed').length, 1);
});

test('two live turns are two real turns - closing one does not close the other', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const chat = ts.open({ source: 'chat' });
  const goal = ts.open({ source: 'goal' });
  ts.setPhase('decode', goal);
  assert.equal(ts.snapshot().active_turns, 2);
  assert.equal(ts.snapshot().phase, 'decode', 'the machine is decoding for one of them');
  ts.close(chat, { outcome: 'ok' });
  assert.equal(ts.snapshot().live, true, 'the goal turn is still running');
  assert.equal(ts.snapshot().active_turns, 1);
  ts.close(goal, { outcome: 'ok' });
  assert.equal(ts.snapshot().live, false);
});

test('a decode in any live turn outranks a prefill in another', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const a = ts.open({ source: 'chat' });
  const b = ts.open({ source: 'goal' });
  ts.setPhase('prefill', a);
  ts.setPhase('decode', b);
  assert.equal(ts.snapshot().phase, 'decode');
});

test('the platform TTFT sits beside the engine number and is set once', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.addTiming(id, { ttftMs: 220, platformTtftMs: 273, wallMs: 350 });
  // A second model call in the same turn must not overwrite the first chunk.
  ts.addTiming(id, { ttftMs: 999, platformTtftMs: 999, wallMs: 10 });
  const closed = ts.close(id, { outcome: 'ok' });
  assert.equal(closed.ttft_ms, 220);
  assert.equal(closed.platform_ttft_ms, 273);
});

test('a turn that never streamed keeps a null platform TTFT', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.addTiming(id, { ttftMs: 220, wallMs: 350 });
  const closed = ts.close(id, { outcome: 'ok' });
  assert.equal(closed.platform_ttft_ms, null, 'an unmeasured figure is null, never zero');
  assert.equal(ts.snapshot().platform_ttft_ms, null);
});

test('the exit code follows the outcome and receipts ride on the closed record', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const ok = ts.open({});
  const closed = ts.close(ok, { outcome: 'ok', receiptIds: ['receipt-1', 'receipt-2'] });
  assert.equal(closed.exit_code, 0);
  assert.deepEqual(closed.receipt_ids, ['receipt-1', 'receipt-2']);
  const snap = ts.snapshot();
  assert.equal(snap.exit_code, 0);
  assert.deepEqual(snap.receipt_ids, ['receipt-1', 'receipt-2']);

  const bad = ts.open({});
  const fault = ts.close(bad, { outcome: 'fault', reason: 'ENGINE_UNAVAILABLE' });
  assert.equal(fault.exit_code, 1);
  assert.deepEqual(fault.receipt_ids, [], 'a turn with no governed action has no receipts');
});

test('receipt ids are cleaned, not trusted', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  const closed = ts.close(id, { outcome: 'ok', receiptIds: ['good', null, 42, '', 'also-good'] });
  assert.deepEqual(closed.receipt_ids, ['good', 'also-good']);
});

test('the wire event shape is unchanged by the new record fields', () => {
  const c = collector();
  const ts = createTurnState({ publish: c.publish });
  const id = ts.open({});
  ts.addTiming(id, { ttftMs: 220, platformTtftMs: 273, wallMs: 350 });
  ts.close(id, { outcome: 'ok', receiptIds: ['receipt-1'] });
  const open = c.events[0];
  const closed = c.events[c.events.length - 1];
  assert.deepEqual(Object.keys(open).sort(), EVENT_KEYS);
  assert.deepEqual(Object.keys(closed).sort(), EVENT_KEYS);
});

// --------------------------------------------------------------- router

test('the router opens a turn and ALWAYS closes it', async () => {
  const seen = [];
  const onEvent = (e) => { if (e?.type === 'turn') seen.push(e); };
  bus.on('event', onEvent);
  let out = null;
  let threw = null;
  try {
    out = await handleMessage('Explain, in depth, the hydrodynamic behaviour of a rotating neutron star.');
  } catch (err) {
    threw = err;
  } finally {
    bus.off('event', onEvent);
  }
  if (threw) throw threw;
  const opens = seen.filter((e) => e.state === 'open');
  const closes = seen.filter((e) => e.state === 'closed');
  // Phase changes also emit state=open. Count the actual lifecycle identity,
  // not the number of prefill/decode/tool-transition notifications.
  assert.equal(new Set(opens.map((e) => e.turn_id)).size, 1, 'one turn was opened');
  assert.equal(closes.length, 1, 'one turn was closed - an open turn is a lie');
  assert.equal(closes[0].turn_id, opens[0].turn_id);
  assert.deepEqual(Object.keys(opens[0]).sort(), [...BUS_EVENT_KEYS].sort());
  // A turn that answered with a failure is a fault turn. A turn that answered
  // cleanly is an ok turn. The face must be able to tell them apart.
  const expected = (out?.failure || out?.state === 'concerned') ? 'fault' : 'ok';
  assert.equal(closes[0].outcome, expected);
});

// --------------------------------------------------------------- routes

test('/api/turn reports the truth layer and nothing is live between turns', async () => {
  const { server, base, cookie } = await listen();
  servers.push(server);
  const r = await fetch(`${base}/api/turn`, { headers: { cookie } });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.live, false);
  assert.equal(body.phase, null);
  assert.equal(body.active_turns, 0);
  assert.ok('closed_at' in body, 'the shape is stable');
  // A closed turn retains its measured receipt. The absence of a live turn
  // must not be confused with the absence of a measurement.
  assert.ok('tokens' in body && 'tps' in body, 'last-turn measurements remain readable after close');
});

test('/api/engine advertises turns as live + phase only', async () => {
  const { server, base, cookie } = await listen();
  servers.push(server);
  const r = await fetch(`${base}/api/engine`, { headers: { cookie } });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok(body.turns, 'the engine route carries the turn projection');
  assert.deepEqual(Object.keys(body.turns).sort(), ['live', 'phase']);
  assert.equal(body.turns.live, false);
  assert.equal(body.turns.phase, null);
});

test('/api/turn is behind the operator gate', async () => {
  const { server, base } = await listen();
  servers.push(server);
  const r = await fetch(`${base}/api/turn`);
  assert.equal(r.status, 401, 'an unauthenticated caller gets nothing');
  const body = await r.json();
  assert.equal(body.error, 'ACCESS_REQUIRED');
});
