// THE SEAT TEAM - contract tests for the seat table, the router and the seat client.
//
// No network: every fetch is stubbed and counted, so no test can reach 8741 or
// 8788. The engine token file is a temp file this test writes, so the production
// token is never read - not even by the product's own client.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seat-test-'));
const ENGINE_TOKEN = path.join(TMP, 'engine-token');
const SEAT_TOKEN = path.join(TMP, 'seat-token');
fs.writeFileSync(ENGINE_TOKEN, 'engine-token-for-tests\n', 'utf8');
fs.writeFileSync(SEAT_TOKEN, 'seat-token-for-tests\n', 'utf8');

// Set BEFORE the product modules are imported: config.mjs reads the environment
// at import time, so this is what makes the test hermetic.
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = TMP;
process.env.COVERT_TOKEN_FILE = ENGINE_TOKEN;

const { SEATS, seatEntry, seatEndpoint, seatEnvKey } = await import('../src/models/seats.mjs');
const { selectSeat, seatsForJob } = await import('../src/models/seat-router.mjs');
const { seatHealth, seatChat } = await import('../src/engine/seat-client.mjs');
const { registryEntry } = await import('../src/models/registry.mjs');
const { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE, PORT } = await import('../src/config.mjs');

after(() => {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* scratch only */ }
});

const SIDECARS = SEATS.filter((seat) => seat.lane === 'sidecar');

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
    ...(sha256 ? { model_sha256: sha256 } : {}),
  },
});

const MESSAGES = [
  { role: 'system', content: 'You are a test fixture.' },
  { role: 'user', content: 'ping' },
];

test('every seat takes its identity from the canonical registry', () => {
  for (const seat of SEATS) {
    assert.ok(seat.registry_id, seat.id + ' names a registry id');
    const record = registryEntry(seat.registry_id);
    assert.ok(record, seat.id + ' resolves in the registry');
    assert.equal(seat.identity.file, record.file, seat.id + ' file comes from the registry');
    assert.equal(seat.identity.bytes, record.bytes, seat.id + ' bytes come from the registry');
    assert.equal(seat.identity.sha256, record.sha256, seat.id + ' digest comes from the registry');
  }
});

test('the resident seat does not restate the resident placement', () => {
  const resident = seatEntry('resident');
  assert.equal(resident.lane, 'production');
  assert.equal(resident.placement, null, 'the supervisor owns the resident placement');
  assert.equal(resident.measured, null, 'the resident rate is not restated here');
  assert.equal(resident.autonomous_allowed, true);
});

test('every sidecar seat carries a placement that was measured', () => {
    // 2026-12-23 (plan WS-3 item 5): forge-split and deep-split left the table because
  // their registry artifacts are DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE. The rule
  // itself is asserted by the next test; the floor here is the remaining team.
  // coder-split and distill-cpu left the table on 2026-12-25 with the same
  // reason: their artifacts are deleted and no client configures them. The
  // remaining sidecar team is the omni seat.
  assert.ok(SIDECARS.length >= 1, 'the team has seats');
  for (const seat of SIDECARS) {
    assert.ok(seat.placement, seat.id + ' has a placement');
    assert.equal(typeof seat.placement.n_gpu_layers, 'number', seat.id + ' states its offload');
    assert.ok(seat.measured, seat.id + ' has a measurement');
    assert.equal(typeof seat.measured.decode_tps, 'number', seat.id + ' has a measured rate');
    assert.ok(seat.measured.prompts.includes('CODE'), seat.id + ' was measured on the code prompt');
  }
});

test('no seat names a registry entry whose artifact is marked DO_NOT_SERVE', () => {
  for (const seat of SEATS) {
    const record = registryEntry(seat.registry_id);
    assert.ok(record, seat.id + ' resolves in the registry');
    assert.ok(!String(record.artifact_status || '').includes('DO_NOT_SERVE'), seat.id + ' must not name a DO_NOT_SERVE artifact');
  }
});

test('no sidecar seat claims to be an autonomous agent brain', () => {
  for (const seat of SIDECARS) {
    assert.equal(seat.autonomous_allowed, false, seat.id + ' may not act on its own');
    assert.ok(seat.gating.length > 0, seat.id + ' says why');
    for (const gate of seat.gating) {
      assert.ok(gate.code && gate.detail, seat.id + ' gating is a code plus a reason');
    }
  }
});

