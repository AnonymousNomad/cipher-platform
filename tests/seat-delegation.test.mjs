// A SEAT MAY SERVE A LOCAL-HELPER TURN - contract tests for that wiring.
//
// No network: every fetch is stubbed and counted, so no test can reach 8741 or
// 8788. Both token files are temp files this test writes, so the production
// token is never read - not even by the product's own client.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seat-delegation-'));
const ENGINE_TOKEN = path.join(TMP, 'engine-token');
const SEAT_TOKEN = path.join(TMP, 'seat-token');
fs.writeFileSync(ENGINE_TOKEN, 'engine-token-for-tests\n', 'utf8');
fs.writeFileSync(SEAT_TOKEN, 'seat-token-for-tests\n', 'utf8');

// Set BEFORE the product modules are imported: config.mjs reads the
// environment at import time, so this is what makes the test hermetic.
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = TMP;
process.env.COVERT_TOKEN_FILE = ENGINE_TOKEN;

const { runLocalHelper } = await import('../src/delegation/local-helper.mjs');
const { SEATS, seatEntry, seatEnvKey, seatProjection } = await import('../src/models/seats.mjs');
const { ENGINE_PORT, PORT } = await import('../src/config.mjs');

after(() => {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* scratch only */ }
});

const SIDECARS = SEATS.filter((seat) => seat.lane === 'sidecar');
const TASK_ID = 'child-11111111-2222-4333-8444-555555555555';

function task(extra = {}) {
  return {
    id: TASK_ID,
    specialist: { id: 'cipher-local-planner' },
    objective: 'Summarise the supplied evidence in one sentence.',
    context: '',
    acceptance_criteria: ['One sentence, no invented facts.'],
    constraints: [],
    ...extra,
  };
}

function clearSeatEnv() {
  for (const seat of SEATS) {
    const key = seatEnvKey(seat.id);
    delete process.env[key + '_HOST'];
    delete process.env[key + '_PORT'];
    delete process.env[key + '_TOKEN_FILE'];
  }
}

function configure(id, port, tokenFile = SEAT_TOKEN) {
  const key = seatEnvKey(id);
  process.env[key + '_PORT'] = String(port);
  process.env[key + '_TOKEN_FILE'] = tokenFile;
}

function stubFetch(handler) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method || 'GET' });
    return handler(String(url), init);
  };
  return { calls, restore: () => { globalThis.fetch = real; } };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
});

const systemBody = (sha256) => ({
  service: 'covert-engine',
  engine: {
    model_loaded: true,
    session_phase: 'READY',
    build_id: 'seat-test-build',
    ...(sha256 ? { model_sha256: sha256 } : {}),
  },
});

// A stand-in for the resident loop: it calls the chat function the way the real
// loop does, and records the projection text and tool surface it was handed.
function fakeResident({ record = {}, toolCalls = [] } = {}) {
  return async (message, opts) => {
    record.projection = opts.projection?.text || '';
    record.legalTools = opts.legalTools;
    record.actor = opts.actor;
    const r = await opts.chat({ messages: [{ role: 'system', content: 'fixture' }, { role: 'user', content: message }] });
    if (r?.available !== true) {
      return { state: 'concerned', reply: '', data: { timings: {}, tool_calls: [] }, failure: { kind: r?.reason || 'CHAT_FAILED' } };
    }
    return { state: 'idle', reply: r.reply, data: { timings: {}, tool_calls: toolCalls } };
  };
}

const residentGate = async () => ({
  certified: true,
  build_id_observed: 'resident-test-build',
  model_sha256: 'resident-test-digest',
  model_identity: { label: 'resident-test-model' },
});

const residentMustNotRun = async () => { throw new Error('THE RESIDENT MUST NOT RUN'); };

