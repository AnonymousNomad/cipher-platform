import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../config.mjs';
import { meshState } from '../workstation/v0/mesh.mjs';
import { storageHealth } from '../workstation/v0/storage.mjs';
import * as adapter from './opencode-adapter.mjs';

// Child-mission / specialist delegation broker.
//
// A child task is always a NEW session in a NEW process with a NEW workspace.
// It never resumes, attaches to, or injects work into an existing worker
// session. A task is only marked DISPATCHED/RUNNING after the adapter emits a
// real session id. Completion stores the specialist's own result; the Resident
// remains the orchestrator and is not credited with the specialist's work.

export const DELEGATION_SCHEMA = 'cipher-delegation/1';
const DIR = path.join(CIPHER_HOME, 'state', 'delegations');
const WORKSPACE_ROOT = path.join(CIPHER_HOME, 'workspace', 'delegations');
const MISSION_ROOT = path.resolve(CIPHER_MISSION_ROOT);
const MISSION_MIN_FREE_BYTES = Number(process.env.CIPHER_MISSION_MIN_FREE_BYTES || 1024 * 1024 * 1024);
const active = new Map();

function now() { return new Date().toISOString(); }
function ensureDir() { fs.mkdirSync(DIR, { recursive: true }); }
function taskPath(id) { return path.join(DIR, `${id}.json`); }
function safeId(id) { return /^child-[a-f0-9-]{36}$/i.test(String(id || '')); }

function readTask(id) {
  if (!safeId(id)) return null;
  try { return JSON.parse(fs.readFileSync(taskPath(id), 'utf8')); } catch { return null; }
}