test('an unconfigured sidecar seat is NOT_CONFIGURED and the production seat comes from config', () => {
  clearSeatEnv();
  const resident = seatEndpoint(seatEntry('resident'));
  assert.equal(resident.configured, true);
  assert.equal(resident.host, ENGINE_HOST);
  assert.equal(resident.port, ENGINE_PORT);
  assert.equal(resident.token_file, ENGINE_TOKEN_FILE);
  for (const seat of SIDECARS) {
    const endpoint = seatEndpoint(seat);
    assert.equal(endpoint.configured, false, seat.id + ' is not addressable by default');
    assert.equal(endpoint.reason, 'NOT_CONFIGURED', seat.id + ' says so honestly');
  }
});

test('a sidecar seat may not address the production engine port', () => {
  clearSeatEnv();
  configure('omni-gpu', ENGINE_PORT);
  const endpoint = seatEndpoint(seatEntry('omni-gpu'));
  assert.equal(endpoint.configured, false);
  assert.equal(endpoint.reason, 'SEAT_ENDPOINT_IS_PRODUCTION');
});

test('a sidecar seat may not present the production engine token', () => {
  clearSeatEnv();
  configure('omni-gpu', 8791, ENGINE_TOKEN_FILE);
  const endpoint = seatEndpoint(seatEntry('omni-gpu'));
  assert.equal(endpoint.configured, false);
  assert.equal(endpoint.reason, 'SEAT_TOKEN_IS_PRODUCTION');
});

test('a sidecar seat may not address the Cipher daemon', () => {
  clearSeatEnv();
  configure('omni-gpu', PORT);
  const endpoint = seatEndpoint(seatEntry('omni-gpu'));
  assert.equal(endpoint.configured, false);
  assert.equal(endpoint.reason, 'SEAT_ENDPOINT_IS_CIPHER_DAEMON');
});

test('a seat port must be a port number', () => {
  clearSeatEnv();
  configure('omni-gpu', 'not-a-port');
  const endpoint = seatEndpoint(seatEntry('omni-gpu'));
  assert.equal(endpoint.configured, false);
  assert.equal(endpoint.reason, 'SEAT_PORT_INVALID');
});

test('a configured seat reports its own endpoint and nothing else', () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const endpoint = seatEndpoint(seatEntry('omni-gpu'));
  assert.equal(endpoint.configured, true);
  assert.equal(endpoint.host, '127.0.0.1');
  assert.equal(endpoint.port, 8791);
  assert.equal(endpoint.token_file, SEAT_TOKEN);
  assert.equal(endpoint.source, 'env');
});

test('the router refuses an unknown job and an unknown lane', () => {
  clearSeatEnv();
  const badJob = selectSeat({ job: 'nonsense' });
  assert.equal(badJob.ok, false);
  assert.equal(badJob.error, 'UNKNOWN_JOB');
  const badLane = selectSeat({ job: 'assistant', lane: 'moon' });
  assert.equal(badLane.ok, false);
  assert.equal(badLane.error, 'UNKNOWN_LANE');
});

test('with nothing configured the router refuses a sidecar job and names every seat it considered', () => {
  clearSeatEnv();
  const result = selectSeat({ job: 'assistant' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'NO_SEAT_FOR_JOB');
  assert.equal(result.considered.length, SIDECARS.length, 'every sidecar seat was considered');
  for (const entry of result.considered) {
    assert.equal(entry.eligible, false);
    assert.ok(entry.reason, entry.seat + ' states why it was set aside');
  }
});

test('the router picks the measured preference for a job', () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const code = selectSeat({ job: 'code' });
  assert.equal(code.ok, true);
  assert.equal(code.seat.id, 'omni-gpu', 'the only sidecar that may serve code is the omni seat, and it says it is a draft seat');
  assert.equal(code.endpoint.port, 8791);
  const assistant = selectSeat({ job: 'assistant' });
  assert.equal(assistant.ok, true);
  assert.equal(assistant.seat.id, 'omni-gpu', 'the omni seat leads assistant work');
});

test('the router refuses an autonomous request to any sidecar seat', () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const result = selectSeat({ job: 'code', autonomous: true });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'NO_SEAT_FOR_JOB');
  const omni = result.considered.find((entry) => entry.seat === 'omni-gpu');
  assert.equal(omni.reason, 'NOT_AN_AUTONOMOUS_BRAIN');
  assert.ok(omni.detail.includes('CERTIFICATION_SCOPE_CPU_PLACEMENT_ONLY'), 'it names the real reason');
});

