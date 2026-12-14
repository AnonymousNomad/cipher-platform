// A NAMED SEAT MUST REACH THE MODEL THROUGH THE BROKER - and a seat run must be
// stoppable, inspectable and honestly attributed.
//
// Hermetic: no network, no engine, no production home. CIPHER_HOME is a temp
// directory set before the product modules are imported, and the model call is
// an injected `runHelper`, so nothing here can reach 8741, 8788 or a weight.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-seat-broker-'));
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = path.join(HOME, 'missions');

const broker = await import('../src/delegation/broker.mjs?seat-broker-test');
const { projectDelegationRuntimeOwner, readDelegationSnapshot } = await import('../src/continuity/delegation-snapshot.mjs');

after(() => {
  try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* scratch only */ }
});

const NOW = Date.parse('2026-12-04T12:00:00.000Z');
const SEAT_TASK_ID = 'child-cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const seatOutcome = (text = 'SEAT_ANSWER') => ({
  ok: true,
  text,
  attribution: {
    author: 'cipher-local-reviewer',
    resident_role: 'parent_verifier',
    shared_model: false,
    independent_model: true,
    seat: 'distill-cpu',
    seat_label: 'CPU sidecar',
    registry_id: 'lfm3-omni-2b',
    model_file: 'LFM3-Omni-2B-Q4_K_M.gguf',
  },
  engine: { build_id: 'seat-test-build', model_label: 'seat-test-model', seat: 'distill-cpu' },
  timings: { total_ms: 3 },
  tool_calls: [],
});

const residentOutcome = (text = 'RESIDENT_ANSWER') => ({
  ok: true,
  text,
  attribution: { author: 'cipher-local-reviewer', resident_role: 'parent_verifier', shared_model: true, independent_model: false },
  engine: { build_id: 'resident-test-build', model_label: 'resident-test-model' },
  timings: { total_ms: 2 },
  tool_calls: [],
});

const baseRequest = (extra = {}) => ({
  role: 'cipher-local-reviewer',
  objective: 'Review the supplied evidence for risks.',
  context: 'evidence: the fixture changed input validation.',
  acceptance_criteria: ['Cite only supplied evidence.'],
  ...extra,
});

const settle = (id) => broker.wait(id, { timeoutMs: 5000, pollMs: 10 });

