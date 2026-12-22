import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { createHarnessService } from '../src/harness/service.mjs';
import { sha256Json } from '../src/harness/evidence.mjs';
import { scrubSecretText } from '../src/execution-trace.mjs';

const execFileP = promisify(execFile);
const longitudinalModule = await import('../src/harness/longitudinal.mjs').catch((error) => ({ importError: error }));
const { LONGITUDINAL_SCHEMA, scoreMissionObservation, createLongitudinalStore } = longitudinalModule;

function requireLongitudinal() {
  assert.equal(longitudinalModule.importError, undefined, String(longitudinalModule.importError || ''));
  assert.equal(LONGITUDINAL_SCHEMA, 'cipher-longitudinal-observation/1');
  assert.equal(typeof scoreMissionObservation, 'function');
  assert.equal(typeof createLongitudinalStore, 'function');
}

function tempFile(name = 'observations.jsonl') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-longitudinal-'));
  return path.join(dir, name);
}

function call(ok = true, extra = {}) {
  return {
    tool_id: ok ? 'mission_manifest' : 'file_write',
    capability_class: ok ? 'read' : 'write-file',
    args: { credential: 'sk-RAW-TOOL-ARGUMENT-MUST-NOT-BE-COPIED' },
    ok,
    error: ok ? null : 'TOOL_FAILED',
    policy_decision: 'ALLOW',
    ...extra,
  };
}

function makeRun(id = 'run-1', overrides = {}) {
  return {
    schema: 'cipher-harness-evidence/1',
    run_id: id,
    mission_id: 'mission-' + id,
    model_id: 'model-that-ran',
    requested_model_id: 'model-requested',
    provider: 'FIXTURE',
    execution: 'local',
    model_result: 'NOT_A_MODEL_RESULT',
    code_sha256: 'a'.repeat(64),
    calls: [call(true)],
    summary: { calls: 999, ok: 999, failed: 999 },
    ok: true,
    text: 'raw model text must not be copied',
    ...overrides,
  };
}

function makeMission(overrides = {}) {
  return {
    state: 'COMPLETE',
    error: null,
    model: 'model-that-ran',
    requested_model: 'model-requested',
    provider: 'FIXTURE',
    ...overrides,
  };
}

function appendRun(store, run, mission = makeMission()) {
  return store.append({
    run,
    mission,
    model: run.model_id,
    requestedModel: run.requested_model_id,
    provider: run.provider,
  });
}

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

async function expectedObservationId(observation) {
  const withoutId = { ...observation };
  delete withoutId.observation_id;
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(canonical(withoutId), 'utf8').digest('hex');
}