test('the production lane names the resident seat and the configured engine', () => {
  clearSeatEnv();
  const result = selectSeat({ job: 'assistant', lane: 'production' });
  assert.equal(result.ok, true);
  assert.equal(result.seat.id, 'resident');
  assert.equal(result.endpoint.port, ENGINE_PORT);
  assert.equal(result.endpoint.source, 'config');
});

test('seatsForJob is an ordered projection, not a decision', () => {
  clearSeatEnv();
  const code = seatsForJob('code');
    // forge-split left the table on 2026-12-23 and coder-split on 2026-12-25,
    // both for the same reason: the artifact is deleted and the registry marks
    // it DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE.
  assert.deepEqual(code.map((entry) => entry.seat), ['omni-gpu']);
  assert.ok(seatsForJob('nonsense').length === 0);
});

test('a seat client refuses an unconfigured seat without making any request', async () => {
  clearSeatEnv();
  const stub = stubFetch(() => { throw new Error('NO REQUEST MAY BE MADE'); });
  try {
    const result = await seatChat(seatEntry('omni-gpu'), { messages: MESSAGES });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'NOT_CONFIGURED');
    assert.equal(stub.calls.length, 0, 'nothing was sent');
  } finally {
    stub.restore();
  }
});

test('a seat whose engine reports different bytes is refused before any chat request', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const seat = seatEntry('omni-gpu');
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody('a'.repeat(64)));
    throw new Error('NO CHAT REQUEST MAY BE MADE');
  });
  try {
    const result = await seatChat(seat, { messages: MESSAGES });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'SEAT_MODEL_IDENTITY_MISMATCH');
    assert.ok(stub.calls.length > 0);
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8791/'), 'the probe went to the seat: ' + call.url);
      assert.ok(call.url.endsWith('/v1/system'), 'only the probe was sent');
    }
  } finally {
    stub.restore();
  }
});

test('a seat turn goes to the seat port, never to production, and carries the seat name', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const seat = seatEntry('omni-gpu');
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody(seat.identity.sha256));
    if (url.endsWith('/v1/chat')) {
      return json({
        choices: [{ index: 0, message: { role: 'assistant', content: 'SEAT_OK' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
        timings: { tokens_per_sec: 50.1, ttft_ms: 80 },
        engine: { service: 'covert-engine', build_id: 'test-build' },
      });
    }
    throw new Error('UNEXPECTED_URL ' + url);
  });
  try {
    const result = await seatChat(seat, { messages: MESSAGES });
    assert.equal(result.available, true, result.error || result.reason || '');
    assert.equal(result.reply, 'SEAT_OK');
    assert.equal(result.seat, 'omni-gpu');
    assert.equal(result.seat_lane, 'sidecar');
    assert.ok(stub.calls.length >= 2);
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8791/'), 'every request went to the seat: ' + call.url);
      assert.ok(!call.url.includes(':' + ENGINE_PORT), 'nothing was sent to production');
      assert.ok(!call.url.includes(':' + PORT), 'nothing was sent to the Cipher daemon');
    }
  } finally {
    stub.restore();
  }
});

test('a seat turn that asks for thinking probes the SEAT, not production', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const seat = seatEntry('omni-gpu');
  const stub = stubFetch((url) => {
    if (url.endsWith('/v1/system')) return json(systemBody(seat.identity.sha256));
    throw new Error('NO CHAT REQUEST MAY BE MADE');
  });
  try {
    const result = await seatChat(seat, { messages: MESSAGES, thinking: true });
    assert.equal(result.available, false);
    assert.equal(result.reason, 'THINKING_RUNTIME_UNAVAILABLE');
    assert.ok(stub.calls.length >= 2, 'the identity probe and the capability probe both ran');
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8791/'), 'every probe went to the seat: ' + call.url);
    }
  } finally {
    stub.restore();
  }
});

test('an engine that reports no digest is UNKNOWN, never a match', async () => {
  clearSeatEnv();
  configure('omni-gpu', 8791);
  const stub = stubFetch(() => json(systemBody(null)));
  try {
    const health = await seatHealth(seatEntry('omni-gpu'));
    assert.equal(health.ok, true);
    assert.equal(health.identity.matches, null, 'unproven is not proven');
    assert.equal(health.identity.observed_sha256, null);
    assert.ok(stub.calls.length > 0);
    for (const call of stub.calls) {
      assert.ok(call.url.startsWith('http://127.0.0.1:8791/'), 'the probe went to the seat: ' + call.url);
    }
  } finally {
    stub.restore();
  }
});