async function until(predicate, what) {
  for (let i = 0; i < 300; i += 1) {
    const value = await predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('timed out waiting for ' + what);
}

test('a named seat reaches the model call, and the record says a separate model answered', async () => {
  let received = null;
  const created = await broker.createLocalHelper(baseRequest({ seat: 'distill-cpu' }), {
    runHelper: async (task) => { received = task; return seatOutcome(); },
  });
  assert.equal(created.ok, true, created.error || '');
  assert.equal(created.task.seat, 'distill-cpu');
  assert.equal(created.task.job, null);

  const done = await settle(created.task.id);
  assert.equal(done.status, 'COMPLETE');
  assert.equal(done.dispatch_status, 'LOCAL_ADVISORY_RESULT_RECEIVED');
  assert.equal(received.seat, 'distill-cpu', 'the seat named at creation is the seat handed to the model');
  assert.equal(received.job, null);
  assert.equal(done.history.some((entry) => entry.event === 'LOCAL_CONTEXT_STARTED' && entry.detail?.seat === 'distill-cpu'), true);
  assert.equal(done.verification.attribution.independent_model, true);
  assert.match(done.verification.note, /INDEPENDENT-MODEL/);

  // THE RECORD MUST NOT CONTRADICT ITSELF. The verification block says a
  // separate model answered; the task's own attribution must say the same.
  assert.equal(done.attribution.independent_model, true, 'the task record must not claim the resident answered');
  assert.equal(done.attribution.shared_model, false);
  assert.equal(done.attribution.seat, 'distill-cpu');

  const view = broker.localHelperTaskView(done);
  assert.equal(view.seat, 'distill-cpu');
  assert.equal(view.job, null);
});

test('a seat may only be named on a local helper, and seat and job must be text', async () => {
  const runHelper = async () => { throw new Error('NO MODEL CALL MAY HAPPEN'); };
  const external = await broker.create({
    specialist: 'cipher-cloud-fixture',
    objective: 'Do the thing.',
    acceptance_criteria: ['It is done.'],
    seat: 'distill-cpu',
  }, { runHelper });
  assert.deepEqual(external, { ok: false, error: 'SEAT_REQUIRES_LOCAL_HELPER' });

  const externalJob = await broker.create({
    specialist: 'cipher-cloud-fixture',
    objective: 'Do the thing.',
    acceptance_criteria: ['It is done.'],
    job: 'code',
  }, { runHelper });
  assert.deepEqual(externalJob, { ok: false, error: 'SEAT_REQUIRES_LOCAL_HELPER' });

  const badSeat = await broker.createLocalHelper(baseRequest({ seat: 8793 }), { runHelper });
  assert.deepEqual(badSeat, { ok: false, error: 'LOCAL_HELPER_SEAT_MUST_BE_TEXT' });

  const badJob = await broker.createLocalHelper(baseRequest({ job: { id: 'code' } }), { runHelper });
  assert.deepEqual(badJob, { ok: false, error: 'LOCAL_HELPER_JOB_MUST_BE_TEXT' });
});

test('a named job reaches the model call and the record names the job', async () => {
  let received = null;
  const created = await broker.createLocalHelper(baseRequest({ job: 'sidecar' }), {
    runHelper: async (task) => { received = task; return seatOutcome('JOB_ANSWER'); },
  });
  assert.equal(created.ok, true, created.error || '');
  assert.equal(created.task.job, 'sidecar');
  assert.equal(created.task.seat, null);

  const done = await settle(created.task.id);
  assert.equal(done.status, 'COMPLETE');
  assert.equal(received.job, 'sidecar');
  assert.equal(done.history.some((entry) => entry.event === 'LOCAL_CONTEXT_STARTED' && entry.detail?.job === 'sidecar'), true);

  const view = broker.localHelperTaskView(done);
  assert.equal(view.job, 'sidecar');
  assert.equal(view.seat, null);
});

test('with no seat named the resident path and its attribution are unchanged', async () => {
  let received = null;
  const created = await broker.createLocalHelper(baseRequest(), {
    runHelper: async (task) => { received = task; return residentOutcome(); },
  });
  assert.equal(created.ok, true, created.error || '');

  const done = await settle(created.task.id);
  assert.equal(done.status, 'COMPLETE');
  assert.equal(received.seat, null);
  assert.equal(received.job, null);
  assert.equal(done.attribution.shared_model, true);
  assert.equal(done.attribution.independent_model, false);
  assert.equal(Object.hasOwn(done.attribution, 'seat'), false, 'no seat is claimed when none was named');
  assert.match(done.verification.note, /same-model/);
  assert.equal(done.history.some((entry) => entry.event === 'LOCAL_CONTEXT_STARTED' && entry.detail?.seat === null && entry.detail?.job === null), true);
});

test('cancelling a running seat turn stops the inference, not just the record', async () => {
  let seenSignal = null;
  let release = () => {};
  const inFlight = new Promise((resolve) => { release = resolve; });
  const created = await broker.createLocalHelper(baseRequest({ seat: 'distill-cpu' }), {
    runHelper: async (_task, { signal }) => {
      seenSignal = signal;
      await inFlight;
      return { ok: false, error: 'CANCELLED' };
    },
  });
  assert.equal(created.ok, true, created.error || '');
  await until(() => seenSignal !== null, 'the seat turn to start');

  const running = await broker.status(created.task.id);
  assert.equal(running.status, 'RUNNING');
  assert.equal(running.runtime.kind, 'local-seat');
  assert.equal(running.runtime.model_policy, 'NAMED_LOCAL_SEAT');
  assert.equal(seenSignal.aborted, false, 'the turn is in flight');

  const cancelled = await broker.cancel(created.task.id, 'operator_cancelled');
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.task.status, 'CANCELLED');
  assert.equal(seenSignal.aborted, true, 'A CANCELLED SEAT TURN MUST STOP GENERATING');

  release();
  await until(async () => (await broker.status(created.task.id)).runtime?.active !== true, 'the run to release its slot');
  const final = await settle(created.task.id);
  assert.equal(final.status, 'CANCELLED', 'a cancelled seat turn never reports COMPLETE');
  assert.equal(final.dispatch_status, 'LOCAL_CONTEXT_CANCELLED');
});