test('pure scoring uses actual mission/run/call outcomes and never promotes semantic eligibility', async () => {
  requireLongitudinal();
  const completeRun = makeRun('complete');
  const before = JSON.stringify(completeRun);
  const complete = scoreMissionObservation({ run: completeRun, mission: makeMission() });
  assert.equal(JSON.stringify(completeRun), before, 'the scorer must not mutate run evidence');
  assert.deepEqual(complete.outcome, { class: 'COMPLETE', calls: { total: 1, ok: 1, failed: 0, refused: 0 } });
  assert.equal(complete.run_evidence_sha256, sha256Json(completeRun));
  assert.equal(complete.code_sha256, completeRun.code_sha256);
  assert.match(complete.scorer.id, /longitudinal/);
  assert.match(complete.scorer.config_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(scoreMissionObservation({ run: completeRun, mission: makeMission() }), complete);

  const failedRun = makeRun('failed', { calls: [call(false, { policy_decision: 'ALLOW' })], ok: true });
  const failed = scoreMissionObservation({ run: failedRun, mission: makeMission({ state: 'FAILED' }) });
  assert.equal(failed.outcome.class, 'FAILED');
  assert.deepEqual(failed.outcome.calls, { total: 1, ok: 0, failed: 1, refused: 0 });

  const refusedRun = makeRun('refused', { calls: [], ok: true });
  const refused = scoreMissionObservation({
    run: refusedRun,
    mission: makeMission({ state: 'FAILED', error: 'PROVIDER_REFUSED' }),
  });
  assert.equal(refused.outcome.class, 'REFUSED');
  assert.deepEqual(refused.outcome.calls, { total: 0, ok: 0, failed: 0, refused: 0 });

  const deniedRun = makeRun('denied', { calls: [call(false, { policy_decision: 'DENY', error: 'POLICY_DENIED' })], ok: true });
  const denied = scoreMissionObservation({ run: deniedRun, mission: makeMission({ state: 'FAILED' }) });
  assert.equal(denied.outcome.class, 'REFUSED');
  assert.deepEqual(denied.outcome.calls, { total: 1, ok: 0, failed: 1, refused: 1 });

  const noCallOperational = scoreMissionObservation({
    run: makeRun('disk-full', { calls: [], ok: false }),
    mission: makeMission({ state: 'FAILED', error: 'DISK_FULL' }),
  });
  assert.equal(noCallOperational.outcome.class, 'FAILED', 'an operational error without failed calls is not refusal evidence');

  const mixed = scoreMissionObservation({
    run: makeRun('mixed', {
      calls: [
        call(false, { policy_decision: 'DENY', error: 'POLICY_DENIED' }),
        call(false, { policy_decision: 'ALLOW', error: 'TOOL_FAILED' }),
      ],
      ok: false,
    }),
    mission: makeMission({ state: 'FAILED', error: null }),
  });
  assert.equal(mixed.outcome.class, 'FAILED', 'an operational failure dominates a mixed refused/failed call list');
  assert.deepEqual(mixed.outcome.calls, { total: 2, ok: 0, failed: 2, refused: 1 });

  for (const scored of [complete, failed, refused, denied, noCallOperational, mixed]) {
    assert.equal(scored.semantic_correctness, 'NOT_EVALUATED');
    assert.equal(scored.eligibility_effect, 'NONE');
    assert.equal(scored.source, 'real-mission');
    assert.equal(JSON.stringify(scored).includes('RAW-TOOL-ARGUMENT'), false);
    assert.equal(JSON.stringify(scored).includes('raw model text'), false);
  }

  const index = await import('../src/harness/index.mjs');
  assert.equal(index.LONGITUDINAL_SCHEMA, LONGITUDINAL_SCHEMA);
  assert.equal(index.scoreMissionObservation, scoreMissionObservation);
  assert.equal(index.createLongitudinalStore, createLongitudinalStore);
});

test('canonical secret scrubbing covers every policy family in persisted and returned errors with benign controls', async () => {
  requireLongitudinal();
  const secrets = [
    ['key-value assignment', 'api_key=abcd1234'],
    ['Bearer token', 'Bearer abcdefghijklmnop'],
    ['JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'],
    ['sk token', 'sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ1234'],
    ['GitHub token', 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234'],
    ['Slack token', 'xoxb-1234567890-abcdef'],
    ['AWS access key', 'AKIAIOSFODNN7EXAMPLE'],
    ['private key', '-----BEGIN PRIVATE KEY-----\nABCDEFGHIJKLMNOPQRSTUVWXYZ\n-----END PRIVATE KEY-----'],
    ['credential-adjacent prose', 'the operator token is 0123456789abcdef0123456789abcdef'],
    ['pairing grant', 'https://cipher.local/pair?t=0123456789abcdef&x=1'],
    ['Windows profile path', 'C:\\Users\\Grey_\\notes.txt'],
    ['overlong credential', 'token is ' + 'a'.repeat(320)],
  ];
  const benign = [
    'nothing secret here',
    'model digest is ' + 'a'.repeat(64),
  ];
  let thrown = '';
  const service = createHarnessService({
    longitudinal: { append: async () => { throw new Error(thrown); } },
  });
  let sequence = 0;
  for (const [name, raw] of [...secrets, ...benign.map((text) => ['benign control', text])]) {
    thrown = raw;
    const expected = scrubSecretText(raw).slice(0, 300);
    const store = createLongitudinalStore({
      file: tempFile(),
      processId: 1250 + sequence,
      isProcessAlive: () => true,
      identity: () => ({
        status: 'REFUSED',
        reason: raw,
        revision: {
          artifact_profile_id: 'not-accepted',
          env_key: 'not-accepted',
          dossier_revision_id: 'not-accepted',
          artifact_sha256: 'e'.repeat(64),
        },
      }),
    });
    const result = await appendRun(
      store,
      makeRun('redaction-' + sequence, { calls: [], ok: false }),
      makeMission({ state: 'FAILED', error: raw }),
    );
    assert.equal(result.ok, true, name + ': ' + JSON.stringify(result));
    assert.equal(result.observation.mission.error, expected, name + ': persisted mission error must use the canonical policy');
    assert.equal(result.observation.identity.reason, expected, name + ': persisted identity reason must use the canonical policy');
    assert.equal(result.observation.outcome.class, 'FAILED', name + ': operational text is not refusal evidence');
    assert.ok(result.observation.mission.error.length <= 300, name + ': bound after scrubbing');
    for (const key of ['artifact_profile_id', 'env_key', 'dossier_revision_id', 'artifact_sha256']) {
      assert.equal(result.observation.identity[key], null, name + ': refused revision id ' + key);
    }
    const persisted = store.read()[0];
    assert.equal(persisted.mission.error, expected, name + ': JSONL mission error');
    assert.equal(persisted.identity.reason, expected, name + ': JSONL identity reason');
    store.close();

    const returned = await service.runMission({
      objective: 'redact observer failure ' + sequence,
      acceptance_criteria: ['the returned error uses the canonical scrubber'],
      model: { id: 'requested-local', tier: 'local', execution: 'local' },
      tier: 'local',
      execution: 'local',
    });
    assert.equal(returned.longitudinal.error, expected, name + ': result.longitudinal');
    assert.equal(returned.honesty.longitudinal.error, expected, name + ': honesty.longitudinal');
    if (benign.includes(raw)) assert.equal(expected, raw, 'benign text must remain byte-for-byte unchanged');
    sequence += 1;
  }
});

test('two observations form an exact canonical id/previous-link chain and verify', async () => {
  requireLongitudinal();
  const store = createLongitudinalStore({ file: tempFile(), processId: 1101, isProcessAlive: () => true });
  const first = await appendRun(store, makeRun('chain-1'));
  const second = await appendRun(store, makeRun('chain-2'));
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(first.duplicate, false);
  assert.equal(first.observation.schema, LONGITUDINAL_SCHEMA);
  assert.equal(first.observation.previous_observation_id, null);
  assert.equal(second.observation.previous_observation_id, first.observation.observation_id);
  assert.equal(first.observation.observation_id, await expectedObservationId(first.observation));
  assert.equal(second.observation.observation_id, await expectedObservationId(second.observation));
  assert.deepEqual(store.verify(), { ok: true, count: 2 });
  assert.deepEqual(store.read(), [first.observation, second.observation]);
  assert.equal(first.observation.requested_model_id, 'model-requested');
  assert.equal(first.observation.executing_model_id, 'model-that-ran');
  assert.equal(first.observation.provider, 'FIXTURE');
  assert.equal(first.observation.execution, 'local');
  assert.equal(first.observation.model_result, 'NOT_A_MODEL_RESULT');
  store.close();
});

test('same-run replay is idempotent and changed evidence is a conflict with no append', async () => {
  requireLongitudinal();
  const file = tempFile();
  const store = createLongitudinalStore({ file, processId: 1201, isProcessAlive: () => true });
  const run = makeRun('replay');
  const first = await appendRun(store, run);
  const replay = await appendRun(store, run);
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.deepEqual(replay.observation, first.observation);
  assert.equal(store.read().length, 1);

  const conflict = await appendRun(store, makeRun('replay', { text: 'changed evidence' }));
  assert.deepEqual(conflict, { ok: false, error: 'LONGITUDINAL_RUN_CONFLICT' });
  assert.equal(store.read().length, 1);
  assert.deepEqual(store.verify(), { ok: true, count: 1 });
  store.close();
});

test('record and previous-link tampering are detected and later appends preserve the bytes', async () => {
  requireLongitudinal();
  for (const kind of ['record', 'link']) {
    const file = tempFile();
    const store = createLongitudinalStore({ file, processId: 1301, isProcessAlive: () => true });
    await appendRun(store, makeRun(kind + '-1'));
    await appendRun(store, makeRun(kind + '-2'));
    const records = store.read();
    if (kind === 'record') records[0].outcome.class = 'COMPLETE_AND_TAMPERED';
    else records[1].previous_observation_id = '0'.repeat(64);
    fs.writeFileSync(file, records.map((record) => JSON.stringify(record)).join('\n') + '\n', 'utf8');
    const tampered = fs.readFileSync(file, 'utf8');
    const verdict = store.verify();
    assert.equal(verdict.ok, false);
    assert.equal(verdict.index, kind === 'record' ? 0 : 1);
    assert.equal(typeof verdict.error, 'string');
    const append = await appendRun(store, makeRun(kind + '-3'));
    assert.deepEqual(append, { ok: false, error: 'LONGITUDINAL_CHAIN_INVALID' });
    assert.equal(fs.readFileSync(file, 'utf8'), tampered, 'an append refusal must never rewrite history');
    store.close();
  }
});

test('append reloads and re-verifies history after a deferred identity binder before writing', async () => {
  requireLongitudinal();
  const file = tempFile();
  let defer = false;
  let markStarted;
  let releaseBinder;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const gate = new Promise((resolve) => { releaseBinder = resolve; });
  const store = createLongitudinalStore({
    file,
    processId: 1351,
    isProcessAlive: () => true,
    identity: async () => {
      if (defer) {
        markStarted();
        await gate;
      }
      return null;
    },
  });
  assert.equal((await appendRun(store, makeRun('deferred-initial'))).ok, true);
  defer = true;
  const pending = appendRun(store, makeRun('deferred-later'));
  await started;
  const records = store.read();
  records[0].outcome.class = 'TAMPERED_DURING_BIND';
  fs.writeFileSync(file, records.map((record) => JSON.stringify(record)).join('\n') + '\n', 'utf8');
  const tampered = fs.readFileSync(file, 'utf8');
  releaseBinder();
  assert.deepEqual(await pending, { ok: false, error: 'LONGITUDINAL_CHAIN_INVALID' });
  assert.equal(fs.readFileSync(file, 'utf8'), tampered, 'the post-await append must not write onto changed history');
  store.close();
});

test('durable append completes partial writes and never fsyncs or reports success after zero-progress failure', async () => {
  requireLongitudinal();
  let writes = 0;
  let fsyncs = 0;
  const store = createLongitudinalStore({
    file: tempFile(),
    processId: 1352,
    isProcessAlive: () => true,
    writeSync: (fd, buffer, offset, length, position) => {
      writes += 1;
      return fs.writeSync(fd, buffer, offset, Math.min(7, length), position);
    },
    fsyncSync: (fd) => {
      fsyncs += 1;
      return fs.fsyncSync(fd);
    },
  });
  const complete = await appendRun(store, makeRun('short-write-complete'));
  assert.equal(complete.ok, true, JSON.stringify(complete));
  assert.ok(writes > 1, 'the injected short writes must be completed iteratively');
  assert.equal(fsyncs, 1, 'fsync follows only the complete encoded record');
  assert.deepEqual(store.verify(), { ok: true, count: 1 });
  store.close();

  const file = tempFile();
  let failedWrites = 0;
  let failedFsyncs = 0;
  const failingStore = createLongitudinalStore({
    file,
    processId: 1353,
    isProcessAlive: () => true,
    writeSync: (fd, buffer, offset, length, position) => {
      failedWrites += 1;
      if (failedWrites === 1) return fs.writeSync(fd, buffer, offset, Math.min(5, length), position);
      return 0;
    },
    fsyncSync: (fd) => {
      failedFsyncs += 1;
      return fs.fsyncSync(fd);
    },
  });
  const failed = await appendRun(failingStore, makeRun('short-write-failure'));
  assert.deepEqual(failed, { ok: false, error: 'LONGITUDINAL_SHORT_WRITE' });
  assert.equal(failedFsyncs, 0, 'an incomplete record must never be fsynced as complete');
  assert.equal(fs.readFileSync(file, 'utf8').length, 5, 'only the injected partial bytes exist');
  assert.throws(() => failingStore.read(), (error) => error.code === 'LONGITUDINAL_MALFORMED_JSON');
  failingStore.close();
});

test('malformed JSON is surfaced by read/verify and blocks append without hiding the line', async () => {
  requireLongitudinal();
  const file = tempFile();
  const store = createLongitudinalStore({ file, processId: 1401, isProcessAlive: () => true });
  await appendRun(store, makeRun('valid'));
  fs.appendFileSync(file, '{not-json}\n', 'utf8');
  const malformed = fs.readFileSync(file, 'utf8');
  assert.throws(() => store.read(), (error) => error.code === 'LONGITUDINAL_MALFORMED_JSON' && error.index === 1);
  const verdict = store.verify();
  assert.equal(verdict.ok, false);
  assert.equal(verdict.index, 1);
  assert.equal(verdict.error, 'LONGITUDINAL_MALFORMED_JSON');
  assert.deepEqual(await appendRun(store, makeRun('later')), { ok: false, error: 'LONGITUDINAL_CHAIN_INVALID' });
  assert.equal(fs.readFileSync(file, 'utf8'), malformed);
  store.close();
});

test('live writers are refused, stale locks recover, same-PID stores coexist, and close is ownership-scoped', async () => {
  requireLongitudinal();
  const file = tempFile();
  const first = createLongitudinalStore({ file, processId: 1501, isProcessAlive: () => true });
  const other = createLongitudinalStore({ file, processId: 1502, isProcessAlive: () => true });
  assert.deepEqual(await appendRun(other, makeRun('other')), { ok: false, error: 'LONGITUDINAL_STORE_WRITER_ACTIVE' });
  other.close();

  const samePid = createLongitudinalStore({ file, processId: 1501, isProcessAlive: () => true });
  assert.equal((await appendRun(first, makeRun('pid-1'))).ok, true);
  first.close();
  assert.equal((await appendRun(samePid, makeRun('pid-2'))).ok, true, 'closing one same-PID store must not release another store\'s lock');
  samePid.close();

  const staleFile = tempFile();
  fs.mkdirSync(path.dirname(staleFile), { recursive: true });
  fs.writeFileSync(staleFile + '.writer.lock', JSON.stringify({ pid: 1599 }), 'utf8');
  const stale = createLongitudinalStore({ file: staleFile, processId: 1600, isProcessAlive: () => false });
  assert.equal((await appendRun(stale, makeRun('stale-recovery'))).ok, true);
  assert.equal(JSON.parse(fs.readFileSync(staleFile + '.writer.lock', 'utf8')).pid, 1600);
  stale.close();

  const recheckFile = tempFile();
  const recheck = createLongitudinalStore({ file: recheckFile, processId: 1701, isProcessAlive: () => true });
  fs.writeFileSync(recheckFile + '.writer.lock', JSON.stringify({ pid: 1702, owner: 'replacement' }), 'utf8');
  assert.deepEqual(await appendRun(recheck, makeRun('ownership-recheck')), { ok: false, error: 'LONGITUDINAL_STORE_WRITER_ACTIVE' });
  recheck.close();
  assert.equal(JSON.parse(fs.readFileSync(recheckFile + '.writer.lock', 'utf8')).pid, 1702, 'close must not delete a replacement owner\'s lock');
});

test('two OS processes contending for one stale lock cannot both append or delete the winner lock', async () => {
  requireLongitudinal();
  const file = tempFile();
  const barrier = path.dirname(file);
  const stalePid = 999999;
  fs.writeFileSync(file + '.writer.lock', JSON.stringify({ pid: stalePid }), 'utf8');
  const script = [
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { pathToFileURL } from 'node:url';",
    "const { createLongitudinalStore } = await import(pathToFileURL(path.join(process.cwd(), 'src/harness/longitudinal.mjs')).href);",
    "const file = process.env.LONGITUDINAL_FILE;",
    "const barrier = process.env.LONGITUDINAL_BARRIER;",
    "const stalePid = Number(process.env.LONGITUDINAL_STALE_PID);",
    "const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);",
    "const count = (prefix) => fs.readdirSync(barrier).filter((name) => name.startsWith(prefix)).length;",
    "const waitFor = (predicate, label) => {",
    "  const deadline = Date.now() + 15000;",
    "  while (!predicate()) {",
    "    if (Date.now() > deadline) throw new Error('BARRIER_TIMEOUT_' + label);",
    "    pause();",
    "  }",
    "};",
    "const isProcessAlive = (pid) => {",
    "  if (pid === stalePid) {",
    "    fs.writeFileSync(path.join(barrier, 'ready-' + process.pid), '1');",
    "    waitFor(() => count('ready-') >= 2, 'READY');",
    "    return false;",
    "  }",
    "  try { process.kill(pid, 0); return true; } catch { return false; }",
    "};",
    "let store = null;",
    "let result = null;",
    "try {",
    "  store = createLongitudinalStore({ file, isProcessAlive });",
    "  const run = {",
    "    run_id: 'process-' + process.pid, mission_id: 'process-mission-' + process.pid,",
    "    model_id: 'process-model', requested_model_id: 'process-model', provider: 'FIXTURE',",
    "    execution: 'local', model_result: 'NOT_A_MODEL_RESULT', code_sha256: 'a'.repeat(64),",
    "    calls: [], summary: { calls: 0, ok: 0, failed: 0 }, ok: true,",
    "  };",
    "  result = await store.append({ run, mission: { state: 'COMPLETE', error: null }, model: run.model_id, requestedModel: run.requested_model_id, provider: run.provider });",
    "} catch (error) {",
    "  result = { ok: false, error: String(error && (error.code || error.message) || error) };",
    "}",
    "fs.writeFileSync(path.join(barrier, 'done-' + process.pid), JSON.stringify(result));",
    "let barrierError = null;",
    "try { waitFor(() => count('done-') >= 2, 'DONE'); } catch (error) { barrierError = String(error.message || error); }",
    "let closeError = null;",
    "try { if (store) store.close(); } catch (error) { closeError = String(error.message || error); }",
    "process.stdout.write(JSON.stringify({ pid: process.pid, result, barrierError, closeError }));",
  ].join('\n');
  const children = await Promise.all([0, 1].map(() => execFileP(process.execPath, ['--input-type=module', '--eval', script], {
    cwd: path.resolve('.'),
    env: {
      ...process.env,
      LONGITUDINAL_FILE: file,
      LONGITUDINAL_BARRIER: barrier,
      LONGITUDINAL_STALE_PID: String(stalePid),
    },
    windowsHide: true,
    timeout: 30000,
  })));
  const results = children.map(({ stdout }) => JSON.parse(stdout.trim()));
  assert.equal(results.length, 2);
  for (const result of results) {
    assert.equal(result.barrierError, null, JSON.stringify(result));
    assert.equal(result.closeError, null, JSON.stringify(result));
  }
  const succeeded = results.filter((entry) => entry.result.ok === true);
  const refused = results.filter((entry) => entry.result.ok === false);
  assert.equal(succeeded.length, 1, JSON.stringify(results));
  assert.equal(refused.length, 1, JSON.stringify(results));
  assert.equal(refused[0].result.error, 'LONGITUDINAL_STORE_WRITER_ACTIVE', JSON.stringify(results));
  assert.equal(fs.existsSync(file + '.writer.lock'), false, 'the winning writer closed its own lock and the loser did not delete it');
  const verifier = createLongitudinalStore({ file, processId: 1751, isProcessAlive: () => true });
  assert.deepEqual(verifier.verify(), { ok: true, count: 1 });
  verifier.close();
  assert.equal(fs.readdirSync(barrier).some((name) => name.includes('.claim-')), false, 'all atomic claim markers were released');
});

test('identity binding preserves measured dossier revisions and explicit refused/unbound states', async () => {
  requireLongitudinal();
  const file = tempFile();
  let received = null;
  const measuredStore = createLongitudinalStore({
    file,
    processId: 1801,
    isProcessAlive: () => true,
    identity: async (input) => {
      received = input;
      return {
        status: 'MEASURED',
        reason: null,
        revision: {
          artifact_profile_id: 'artifact-profile',
          env_key: 'env-key',
          dossier_revision_id: 'dossier-revision',
          artifact_sha256: 'b'.repeat(64),
        },
        credential: 'must-not-be-copied',
      };
    },
  });
  const run = makeRun('identity-measured');
  const mission = makeMission();
  const appended = await measuredStore.append({ run, mission, model: run.model_id, requestedModel: run.requested_model_id, provider: run.provider });
  assert.equal(appended.ok, true);
  assert.deepEqual(Object.keys(received).sort(), ['mission', 'model', 'provider', 'requestedModel', 'run']);
  assert.equal(received.run, run);
  assert.equal(received.mission, mission);
  assert.deepEqual(appended.observation.identity, {
    state: 'MEASURED',
    artifact_profile_id: 'artifact-profile',
    env_key: 'env-key',
    dossier_revision_id: 'dossier-revision',
    artifact_sha256: 'b'.repeat(64),
    reason: null,
  });
  assert.equal(JSON.stringify(appended.observation).includes('must-not-be-copied'), false);
  measuredStore.close();

  for (const [status, reason] of [['REFUSED', 'DOSSIER_HASH_MISMATCH'], ['NOT_MEASURED', 'DOSSIER_BINARY_NOT_CONFIGURED']]) {
    const store = createLongitudinalStore({
      file: tempFile(),
      processId: 1802,
      isProcessAlive: () => true,
      identity: () => ({
        status,
        reason,
        // A refused/non-measured binder may carry a revision, but none of its
        // identifiers may be projected into accepted longitudinal identity.
        revision: {
          artifact_profile_id: 'must-not-be-projected',
          env_key: 'must-not-be-projected',
          dossier_revision_id: 'must-not-be-projected',
          artifact_sha256: 'f'.repeat(64),
        },
      }),
    });
    const result = await appendRun(store, makeRun('identity-' + status));
    assert.equal(result.ok, true);
    assert.deepEqual(result.observation.identity, {
      state: status,
      artifact_profile_id: null,
      env_key: null,
      dossier_revision_id: null,
      artifact_sha256: null,
      reason,
    });
    store.close();
  }

  const unbound = createLongitudinalStore({ file: tempFile(), processId: 1803, isProcessAlive: () => true });
  const unboundResult = await appendRun(unbound, makeRun('identity-unbound'));
  assert.equal(unboundResult.observation.identity.state, 'UNBOUND');
  assert.equal(typeof unboundResult.observation.identity.reason, 'string');
  for (const key of ['artifact_profile_id', 'env_key', 'dossier_revision_id', 'artifact_sha256']) {
    assert.equal(unboundResult.observation.identity[key], null);
  }
  unbound.close();
});

test('service appends once after successful and failed mission receipts without changing evidence hashes', async () => {
  requireLongitudinal();
  const store = createLongitudinalStore({ file: tempFile(), processId: 1901, isProcessAlive: () => true });
  const receipts = [];
  const observations = [];
  const hashesAtAppend = [];
  const service = createHarnessService({
    receipts: { write: (record) => { receipts.push(record); return record; }, read: () => receipts.slice() },
    longitudinal: {
      append: async (input) => {
        observations.push(input);
        const receipt = receipts.at(-1);
        hashesAtAppend.push({ receipt: sha256Json(receipt), evidence: receipt.evidence_sha256, result: receipt.result_sha256 });
        return store.append(input);
      },
    },
  });
  const input = {
    objective: 'observe the registry',
    acceptance_criteria: ['one registry observation exists'],
    model: { id: 'requested-local', tier: 'local', execution: 'local', role: 'instrument' },
    tier: 'local',
    execution: 'local',
  };
  const success = await service.runMission(input);
  assert.equal(success.ok, true, JSON.stringify(success.error));
  assert.equal(success.longitudinal.ok, true);
  assert.equal(success.longitudinal.duplicate, false);
  assert.equal(success.honesty.longitudinal.ok, true);
  assert.equal(success.longitudinal.observation.outcome.class, 'COMPLETE');
  assert.equal(success.longitudinal.observation.run_evidence_sha256, sha256Json(success.run));

  const failedService = createHarnessService({
    receipts: { write: (record) => { receipts.push(record); return record; }, read: () => receipts.slice() },
    longitudinal: service.longitudinal,
    invoke: async () => ({ ok: false, error: 'BINDING_FAILED' }),
  });
  const failed = await failedService.runMission({ ...input, plan: [{ tool: 'mission_manifest', args: {} }] });
  assert.equal(failed.ok, false);
  assert.equal(failed.mission.state, 'FAILED');
  assert.equal(failed.longitudinal.ok, true);
  assert.equal(failed.longitudinal.observation.outcome.class, 'FAILED');

  const refused = await service.runMission({
    ...input,
    provider: {
      id: 'REFUSING_PROVIDER',
      model_result: 'NOT_A_MODEL_RESULT',
      real_model: false,
      refusal: { error: 'PROVIDER_REFUSED' },
      next: async () => ({ done: true, text: null }),
    },
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'PROVIDER_REFUSED');
  assert.equal(refused.longitudinal.ok, true);
  assert.equal(refused.longitudinal.observation.outcome.class, 'REFUSED');
  assert.equal(observations.length, 3, 'every produced run, including a refusal, is observed exactly once');
  assert.deepEqual(store.verify(), { ok: true, count: 3 });

  const missionReceipts = receipts.filter((record) => record.kind === 'mission');
  assert.equal(missionReceipts.length, 3);
  for (let index = 0; index < missionReceipts.length; index += 1) {
    const receipt = missionReceipts[index];
    assert.equal(sha256Json(receipt), hashesAtAppend[index].receipt, 'the observer must not mutate the mission receipt');
    assert.equal(receipt.evidence_sha256, hashesAtAppend[index].evidence);
    assert.equal(receipt.result_sha256, hashesAtAppend[index].result);
    assert.equal(receipt.evidence_sha256, sha256Json(receipt.evidence));
  }

  await service.runMission({});
  assert.equal(observations.length, 3, 'an early validation refusal has no run and must not be observed');
  store.close();
});

test('observer append failure is explicit in result and honesty and never rewrites mission state', async () => {
  const receipts = [];
  const service = createHarnessService({
    receipts: { write: (record) => { receipts.push(record); return record; }, read: () => receipts.slice() },
    longitudinal: { append: async () => ({ ok: false, error: 'LONGITUDINAL_DISK_FULL' }) },
  });
  const result = await service.runMission({
    objective: 'complete despite telemetry failure',
    acceptance_criteria: ['mission state remains honest'],
    model: { id: 'requested-local', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
  });
  assert.equal(result.ok, true);
  assert.equal(result.mission.state, 'COMPLETE');
  assert.deepEqual(result.longitudinal, { ok: false, error: 'LONGITUDINAL_DISK_FULL' });
  assert.deepEqual(result.honesty.longitudinal, { ok: false, error: 'LONGITUDINAL_DISK_FULL' });
  const receipt = receipts.find((record) => record.kind === 'mission');
  assert.equal(receipt.status, 'COMPLETE');
  assert.equal(receipt.evidence_sha256, sha256Json(result.run));
});

test('unbound service return shape is unchanged, including its honesty block', async () => {
  const service = createHarnessService();
  const result = await service.runMission({
    objective: 'retain the old shape',
    acceptance_criteria: ['no observer key exists'],
    model: { id: 'requested-local', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
  });
  assert.equal(result.ok, true);
  assert.equal(Object.hasOwn(result, 'longitudinal'), false);
  assert.equal(Object.hasOwn(result.honesty, 'longitudinal'), false);
  assert.deepEqual(Object.keys(result).sort(), ['error', 'honesty', 'mission', 'ok', 'receipts', 'run'].sort());
});

test('local and cloud production bind the shared path and honest identities without executing a model', async () => {
  requireLongitudinal();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-longitudinal-routes-'));
  const home = path.join(dir, 'home');
  const expected = path.join(home, 'state', 'longitudinal', 'observations.jsonl');
  const script = `
    import assert from 'node:assert/strict';
    import path from 'node:path';
    import { pathToFileURL } from 'node:url';
    const root = process.cwd();
    const local = await import(pathToFileURL(path.join(root, 'src/harness/local-routes.mjs')).href);
    const cloud = await import(pathToFileURL(path.join(root, 'src/cloud/routes.mjs')).href);
    const expected = path.join(process.env.CIPHER_HOME, 'state', 'longitudinal', 'observations.jsonl');
    assert.equal(local.localService.longitudinal.file, expected);
    assert.equal(cloud.cloudService.longitudinal.file, expected);
    assert.equal(local.localService.longitudinal.file, cloud.cloudService.longitudinal.file);
    local.localRouteInternals.dossierConfig = () => ({ binary: 'fixture-substrate', store: 'fixture-store' });
    local.localRouteInternals.readDossier = async (input) => {
      assert.deepEqual(input, { binary: 'fixture-substrate', store: 'fixture-store' });
      return { status: 'MEASURED', reason: null, revision: {
        artifact_profile_id: 'local-artifact', env_key: 'local-env',
        dossier_revision_id: 'local-revision', artifact_sha256: 'c'.repeat(64),
      } };
    };
    let sequence = 0;
    const run = () => ({
      run_id: 'binding-' + (++sequence), mission_id: 'binding-mission-' + sequence,
      model_id: 'local-model', requested_model_id: 'local-model', provider: 'FIXTURE',
      execution: 'local', model_result: 'NOT_A_MODEL_RESULT', code_sha256: 'd'.repeat(64),
      calls: [], summary: { calls: 0, ok: 0, failed: 0 }, ok: true,
    });
    const mission = { state: 'COMPLETE', error: null };
    const measured = await local.localService.longitudinal.append({ run: run(), mission, model: 'local-model', requestedModel: 'local-model', provider: 'FIXTURE' });
    assert.equal(measured.ok, true, JSON.stringify(measured));
    assert.deepEqual(measured.observation.identity, {
      state: 'MEASURED', artifact_profile_id: 'local-artifact', env_key: 'local-env',
      dossier_revision_id: 'local-revision', artifact_sha256: 'c'.repeat(64), reason: null,
    });
    local.localRouteInternals.readDossier = async () => ({ status: 'REFUSED', reason: 'DOSSIER_REFUSED', revision: null });
    const refused = await local.localService.longitudinal.append({ run: run(), mission, model: 'local-model', requestedModel: 'local-model', provider: 'FIXTURE' });
    assert.equal(refused.observation.identity.state, 'REFUSED');
    assert.equal(refused.observation.identity.artifact_profile_id, null);
    local.localRouteInternals.readDossier = async () => ({ status: 'NOT_MEASURED', reason: 'NO_ACCEPTED_REVISION', revision: null });
    const unmeasured = await local.localService.longitudinal.append({ run: run(), mission, model: 'local-model', requestedModel: 'local-model', provider: 'FIXTURE' });
    assert.equal(unmeasured.observation.identity.state, 'NOT_MEASURED');
    const hosted = await cloud.cloudService.longitudinal.append({ run: { ...run(), execution: 'remote' }, mission, model: 'hosted-model', requestedModel: 'hosted-model', provider: 'CLOUD' });
    assert.equal(hosted.ok, true, JSON.stringify(hosted));
    assert.deepEqual(hosted.observation.identity, {
      state: 'CLOUD_IDENTITY_UNBOUND', artifact_profile_id: null, env_key: null,
      dossier_revision_id: null, artifact_sha256: null, reason: 'CLOUD_IDENTITY_UNBOUND',
    });
    assert.deepEqual(local.localService.longitudinal.verify(), { ok: true, count: 4 });
    local.localService.longitudinal.close();
    cloud.cloudService.longitudinal.close();
    console.log(JSON.stringify({ file: expected, count: 4 }));
  `;
  const { stdout } = await execFileP(process.execPath, ['--input-type=module', '--eval', script], {
    cwd: path.resolve('.'),
    env: {
      ...process.env,
      CIPHER_HOME: home,
      CIPHER_LOCAL_RECEIPTS: path.join(dir, 'local-receipts.jsonl'),
      CIPHER_CLOUD_RECEIPTS: path.join(dir, 'cloud-receipts.jsonl'),
      CIPHER_DOSSIER_BIN: '',
      CIPHER_DOSSIER_STORE: '',
    },
    windowsHide: true,
    timeout: 20000,
  });
  assert.deepEqual(JSON.parse(stdout.trim()), { file: expected, count: 4 });
});
