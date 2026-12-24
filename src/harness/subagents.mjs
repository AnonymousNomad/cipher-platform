// SUBAGENTS AND BACKGROUND AGENTS (R1).
//
// WHY THIS EXISTS
// ===============
// A long task must not block the operator's conversation: the model (or the
// operator) spawns a bounded child task, keeps working, and collects the result
// later. Each child is a DURABLE RECORD - id, role, objective, acceptance
// criteria, scope, status, output, error, receipt - written to disk atomically
// so a daemon restart never invents a result and never loses a queued task.
//
// THE THREE ROLES. explore and verifier are read-only (class-0 capabilities
// only). worker may use read and class-1 action capabilities; a class-2
// capability is never offered to a subagent. The tool set is derived from the
// capability class, so a role cannot widen by being described differently.
//
// THE RUNNER IS A SEAM. The product wires the resident turn behind it with the
// role's tools and its own empty context; the tests substitute a deterministic
// runner. This module never imports the engine, the network or the UI.
//
// CONCURRENCY. At most `concurrency` tasks run at once; the rest wait in FIFO
// order and start as slots free. Stop is cooperative: the runner receives an
// AbortSignal, the record is CANCELLED at once, and a late result can never
// overwrite CANCELLED.
//
// WHAT IT DOES NOT DO. No steering of a running task (send refuses BUSY), no
// cross-task messaging, no model calls here, no authority bypass: the runner
// still goes through the operator's approval ledger for anything it asks.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const SUBAGENT_SCHEMA = 'cipher-subagent-task/1';
export const SUBAGENT_EVENT_SCHEMA = 'cipher-subagent-event/1';

export const SUBAGENT_ROLE_TABLE = {
  explore: { classes: [0], note: 'read-only investigation; reports findings, changes nothing' },
  worker: { classes: [0, 1], note: 'bounded production work; class-1 actions still go through approvals' },
  verifier: { classes: [0], note: 'read-only acceptance check; returns a verdict' },
};

const TERMINAL = new Set(['COMPLETE', 'FAILED', 'CANCELLED']);