test('with no seat named the resident path is unchanged', async () => {
  clearSeatEnv();
  const record = {};
  const stub = stubFetch(() => { throw new Error('NO REQUEST MAY BE MADE'); });
  try {
    const result = await runLocalHelper(task(), {
      gate: residentGate,
      resident: fakeResident({ record }),
      chat: async () => ({ available: true, reply: 'RESIDENT_OK' }),
    });
    assert.equal(result.ok, true, result.error || '');
    assert.equal(result.text, 'RESIDENT_OK');
    assert.equal(result.attribution.shared_model, true);
    assert.equal(result.attribution.independent_model, false);
    assert.equal(result.attribution.seat, undefined, 'no seat is claimed when none was named');
    assert.equal(result.engine.seat, undefined);
    assert.equal(result.engine.build_id, 'resident-test-build');
    assert.ok(record.projection.includes('current certified local Resident model'), 'the resident projection still says what it always said');
    assert.equal(stub.calls.length, 0, 'the injected chat answered, so nothing was sent');
  } finally { stub.restore(); }
});

test('an unknown seat is refused and the resident is never asked', async () => {
  clearSeatEnv();
  const result = await runLocalHelper(task({ seat: 'nonsense' }), { gate: residentGate, resident: residentMustNotRun });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'LOCAL_HELPER_SEAT_UNKNOWN');
});

test('an unconfigured seat is refused, with no fallback to the resident', async () => {
  clearSeatEnv();
  const stub = stubFetch(() => { throw new Error('NO REQUEST MAY BE MADE'); });
  try {
    const result = await runLocalHelper(task({ seat: 'omni-gpu' }), { gate: residentGate, resident: residentMustNotRun });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'LOCAL_HELPER_SEAT_NOT_CONFIGURED');
    assert.equal(result.reason, 'NOT_CONFIGURED');
    assert.equal(stub.calls.length, 0, 'nothing was sent anywhere');
  } finally { stub.restore(); }
});

test('naming the resident as a seat is refused', async () => {
  clearSeatEnv();
  const result = await runLocalHelper(task({ seat: 'resident' }), { gate: residentGate, resident: residentMustNotRun });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'LOCAL_HELPER_SEAT_NOT_A_SIDECAR');
});

test('naming both a seat and a job is refused', async () => {
  clearSeatEnv();
  const result = await runLocalHelper(task({ seat: 'omni-gpu', job: 'code' }), { gate: residentGate, resident: residentMustNotRun });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'LOCAL_HELPER_SEAT_AND_JOB_BOTH_NAMED');
});

test('a configured seat serves the turn and nothing is sent to production', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const seat = seatEntry('omni-gpu');
  const record = {};
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody(seat.identity.sha256));
    if (url.endsWith('/v1/chat')) {
      return json({
        choices: [{ index: 0, message: { role: 'assistant', content: 'SEAT_OK' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
        timings: { tokens_per_sec: 50.1, ttft_ms: 80 },
        engine: { service: 'covert-engine', build_id: 'seat-test-build' },
      });
    }
    throw new Error('UNEXPECTED_URL ' + url);
  });
  try {
    const result = await runLocalHelper(task({ seat: 'omni-gpu' }), {
      gate: async () => { throw new Error('THE RESIDENT GATE MUST NOT BE CONSULTED'); },
      resident: fakeResident({ record }),
      chat: async () => { throw new Error('AN INJECTED CHAT MUST NOT ANSWER A SEAT TURN'); },
    });
    assert.equal(result.ok, true, result.error || result.reason || '');
    assert.equal(result.text, 'SEAT_OK');
    assert.equal(result.attribution.independent_model, true);
    assert.equal(result.attribution.shared_model, false);
    assert.equal(result.attribution.seat, 'omni-gpu');
    assert.equal(result.engine.seat, 'omni-gpu');
    assert.ok(record.projection.includes('SEPARATE local engine endpoint'), 'the projection tells the model the truth');
    assert.ok(!record.projection.includes('current certified local Resident model'), 'and it does not claim to be the resident');
    assert.deepEqual(record.legalTools, [], 'the turn still has no legal tools');
    assert.ok(stub.calls.length >= 2);
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8791/'), 'every request went to the seat: ' + call.url);
      assert.ok(!call.url.includes(':' + ENGINE_PORT), 'nothing was sent to the production engine');
      assert.ok(!call.url.includes(':' + PORT), 'nothing was sent to the Cipher daemon');
    }
  } finally { stub.restore(); }
});