test('a shutdown cancel stops a running seat turn too', async () => {
  let seenSignal = null;
  let release = () => {};
  const inFlight = new Promise((resolve) => { release = resolve; });
  const created = await broker.createLocalHelper(baseRequest({ seat: 'distill-cpu' }), {
    runHelper: async (_task, { signal }) => {
      seenSignal = signal;
      await inFlight;
      return { ok: false, error: 'CANCELLED' };
    },
  });
  assert.equal(created.ok, true, created.error || '');
  await until(() => seenSignal !== null, 'the seat turn to start');

  const all = await broker.cancelAll('cipher_shutdown');
  assert.equal(all.ok, true);
  assert.equal(all.cancelled, 1);
  assert.equal(seenSignal.aborted, true, 'SHUTDOWN MUST NOT LEAVE A SEAT GENERATING');

  release();
  await until(async () => (await broker.status(created.task.id)).runtime?.active !== true, 'the run to release its slot');
});

test('the continuity snapshot sees a live seat owner as a local in-process operation', () => {
  const directory = path.join(HOME, 'continuity-fixture');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, `${SEAT_TASK_ID}.json`), JSON.stringify({
    id: SEAT_TASK_ID,
    schema: 'cipher-delegation/1',
    status: 'RUNNING',
    pid: null,
    dispatch_status: 'LOCAL_SEAT_CONTEXT_RUNNING',
    specialist: { id: 'cipher-local-reviewer' },
  }), 'utf8');

  const observedAt = new Date(NOW).toISOString();
  const owner = projectDelegationRuntimeOwner(SEAT_TASK_ID, { kind: 'local-seat', controller: new AbortController() }, observedAt);
  assert.equal(owner.ownerKind, 'LOCAL_SEAT', 'a seat handle is a local in-process operation, never a child process');
  assert.equal(owner.localOperationActive, true);
  assert.equal(owner.ownerPid, null);
  assert.equal(owner.processPid, null);

  const live = readDelegationSnapshot({ directory, runtimeOwners: { [SEAT_TASK_ID]: owner }, now: NOW });
  assert.equal(live.tasks[0].continuity.classification, 'ACTIVE', 'a running seat turn is a live owner');
  assert.equal(live.tasks[0].continuity.reasonCodes.includes('CURRENT_TASK_BOUND_LOCAL_SEAT_HANDLE_MATCHED'), true);

  const aborted = new AbortController();
  aborted.abort();
  const dead = projectDelegationRuntimeOwner(SEAT_TASK_ID, { kind: 'local-seat', controller: aborted }, observedAt);
  assert.equal(dead.localOperationActive, false);
  const deadSnapshot = readDelegationSnapshot({ directory, runtimeOwners: { [SEAT_TASK_ID]: dead }, now: NOW });
  assert.equal(deadSnapshot.tasks[0].continuity.classification, 'UNKNOWN', 'an aborted seat handle still fails closed');
  assert.equal(deadSnapshot.tasks[0].continuity.reasonCodes.includes('LIVE_LOCAL_SEAT_OWNER_NOT_PROVEN'), true);
});
