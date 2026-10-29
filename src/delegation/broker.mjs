import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CIPHER_HOME } from '../config.mjs';
import { meshState } from '../workstation/v0/mesh.mjs';

// Child-mission / specialist delegation broker.
//
// This is deliberately conservative. It creates a durable child task, records
// attribution, scope and acceptance criteria, and refuses to inject work into
// an existing worker session. A task becomes DISPATCHED only when a real
// independent-session adapter is configured. Without one, it stays PENDING and
// says so; it never pretends a specialist received it.

export const DELEGATION_SCHEMA = 'cipher-delegation/1';
const DIR = path.join(CIPHER_HOME, 'state', 'delegations');
const WORKSPACE_ROOT = path.join(CIPHER_HOME, 'workspace', 'delegations');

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
  task.history = task.history.slice(-30);
}

function adapterState() {
  // An adapter must prove it can provision a NEW independent session. Merely
  // having a provider name or an existing active worker is not enough.
  const configured = process.env.CIPHER_DELEGATION_ADAPTER || null;
  return {
    available: false,
    configured,
    reason: configured
      ? 'ADAPTER_CONFIGURED_BUT_NOT_VERIFIED: this build has no verified independent-session provisioning API'
      : 'NO_INDEPENDENT_SESSION_ADAPTER: provider access exists, but no verified API to create a fresh session; task remains PENDING',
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
    independent_session_adapter: false,
    note: 'Existing worker presence is not a fresh-session lease. A child task is never injected into this worker\'s active mission.',
  }));
}

function projectRootState(projectRoot) {
  if (!projectRoot) return { requested: null, allowed: true, reason: 'NO_PROJECT_ROOT; isolated CipherHome workspace will be used' };
  const target = path.resolve(String(projectRoot));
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
  return task || { ok: false, error: 'DELEGATION_NOT_FOUND', id };
}

export async function summary() {
  const l = await list();
  const counts = {};
  for (const t of l.tasks) counts[t.status] = (counts[t.status] || 0) + 1;
  return {
    availability: 'AVAILABLE',
    count: l.count,
    counts,
    recent: l.tasks.slice(0, 5).map((t) => ({ id: t.id, status: t.status, specialist: t.specialist?.id ?? null, objective: String(t.objective || '').slice(0, 120), dispatch_status: t.dispatch_status })),
    adapter: adapterState(),
    law: 'A child task is never injected into an existing active worker mission; without a verified independent-session adapter it remains PENDING.',
  };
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
  const root = projectRootState(projectRoot);
  if (!root.allowed) return { ok: false, error: root.reason, project_root: root.requested };
  const id = `child-${crypto.randomUUID()}`;
  const workspace = root.requested || path.join(WORKSPACE_ROOT, id);
  if (!root.requested) fs.mkdirSync(workspace, { recursive: true });
  const adapter = adapterState();
  const acceptanceList = Array.isArray(acceptance) ? acceptance.map(String).filter(Boolean) : [];
  if (!acceptanceList.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
  if (acceptanceList.length > 20) return { ok: false, error: 'TOO_MANY_ACCEPTANCE_CRITERIA' };
  const task = {
    schema: DELEGATION_SCHEMA,
    id,
    parent: 'cipher',
    created_at: now(),
    updated_at: now(),
    status: adapter.available ? 'QUEUED' : 'PENDING',
    dispatch_status: adapter.available ? 'QUEUED_FOR_ADAPTER' : 'PENDING_NO_INDEPENDENT_ADAPTER',
    objective: body,
    specialist: selected,
    project_root: root.requested,
    workspace,
    workspace_scope: root.scope || 'CIPHER_HOME_ISOLATED',
    permissions: {
      filesystem: 'WORKSPACE_ONLY',
      network: 'NONE',
      tools: 'OPERATOR_APPROVED_ONLY',
      spending: 'NO_PAID_PROVIDER_WITHOUT_APPROVED_BUDGET',
      mutation: 'NO_CONCURRENT_MUTATION_OF_ANOTHER_WORKER_TREE',
      ...permissions,
    },
    acceptance_criteria: acceptanceList,
    constraints: Array.isArray(constraints) ? constraints.map(String).filter(Boolean).slice(0, 20) : [],
    attribution: { author: selected.id, resident_role: 'orchestrator', not_resident_authored: true },
    adapter,
    history: [],
  };
  addHistory(task, 'CREATED', { adapter_available: adapter.available });
  if (!adapter.available) addHistory(task, 'DISPATCH_PENDING', adapter.reason);
  return { ok: true, task: writeTask(task) };
}

export async function cancel(id, reason = 'operator_cancelled') {
  const task = readTask(id);
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
    return { ok: true, task, note: 'terminal_state_unchanged' };
  }
  task.status = 'CANCELLED';
  task.dispatch_status = 'CANCELLED';
  addHistory(task, 'CANCELLED', String(reason || 'operator_cancelled'));
  return { ok: true, task: writeTask(task) };
}
