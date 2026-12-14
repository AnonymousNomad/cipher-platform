// THE SEAT LAUNCHER MUST REFUSE WHAT IT MAY NOT DO, AND PROVE WHAT IT DID.
//
// Hermetic: no engine, no network, no production home, no process is spawned.
// CIPHER_HOME is a temp directory set before the product modules are imported,
// and every process-touching primitive is an injected double, so nothing here can
// reach 8741, 8788, a weight, or the certified artifact directory.
import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seat-launcher-'));
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = path.join(HOME, 'missions');

const { planSeat, startSeat, stopSeat, seatStatus, seatOwnerRecordFile, seatStateDir } =
  await import('../src/engine/seat-launcher.mjs?seat-launcher-test');
const { seatEntry, seatEndpoint, seatEnvKey } = await import('../src/models/seats.mjs');
const { ENGINE_PORT, PORT } = await import('../src/config.mjs');
const { CERTIFIED_ENGINE_EXE, ENGINE_LLAMA_DLL } = await import('../src/engine/supervisor.mjs');

const SEAT = 'distill-cpu';
const SEAT_PORT = 8793;
const CLOCK = { value: 1_700_000_000_000 };

function resetSeat(id = SEAT) {
  const key = seatEnvKey(id);
  delete process.env[key + '_HOST'];
  delete process.env[key + '_PORT'];
  delete process.env[key + '_TOKEN_FILE'];
  fs.rmSync(seatStateDir(id), { recursive: true, force: true });
}

beforeEach(() => {
  resetSeat();
  CLOCK.value = 1_700_000_000_000;
});

after(() => {
  resetSeat();
  try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* scratch only */ }
});

const streamStub = () => ({ on() { return this; } });

function fakeChild(pid = 4242) {
  const handlers = new Map();
  return {
    pid,
    exitCode: null,
    signalCode: null,
    killed: 0,
    stdout: streamStub(),
    stderr: streamStub(),
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(fn);
      return this;
    },
    emit(event, ...args) {
      if (event === 'exit') this.exitCode = args[0] ?? null;
      for (const fn of handlers.get(event) || []) fn(...args);
    },
    kill() {
      this.killed += 1;
      this.exitCode = 0;
      return true;
    },
  };
}

function makeDeps(over = {}) {
  const calls = { spawn: [], taskkill: [] };
  const child = over.child ?? fakeChild();
  const deps = {
    seatEntry,
    existsSync: () => true,
    portAccepts: async () => false,
    listeningPids: () => [child.pid],
    spawn: (exe, argv, options) => {
      calls.spawn.push({ exe, argv, options });
      return child;
    },
    spawnSync: (command, argv) => {
      calls.taskkill.push({ command, argv });
      return { status: 0 };
    },
    seatHealth: async () => ({
      ok: true,
      identity: { registry_id: 'cipher-forge-distill', model_loaded: true, session_phase: 'READY', matches: true },
    }),
    verifyOwnership: () => ({ ok: true, image: 'covert-engine.exe', created_at: 'CREATED_AT_FIXTURE' }),
    ensureEngineToken: () => ({ ok: true, created: true, reason: 'TOKEN_PROVISIONED' }),
    readResources: () => ({
      ram: { free_gb: 5.5, total_gb: 16 },
      gpu: { available: false, reason: 'TEST_DOUBLE' },
      gate: 'ENGINE_RESOURCE_ADMISSION',
    }),
    now: () => CLOCK.value,
    sleep: async () => { CLOCK.value += 1000; },
    ...(over.deps || {}),
  };
  return { deps, calls, child };
}

function writeRecord(record) {
  fs.mkdirSync(seatStateDir(SEAT), { recursive: true });
  fs.writeFileSync(seatOwnerRecordFile(SEAT), JSON.stringify(record, null, 2));
}

function readRecord() {
  return JSON.parse(fs.readFileSync(seatOwnerRecordFile(SEAT), 'utf8'));
}

const valueAfter = (argv, flag) => argv[argv.indexOf(flag) + 1];

test('the resident is never started and never stopped: production is not a seat this launcher may touch', async () => {
  const { deps, calls } = makeDeps();
  const started = await startSeat('resident', { port: SEAT_PORT, deps });
  assert.equal(started.ok, false);
  assert.equal(started.reason, 'SEAT_IS_NOT_SIDECAR');
  assert.equal(calls.spawn.length, 0);
  const stopped = await stopSeat('resident', { deps });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.reason, 'SEAT_IS_NOT_SIDECAR');
  assert.equal(calls.taskkill.length, 0);
});