function nowIso() { return new Date().toISOString(); }
function sha256Json(value) { return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function view(task) { return JSON.parse(JSON.stringify(task)); }

/** The tool names a role may be offered, derived from capability class. */
export function roleAllowedTools(role, capabilities = []) {
  const entry = SUBAGENT_ROLE_TABLE[role];
  if (!entry) return null;
  const classes = new Set(entry.classes);
  return (Array.isArray(capabilities) ? capabilities : [])
    .filter((cap) => cap && typeof cap.name === 'string' && classes.has(cap.class))
    .map((cap) => cap.name);
}

export function createSubagentService(options = {}) {
  const dir = String(options.dir || '').trim();
  if (!dir) throw new Error('SUBAGENT_DIR_REQUIRED');
  const runner = options.runner;
  if (typeof runner !== 'function') throw new Error('SUBAGENT_RUNNER_REQUIRED');
  let concurrency = Math.max(1, Math.min(16, Number(options.concurrency) || Number(process.env.CIPHER_SUBAGENT_CONCURRENCY) || 2));
  const now = typeof options.now === 'function' ? options.now : nowIso;
  const newId = typeof options.newId === 'function' ? options.newId : () => 'sub-' + crypto.randomUUID();
  // The single resident engine refuses a concurrent turn with ENGINE_BUSY.
  // A busy outcome is requeued after a short delay, up to this many times,
  // before it is reported as FAILED; a real failure is never retried.
  const busyRetryMs = Math.max(1, Number(options.busyRetryMs) || 2000);
  const maxBusyRetries = Number.isFinite(Number(options.maxBusyRetries)) && Number(options.maxBusyRetries) >= 0 ? Number(options.maxBusyRetries) : 60;
  const retryTimers = new Set();
  const tasksDir = path.join(dir, 'tasks');
  const eventsFile = path.join(dir, 'events.jsonl');
  fs.mkdirSync(tasksDir, { recursive: true });

  const tasks = new Map(); // id -> task record (insertion order = creation order)
  const active = new Map(); // id -> { controller, done: Promise }
  const listeners = new Set();

  function taskPath(id) { return path.join(tasksDir, id + '.json'); }
  function safeId(id) { return /^sub-[A-Za-z0-9-]{1,64}$/.test(String(id || '')); }

  function writeTask(task) {
    task.updated_at = now();
    const tmp = taskPath(task.id) + '.tmp-' + process.pid + '-' + Date.now();
    fs.writeFileSync(tmp, JSON.stringify(task, null, 2), 'utf8');
    fs.renameSync(tmp, taskPath(task.id));
    return task;
  }

  function addHistory(task, event, detail = null) {
    task.history = Array.isArray(task.history) ? task.history : [];
    task.history.push({ at: now(), event, detail });
    if (task.history.length > 60) task.history = task.history.slice(-60);
  }

  function emit(type, task, extra = {}) {
    const line = { schema: SUBAGENT_EVENT_SCHEMA, type, task_id: task ? task.id : null, role: task ? task.role : null, at: now(), ...extra };
    try { fs.appendFileSync(eventsFile, JSON.stringify(line) + '\n', 'utf8'); } catch { /* the event log must never break a task */ }
    for (const fn of listeners) {
      try { fn(line); } catch { /* a listener never breaks a task */ }
    }
    return line;
  }

  // ---- recovery on creation -------------------------------------------------
  // A task recorded RUNNING in another process can never report back: its run
  // died with that process. It becomes FAILED / SUBAGENT_INTERRUPTED - an
  // honest state, never a fabricated result. QUEUED tasks stay queued for the
  // next start().
  let recovered = { interrupted: 0, queued: 0 };
  try {
    const files = fs.readdirSync(tasksDir).filter((name) => name.endsWith('.json'));
    const loaded = [];
    for (const name of files) {
      try {
        const task = JSON.parse(fs.readFileSync(path.join(tasksDir, name), 'utf8'));
        if (!task || typeof task.id !== 'string') continue;
        loaded.push(task);
      } catch { /* an unreadable file is skipped, never invented */ }
    }
    loaded.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
    for (const task of loaded) {
      tasks.set(task.id, task);
      if (task.status === 'RUNNING') {
        task.status = 'FAILED';
        task.error = 'SUBAGENT_INTERRUPTED';
        task.ended_at = now();
        addHistory(task, 'interrupted', 'the process running this task restarted');
        writeTask(task);
        emit('subagent.failed', task, { error: 'SUBAGENT_INTERRUPTED' });
        recovered.interrupted += 1;
      } else if (task.status === 'QUEUED') {
        recovered.queued += 1;
      }
    }
  } catch { recovered = { interrupted: 0, queued: 0 }; }

  function startNext() {
    while (active.size < concurrency) {
      const next = [...tasks.values()].find((task) => task.status === 'QUEUED');
      if (!next) return;
      runTask(next);
    }
  }
  let draining = false;
  function drain() {
    if (draining) return;
    draining = true;
    try { startNext(); } finally { draining = false; }
  }
  function kick() { queueMicrotask(drain); }

  function runTask(task) {
    const controller = new AbortController();
    task.attempts = (Number(task.attempts) || 0) + 1;
    const attempt = task.attempts;
    task.status = 'RUNNING';
    task.started_at = now();
    task.ended_at = null;
    task.error = null;
    task.summary = null;
    task.progress = null;
    addHistory(task, 'started', { attempt });
    writeTask(task);
    emit('subagent.started', task, { attempt });
    const snapshot = view(task);
    const ctx = {
      signal: controller.signal,
      attempt,
      onProgress: (note) => {
        if (task.status !== 'RUNNING') return;
        task.progress = String(note == null ? '' : note).slice(0, 300);
        writeTask(task);
      },
      // ACTIVITY TRAIL. The runner reports turn boundaries and tool calls, so a
      // stop can be verified: the record shows when the turn started, that no
      // tool executed after the stop, and when the abandoned turn drained.
      onEvent: (event, detail = null) => {
        task.activity = Array.isArray(task.activity) ? task.activity : [];
        task.activity.push({ at: now(), event: String(event == null ? '' : event).slice(0, 60), detail: detail == null ? null : String(detail).slice(0, 200) });
        if (task.activity.length > 60) task.activity = task.activity.slice(-60);
        writeTask(task);
      },
    };
    const done = (async () => {
      let outcome;
      try {
        const raw = await runner(snapshot, ctx);
        outcome = raw && typeof raw === 'object' ? raw : { ok: true, text: raw == null ? '' : String(raw) };
      } catch (err) {
        outcome = { ok: false, error: String(err && err.message ? err.message : err) };
      }
      active.delete(task.id);
      // A result that arrives after stop / restart is not a result of this
      // record any more: CANCELLED (or a recovered state) is never overwritten.
      if (task.status !== 'RUNNING') { drain(); return; }
      if (outcome.ok === false && (outcome.busy === true || outcome.error === 'ENGINE_BUSY')) {
        const retries = Number(task.busy_retries) || 0;
        if (retries < maxBusyRetries) {
          task.busy_retries = retries + 1;
          task.status = 'QUEUED';
          task.progress = null;
          addHistory(task, 'requeued_busy', { retry: task.busy_retries, attempt });
          writeTask(task);
          emit('subagent.queued', task, { busy_retry: task.busy_retries });
          const timer = setTimeout(() => { retryTimers.delete(timer); drain(); }, busyRetryMs);
          retryTimers.add(timer);
          return;
        }
      }
      if (outcome.ok === false) {
        task.status = 'FAILED';
        task.error = String(outcome.error || 'SUBAGENT_RUNNER_FAILED').slice(0, 500);
        task.text = outcome.text == null ? null : String(outcome.text).slice(0, 12000);
        task.ended_at = now();
        addHistory(task, 'failed', task.error);
        writeTask(task);
        emit('subagent.failed', task, { error: task.error, attempt });
      } else {
        task.status = 'COMPLETE';
        task.text = outcome.text == null ? '' : String(outcome.text).slice(0, 12000);
        task.error = null;
        task.summary = outcome.summary === undefined ? null : outcome.summary;
        task.ended_at = now();
        // THE RECEIPT HASHES WHAT ACTUALLY FINISHED, in a fixed field order.
        task.receipt = {
          id: 'subreceipt-' + crypto.randomUUID(),
          at: task.ended_at,
          sha256: sha256Json({ id: task.id, role: task.role, objective: task.objective, attempt, status: task.status, text: task.text }),
        };
        addHistory(task, 'completed', { receipt_id: task.receipt.id });
        writeTask(task);
        emit('subagent.completed', task, { receipt_id: task.receipt.id, attempt });
      }
      drain();
    })();
    active.set(task.id, { controller, done });
  }

  function status(id) {
    const task = tasks.get(String(id || ''));
    return task ? view(task) : null;
  }

  function list() {
    return [...tasks.values()].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).map(view);
  }

  function output(id) {
    const task = tasks.get(String(id || ''));
    if (!task) return null;
    return { ok: true, id: task.id, role: task.role, status: task.status, text: task.text, error: task.error, receipt: task.receipt ? { ...task.receipt } : null, summary: task.summary, attempts: task.attempts };
  }

  async function spawn(input = {}) {
    const role = input.role;
    if (!role) return { ok: false, error: 'SUBAGENT_ROLE_REQUIRED' };
    if (typeof role !== 'string' || !SUBAGENT_ROLE_TABLE[role]) return { ok: false, error: 'UNKNOWN_SUBAGENT_ROLE', detail: String(role).slice(0, 60) };
    const objective = String(input.objective || '').trim();
    if (!objective) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
    const acceptance = Array.isArray(input.acceptance_criteria)
      ? input.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean)
      : [];
    if (!acceptance.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
    const id = newId();
    if (!safeId(id)) throw new Error('SUBAGENT_ID_INVALID');
    const at = now();
    const task = {
      schema: SUBAGENT_SCHEMA,
      id,
      role,
      objective,
      acceptance_criteria: acceptance,
      scope: input.scope && typeof input.scope === 'object' ? JSON.parse(JSON.stringify(input.scope)) : null,
      project: input.project == null ? null : String(input.project),
      parent: input.parent == null ? null : input.parent,
      status: 'QUEUED',
      created_at: at,
      started_at: null,
      ended_at: null,
      updated_at: at,
      attempts: 0,
      text: null,
      error: null,
      summary: null,
      receipt: null,
      progress: null,
      messages: [],
      history: [],
      activity: [],
    };
    addHistory(task, 'spawned', { role });
    tasks.set(id, task);
    writeTask(task);
    emit('subagent.spawned', task, { attempt: 0 });
    kick();
    return { ok: true, task: view(task) };
  }

  async function stop(id) {
    const task = tasks.get(String(id || ''));
    if (!task) return { ok: false, error: 'SUBAGENT_NOT_FOUND' };
    if (TERMINAL.has(task.status)) return { ok: false, error: 'SUBAGENT_NOT_ACTIVE', status: task.status };
    const wasRunning = task.status === 'RUNNING';
    task.status = 'CANCELLED';
    task.ended_at = now();
    addHistory(task, 'cancelled', { was_running: wasRunning });
    writeTask(task);
    emit('subagent.cancelled', task, {});
    if (wasRunning) {
      const entry = active.get(task.id);
      if (entry) { try { entry.controller.abort(); } catch { /* ignore */ } }
    }
    kick();
    return { ok: true, task: view(task) };
  }

  async function send(id, input = {}) {
    const task = tasks.get(String(id || ''));
    if (!task) return { ok: false, error: 'SUBAGENT_NOT_FOUND' };
    const message = String((input && input.message) || '').trim();
    if (!message) return { ok: false, error: 'MESSAGE_REQUIRED' };
    if (!TERMINAL.has(task.status)) return { ok: false, error: 'SUBAGENT_BUSY', status: task.status };
    task.messages = Array.isArray(task.messages) ? task.messages : [];
    task.messages.push({ at: now(), message: message.slice(0, 4000) });
    task.status = 'QUEUED';
    task.error = null;
    task.receipt = null;
    task.ended_at = null;
    addHistory(task, 'sent', { messages: task.messages.length });
    writeTask(task);
    emit('subagent.queued', task, { attempt: task.attempts });
    kick();
    return { ok: true, task: view(task) };
  }

  async function wait(id, { timeoutMs = 30000, pollMs = 25 } = {}) {
    const deadline = Date.now() + Math.max(1, Number(timeoutMs) || 30000);
    const every = Math.max(1, Math.min(1000, Number(pollMs) || 25));
    for (;;) {
      const task = tasks.get(String(id || ''));
      if (!task) return { ok: false, error: 'SUBAGENT_NOT_FOUND' };
      if (TERMINAL.has(task.status)) return { ok: true, task: view(task), timed_out: false };
      if (Date.now() >= deadline) return { ok: true, task: view(task), timed_out: true };
      await new Promise((resolve) => setTimeout(resolve, every));
    }
  }

  function start() { drain(); return { ok: true, queued: [...tasks.values()].filter((t) => t.status === 'QUEUED').length }; }
  function onEvent(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
  function close() {
    for (const timer of retryTimers) clearTimeout(timer);
    retryTimers.clear();
    for (const entry of active.values()) { try { entry.controller.abort(); } catch { /* ignore */ } }
  }

  // The operator's Settings change the slot count while the service runs: the
  // next drain reads the new value, so a freed slot can start a queued task at
  // once and no restart is needed.
  function setConcurrency(next) {
    const n = Number(next);
    if (!Number.isFinite(n) || n < 1) return concurrency;
    concurrency = Math.max(1, Math.min(16, Math.floor(n)));
    kick();
    return concurrency;
  }

  return {
    dir,
    get concurrency() { return concurrency; },
    recovered, spawn, list, status, output, stop, send, wait, start, onEvent, close, setConcurrency,
  };
}
