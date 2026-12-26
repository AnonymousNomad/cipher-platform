// H5 SCHEDULED TASKS — the SCHEDULED slot. The store, due detection, receipts,
// failure write-back, pause/resume/delete, the slots page helpers, the settled
// nav (no SLOTS top tab) and the operator-gated HTTP routes.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const routeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-schedules-route-'));
process.env.CIPHER_HOME = routeHome;
process.env.CIPHER_MISSION_ROOT = path.join(routeHome, 'missions');
process.env.COVERT_PORT = '1';
fs.mkdirSync(process.env.CIPHER_MISSION_ROOT, { recursive: true });

const schedules = await import('../src/scheduler/schedules.mjs');
const slots = await import('../src/ui/desktop/slots.js');
const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs?schedules-route-test');

const access = new HttpAccess();
const server = createServer({ access, port: 0, scheduler: false });

function tempHome() { return fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-schedules-home-')); }

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(routeHome, { recursive: true, force: true });
});

test('createSchedule validates prompt and cadence; title falls back to the prompt', () => {
  const home = tempHome();
  try {
    const now = new Date('2026-12-25T10:00:00.000Z');
    for (const bad of [
      { prompt: '' },
      { prompt: '   ' },
      { prompt: 'x'.repeat(4001) },
      { prompt: 'ok', every_minutes: 0 },
      { prompt: 'ok', every_minutes: -5 },
      { prompt: 'ok', every_minutes: 525601 },
      { prompt: 'ok', every_minutes: 1.5 },
      { prompt: 'ok', every_minutes: 'soon' },
    ]) {
      const r = schedules.createSchedule(bad, { now, home });
      assert.equal(r.ok, false, JSON.stringify(bad).slice(0, 60));
    }
    assert.equal(schedules.createSchedule({ prompt: '' }, { home }).error, 'SCHEDULE_PROMPT_REQUIRED');
    assert.equal(schedules.createSchedule({ prompt: 'x'.repeat(4001), every_minutes: 5 }, { home }).error, 'SCHEDULE_PROMPT_TOO_LONG');
    assert.equal(schedules.createSchedule({ prompt: 'ok', every_minutes: 0 }, { home }).error, 'SCHEDULE_EVERY_INVALID');

    const created = schedules.createSchedule({ prompt: '  Summarise   the   projects  ', every_minutes: 60 }, { now, home });
    assert.equal(created.ok, true);
    const t = created.task;
    assert.match(t.id, /^sch_[a-f0-9]{10}$/);
    assert.equal(t.title, 'Summarise the projects');
    assert.equal(t.prompt, 'Summarise   the   projects');
    assert.equal(t.mode, 'plan', 'plan is the safe default');
    assert.equal(t.enabled, true);
    assert.equal(t.next_run_at, '2026-12-25T11:00:00.000Z');
    assert.deepEqual(t.runs, []);

    const named = schedules.createSchedule({ title: 'Daily digest', prompt: 'do it', every_minutes: 1440, mode: 'build' }, { now, home });
    assert.equal(named.task.title, 'Daily digest');
    assert.equal(named.task.mode, 'build');
    const badMode = schedules.createSchedule({ prompt: 'x', every_minutes: 1, mode: 'root' }, { now, home });
    assert.equal(badMode.task.mode, 'plan', 'unknown mode falls back to read-only plan');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('store round-trips through the JSON file and a corrupt store is an empty list, never a crash', () => {
  const home = tempHome();
  try {
    schedules.createSchedule({ prompt: 'one', every_minutes: 15 }, { home });
    const list = schedules.listSchedules({ home });
    assert.equal(list.ok, true);
    assert.equal(list.schema, 'cipher-schedules/1');
    assert.equal(list.tasks.length, 1);
    const file = schedules.schedulesPath(home);
    assert.equal(path.basename(file), 'schedules.json');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).schema, 'cipher-schedules/1');
    fs.writeFileSync(file, '{ not json', 'utf8');
    assert.deepEqual(schedules.listSchedules({ home }).tasks, []);
    fs.writeFileSync(file, JSON.stringify({ schema: 'other/9', tasks: [{ id: 'x' }] }), 'utf8');
    assert.deepEqual(schedules.listSchedules({ home }).tasks, []);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('scheduleDue is true only for an enabled task whose next_run_at has passed', () => {
  const now = new Date('2026-12-25T10:00:00.000Z');
  const due = { enabled: true, next_run_at: '2026-12-25T09:59:00.000Z' };
  assert.equal(schedules.scheduleDue(due, now.getTime()), true);
  assert.equal(schedules.scheduleDue({ ...due, enabled: false }, now.getTime()), false);
  assert.equal(schedules.scheduleDue({ ...due, next_run_at: '2026-12-25T10:01:00.000Z' }, now.getTime()), false);
  assert.equal(schedules.scheduleDue({ ...due, next_run_at: null }, now.getTime()), false);
  assert.equal(schedules.scheduleDue(null, now.getTime()), false);
});

test('runDueSchedules runs only due tasks, records a receipt and advances next_run_at', async () => {
  const home = tempHome();
  try {
    const t0 = new Date('2026-12-25T10:00:00.000Z');
    const a = schedules.createSchedule({ title: 'due one', prompt: 'alpha', every_minutes: 30 }, { now: t0, home }).task;
    const b = schedules.createSchedule({ title: 'later', prompt: 'beta', every_minutes: 60 }, { now: t0, home }).task;
    const calls = [];
    const execute = async (job) => { calls.push(job); return { state: 'answered', reply: ' all good  here ' }; };
    const t1 = new Date('2026-12-25T10:31:00.000Z');
    const r = await schedules.runDueSchedules({ now: t1, execute, home });
    assert.equal(r.ok, true);
    assert.equal(r.ran, 1);
    assert.deepEqual(calls.map((c) => c.task.id), [a.id]);
    assert.equal(calls[0].mode, 'plan', 'the executor receives the task mode');
    assert.equal(r.receipts[0].ok, true);
    assert.equal(r.receipts[0].state, 'answered');
    assert.equal(r.receipts[0].summary, 'all good here');
    const stored = schedules.listSchedules({ home }).tasks;
    const storedA = stored.find((t) => t.id === a.id);
    const storedB = stored.find((t) => t.id === b.id);
    assert.equal(storedA.last_status, 'OK');
    assert.equal(storedA.last_run_at, t1.toISOString());
    assert.equal(storedA.next_run_at, '2026-12-25T11:01:00.000Z');
    assert.equal(storedA.runs.length, 1);
    assert.equal(storedB.last_run_at, null, 'a task that is not due is untouched');
    const again = await schedules.runDueSchedules({ now: t1, execute, home });
    assert.equal(again.ran, 0, 'the just-run task is no longer due');
    const none = await schedules.runDueSchedules({ now: t1, home });
    assert.equal(none.ok, false);
    assert.equal(none.error, 'SCHEDULE_EXECUTOR_REQUIRED');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a failing run is recorded as FAILED with its reason, never as OK', async () => {
  const home = tempHome();
  try {
    const t0 = new Date('2026-12-25T10:00:00.000Z');
    const t = schedules.createSchedule({ prompt: 'will fail', every_minutes: 5 }, { now: t0, home }).task;
    const thrown = await schedules.runScheduleNow(t.id, { now: new Date('2026-12-25T10:06:00.000Z'), execute: async () => { throw new Error('boom'); }, home });
    assert.equal(thrown.ok, true);
    assert.equal(thrown.receipt.ok, false);
    assert.equal(thrown.receipt.failure, 'RUN_ERROR');
    assert.match(thrown.receipt.summary, /boom/);
    const returned = await schedules.runScheduleNow(t.id, {
      now: new Date('2026-12-25T10:07:00.000Z'),
      execute: async () => ({ failure: { kind: 'MODEL_UNAVAILABLE' } }),
      home,
    });
    assert.equal(returned.receipt.ok, false);
    assert.equal(returned.receipt.failure, 'MODEL_UNAVAILABLE');
    const stored = schedules.listSchedules({ home }).tasks[0];
    assert.equal(stored.last_status, 'FAILED');
    assert.equal(stored.last_detail, 'MODEL_UNAVAILABLE');
    assert.equal(stored.runs.length, 2);
    assert.equal(stored.runs[0].ok, false, 'newest receipt first');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('receipts are capped at ten and pause/resume/delete behave truthfully', async () => {
  const home = tempHome();
  try {
    const t0 = new Date('2026-12-25T10:00:00.000Z');
    const t = schedules.createSchedule({ prompt: 'cap me', every_minutes: 15 }, { now: t0, home }).task;
    for (let i = 0; i < 12; i += 1) {
      await schedules.runScheduleNow(t.id, { now: new Date(t0.getTime() + (i + 1) * 60000), execute: async () => ({ state: 'answered', reply: 'r' + i }), home });
    }
    let stored = schedules.listSchedules({ home }).tasks[0];
    assert.equal(stored.runs.length, 10);
    assert.equal(stored.runs[0].summary, 'r11');

    const paused = schedules.setScheduleEnabled(t.id, false, { now: t0, home });
    assert.equal(paused.ok, true);
    assert.equal(paused.task.enabled, false);
    assert.equal(paused.task.next_run_at, null);
    assert.equal(schedules.scheduleDue(schedules.listSchedules({ home }).tasks[0], t0.getTime() + 86400000), false, 'a paused task is never due');
    const resumed = schedules.setScheduleEnabled(t.id, true, { now: new Date('2026-12-25T12:00:00.000Z'), home });
    assert.equal(resumed.task.enabled, true);
    assert.equal(resumed.task.next_run_at, '2026-12-25T12:15:00.000Z');

    assert.equal(schedules.setScheduleEnabled('sch_missing', true, { home }).error, 'SCHEDULE_NOT_FOUND');
    assert.equal(schedules.deleteSchedule('sch_missing', { home }).error, 'SCHEDULE_NOT_FOUND');
    const del = schedules.deleteSchedule(t.id, { home });
    assert.equal(del.ok, true);
    assert.equal(del.deleted, t.id);
    assert.equal(schedules.listSchedules({ home }).tasks.length, 0);
    assert.equal((await schedules.runScheduleNow('sch_missing', { execute: async () => ({}), home })).error, 'SCHEDULE_NOT_FOUND');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('startScheduler needs an executor and state stays honest when not started', () => {
  assert.deepEqual(schedules.startScheduler({}), { started: false, reason: 'SCHEDULE_EXECUTOR_REQUIRED' });
  const state = schedules.schedulerState();
  assert.equal(state.started, false);
  assert.equal(state.last_tick_at, null);
});

test('slots helpers: cadenceText and dayText format for the page', () => {
  assert.equal(slots.cadenceText(15), '15 min');
  assert.equal(slots.cadenceText(60), '1 h');
  assert.equal(slots.cadenceText(360), '6 h');
  assert.equal(slots.cadenceText(1440), '1 d');
  assert.equal(slots.cadenceText(10080), '7 d');
  assert.equal(slots.cadenceText(0), '-');
  assert.equal(slots.cadenceText('x'), '-');
  assert.equal(slots.dayText(null), '-');
  assert.equal(slots.dayText('not a date'), '-');
  assert.equal(slots.dayText('2026-12-25T10:30:00.000Z'), '2026-12-25 10:30Z');
});

test('settled nav: the slots page adds no SLOTS top tab; SLOTS is reached from the left-rail card', () => {
  const nav = /<nav class="tabs"[^>]*>([\s\S]*?)<\/nav>/.exec(read('src/ui/desktop/slots.html'));
  assert.ok(nav, 'slots.html has the shared tabs nav');
  assert.ok(nav[1].includes('01</i>LOCAL') && nav[1].includes('02</i>CLOUD'), 'the nav keeps 01 LOCAL | 02 CLOUD');
  assert.equal((nav[1].match(/class="tab/g) || []).length, 2, 'no third top tab on the slots page');
  assert.equal(/SLOTS/i.test(nav[1]), false, 'SLOTS must not be a top nav tab');
  const index = read('src/ui/desktop/index.html');
  assert.match(index, /id="slot-scheduled"[^>]*href="\/desktop\/slots\.html"/, 'the left-rail card links to the slots page');
  assert.equal(/slots\.html" aria-current="page"/.test(index), false, 'index page does not mark slots as a top tab');
  assert.ok(read('src/ui/desktop/slots.html').includes('href="/desktop/index.html"'), 'slots page has a way back to the app');
});

let base = null;
let operator = null;

test.before(async () => {
  base = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
  operator = access.issueOperatorSession();
});

function operatorHeaders(extra = {}) {
  return {
    cookie: operator.cookie.split(';')[0],
    'x-cipher-csrf': operator.csrf,
    'content-type': 'application/json',
    origin: base,
    ...extra,
  };
}

test('schedules routes: anonymous and guest are refused; operator can list and create', async () => {
  const anonGet = await fetch(base + '/api/schedules', { headers: { origin: base } });
  assert.equal(anonGet.status, 401);
  const anonPost = await fetch(base + '/api/schedules', { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: '{}' });
  assert.equal(anonPost.status, 401);
  const guest = access.issueGuestSession('schedules-guest');
  const guestGet = await fetch(base + '/api/schedules', { headers: { origin: base, cookie: guest.cookie.split(';')[0] } });
  assert.equal(guestGet.status, 403);

  const noCsrf = await fetch(base + '/api/schedules', { method: 'POST', headers: operatorHeaders({ 'x-cipher-csrf': '' }), body: JSON.stringify({ prompt: 'x', every_minutes: 15 }) });
  assert.equal(noCsrf.status, 403);

  const listed = await fetch(base + '/api/schedules', { headers: operatorHeaders() });
  assert.equal(listed.status, 200);
  const body = await listed.json();
  assert.equal(body.ok, true);
  assert.equal(body.schema, 'cipher-schedules/1');
  assert.ok(Array.isArray(body.tasks));
  assert.equal(body.runner.started, false, 'the route test server runs without the clock');

  const refused = await fetch(base + '/api/schedules', { method: 'POST', headers: operatorHeaders(), body: JSON.stringify({ prompt: 'bad every', every_minutes: 0 }) });
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'SCHEDULE_EVERY_INVALID');

  const created = await fetch(base + '/api/schedules', { method: 'POST', headers: operatorHeaders(), body: JSON.stringify({ title: 'route task', prompt: 'check the projects', every_minutes: 60, mode: 'plan' }) });
  assert.equal(created.status, 200);
  const made = await created.json();
  assert.equal(made.ok, true);
  assert.equal(made.task.title, 'route task');
  assert.equal(made.task.every_minutes, 60);
  const id = made.task.id;

  const afterList = await (await fetch(base + '/api/schedules', { headers: operatorHeaders() })).json();
  assert.ok(afterList.tasks.some((t) => t.id === id), 'the created schedule is persisted');

  const pause = await fetch(base + '/api/schedules/' + id + '/pause', { method: 'POST', headers: operatorHeaders(), body: '{}' });
  assert.equal(pause.status, 200);
  assert.equal((await pause.json()).task.enabled, false);
  const resume = await fetch(base + '/api/schedules/' + id + '/resume', { method: 'POST', headers: operatorHeaders(), body: '{}' });
  assert.equal(resume.status, 200);
  assert.equal((await resume.json()).task.enabled, true);

  const unknownRun = await fetch(base + '/api/schedules/sch_missing/run', { method: 'POST', headers: operatorHeaders(), body: '{}' });
  assert.equal(unknownRun.status, 404);
  assert.equal((await unknownRun.json()).error, 'SCHEDULE_NOT_FOUND');

  const del = await fetch(base + '/api/schedules/' + id + '/delete', { method: 'POST', headers: operatorHeaders(), body: '{}' });
  assert.equal(del.status, 200);
  assert.equal((await del.json()).deleted, id);
  const gone = await (await fetch(base + '/api/schedules', { headers: operatorHeaders() })).json();
  assert.equal(gone.tasks.some((t) => t.id === id), false);
});