test('a seat that is not in the table is refused', async () => {
  const { deps, calls } = makeDeps();
  const plan = planSeat('no-such-seat', { port: SEAT_PORT, deps });
  assert.equal(plan.reason, 'NO_SUCH_SEAT');
  const started = await startSeat('no-such-seat', { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'NO_SUCH_SEAT');
  assert.equal(calls.spawn.length, 0);
});

test('a seat port may never be the production engine port or the Cipher daemon port', () => {
  const { deps } = makeDeps();
  assert.equal(planSeat(SEAT, { port: ENGINE_PORT, deps }).reason, 'SEAT_PORT_IS_PRODUCTION');
  assert.equal(planSeat(SEAT, { port: PORT, deps }).reason, 'SEAT_PORT_IS_CIPHER_DAEMON');
});

test('a seat needs a port, and never invents one', () => {
  const { deps } = makeDeps();
  assert.equal(planSeat(SEAT, { deps }).reason, 'SEAT_PORT_REQUIRED');
});

test('a seat whose pinned model file is missing is refused before anything spawns', async () => {
  const { deps, calls } = makeDeps({ deps: { existsSync: (target) => !String(target).toLowerCase().endsWith('.gguf') } });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_MODEL_FILE_MISSING');
  assert.equal(calls.spawn.length, 0);
});

test('a seat with no registry pin is refused: bytes that cannot be named cannot be served', () => {
  const seat = seatEntry(SEAT);
  const { deps } = makeDeps({
    deps: {
      seatEntry: (id) => (id === SEAT ? { ...seat, identity: { ...seat.identity, sha256: null } } : seatEntry(id)),
    },
  });
  assert.equal(planSeat(SEAT, { port: SEAT_PORT, deps }).reason, 'SEAT_REGISTRY_PIN_MISSING');
});

test('a port that is already listening is a refusal, never a kill', async () => {
  const { deps, calls } = makeDeps({ deps: { portAccepts: async () => true } });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_PORT_ALREADY_HELD');
  assert.equal(calls.spawn.length, 0);
  assert.equal(calls.taskkill.length, 0);
});

test('a live, verified owner record blocks a second start and is not silently killed', async () => {
  writeRecord({ pid: 999, exe: CERTIFIED_ENGINE_EXE, port: SEAT_PORT });
  const { deps, calls } = makeDeps();
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_OWNED_PROCESS_NOT_SERVING');
  assert.equal(started.pid, 999);
  assert.equal(calls.spawn.length, 0);
  assert.equal(calls.taskkill.length, 0);
  assert.equal(readRecord().pid, 999);
});

test('a stale record for a process that is gone is cleared, and the start proceeds', async () => {
  writeRecord({ pid: 999, exe: CERTIFIED_ENGINE_EXE, port: SEAT_PORT });
  const { deps } = makeDeps({
    deps: {
      verifyOwnership: (record) => (record.pid === 999
        ? { ok: false, reason: 'OWNED_PID_NOT_RESOLVABLE' }
        : { ok: true, image: 'covert-engine.exe', created_at: 'CREATED_AT_FIXTURE' }),
    },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.started, true);
  assert.equal(readRecord().pid, 4242);
});

test('a record that cannot be verified is a refusal: no start, no kill, record kept', async () => {
  writeRecord({ pid: 999, exe: CERTIFIED_ENGINE_EXE, port: SEAT_PORT });
  const { deps, calls } = makeDeps({
    deps: { verifyOwnership: () => ({ ok: false, reason: 'OWNERSHIP_PROBE_UNAVAILABLE', detail: 'fixture' }) },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_OWNER_RECORD_UNVERIFIABLE');
  assert.equal(calls.spawn.length, 0);
  assert.equal(calls.taskkill.length, 0);
  assert.equal(readRecord().pid, 999);
});

test('a seat whose token cannot be provisioned is refused before anything spawns', async () => {
  const { deps, calls } = makeDeps({
    deps: { ensureEngineToken: () => ({ ok: false, created: false, reason: 'TOKEN_PROVISION_FAILED', error: 'fixture' }) },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_TOKEN_UNAVAILABLE');
  assert.equal(calls.spawn.length, 0);
});

test('the argv reproduces the measured placement, and never writes the certified artifact directory', () => {
  const { deps } = makeDeps();
  const seat = seatEntry(SEAT);
  const p = seat.placement;
  const plan = planSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(plan.ok, true);
  assert.equal(plan.exe, CERTIFIED_ENGINE_EXE);
  assert.equal(plan.argv[0], 'serve');
  assert.equal(valueAfter(plan.argv, '--bind'), '127.0.0.1');
  assert.equal(valueAfter(plan.argv, '--port'), String(SEAT_PORT));
  assert.equal(valueAfter(plan.argv, '--model'), seat.identity.file);
  assert.equal(valueAfter(plan.argv, '--ctx'), String(p.ctx));
  assert.equal(valueAfter(plan.argv, '--threads'), String(p.threads));
  assert.equal(valueAfter(plan.argv, '--batch'), String(p.batch));
  assert.equal(valueAfter(plan.argv, '--ubatch'), String(p.ubatch));
  assert.equal(valueAfter(plan.argv, '--device'), p.device);
  assert.equal(valueAfter(plan.argv, '--n-gpu-layers'), String(p.n_gpu_layers));
  assert.equal(valueAfter(plan.argv, '--llama-dll'), ENGINE_LLAMA_DLL);
  assert.equal(plan.argv.includes('--cpu-tensor'), Boolean(p.cpu_tensor));
  assert.equal(plan.argv.includes('--no-swa-full'), Boolean(p.no_swa_full));
  assert.equal(valueAfter(plan.argv, '--token-file'), plan.token_file);
  assert.equal(plan.cwd, seatStateDir(SEAT));
  assert.equal(plan.token_file.startsWith(seatStateDir(SEAT)), true);
  assert.equal(plan.cwd.toLowerCase().includes('covert-engine-r7'), false);
  assert.equal(plan.token_file.toLowerCase().includes('covert-engine-r7'), false);
});

test('a successful start records ownership, addresses the seat, and carries no credential', async () => {
  const { deps, calls, child } = makeDeps();
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.ok, true);
  assert.equal(started.started, true);
  assert.equal(started.pid, child.pid);
  assert.equal(started.identity.matches, true);
  assert.equal(started.identity.session_phase, 'READY');
  assert.equal(calls.spawn.length, 1);
  assert.equal(calls.spawn[0].options.cwd, seatStateDir(SEAT));
  const record = readRecord();
  assert.equal(record.pid, child.pid);
  assert.equal(record.port, SEAT_PORT);
  assert.equal(record.exe, CERTIFIED_ENGINE_EXE);
  assert.equal(record.created_at, 'CREATED_AT_FIXTURE');
  assert.equal(record.registry_id, seatEntry(SEAT).registry_id);
  assert.equal(record.model, seatEntry(SEAT).identity.file);
  const endpoint = seatEndpoint(seatEntry(SEAT));
  assert.equal(endpoint.configured, true);
  assert.equal(endpoint.port, SEAT_PORT);
  assert.equal(started.env_keys.port, seatEnvKey(SEAT) + '_PORT');
  // Best-effort resources are recorded and never a gate: an unreadable GPU is
  // still a successful start.
  assert.equal(started.resources.gpu.available, false);
  assert.equal(started.resources.gate, 'ENGINE_RESOURCE_ADMISSION');
  // No credential path and no digest crosses the receipt.
  const text = JSON.stringify(started);
  assert.equal(text.includes('engine-token.txt'), false);
  assert.equal(text.includes('<seat-token-file>'), true);
  assert.equal(/[0-9a-fA-F]{64}/.test(text), false);
  // The record is written atomically: no temp file is left beside it.
  const leftovers = fs.readdirSync(seatStateDir(SEAT)).filter((name) => name.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
});

test('a seat whose model digest cannot be proven is refused and cleaned up', async () => {
  const { deps, child } = makeDeps({
    deps: {
      seatHealth: async () => ({ ok: true, identity: { model_loaded: true, session_phase: 'READY', matches: null } }),
    },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_MODEL_IDENTITY_UNPROVEN');
  assert.equal(started.cleanup.stopped, true);
  assert.equal(child.killed, 1);
  assert.equal(seatEndpoint(seatEntry(SEAT)).configured, false);
  assert.equal(fs.existsSync(seatOwnerRecordFile(SEAT)), false);
});

test('a seat whose bytes are the wrong model is refused', async () => {
  const { deps } = makeDeps({
    deps: {
      seatHealth: async () => ({ ok: true, identity: { model_loaded: true, session_phase: 'READY', matches: false } }),
    },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_MODEL_IDENTITY_UNPROVEN');
  assert.match(started.detail, /not the pinned model/);
});

test('an engine that exits during the wait is refused, and is not killed twice', async () => {
  const { deps, child } = makeDeps({
    deps: {
      listeningPids: () => [],
      sleep: async () => {
        child.emit('exit', 1, null);
        CLOCK.value += 1000;
      },
    },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, readyTimeoutMs: 5000, deps });
  assert.equal(started.reason, 'SEAT_ENGINE_EXITED');
  assert.equal(child.killed, 0);
  assert.equal(seatEndpoint(seatEntry(SEAT)).configured, false);
  assert.equal(fs.existsSync(seatOwnerRecordFile(SEAT)), false);
});

test('a port held by another process while we wait is a refusal and a cleanup', async () => {
  const { deps, child } = makeDeps({ deps: { listeningPids: () => [9999] } });
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.reason, 'SEAT_PORT_NOT_OWNED_BY_CHILD');
  assert.equal(child.killed, 1);
  assert.equal(fs.existsSync(seatOwnerRecordFile(SEAT)), false);
});

test('an engine that never binds the port is refused inside the window and cleaned up', async () => {
  const { deps, child } = makeDeps({ deps: { listeningPids: () => [] } });
  const started = await startSeat(SEAT, { port: SEAT_PORT, readyTimeoutMs: 3000, deps });
  assert.equal(started.reason, 'SEAT_PORT_NEVER_BOUND');
  assert.equal(child.killed, 1);
});

test('an engine that binds but never becomes READY is refused and cleaned up', async () => {
  const { deps, child } = makeDeps({
    deps: {
      seatHealth: async () => ({ ok: true, identity: { model_loaded: false, session_phase: 'LOADING', matches: null } }),
    },
  });
  const started = await startSeat(SEAT, { port: SEAT_PORT, readyTimeoutMs: 3000, deps });
  assert.equal(started.reason, 'SEAT_NOT_READY');
  assert.equal(child.killed, 1);
});

test('stop refuses without an owner record', async () => {
  const { deps, calls } = makeDeps();
  const stopped = await stopSeat(SEAT, { deps });
  assert.equal(stopped.reason, 'NO_SEAT_OWNER_RECORD');
  assert.equal(calls.taskkill.length, 0);
});

test('stop refuses when ownership cannot be proven, and never kills', async () => {
  writeRecord({ pid: 999, exe: CERTIFIED_ENGINE_EXE, port: SEAT_PORT });
  const { deps, calls } = makeDeps({
    deps: { verifyOwnership: () => ({ ok: false, reason: 'PID_REUSE_SUSPECTED', detail: 'created later' }) },
  });
  const stopped = await stopSeat(SEAT, { deps });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.reason, 'PID_REUSE_SUSPECTED');
  assert.equal(calls.taskkill.length, 0);
  assert.equal(readRecord().pid, 999);
});

test('stop terminates only the verified record pid, then clears the seat', async () => {
  writeRecord({ pid: 4242, exe: CERTIFIED_ENGINE_EXE, port: SEAT_PORT, created_at: 'CREATED_AT_FIXTURE' });
  const { deps, calls } = makeDeps();
  const stopped = await stopSeat(SEAT, { deps });
  assert.equal(stopped.ok, true);
  assert.equal(stopped.stopped, true);
  assert.equal(calls.taskkill.length, 1);
  assert.equal(calls.taskkill[0].command, 'taskkill.exe');
  assert.deepEqual(calls.taskkill[0].argv, ['/PID', '4242', '/T', '/F']);
  assert.equal(stopped.port_owner_was_record_pid, true);
  assert.equal(stopped.port_free, true);
  assert.equal(fs.existsSync(seatOwnerRecordFile(SEAT)), false);
  assert.equal(seatEndpoint(seatEntry(SEAT)).configured, false);
});

test('seatStatus reports an unstarted seat and a serving seat honestly', async () => {
  const { deps } = makeDeps();
  const before = await seatStatus(SEAT, { deps });
  assert.equal(before.record_present, false);
  assert.equal(before.addressable, false);
  assert.equal(before.serving, false);
  assert.equal(before.endpoint_reason, 'NOT_CONFIGURED');
  const started = await startSeat(SEAT, { port: SEAT_PORT, deps });
  assert.equal(started.started, true);
  const after = await seatStatus(SEAT, { deps });
  assert.equal(after.record_present, true);
  assert.equal(after.addressable, true);
  assert.equal(after.owner_verified, true);
  assert.equal(after.serving, true);
  assert.equal(after.pid, 4242);
});