function writeTask(task) {
  ensureDir();
  task.updated_at = now();
  const tmp = `${taskPath(task.id)}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(task, null, 2), 'utf8');
  fs.renameSync(tmp, taskPath(task.id));
  return task;
}

function addHistory(task, event, detail = null) {
  task.history = Array.isArray(task.history) ? task.history : [];
  task.history.push({ ts: now(), event, detail });
  task.history = task.history.slice(-40);
}

function adapterState(specialist = null) {
  const st = adapter.status();
  const model = specialist ? adapter.modelFor(specialist) : null;
  return {
    ...st,
    specialist,
    model,
    available: Boolean(st.available && (!specialist || model)),
    reason: !st.available
      ? st.reason
      : specialist && !model
        ? `NO_BUDGETED_MODEL_FOR_SPECIALIST:${specialist}`
        : 'NEW_SESSION_ADAPTER_AVAILABLE',
  };
}

async function specialistCatalog() {
  let mesh = null;
  try { mesh = await meshState({ activityLimit: 0 }); } catch { mesh = null; }
  const workers = mesh?.workers || {};
  return Object.entries(workers).map(([id, w]) => ({
    id,
    display_name: w.displayName || id,
    status: w.status || 'UNKNOWN',
    mesh_online: w.mesh_online === true,
    independent_session_adapter: Boolean(adapter.modelFor(id)),
    model_route: adapter.modelFor(id),
    fresh_session: true,
    session_reuse: 'FORBIDDEN',
    execution: 'NEW_OPENCODE_PROCESS_NEW_SESSION',
    note: 'Each child task runs in a NEW opencode process with a NEW session. The worker id is only the approved model-route identity; no existing worker session is reused or injected.',
  }));
}

export function missionRootAdmission(projection, target, { minFreeBytes = MISSION_MIN_FREE_BYTES } = {}) {
  const normalized = path.resolve(String(target));
  if (normalized !== MISSION_ROOT && !normalized.startsWith(MISSION_ROOT + path.sep)) {
    return { allowed: false, reason: 'MISSION_ROOT_OUTSIDE_CONFIGURED_ROOT' };
  }
  if (normalized === MISSION_ROOT) return { allowed: false, reason: 'MISSION_WORKSPACE_REQUIRED_UNDER_ROOT', root: MISSION_ROOT };
  const letter = (normalized.match(/^([A-Za-z]:)/) || [])[1] || null;
  if (!letter) return { allowed: false, reason: 'MISSION_ROOT_NOT_ABSOLUTE' };
  const vol = (projection?.volumes || []).find((v) => String(v.letter).toUpperCase().startsWith(letter.toUpperCase()));
  if (!vol) return { allowed: false, reason: 'MISSION_ROOT_STORAGE_UNKNOWN', root: MISSION_ROOT };
  if (vol.classification !== 'HEALTHY') {
    return { allowed: false, reason: 'MISSION_ROOT_NOT_HEALTHY:' + vol.classification, root: MISSION_ROOT, volume: vol.letter, classification: vol.classification };
  }
  const free = Number(vol.free_bytes) || 0;
  if (free < minFreeBytes) {
    return { allowed: false, reason: 'MISSION_ROOT_CAPACITY_LOW', root: MISSION_ROOT, volume: vol.letter, free_bytes: free, required_free_bytes: minFreeBytes };
  }
  return { allowed: true, scope: 'HEALTHY_MISSION_ROOT', root: MISSION_ROOT, volume: vol.letter, free_bytes: free, required_free_bytes: minFreeBytes };
}

async function missionRootState(target) {
  const normalized = path.resolve(String(target));
  if (normalized !== MISSION_ROOT && !normalized.startsWith(MISSION_ROOT + path.sep)) return null;
  let proj;
  try {
    proj = await storageHealth({ fresh: false });
    const age = Date.now() - Date.parse(proj?.ts || 0);
    if (!(age >= 0 && age <= 10 * 60 * 1000)) proj = await storageHealth({ fresh: true });
  } catch (e) {
    return { requested: normalized, allowed: false, reason: 'MISSION_ROOT_STORAGE_UNKNOWN', detail: String(e?.message || e) };
  }
  const decision = missionRootAdmission(proj, normalized);
  if (!decision.allowed) return { requested: normalized, ...decision };
  try { fs.mkdirSync(normalized, { recursive: true }); } catch (e) {
    return { requested: normalized, allowed: false, reason: 'MISSION_ROOT_CREATE_FAILED', detail: String(e?.message || e) };
  }
  return { requested: normalized, ...decision };
}

async function projectRootState(projectRoot) {
  if (!projectRoot) return { requested: null, allowed: true, reason: 'NO_PROJECT_ROOT; isolated CipherHome workspace will be used' };
  const target = path.resolve(String(projectRoot));
  const mission = await missionRootState(target);
  if (mission) return mission;
  const home = path.resolve(CIPHER_HOME);
  let projects = [];
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(CIPHER_HOME, 'state', 'projects.json'), 'utf8'));
    projects = (raw.projects || []).map((p) => path.resolve(typeof p === 'string' ? p : p.path)).filter(Boolean);
  } catch { projects = []; }
  const inHome = target === home || target.startsWith(home + path.sep);
  const inProject = projects.find((p) => target === p || target.startsWith(p + path.sep));
  if (inHome) return { requested: target, allowed: true, scope: 'CIPHER_HOME' };
  if (inProject) return { requested: target, allowed: true, scope: 'REGISTERED_PROJECT', project: inProject };
  return { requested: target, allowed: false, reason: 'PROJECT_OUTSIDE_AUTHORIZED_SCOPE' };
}

export async function list() {
  ensureDir();
  let names = [];
  try { names = fs.readdirSync(DIR).filter((n) => /^child-[a-f0-9-]{36}\.json$/i.test(n)); } catch { names = []; }
  const tasks = names.map((n) => {
    try { return JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8')); } catch { return null; }
  }).filter(Boolean);
  tasks.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return { schema: DELEGATION_SCHEMA, count: tasks.length, tasks };
}

export async function status(id) {
  const task = readTask(id);
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  task.runtime = active.has(id)
    ? { active: true, pid: active.get(id).pid, model: active.get(id).model }
    : { active: false };
  return task;
}

export async function summary() {
  const l = await list();
  const counts = {};
  for (const t of l.tasks) counts[t.status] = (counts[t.status] || 0) + 1;
  const adapters = ['glm-zcode', 'deepseek', 'minimax'].map((id) => adapterState(id));
  return {
    availability: 'AVAILABLE',
    count: l.count,
    counts,
    active_sessions: active.size,
    recent: l.tasks.slice(0, 5).map((t) => ({ id: t.id, status: t.status, specialist: t.specialist?.id ?? null, objective: String(t.objective || '').slice(0, 120), dispatch_status: t.dispatch_status, session_id: t.session_id ?? null })),
    adapter: {
      available: adapter.status().available,
      executable: adapter.status().executable,
      independent_session: true,
      resume_existing_session: false,
      routes: adapters,
      law: 'A child task is created in a new process/new session with an isolated workspace. It is never injected into an active worker mission.',
    },
  };
}

async function startDispatch(id) {
  const task = readTask(id);
  if (!task || !['QUEUED', 'PENDING'].includes(task.status)) return;
  const st = adapterState(task.specialist?.id);
  if (!st.available) {
    task.status = 'PENDING';
    task.dispatch_status = 'PENDING_NO_INDEPENDENT_ADAPTER';
    task.adapter = st;
    addHistory(task, 'DISPATCH_PENDING', st.reason);
    writeTask(task);
    return;
  }
  const admission = adapter.admission({ activeSessions: active.size });
  task.resource_admission = admission;
  if (!admission.allowed) {
    task.status = 'PENDING_RESOURCE_ADMISSION';
    task.dispatch_status = admission.reason;
    addHistory(task, 'RESOURCE_ADMISSION_DENIED', admission);
    writeTask(task);
    return;
  }
  task.status = 'DISPATCHING';
  task.dispatch_status = 'STARTING_INDEPENDENT_SESSION';
  task.adapter = st;
  addHistory(task, 'DISPATCH_START', { model: st.model, workspace: task.workspace });
  writeTask(task);

  const handle = adapter.spawnTask({
    task,
    onEvent: (ev) => {
      const t = readTask(id);
      if (!t) return;
      if (ev.type === 'ack' && ev.session_id) {
        t.session_id = ev.session_id;
        t.acknowledged_at = now();
        t.status = 'RUNNING';
        t.dispatch_status = 'SESSION_ACKNOWLEDGED';
        addHistory(t, 'SESSION_ACKNOWLEDGED', { session_id: ev.session_id, model: st.model });
        writeTask(t);
        return;
      }
      if (ev.type === 'text' && ev.text) {
        t.result = t.result || { text: '', session_id: t.session_id || null };
        t.result.text = (t.result.text || '') + ev.text;
        writeTask(t);
        return;
      }
      if (ev.type === 'usage') {
        t.usage = { tokens: ev.tokens || null, cost: ev.cost ?? null, reason: ev.reason || null };
        writeTask(t);
        return;
      }
      if (ev.type === 'error') {
        t.status = 'FAILED';
        t.dispatch_status = 'ADAPTER_ERROR';
        t.error = ev.error || 'ADAPTER_ERROR';
        t.error_detail = ev.detail || null;
        addHistory(t, 'ADAPTER_ERROR', ev);
        active.delete(id);
        writeTask(t);
        return;
      }
      if (ev.type === 'done') {
        const cancelled = t.status === 'CANCELLED' || t.cancelled_at;
        const text = t.result?.text || '';
        t.exit_code = ev.exit_code;
        t.signal = ev.signal;
        t.completed_at = now();
        if (!cancelled) {
          t.status = ev.exit_code === 0 && text.trim() ? 'COMPLETE' : 'FAILED';
          t.dispatch_status = t.status === 'COMPLETE' ? 'RESULT_RECEIVED' : 'SESSION_EXITED_WITHOUT_RESULT';
        }
        t.result = {
          text,
          session_id: t.session_id || null,
          exit_code: ev.exit_code,
          stderr_tail: String(ev.stderr || '').slice(-2000),
          sha256: crypto.createHash('sha256').update(text).digest('hex'),
        };
        t.verification = {
          result_received: Boolean(t.status === 'COMPLETE' && text.trim()),
          session_acknowledged: Boolean(t.session_id),
          exit_code: ev.exit_code,
          workspace: t.workspace,
          attribution: t.attribution,
          note: 'The result is specialist-authored. The Resident orchestrated the child task; it did not author the result.',
        };
        addHistory(t, cancelled ? 'CANCELLED' : 'COMPLETED', { exit_code: ev.exit_code, result_bytes: text.length });
        active.delete(id);
        writeTask(t);
      }
    },
  });
  if (!handle.pid) {
    task.status = 'FAILED';
    task.dispatch_status = 'SPAWN_FAILED';
    addHistory(task, 'SPAWN_FAILED', { model: st.model });
    writeTask(task);
    return;
  }
  active.set(id, { pid: handle.pid, child: handle.child, model: handle.model });
  task.pid = handle.pid;
  task.model = handle.model;
  task.dispatch_status = 'SESSION_STARTING';
  writeTask(task);
}

export async function create({
  objective,
  specialist,
  project_root: projectRoot = null,
  acceptance_criteria: acceptance = [],
  constraints = [],
  permissions = {},
} = {}) {
  const body = String(objective || '').trim();
  if (!body) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
  if (body.length > 4000) return { ok: false, error: 'OBJECTIVE_TOO_LONG' };
  const specialistId = String(specialist || '').trim();
  if (!specialistId) return { ok: false, error: 'SPECIALIST_REQUIRED' };
  const catalog = await specialistCatalog();
  const selected = catalog.find((s) => s.id.toLowerCase() === specialistId.toLowerCase());
  if (!selected) {
    return { ok: false, error: 'SPECIALIST_NOT_AUTHORIZED', detail: `available: ${catalog.map((s) => s.id).join(', ') || 'none'}` };
  }
  const root = await projectRootState(projectRoot);
  if (!root.allowed) return { ok: false, error: root.reason, project_root: root.requested };
  const id = `child-${crypto.randomUUID()}`;
  const workspace = root.requested || path.join(WORKSPACE_ROOT, id);
  if (!root.requested) fs.mkdirSync(workspace, { recursive: true });
  const adapterStatus = adapterState(selected.id);
  // CipherHome-isolated child workspaces get a narrow, pre-authorized tool
  // policy so a Resident-created task can read/write its own mission files
  // without an interactive permission prompt. Registered projects outside
  // CipherHome do not get this default.
  const taskPermissions = {
    filesystem: 'WORKSPACE_ONLY',
    network: 'NONE',
    tools: 'OPERATOR_APPROVED_ONLY',
    spending: 'NO_PAID_PROVIDER_WITHOUT_APPROVED_BUDGET',
    mutation: 'NO_CONCURRENT_MUTATION_OF_ANOTHER_WORKER_TREE',
    ...permissions,
  };
  if ((!root.requested || root.scope === 'CIPHER_HOME' || root.scope === 'HEALTHY_MISSION_ROOT') && taskPermissions.auto_approve_tools === undefined) {
    taskPermissions.auto_approve_tools = true;
    taskPermissions.policy_source = 'CIPHER_HOME_ISOLATED_WORKSPACE_DEFAULT';
  }
  const acceptanceList = Array.isArray(acceptance) ? acceptance.map(String).filter(Boolean) : [];
  if (!acceptanceList.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
  if (acceptanceList.length > 20) return { ok: false, error: 'TOO_MANY_ACCEPTANCE_CRITERIA' };
  const task = {
    schema: DELEGATION_SCHEMA,
    id,
    parent: 'cipher',
    created_at: now(),
    updated_at: now(),
    status: adapterStatus.available ? 'QUEUED' : 'PENDING',
    dispatch_status: adapterStatus.available ? 'QUEUED_FOR_INDEPENDENT_SESSION' : 'PENDING_NO_INDEPENDENT_ADAPTER',
    objective: body,
    specialist: selected,
    project_root: root.requested,
    workspace,
    workspace_scope: root.scope || 'CIPHER_HOME_ISOLATED',
    permissions: taskPermissions,
    acceptance_criteria: acceptanceList,
    constraints: Array.isArray(constraints) ? constraints.map(String).filter(Boolean).slice(0, 20) : [],
    attribution: { author: selected.id, resident_role: 'orchestrator', not_resident_authored: true },
    adapter: adapterStatus,
    result: null,
    verification: null,
    history: [],
  };
  addHistory(task, 'CREATED', { adapter_available: adapterStatus.available, model: adapterStatus.model });
  if (!adapterStatus.available) addHistory(task, 'DISPATCH_PENDING', adapterStatus.reason);
  writeTask(task);
  if (adapterStatus.available) {
    // Return the queued task immediately; the child runs independently and the
    // task file is updated as the session is acknowledged and completed.
    startDispatch(id).catch((e) => {
      const t = readTask(id);
      if (!t) return;
      t.status = 'FAILED';
      t.error = 'DISPATCH_EXCEPTION';
      t.error_detail = String(e?.message || e);
      addHistory(t, 'DISPATCH_EXCEPTION', t.error_detail);
      writeTask(t);
    });
  }
  return { ok: true, task: readTask(id) || task };
}

export async function cancel(id, reason = 'operator_cancelled') {
  const task = readTask(id);
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
    return { ok: true, task, note: 'terminal_state_unchanged' };
  }
  const running = active.get(id);
  if (running?.pid) adapter.cancel(running.pid);
  task.status = 'CANCELLED';
  task.dispatch_status = 'CANCELLED';
  task.cancelled_at = now();
  addHistory(task, 'CANCELLED', { reason: String(reason || 'operator_cancelled'), pid: running?.pid ?? null });
  writeTask(task);
  return { ok: true, task };
}

export async function cancelAll(reason = 'cipher_shutdown') {
  const ids = [...active.keys()];
  const results = [];
  for (const id of ids) {
    try { results.push(await cancel(id, reason)); }
    catch (e) { results.push({ ok: false, id, error: String(e?.message || e) }); }
  }
  return { ok: true, reason, count: results.length, cancelled: results.filter((r) => r.ok).length, results: results.map((r) => ({ id: r.task?.id ?? r.id ?? null, ok: r.ok })) };
}

export async function wait(id, { timeoutMs = 180000, pollMs = 1000 } = {}) {
  const task = readTask(id);
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) return task;
  const deadline = Date.now() + Math.max(5000, Math.min(300000, Number(timeoutMs) || 180000));
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, Math.max(250, Math.min(5000, Number(pollMs) || 1000))));
    const t = readTask(id);
    if (!t) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
    if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(t.status)) return t;
  }
  const latest = readTask(id);
  return { ...(latest || task), wait_status: 'TIMEOUT' };
}