test('a seat whose engine reports different bytes is refused before any chat request', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody('a'.repeat(64)));
    throw new Error('NO CHAT REQUEST MAY BE MADE');
  });
  try {
    const result = await runLocalHelper(task({ seat: 'omni-gpu' }), { resident: residentMustNotRun });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'LOCAL_HELPER_SEAT_IDENTITY_MISMATCH');
    assert.ok(stub.calls.length > 0);
    for (const call of stub.calls) {
      assert.ok(call.url.endsWith('/v1/system'), 'only the identity probe was sent: ' + call.url);
    }
  } finally { stub.restore(); }
});

test('a seat that cannot be reached is refused, not replaced by the resident', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const stub = stubFetch(() => { throw new Error('ECONNREFUSED 127.0.0.1:8791'); });
  try {
    const result = await runLocalHelper(task({ seat: 'omni-gpu' }), { resident: residentMustNotRun });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'LOCAL_HELPER_SEAT_UNREACHABLE');
  } finally { stub.restore(); }
});

test('a job picks the measured preference, and refuses when nothing is configured', async () => {
  clearSeatEnv();
  const refused = await runLocalHelper(task({ job: 'code' }), { gate: residentGate, resident: residentMustNotRun });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'LOCAL_HELPER_NO_SEAT_FOR_JOB');
  assert.equal(refused.considered.length, SIDECARS.length, 'every sidecar seat was considered');

  configure('coder-split', 8792);
  const seat = seatEntry('coder-split');
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody(seat.identity.sha256));
    if (url.endsWith('/v1/chat')) {
      return json({
        choices: [{ index: 0, message: { role: 'assistant', content: 'CODE_SEAT_OK' }, finish_reason: 'stop' }],
        engine: { service: 'covert-engine', build_id: 'seat-test-build' },
      });
    }
    throw new Error('UNEXPECTED_URL ' + url);
  });
  try {
    const result = await runLocalHelper(task({ job: 'code' }), { resident: fakeResident({}) });
    assert.equal(result.ok, true, result.error || '');
    assert.equal(result.text, 'CODE_SEAT_OK');
    assert.equal(result.attribution.seat, 'coder-split');
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8792/'), 'the coding seat answered: ' + call.url);
    }
  } finally { stub.restore(); }
});

test('a tool boundary violation still fails a seat turn', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const seat = seatEntry('omni-gpu');
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody(seat.identity.sha256));
    if (url.endsWith('/v1/chat')) {
      return json({ choices: [{ index: 0, message: { role: 'assistant', content: 'I wrote the file.' }, finish_reason: 'stop' }] });
    }
    throw new Error('UNEXPECTED_URL ' + url);
  });
  try {
    const result = await runLocalHelper(task({ seat: 'omni-gpu' }), {
      resident: fakeResident({ toolCalls: [{ tool: 'fs_write', ok: true }] }),
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'LOCAL_HELPER_TOOL_BOUNDARY_VIOLATION');
  } finally { stub.restore(); }
});

test('the seat projection carries no digest and no token path', () => {
  clearSeatEnv();
  const projection = seatProjection();
  const text = JSON.stringify(projection);
  assert.ok(!text.includes('sha256'), 'no digest crosses the boundary');
  assert.ok(!/\b[a-f0-9]{64}\b/i.test(text), 'and no 64-hex value does either');
  assert.ok(!text.includes('token_file'), 'no token path is published');
  const resident = projection.seats.find((seat) => seat.id === 'resident');
  assert.equal(resident.endpoint.configured, true);
  assert.equal(resident.endpoint.port, ENGINE_PORT);
  assert.equal(resident.endpoint.source, 'config');
  for (const seat of projection.seats.filter((entry) => entry.lane === 'sidecar')) {
    assert.equal(seat.endpoint.configured, false, seat.id + ' is not addressable by default');
    assert.equal(seat.endpoint.reason, 'NOT_CONFIGURED');
    assert.equal(seat.autonomous_allowed, false);
  }
  assert.equal(projection.cloud.built, false);
  assert.equal(projection.cloud.authorised, false);
});
