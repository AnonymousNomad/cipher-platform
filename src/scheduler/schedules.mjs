// H5 — SCHEDULED TASKS (cron-style): the SCHEDULED slot.
//
// A schedule is a saved prompt the harness runs on its own clock: every N
// minutes, in PLAN mode by default (read-only) so an unattended run cannot
// change the machine; a build-mode schedule still goes through the same
// authority gate. Every run leaves a receipt on the task; the store is one
// JSON file in the Cipher home.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CIPHER_HOME } from '../config.mjs';

export const SCHEDULE_SCHEMA = 'cipher-schedules/1';
export const MIN_EVERY_MINUTES = 1;
export const MAX_EVERY_MINUTES = 525600;
export const RECEIPT_LIMIT = 10;
const MAX_PROMPT_CHARS = 4000;
const MAX_TITLE_CHARS = 120;
const MODES = new Set(['plan', 'build']);

export function schedulesPath(home = CIPHER_HOME) { return path.join(home, 'state', 'schedules.json'); }
function iso(value) { const d = value instanceof Date ? value : new Date(value); return Number.isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString(); }
function emptyStore() { return { schema: SCHEDULE_SCHEMA, tasks: [] }; }

export function readSchedules(home = CIPHER_HOME) {
  try {
    const raw = JSON.parse(fs.readFileSync(schedulesPath(home), 'utf8'));
    if (raw && raw.schema === SCHEDULE_SCHEMA && Array.isArray(raw.tasks)) return raw;
  } catch { /* absent or unreadable: an empty store, never a crash */ }
  return emptyStore();
}
function writeSchedules(store, home = CIPHER_HOME) {
  const file = schedulesPath(home);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
export function listSchedules({ home = CIPHER_HOME } = {}) {
  return { ok: true, schema: SCHEDULE_SCHEMA, tasks: readSchedules(home).tasks };
}
export function createSchedule({ title = '', prompt = '', every_minutes = null, mode = 'plan' } = {}, { now = new Date(), home = CIPHER_HOME } = {}) {
  const text = String(prompt === null || prompt === undefined ? '' : prompt).trim();
  if (!text) return { ok: false, error: 'SCHEDULE_PROMPT_REQUIRED' };
  if (text.length > MAX_PROMPT_CHARS) return { ok: false, error: 'SCHEDULE_PROMPT_TOO_LONG', max: MAX_PROMPT_CHARS };
  const every = Number(every_minutes);
  if (!Number.isSafeInteger(every) || every < MIN_EVERY_MINUTES || every > MAX_EVERY_MINUTES) {
    return { ok: false, error: 'SCHEDULE_EVERY_INVALID', min: MIN_EVERY_MINUTES, max: MAX_EVERY_MINUTES };
  }
  const chosenMode = MODES.has(String(mode)) ? String(mode) : 'plan';
  const label = (String(title === null || title === undefined ? '' : title).trim() || text.replace(/\s+/g, ' ').slice(0, 60)).slice(0, MAX_TITLE_CHARS);
  const at = iso(now);
  const store = readSchedules(home);
  const task = {
    id: 'sch_' + crypto.randomBytes(5).toString('hex'),
    title: label,
    prompt: text,
    every_minutes: every,
    mode: chosenMode,
    enabled: true,
    created_at: at,
    last_run_at: null,
    last_status: null,
    last_detail: null,
    next_run_at: new Date(Date.parse(at) + every * 60000).toISOString(),
    runs: [],
  };
  store.tasks.push(task);
  writeSchedules(store, home);
  return { ok: true, task };
}
export function setScheduleEnabled(id, enabled, { now = new Date(), home = CIPHER_HOME } = {}) {
  const store = readSchedules(home);
  const task = store.tasks.find((t) => t.id === id);
  if (!task) return { ok: false, error: 'SCHEDULE_NOT_FOUND' };
  task.enabled = enabled === true;
  task.next_run_at = task.enabled ? new Date(Date.parse(iso(now)) + task.every_minutes * 60000).toISOString() : null;
  writeSchedules(store, home);
  return { ok: true, task };
}
export function deleteSchedule(id, { home = CIPHER_HOME } = {}) {
  const store = readSchedules(home);
  const at = store.tasks.findIndex((t) => t.id === id);
  if (at < 0) return { ok: false, error: 'SCHEDULE_NOT_FOUND' };
  const removed = store.tasks.splice(at, 1)[0];
  writeSchedules(store, home);
  return { ok: true, deleted: removed.id, title: removed.title };
}
export function scheduleDue(task, nowMs) {
  if (!task || task.enabled !== true) return false;
  const next = Date.parse(task.next_run_at || '');
  return Number.isFinite(next) && next <= nowMs;
}
async function runOne(store, task, { execute, now, home }) {
  const startedMs = Date.now();
  let ok = false;
  let state = null;
  let detail = null;
  let summary = '';
  try {
    const answer = await execute({ prompt: task.prompt, mode: task.mode, task: { id: task.id, title: task.title } });
    const failure = answer && (answer.failure || (answer.data && answer.data.failure));
    ok = !failure;
    state = answer && answer.state ? String(answer.state) : null;
    detail = failure ? String(failure.kind || 'FAILED') : state;
    summary = String((answer && answer.reply) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  } catch (error) {
    ok = false;
    detail = 'RUN_ERROR';
    summary = String(error && error.message ? error.message : error).slice(0, 200);
  }
  const at = iso(now);
  const receipt = { at, ms: Math.max(0, Date.now() - startedMs), ok, state, failure: ok ? null : detail, summary };
  task.last_run_at = at;
  task.last_status = ok ? 'OK' : 'FAILED';
  task.last_detail = detail;
  task.next_run_at = task.enabled === true ? new Date(Date.parse(at) + task.every_minutes * 60000).toISOString() : null;
  task.runs = [receipt, ...(Array.isArray(task.runs) ? task.runs : [])].slice(0, RECEIPT_LIMIT);
  writeSchedules(store, home);
  return receipt;
}
export async function runDueSchedules({ now = new Date(), execute = null, home = CIPHER_HOME } = {}) {
  if (typeof execute !== 'function') return { ok: false, error: 'SCHEDULE_EXECUTOR_REQUIRED', ran: 0, receipts: [] };
  const store = readSchedules(home);
  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const receipts = [];
  for (const task of store.tasks) {
    if (!scheduleDue(task, nowMs)) continue;
    const receipt = await runOne(store, task, { execute, now, home });
    receipts.push({ id: task.id, title: task.title, ...receipt });
  }
  return { ok: true, ran: receipts.length, receipts, tasks: store.tasks };
}
export async function runScheduleNow(id, { execute = null, now = new Date(), home = CIPHER_HOME } = {}) {
  if (typeof execute !== 'function') return { ok: false, error: 'SCHEDULE_EXECUTOR_REQUIRED' };
  const store = readSchedules(home);
  const task = store.tasks.find((t) => t.id === id);
  if (!task) return { ok: false, error: 'SCHEDULE_NOT_FOUND' };
  const receipt = await runOne(store, task, { execute, now, home });
  return { ok: true, task, receipt };
}
let timer = null;
let firstTimer = null;
let tickRunning = false;
let lastTickAt = null;
let intervalMs = null;
export function startScheduler({ execute = null, interval = 30000, firstDelayMs = 4000 } = {}) {
  if (typeof execute !== 'function') return { started: false, reason: 'SCHEDULE_EXECUTOR_REQUIRED' };
  if (timer) return { started: true, already: true, intervalMs };
  intervalMs = interval;
  const tick = async () => {
    if (tickRunning) return;
    tickRunning = true;
    try { await runDueSchedules({ execute }); } catch { /* a tick never crashes the daemon */ }
    finally { tickRunning = false; lastTickAt = new Date().toISOString(); }
  };
  timer = setInterval(tick, interval);
  if (timer && typeof timer.unref === 'function') timer.unref();
  firstTimer = setTimeout(tick, Math.max(0, Number(firstDelayMs) || 0));
  if (firstTimer && typeof firstTimer.unref === 'function') firstTimer.unref();
  return { started: true, intervalMs };
}
export function stopScheduler() {
  if (timer) clearInterval(timer);
  if (firstTimer) clearTimeout(firstTimer);
  timer = null; firstTimer = null; tickRunning = false;
}
export function schedulerState() {
  return { started: Boolean(timer), interval_ms: intervalMs, last_tick_at: lastTickAt };
}
