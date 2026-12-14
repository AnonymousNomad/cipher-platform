import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CIPHER_HOME, CIPHER_MISSION_ROOT } from '../config.mjs';
import { meshState } from '../workstation/v0/mesh.mjs';
import { storageHealth } from '../workstation/v0/storage.mjs';
// ONE SPECIALIST CONTRACT, TWO KINDS OF SPECIALIST. The route layer decides
// which adapter owns an id; the broker never reaches past it.
import * as adapter from './specialist-adapter.mjs';
// The lesson ledger: what a finished dispatch TAUGHT, cited to the record that
// carries it. Optional on a receipt; a refused lesson is recorded AS a refusal.
import { recordLesson } from './memory-lessons.mjs';
import {
  buildLocalProjectEvidence,
  isLocalHelper,
  localHelperRoles,
  runLocalHelper,
  validateLocalHelperEvidencePaths,
  validateLocalHelperPayload,
} from './local-helper.mjs';
import { assertNoSymlinkPath } from '../workstation/v0/fs.mjs';
import {
  projectDelegationRuntimeOwner,
  readDelegationSnapshot,
} from '../continuity/delegation-snapshot.mjs';

// Child-mission / specialist delegation broker.
//
// Delegations are either a fresh, tool-free local Resident context or a fresh
// OpenCode process/session. They never resume, attach to, or inject work into
// an existing worker session. Local helper output uses the same model and is
// advisory; OpenCode output remains specialist-attributed and separately gated.

export const DELEGATION_SCHEMA = 'cipher-delegation/1';
const DIR = path.join(CIPHER_HOME, 'state', 'delegations');
const WORKSPACE_ROOT = path.join(CIPHER_HOME, 'workspace', 'delegations');
const MISSION_ROOT = path.resolve(CIPHER_MISSION_ROOT);
const MISSION_MIN_FREE_BYTES = Number(process.env.CIPHER_MISSION_MIN_FREE_BYTES || 1024 * 1024 * 1024);
const active = new Map();

// A local turn has no pid: it is stopped through its own controller. BOTH
// local kinds must be listed here. MEASURED 2026-12-04: a seat run carries
// kind 'local-seat', so a cancel() that only knew 'local-resident' reported
// success, freed the admission slot and left the seat generating tokens.
const LOCAL_CONTROLLER_KINDS = new Set(['local-resident', 'local-seat']);

function now() { return new Date().toISOString(); }
function ensureDir() { fs.mkdirSync(DIR, { recursive: true }); }
function taskPath(id) { return path.join(DIR, `${id}.json`); }
function safeId(id) { return /^child-[a-f0-9-]{36}$/i.test(String(id || '')); }

function readTask(id) {
  if (!safeId(id)) return null;
  try { return JSON.parse(fs.readFileSync(taskPath(id), 'utf8')); } catch { return null; }
}

function writeTask(task) {
  // A task without a valid id would be written to DIR/undefined.json - a
  // file no reader can ever fetch, silently swallowing the record. Fail
  // loudly instead; every caller owns a real id.
  if (!task || !safeId(task.id)) throw new Error('TASK_ID_REQUIRED');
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

async function adapterState(specialist = null) {
  if (specialist && isLocalHelper(specialist)) {
    return {
      available: true,
      specialist,
      model: null,
      model_policy: 'CURRENT_CERTIFIED_RESIDENT_MODEL',
      provider: 'covert-engine',
      kind: 'local-resident',
      fresh_context: true,
      separate_model: false,
      tools: 'NONE',
      reason: 'LOCAL_RESIDENT_CONTEXT_ADAPTER',
    };
  }
  // THE ROUTE LAYER ANSWERS, NOT THE BROKER. A Claw route is available only
  // when its tier is qualified AND the certified engine is reachable; an
  // external route is available only when its model route is still published.
  return adapter.routeState(specialist);
}

async function specialistCatalog() {
  let mesh = null;
  try { mesh = await meshState({ activityLimit: 0 }); } catch { mesh = null; }
  const workers = mesh?.workers || {};
  const workerCatalog = Object.entries(workers).map(([id, w]) => ({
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
  const workerIds = new Set(workerCatalog.map((entry) => entry.id.toLowerCase()));
  const localCatalog = localHelperRoles().filter((entry) => !workerIds.has(entry.id.toLowerCase()));
  // THE CLAW IS IN THE CATALOG. A specialist that cannot be created is not a
  // route, however well the adapter describes it. The tiers are read from the
  // route layer so an unqualified tier is present and explicit, never absent.
  const clawCatalog = adapter.claw.clawSpecialistIds()
    .filter((id) => !workerIds.has(id.toLowerCase()))
    .map((id) => {
      const tier = adapter.claw.tierFor(id);
      return {
        id,
        display_name: tier?.label || id,
        status: tier?.qualified ? 'QUALIFIED' : 'NOT_QUALIFIED',
        mesh_online: false,
        independent_session_adapter: true,
        model_route: tier?.model || null,
        fresh_session: true,
        session_reuse: 'FORBIDDEN',
        execution: 'CIPHER_CLAW_LOCAL_TOOL_LOOP',
        tools: 'WORKSPACE_SCOPED_OPERATOR_APPROVED',
        egress: tier?.egress || 'NONE',
        qualification: tier?.qualified ? 'QUALIFIED' : 'NOT_QUALIFIED',
        qualification_reason: tier?.reason || null,
        note: 'Cipher Claw runs on Cipher\'s own model through the certified local engine. No external CLI, no inference egress, no child process to leak.',
      };
    });
  // DS-41 (the DSH wing) is a SPECIALIST OF ITS OWN.
  //
  // The mesh ledger carries `deepseek`, which routes through the external
  // opencode CLI. DS-41 is the operator's DSH lane for the same brain family -
  // a DIFFERENT route with a DIFFERENT egress statement and a RESUMED session
  // instead of a forked one. It is published here (like the Claw tiers) rather
  // than by editing the operator's roster ledger.
  const dshCatalog = adapter.dsh.dshSpecialistIds()
    .filter((id) => !workerIds.has(id.toLowerCase()))
    .map((id) => {
      const availability = adapter.dsh.routeAvailability(adapter.dsh.modelFor(id));
      return {
        id,
        display_name: 'DS-41 (DeepSeek Harness lane)',
        status: availability.state === 'PUBLISHED' ? 'PUBLISHED' : (availability.state || 'UNKNOWN'),
        mesh_online: false,
        independent_session_adapter: true,
        model_route: adapter.dsh.modelFor(id),
        fresh_session: false,
        session_reuse: 'RESUMES_THE_WORKER_SESSION',
        execution: 'DEEPSEEK_HARNESS_HEADLESS_RESUME',
        tools: 'LANE_SCOPED_OPERATOR_APPROVED',
        egress: 'DECLARED_PER_ROUTE',
        qualification: availability.state === 'PUBLISHED' ? 'QUALIFIED' : 'NOT_QUALIFIED',
        qualification_reason: availability.reason || null,
        note: 'DS-41 runs inside the DeepSeek Harness on the AMD token plan. The model request leaves this machine; the specialist\'s own tools do not reach the network. It resumes the worker\'s existing session and never opens a second one.',
      };
    });
  // THE CLOUD LANE IS IN THE CATALOG, like the Claw and DS-41. A specialist
  // that cannot be created is not a route, however well the adapter
  // describes it. The model route it names is the identity that actually
  // runs - the in-process fixture - not a hosted model that has never run
  // here.
  const cloudCatalog = adapter.cloud.cloudSpecialistIds()
    .filter((id) => !workerIds.has(id.toLowerCase()))
    .map((id) => ({
      id,
      display_name: 'CIPHER / CLOUD (fixture provider)',
      status: 'PUBLISHED',
      mesh_online: false,
      independent_session_adapter: true,
      model_route: adapter.cloud.modelFor(id),
      fresh_session: true,
      session_reuse: 'FORBIDDEN',
      execution: 'IN_PROCESS_HARNESS_MISSION',
      tools: 'HARNESS_POLICY_MATRIX',
      egress: 'NONE',
      qualification: 'FIXTURE_PROVIDER_NOT_A_MODEL',
      qualification_reason: 'CLOUD_PROVIDER_FIXTURE_NO_CREDENTIAL_PATH',
      note: 'The cloud lane runs a mission through our own harness, in this process. The provider is deterministic, nothing leaves this machine, no hosted identifier is used and no credits are spent. It is not a hosted model result.',
    }));
  return [...localCatalog, ...clawCatalog, ...cloudCatalog, ...dshCatalog, ...workerCatalog];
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

function registeredProjectRootState(projectRoot) {
  if (typeof projectRoot !== 'string' || !projectRoot.trim() || !path.isAbsolute(projectRoot.trim())) {
    return { requested: null, allowed: false, reason: 'REGISTERED_PROJECT_ROOT_REQUIRED' };
  }
  const target = path.resolve(projectRoot.trim());
  let saved;
  try { saved = JSON.parse(fs.readFileSync(path.join(CIPHER_HOME, 'state', 'projects.json'), 'utf8')); }
  catch { return { requested: target, allowed: false, reason: 'PROJECT_REGISTRY_UNAVAILABLE' }; }
  const projects = Array.isArray(saved?.projects) ? saved.projects : [];
  const normalizedTarget = target.toLowerCase();
  const match = projects.map((entry) => {
    const projectPath = typeof entry === 'string' ? entry : entry?.path;
    const name = typeof entry === 'string' ? path.basename(entry) : entry?.name;
    return typeof projectPath === 'string' && projectPath.trim()
      ? { path: path.resolve(projectPath), name: String(name || path.basename(projectPath)) }
      : null;
  }).filter(Boolean).find((entry) => entry.path.toLowerCase() === normalizedTarget);
  if (!match) return { requested: target, allowed: false, reason: 'PROJECT_ROOT_NOT_REGISTERED_EXACTLY' };
  try {
    assertNoSymlinkPath(target);
    if (!fs.statSync(target).isDirectory()) return { requested: target, allowed: false, reason: 'PROJECT_ROOT_NOT_DIRECTORY' };
  } catch (error) {
    return { requested: target, allowed: false, reason: error?.code || 'PROJECT_ROOT_UNAVAILABLE' };
  }
  return { requested: target, allowed: true, scope: 'REGISTERED_PROJECT', project: match.path, project_name: match.name };
}

/**
 * The files the specialist produced, with their sizes and digests.
 *
 * This is the EVIDENCE side of the receipt: the objective and the reply say
 * what the specialist CLAIMED, and this says what is on disk. It is read from
 * the mission workspace only - never from anywhere else - and it is bounded so
 * a large workspace cannot bloat the journal.
 */
function collectArtifacts(workspace, { maxFiles = 200 } = {}) {
  const out = [];
  if (!workspace) return out;
  let root;
  try { root = path.resolve(workspace); } catch { return out; }
  const walk = (dir, depth) => {
    if (depth > 6 || out.length >= maxFiles) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= maxFiles) return;
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p, depth + 1); continue; }
      try {
        const st = fs.statSync(p);
        out.push({
          path: path.relative(root, p),
          bytes: st.size,
          sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),
        });
      } catch { /* a file that cannot be read is simply not claimed */ }
    }
  };
  walk(root, 0);
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

export async function list() {
  ensureDir();
  let names = [];
  try { names = fs.readdirSync(DIR).filter((n) => /^child-[a-f0-9-]{36}\.json$/i.test(n)); } catch { names = []; }
  const tasks = names.map((n) => {
    try { return JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8')); } catch { return null; }
  }).filter(Boolean).map(reconcileLocalTask);
  tasks.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return { schema: DELEGATION_SCHEMA, count: tasks.length, tasks };
}

// Continuity inspection must not use list()/status()/summary(): those APIs can
// reconcile persisted task state. This projection reads bounded task facts and
// the broker's in-memory owner handles only. It never resumes, retries, or
// infers verified completion.
export function readOnlySnapshot(options = {}) {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const runtimeOwners = Object.create(null);
  const observedAt = now();
  for (const [taskId, owner] of active.entries()) {
    runtimeOwners[taskId] = projectDelegationRuntimeOwner(taskId, owner, observedAt);
  }
  return readDelegationSnapshot({
    directory: safeOptions.directory || DIR,
    limit: safeOptions.limit,
    maxFileBytes: safeOptions.maxFileBytes,
    runtimeOwners,
    now: Date.parse(observedAt),
  });
}

export async function status(id) {
  const task = reconcileLocalTask(readTask(id));
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  task.runtime = active.has(id)
    ? { active: true, pid: active.get(id).pid ?? null, model: active.get(id).model ?? null, model_policy: active.get(id).model_policy ?? null, kind: active.get(id).kind || 'opencode' }
    : { active: false };
  return task;
}

// Project only the local-helper fields needed by the operator UI. In
// particular, never return supplied context or runtime/process identifiers.
export function localHelperTaskView(task) {
  if (!task || !isLocalHelper(task.specialist?.id)) return null;
  return {
    id: String(task.id || ''),
    status: String(task.status || 'UNKNOWN'),
    objective: String(task.objective || ''),
    role: {
      id: String(task.specialist.id),
      display_name: String(task.specialist.display_name || task.specialist.id),
    },
    created_at: task.created_at || null,
    updated_at: task.updated_at || null,
    completed_at: task.completed_at || null,
    dispatch_status: String(task.dispatch_status || 'UNKNOWN'),
    seat: task.seat ? String(task.seat) : null,
    job: task.job ? String(task.job) : null,
    project: typeof task.project_name === 'string' ? task.project_name : null,
    evidence_files: Array.isArray(task.project_evidence)
      ? task.project_evidence.slice(0, 3).map((file) => ({
          path: String(file.path || ''),
          bytes: Number.isSafeInteger(file.bytes) ? file.bytes : null,
          sha256: /^[a-f0-9]{64}$/i.test(String(file.sha256 || '')) ? file.sha256 : null,
          sha256_scope: file.sha256_scope === 'COMPLETE_FILE' || file.sha256_scope === 'READ_PREFIX' ? file.sha256_scope : 'UNKNOWN',
          sha256_bytes: Number.isSafeInteger(file.sha256_bytes) ? file.sha256_bytes : null,
          truncated: file.truncated === true,
        }))
      : [],
    git_identity: task.project_git_identity && typeof task.project_git_identity === 'object'
      ? {
          head: /^[a-f0-9]{40,64}$/i.test(String(task.project_git_identity.head || '')) ? task.project_git_identity.head : null,
          branch: String(task.project_git_identity.branch || '').slice(0, 120),
          dirty: task.project_git_identity.dirty === true,
          tracked_changes: Number.isSafeInteger(task.project_git_identity.tracked_changes) ? task.project_git_identity.tracked_changes : null,
          untracked: Number.isSafeInteger(task.project_git_identity.untracked) ? task.project_git_identity.untracked : null,
          changes: Number.isSafeInteger(task.project_git_identity.changes) ? task.project_git_identity.changes : null,
        }
      : null,
    context_bytes: Number.isSafeInteger(task.context_bytes) ? task.context_bytes : null,
    context_sha256: /^[a-f0-9]{64}$/i.test(String(task.context_sha256 || '')) ? task.context_sha256 : null,
    result: task.result && typeof task.result.text === 'string'
      ? { text: task.result.text, sha256: task.result.sha256 || null }
      : null,
    engine: task.engine && typeof task.engine === 'object' ? task.engine : null,
    usage: task.usage && typeof task.usage === 'object' ? task.usage : null,
    error: task.error || null,
    verification: task.verification && typeof task.verification === 'object'
      ? task.verification
      : null,
    history: Array.isArray(task.history)
      ? task.history.slice(-20).map((entry) => ({ ts: entry.ts || null, event: String(entry.event || 'UNKNOWN') }))
      : [],
  };
}

export async function localHelperList(limit = 12) {
  const boundedLimit = Math.max(1, Math.min(50, Number(limit) || 12));
  const tasks = await list();
  return tasks.tasks
    .filter((task) => isLocalHelper(task.specialist?.id))
    .slice(0, boundedLimit)
    .map(localHelperTaskView);
}

export async function localHelperStatus(id) {
  const task = await status(id);
  if (!task || task.ok === false || !isLocalHelper(task.specialist?.id)) return null;
  return localHelperTaskView(task);
}

function reconcileLocalTask(task) {
  if (!task || !isLocalHelper(task.specialist?.id) || active.has(task.id)) return task;
  if (!['QUEUED', 'PENDING', 'PENDING_RESOURCE_ADMISSION', 'RUNNING'].includes(task.status)) return task;
  const priorStatus = task.status;
  task.status = 'FAILED';
  task.dispatch_status = 'LOCAL_CONTEXT_NOT_REPLAYED';
  task.error = priorStatus === 'RUNNING' ? 'LOCAL_HELPER_INTERRUPTED' : 'LOCAL_HELPER_CONTEXT_UNAVAILABLE';
  task.error_detail = null;
  addHistory(task, 'LOCAL_CONTEXT_NOT_REPLAYED', { previous_status: priorStatus, reason: 'helper context is intentionally not persisted; inspection never retries or replays it' });
  writeTask(task);
  return task;
}

export async function summary() {
  const [l, adapterStatus, adapters] = await Promise.all([list(), adapter.status(), adapter.routes()]);
  const counts = {};
  for (const t of l.tasks) counts[t.status] = (counts[t.status] || 0) + 1;
  return {
    availability: 'AVAILABLE',
    count: l.count,
    counts,
    active_sessions: active.size,
    recent: l.tasks.slice(0, 5).map((t) => ({ id: t.id, status: t.status, specialist: t.specialist?.id ?? null, objective: String(t.objective || '').slice(0, 120), dispatch_status: t.dispatch_status, session_id: t.session_id ?? null })),
    // The adapter's own status is spread in, not re-typed. MEASURED 2026-11-22:
    // this block enumerated `claw` and `opencode` by hand, so a newly registered
    // kind (dsh) was routable and tested but INVISIBLE to every receipt - a
    // summary that silently truncated the thing it summarised. The keys added
    // here are the ones the broker knows and the adapter does not.
    adapter: {
      ...adapterStatus,
      routes: adapters,
      law: 'A Cipher Claw task runs on THIS machine through the certified local engine: no inference egress, no external CLI, no child process to leak. An external CLI task uses a new process/session and its model request DOES reach a provider; its directory is a working directory, not an OS sandbox. The two are never confused in the journal.',
    },
    local_helpers: localHelperRoles().map((role) => ({
      id: role.id,
      display_name: role.display_name,
      provider: role.provider,
      model_policy: role.model_policy,
      execution: role.execution,
      tools: role.tools,
      filesystem: role.filesystem,
      network: role.network,
      memory: role.memory,
      separate_model: false,
      qualification: 'IMPLEMENTED_NOT_LIVE_QUALIFIED',
    })),
  };
}

async function startLocalDispatch(id, { context = '', readEvidence = null, runHelper = runLocalHelper } = {}) {
  const task = readTask(id);
  if (!task || !['QUEUED', 'PENDING'].includes(task.status)) return;
  if (active.size > 0) {
    task.status = 'FAILED';
    task.dispatch_status = 'LOCAL_HELPER_NOT_ADMITTED';
    task.error = 'LOCAL_HELPER_BUSY';
    addHistory(task, 'RESOURCE_ADMISSION_DENIED', { reason: task.error });
    writeTask(task);
    return;
  }

  const controller = new AbortController();
  const seatRequested = Boolean(task.seat || task.job);
  const run = {
    kind: seatRequested ? 'local-seat' : 'local-resident',
    pid: null,
    child: null,
    model: null,
    model_policy: seatRequested ? 'NAMED_LOCAL_SEAT' : 'CURRENT_CERTIFIED_RESIDENT_MODEL',
    controller,
  };
  active.set(id, run);
  task.status = 'RUNNING';
  task.dispatch_status = seatRequested ? 'LOCAL_SEAT_CONTEXT_RUNNING' : 'LOCAL_RESIDENT_CONTEXT_RUNNING';
  task.adapter = await adapterState(task.specialist?.id);
  addHistory(task, 'LOCAL_CONTEXT_STARTED', { role: task.specialist?.id, tools: 'NONE', seat: task.seat || null, job: task.job || null });
  writeTask(task);

  try {
    let suppliedContext = context;
    if (Array.isArray(task.evidence_paths) && task.evidence_paths.length) {
      if (typeof readEvidence !== 'function') {
        task.status = 'FAILED';
        task.dispatch_status = 'PROJECT_EVIDENCE_READER_UNAVAILABLE';
        task.error = 'PROJECT_EVIDENCE_READER_UNAVAILABLE';
        addHistory(task, 'PROJECT_EVIDENCE_FAILED', { error: task.error });
        writeTask(task);
        return;
      }
      addHistory(task, 'PROJECT_EVIDENCE_READ_STARTED', {
        project: task.project_name,
        files: task.evidence_paths,
        capabilities: ['git_status', 'fs_read'],
        model_calls: 0,
      });
      const captured = await readEvidence({
        projectRoot: task.project_root,
        paths: task.evidence_paths,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (captured?.ok !== true) {
        task.status = 'FAILED';
        task.dispatch_status = captured?.error || 'PROJECT_EVIDENCE_READ_FAILED';
        task.error = captured?.error || 'PROJECT_EVIDENCE_READ_FAILED';
        addHistory(task, 'PROJECT_EVIDENCE_FAILED', { error: task.error, path: captured?.path || null });
        writeTask(task);
        return;
      }
      const evidence = buildLocalProjectEvidence({
        project: task.project_name,
        paths: task.evidence_paths,
        ...(captured || {}),
      });
      if (!evidence.ok) {
        task.status = 'FAILED';
        task.dispatch_status = evidence.error;
        task.error = evidence.error;
        addHistory(task, 'PROJECT_EVIDENCE_FAILED', { error: evidence.error, path: evidence.path || null });
        writeTask(task);
        return;
      }
      suppliedContext = [String(context || '').trim(), evidence.context].filter(Boolean).join('\n\n');
      const bounded = validateLocalHelperPayload({
        objective: task.objective,
        context: suppliedContext,
        acceptance_criteria: task.acceptance_criteria,
        constraints: task.constraints,
      });
      if (!bounded.ok) {
        task.status = 'FAILED';
        task.dispatch_status = bounded.error;
        task.error = bounded.error;
        addHistory(task, 'PROJECT_EVIDENCE_FAILED', { error: bounded.error });
        writeTask(task);
        return;
      }
      task.project_evidence = evidence.files;
      task.context_bytes = Buffer.byteLength(suppliedContext, 'utf8');
      task.context_sha256 = crypto.createHash('sha256').update(suppliedContext).digest('hex');
      task.project_git_identity = evidence.git;
      addHistory(task, 'PROJECT_EVIDENCE_CAPTURED', {
        project: evidence.project,
        git: evidence.git,
        files: evidence.files,
        context_bytes: evidence.context_bytes,
        context_sha256: evidence.context_sha256,
        raw_contents_persisted: false,
      });
      writeTask(task);
    }

    const outcome = await runHelper({ ...task, context: suppliedContext }, { signal: controller.signal });
    const latest = readTask(id);
    if (!latest) return;
    if (latest.status === 'CANCELLED' || controller.signal.aborted || outcome?.error === 'CANCELLED') {
      latest.status = 'CANCELLED';
      latest.dispatch_status = 'LOCAL_CONTEXT_CANCELLED';
      latest.error = 'CANCELLED';
      addHistory(latest, 'CANCELLED', { reason: 'local inference aborted' });
    } else if (outcome?.ok === true) {
      const text = String(outcome.text || '');
      latest.status = 'COMPLETE';
      latest.dispatch_status = 'LOCAL_ADVISORY_RESULT_RECEIVED';
      latest.completed_at = now();
      latest.result = {
        text,
        session_id: null,
        sha256: crypto.createHash('sha256').update(text).digest('hex'),
      };
      latest.engine = outcome.engine;
      latest.usage = outcome.timings;
      // WHO ANSWERED, ON THE RECORD ITSELF. The task was created expecting the
      // resident; when a seat served, the outcome's attribution is the truth
      // and the created default is a false claim. MEASURED 2026-12-04: a seat
      // turn left `attribution.shared_model: true` beside a verification block
      // that said an independent model answered.
      latest.attribution = { ...latest.attribution, ...(outcome.attribution || {}) };
      latest.verification = {
        result_received: Boolean(text.trim()),
        tool_calls: 0,
        tools_available: false,
        memory_write: false,
        attribution: outcome.attribution,
        note: outcome.attribution?.independent_model === true
          ? 'This is INDEPENDENT-MODEL advisory output from a separate local seat in a fresh context. It is not the resident model, and a different model agreeing is not proof. Cipher must independently verify any factual claim before acting.'
          : 'This is same-model advisory output in a fresh context. Cipher must independently verify any factual claim before acting.',
      };
      addHistory(latest, 'LOCAL_ADVISORY_COMPLETED', { result_bytes: text.length, result_sha256: latest.result.sha256 });
    } else {
      latest.status = 'FAILED';
      latest.dispatch_status = 'LOCAL_HELPER_FAILED';
      latest.error = outcome?.error || 'LOCAL_HELPER_FAILED';
      latest.error_detail = null;
      addHistory(latest, 'LOCAL_HELPER_FAILED', { error: latest.error });
    }
    writeTask(latest);
  } catch (error) {
    const latest = readTask(id);
    if (!latest) return;
    latest.status = controller.signal.aborted ? 'CANCELLED' : 'FAILED';
    latest.dispatch_status = controller.signal.aborted ? 'LOCAL_CONTEXT_CANCELLED' : 'LOCAL_HELPER_FAILED';
    latest.error = controller.signal.aborted ? 'CANCELLED' : 'LOCAL_HELPER_FAILED';
    latest.error_detail = null;
    addHistory(latest, latest.status, { error: latest.error });
    writeTask(latest);
  } finally {
    active.delete(id);
  }
}

async function startDispatch(id, localInput = {}) {
  const task = readTask(id);
  if (!task || !['QUEUED', 'PENDING'].includes(task.status)) return;
  if (isLocalHelper(task.specialist?.id)) {
    await startLocalDispatch(id, localInput);
    return;
  }
  const st = await adapterState(task.specialist?.id);
  // THE CANCEL RACE. The await above is the window in which an operator's
  // cancel() can land. `task` here is the stale in-memory copy read at entry;
  // proceeding with it would overwrite CANCELLED with DISPATCHING and spawn
  // a specialist the operator just refused - MEASURED 2026-11-20 (the
  // cancel-retry test: the cancelled task's own handle then held the slot
  // and the retry sat PENDING_RESOURCE_ADMISSION). The operator's word
  // stands: re-read the persisted status and bail if it went terminal.
  const persistedNow = readTask(id);
  if (!persistedNow || ['CANCELLED', 'FAILED', 'COMPLETE'].includes(persistedNow.status)) return;
  if (!st.available) {
    task.status = 'PENDING';
    task.dispatch_status = 'PENDING_NO_INDEPENDENT_ADAPTER';
    task.adapter = st;
    addHistory(task, 'DISPATCH_PENDING', st.reason);
    writeTask(task);
    return;
  }
  // A specialist that was INTERRUPTED must not hold the slot: one killed
  // specialist used to wedge every later delegation.
  reconcileStaleSessions();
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
  task.dispatch_status = st.kind === 'cipher-claw' ? 'STARTING_CLAW_SESSION' : 'STARTING_INDEPENDENT_SESSION';
  task.adapter = st;
  addHistory(task, 'DISPATCH_START', { model: st.model, workspace: task.workspace, kind: st.kind || 'opencode', egress: st.inference || null });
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
        t.dispatch_status = st.kind === 'cipher-claw' ? 'CLAW_SESSION_ACKNOWLEDGED' : 'SESSION_ACKNOWLEDGED';
        addHistory(t, 'SESSION_ACKNOWLEDGED', { session_id: ev.session_id, model: st.model, kind: st.kind || 'opencode' });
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
        // The cost is ACCUMULATED. The adapter emits one usage event per step,
        // and keeping only the last one reported a per-step figure where a
        // total was meant - so "the delegate cost nothing" was not provable
        // from the journal, only from a lucky reading.
        const priorCost = Number(t.usage?.cost ?? 0) || 0;
        const stepCost = Number(ev.cost ?? 0) || 0;
        t.usage = {
          tokens: ev.tokens || null,
          cost: priorCost + stepCost,
          reason: ev.reason || null,
        };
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
        // THE RAW RUN AND THE DELEGATION RECEIPT TRAVEL WITH THE JOURNAL.
        // An in-process lane (the cloud mission) carries the harness
        // evidence and the receipt that names its counterpart. The journal
        // must be able to answer "what ran, and what did it hand to?"
        // from its own record, not from a summary someone wrote later.
        if (ev.evidence) {
          t.evidence = ev.evidence;
          t.evidence_sha256 = crypto.createHash('sha256').update(JSON.stringify(ev.evidence)).digest('hex');
        }
        if (ev.delegation_receipt) {
          t.delegation_receipt = ev.delegation_receipt;
          t.delegation_receipt_sha256 = crypto.createHash('sha256').update(JSON.stringify(ev.delegation_receipt)).digest('hex');
        }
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
        // WHAT WAS PRODUCED, and WHAT IT COST.
        //
        // MEASURED (2026-11-18): the journal recorded the delegate identity,
        // the session id, the pid, the model route and the usage, but NOT the
        // files the specialist actually changed and NOT the total cost. A
        // receipt that cannot name what was produced, or what it cost,
        // cannot be audited or reproduced.
        t.artifacts = collectArtifacts(t.workspace);
        t.cost = t.usage?.cost ?? null;
        // WHAT IT TAUGHT - the memory contract.
        //
        // A receipt that records what was produced and what it cost, but not
        // what was LEARNED, makes every future dispatch start from the same
        // blank template. The lesson is optional (not every run teaches
        // something) but it is never unverified: a lesson without a citation is
        // a recorded refusal, not a silent drop and not a private hunch
        // promoted into the crew's memory.
        if (t.what_learned_attempt) {
          const lesson = recordLesson({
            home: CIPHER_HOME,
            lane: t.project_root || t.specialist?.id || 'default',
            text: t.what_learned_attempt,
            cite: t.what_learned_cite,
            dispatchId: t.id,
            workerId: t.specialist?.id || null,
          });
          if (lesson.ok) {
            t.what_learned = lesson.lesson;
            addHistory(t, 'LESSON_RECORDED', { lesson: lesson.lesson.id, cite: lesson.lesson.cite });
          } else {
            t.what_learned = null;
            t.what_learned_refused = lesson.error;
            addHistory(t, 'LESSON_REFUSED', { error: lesson.error });
          }
        }
        addHistory(t, cancelled ? 'CANCELLED' : 'COMPLETED', { exit_code: ev.exit_code, result_bytes: text.length });
        active.delete(id);
        writeTask(t);
      }
    },
  });
  // A CLAW TASK HAS NO PID, AND THAT IS NOT A FAILURE.
  //
  // The Claw is an in-process loop, so `pid` is null by design. Treating a
  // null pid as SPAWN_FAILED was right for a CLI child and wrong for this one;
  // the run is identified by its task id and stopped through its controller.
  if (handle.kind === 'cipher-claw' || handle.kind === 'cipher-cloud') {
    if (!handle.controller) {
      task.status = 'FAILED';
      task.dispatch_status = 'SPAWN_FAILED';
      addHistory(task, 'SPAWN_FAILED', { model: st.model, kind: handle.kind, reason: handle.kind === 'cipher-claw' ? 'CLAW_CONTROLLER_MISSING' : 'CLOUD_CONTROLLER_MISSING' });
      writeTask(task);
      return;
    }
    active.set(id, { pid: null, child: null, model: handle.model, controller: handle.controller, kind: handle.kind, specialist: task.specialist?.id ?? null });
    task.model = handle.model;
    task.dispatch_status = handle.kind === 'cipher-claw' ? 'CLAW_SESSION_STARTING' : 'CLOUD_SESSION_STARTING';
    writeTask(task);
    return;
  }
  if (!handle.pid) {
    task.status = 'FAILED';
    task.dispatch_status = 'SPAWN_FAILED';
    addHistory(task, 'SPAWN_FAILED', { model: st.model });
    writeTask(task);
    return;
  }
  active.set(id, {
    pid: handle.pid,
    child: handle.child,
    model: handle.model,
    kind: handle.kind || st.kind || 'opencode',
    specialist: task.specialist?.id ?? null,
  });
  task.pid = handle.pid;
  task.model = handle.model;
  task.dispatch_status = 'SESSION_STARTING';
  writeTask(task);
}

function pidAlive(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (e) {
    // EPERM means the process exists but is not ours to signal.
    return e?.code === 'EPERM';
  }
}

/**
 * RELEASE THE SLOT OF AN INTERRUPTED SPECIALIST.
 *
 * MEASURED (2026-11-18, L3 scenario S3): a specialist killed mid-task left
 * its Resource-Admission slot held. The next attempt was refused with
 * PENDING_RESOURCE_ADMISSION, the goal waited for a slot that was never going
 * to be released, and the run exhausted on its time budget. One killed
 * specialist wedged every later delegation.
 *
 * A specialist whose process is gone is not an active session. It is an
 * INTERRUPTED task: recorded as failed, with the reason, and its slot
 * released so the recovery attempt can be admitted.
 */
function reconcileStaleSessions() {
  const released = [];
  for (const [id, t] of [...active.entries()]) {
    if (!t || !t.pid) continue;
    if (pidAlive(t.pid)) continue;
    // Record the failure on the REAL task record. The run handle has no id
    // and no task fields, so writing the handle produced DIR/undefined.json
    // while the interrupted task's own file kept looking RUNNING - found by
    // the L3 S3 re-verify test (2026-11-20). The slot release itself was
    // correct from 9ced0b7 and is unchanged.
    //
    // A task the operator already CANCELLED (or that reached a terminal
    // state another way) keeps that state: its handle may still sit in
    // active with a dying pid, and SPECIALIST_INTERRUPTED must never
    // overwrite a terminal verdict with a different story.
    const task = readTask(id);
    if (task && !['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
      task.status = 'FAILED';
      task.dispatch_status = 'SPECIALIST_INTERRUPTED';
      task.error = 'SPECIALIST_TERMINATED';
      task.error_detail = `the specialist process ${t.pid} is gone; the slot is released`;
      task.completed_at = now();
      addHistory(task, 'SPECIALIST_INTERRUPTED', { pid: t.pid });
      writeTask(task);
    }
    active.delete(id);
    released.push({ id, pid: t.pid });
  }
  return released;
}

// TEST SEAM (L3 obstacle scenarios). Nothing in production imports this; it
// exists so tests can replay the exact defect class S3 measured - a watcher
// kill of a dispatched specialist - against the REAL reconcile path, the REAL
// admission policy and REAL task records, instead of re-implementing that
// logic inside the test and proving nothing.
export function l3ObstacleSeam() {
  return {
    registerActive(id, pid) {
      active.set(String(id), { pid: Number(pid), child: null, model: 'l3-test-probe', kind: 'opencode' });
    },
    activeCount() { return active.size; },
    reconcile: reconcileStaleSessions,
  };
}

export async function create({
  objective,
  specialist,
  project_root: projectRoot = null,
  acceptance_criteria: acceptance = [],
  constraints = [],
  permissions = {},
  context = '',
  evidence_paths: evidencePathsInput = undefined,
  delegations = [],
  seat = null,
  job = null,
} = {}, { localHelperCapability = false, readEvidence = null, runHelper = runLocalHelper } = {}) {
  const body = String(objective || '').trim();
  if (!body) return { ok: false, error: 'OBJECTIVE_REQUIRED' };
  if (body.length > 4000) return { ok: false, error: 'OBJECTIVE_TOO_LONG' };
  const specialistId = String(specialist || '').trim();
  if (!specialistId) return { ok: false, error: 'SPECIALIST_REQUIRED' };
  if (isLocalHelper(specialistId) && !localHelperCapability) return { ok: false, error: 'LOCAL_HELPER_REQUIRES_NARROW_CAPABILITY' };
  if (localHelperCapability && !isLocalHelper(specialistId)) return { ok: false, error: 'LOCAL_HELPER_ROLE_REQUIRED' };
  const catalog = await specialistCatalog();
  const selected = catalog.find((s) => s.id.toLowerCase() === specialistId.toLowerCase());
  if (!selected) {
    return { ok: false, error: 'SPECIALIST_NOT_AUTHORIZED', detail: `available: ${catalog.map((s) => s.id).join(', ') || 'none'}` };
  }
  const localHelper = isLocalHelper(selected.id);
  if (localHelper && Object.keys(permissions || {}).length > 0) {
    return { ok: false, error: 'LOCAL_HELPER_PERMISSION_OVERRIDE_UNSUPPORTED' };
  }
  if (localHelper && typeof context !== 'string') {
    return { ok: false, error: 'LOCAL_HELPER_CONTEXT_MUST_BE_TEXT' };
  }
  // A seat is a LOCAL engine endpoint on this machine. An external specialist
  // has its own route and its own egress statement; naming a seat there would
  // be a second, undeclared route.
  if (!localHelper && (seat || job)) {
    return { ok: false, error: 'SEAT_REQUIRES_LOCAL_HELPER' };
  }
  if (localHelper && seat != null && typeof seat !== 'string') {
    return { ok: false, error: 'LOCAL_HELPER_SEAT_MUST_BE_TEXT' };
  }
  if (localHelper && job != null && typeof job !== 'string') {
    return { ok: false, error: 'LOCAL_HELPER_JOB_MUST_BE_TEXT' };
  }
  if (!localHelper && typeof context === 'string' && context.length > 0) {
    return { ok: false, error: 'EXTERNAL_CONTEXT_REQUIRES_SEPARATE_DISCLOSURE' };
  }
  if (localHelper) {
    const validation = validateLocalHelperPayload({ objective: body, context, acceptance_criteria: acceptance, constraints });
    if (!validation.ok) return validation;
  }
  let evidencePaths = [];
  if (localHelper && projectRoot) {
    const evidenceValidation = validateLocalHelperEvidencePaths(evidencePathsInput);
    if (!evidenceValidation.ok) return evidenceValidation;
    if (typeof readEvidence !== 'function') return { ok: false, error: 'PROJECT_EVIDENCE_READER_UNAVAILABLE' };
    evidencePaths = evidenceValidation.paths;
  } else if (localHelper && Array.isArray(evidencePathsInput) && evidencePathsInput.length) {
    return { ok: false, error: 'PROJECT_ROOT_REQUIRED_FOR_EVIDENCE_PATHS' };
  }
  const root = localHelper
    ? (projectRoot ? registeredProjectRootState(projectRoot) : { requested: null, allowed: true, reason: 'NO_PROJECT_EVIDENCE_REQUESTED' })
    : await projectRootState(projectRoot);
  if (!root.allowed) return { ok: false, error: root.reason, project_root: root.requested };
  const id = `child-${crypto.randomUUID()}`;
  const workspace = localHelper ? null : (root.requested || path.join(WORKSPACE_ROOT, id));
  if (!localHelper && !root.requested) fs.mkdirSync(workspace, { recursive: true });
  const adapterStatus = await adapterState(selected.id);
  // CipherHome-isolated child workspaces get a narrow, pre-authorized tool
  // policy so a Resident-created task can read/write its own mission files
  // without an interactive permission prompt. Registered projects outside
  // CipherHome do not get this default.
  const taskPermissions = localHelper
    ? { execution: 'ADVISORY_ONLY', filesystem: 'NONE', network: 'NONE', tools: 'NONE', memory: 'NONE' }
    : {
        filesystem: 'WORKSPACE_ONLY',
        // The specialist's OWN TOOLS have no network. This is NOT a claim that
        // the mission is offline: the inference request reaches the provider.
        network: 'NONE',
        network_scope: 'SPECIALIST_TOOLS_ONLY',
        tools: 'OPERATOR_APPROVED_ONLY',
        spending: 'NO_PAID_PROVIDER_WITHOUT_APPROVED_BUDGET',
        mutation: 'NO_CONCURRENT_MUTATION_OF_ANOTHER_WORKER_TREE',
        // The declared inference-provider egress, and everything else that is
        // prohibited. A receipt that says "network: NONE" and nothing else
        // reads as offline execution, which it is not.
        inference_egress: adapter.providerFor(selected.model_route || adapter.modelFor(selected.id)) || null,
        // `inference_egress: null` means LOCAL, and the record says so in
        // words as well: a null alone can be read as "unknown".
        // THE INFERENCE STATEMENT COMES FROM THE ROUTE LAYER.
        // A kind check here could only say LOCAL or EXTERNAL, and for the
        // cloud lane that would be a FALSE egress claim: the route runs a
        // deterministic in-process provider and nothing leaves the
        // machine. The journal has to be able to answer "did this leave
        // the machine?" from the record alone.
        inference: adapterStatus.inference || 'EXTERNAL_PROVIDER_EGRESS',
        prohibited_destinations: 'every external destination except the authorised inference provider named in inference_egress',
        ...permissions,
      };
  if (!localHelper && (!root.requested || root.scope === 'CIPHER_HOME' || root.scope === 'HEALTHY_MISSION_ROOT') && taskPermissions.auto_approve_tools === undefined) {
    taskPermissions.auto_approve_tools = true;
    taskPermissions.policy_source = 'CIPHER_HOME_ISOLATED_WORKSPACE_DEFAULT';
  }
  const acceptanceList = Array.isArray(acceptance) ? acceptance.map(String).filter(Boolean) : [];
  if (!acceptanceList.length) return { ok: false, error: 'ACCEPTANCE_CRITERIA_REQUIRED' };
  if (acceptanceList.length > 20) return { ok: false, error: 'TOO_MANY_ACCEPTANCE_CRITERIA' };
  // BOUNDED SUBTASK REQUESTS.
  // A delegation request is a small, explicit work item for a counterpart
  // route. It is validated at this boundary so a malformed request is
  // refused here instead of travelling into a lane and coming back as an
  // unexplained failure.
  const delegationRequests = [];
  if (delegations !== undefined && delegations !== null) {
    if (!Array.isArray(delegations) || delegations.length > 5) return { ok: false, error: 'DELEGATION_REQUEST_INVALID' };
    for (const request of delegations) {
      const requestObjective = String(request && request.objective ? request.objective : '').trim();
      const requestAcceptance = Array.isArray(request && request.acceptance_criteria)
        ? request.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean)
        : [];
      if (!requestObjective || !requestAcceptance.length) return { ok: false, error: 'DELEGATION_REQUEST_INVALID' };
      delegationRequests.push({
        tier: String(request.tier || '').trim() || null,
        specialist: request.specialist ? String(request.specialist).trim() : null,
        objective: requestObjective,
        acceptance_criteria: requestAcceptance.slice(0, 20),
      });
    }
  }
  if (localHelper && delegationRequests.length) return { ok: false, error: 'LOCAL_HELPER_DELEGATION_UNSUPPORTED' };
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
    workspace_scope: localHelper
      ? (projectRoot ? 'LOCAL_READ_ONLY_OPERATOR_SELECTED_PROJECT_EVIDENCE' : 'LOCAL_READ_ONLY_SUPPLIED_CONTEXT')
      : (root.scope || 'CIPHER_HOME_ISOLATED'),
    permissions: taskPermissions,
    acceptance_criteria: acceptanceList,
    constraints: Array.isArray(constraints) ? constraints.map(String).filter(Boolean).slice(0, 20) : [],
    delegations: delegationRequests,
    attribution: localHelper
      ? { author: selected.id, resident_role: 'parent_verifier', shared_model: true, independent_model: false }
      : { author: selected.id, resident_role: 'orchestrator', not_resident_authored: true },
    adapter: adapterStatus,
    result: null,
    verification: null,
    history: [],
  };
  if (localHelper) {
    task.project_name = root.project_name || null;
    task.evidence_paths = evidencePaths;
    // The seat or job the operator named, recorded ON THE TASK so the receipt,
    // the task view and the dispatch all read the same request.
    task.seat = seat ? String(seat).trim() : null;
    task.job = job ? String(job).trim() : null;
    task.context_bytes = Buffer.byteLength(context, 'utf8');
    task.context_sha256 = crypto.createHash('sha256').update(context).digest('hex');
  }
  addHistory(task, 'CREATED', { adapter_available: adapterStatus.available, model: adapterStatus.model, local_helper: localHelper });
  if (!adapterStatus.available) addHistory(task, 'DISPATCH_PENDING', adapterStatus.reason);
  writeTask(task);
  if (adapterStatus.available) {
    // Return the queued task immediately; the child runs independently and the
    // task file is updated as the session is acknowledged and completed.
    startDispatch(id, localHelper ? { context, readEvidence, runHelper } : '').catch((e) => {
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

// A separate Authority surface makes a standing local-helper grant incapable
// of authorizing the legacy external OpenCode execution route.
export async function createLocalHelper({
  role,
  objective,
  context = '',
  project_root: projectRoot = null,
  evidence_paths: evidencePaths = undefined,
  acceptance_criteria: acceptance = [],
  constraints = [],
  seat = null,
  job = null,
} = {}, { readEvidence = null, runHelper = runLocalHelper } = {}) {
  const selectedRole = String(role || '').trim();
  if (!isLocalHelper(selectedRole)) return { ok: false, error: 'LOCAL_HELPER_ROLE_UNAVAILABLE' };
  return create({
    specialist: selectedRole,
    objective,
    context,
    project_root: projectRoot,
    evidence_paths: evidencePaths,
    acceptance_criteria: acceptance,
    constraints,
    seat,
    job,
    permissions: {},
  }, { localHelperCapability: true, readEvidence, runHelper });
}

export async function cancel(id, reason = 'operator_cancelled') {
  const task = readTask(id);
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
    return { ok: true, task, note: 'terminal_state_unchanged' };
  }
  const running = active.get(id);
  if (LOCAL_CONTROLLER_KINDS.has(running?.kind)) running.controller?.abort(new Error('local helper cancelled'));
  // THE CLAW IS STOPPED THROUGH ITS OWN CONTROLLER. It has no pid, so a
  // pid-only cancel would return "ok" and leave the loop running - and a run
  // that keeps going after a cancel is exactly how a cancelled task ends up
  // reporting COMPLETE.
  else if (running?.kind === 'cipher-claw') adapter.cancel(id, running);
  // THE CLOUD LANE IS IN-PROCESS AND HAS NO PID, so it is stopped through
  // its own controller. A pid-only cancel would report success and leave
  // the mission running - the same defect class the Claw had.
  else if (running?.kind === 'cipher-cloud') adapter.cancel(id, running);
  else if (running?.pid) adapter.cancel(id, running);
  // A CANCELLED TASK HOLDS NO SLOT. cancel() terminates the process, so the
  // handle left in `active` was a dead weight that admission still counted -
  // an operator who cancelled and immediately retried was refused with
  // RESOURCE_ADMISSION_SESSION_LIMIT until some later dispatch happened to
  // reconcile. MEASURED 2026-11-20 (mission-dispatch cancel-retry test):
  // the retry sat PENDING_RESOURCE_ADMISSION behind a cancelled task's own
  // handle. Same wedge class 9ced0b7 fixed for interrupted specialists.
  if (running) active.delete(id);
  task.status = 'CANCELLED';
  task.dispatch_status = 'CANCELLED';
  task.cancelled_at = now();
  addHistory(task, 'CANCELLED', { reason: String(reason || 'operator_cancelled'), pid: running?.pid ?? null, kind: running?.kind ?? null, session_id: task.session_id ?? null });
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
  const task = reconcileLocalTask(readTask(id));
  if (!task) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
  if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) return task;
  const deadline = Date.now() + Math.max(5000, Math.min(300000, Number(timeoutMs) || 180000));
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, Math.max(250, Math.min(5000, Number(pollMs) || 1000))));
    const t = reconcileLocalTask(readTask(id));
    if (!t) return { ok: false, error: 'DELEGATION_NOT_FOUND', id };
    if (['COMPLETE', 'FAILED', 'CANCELLED'].includes(t.status)) return t;
  }
  const latest = readTask(id);
  return { ...(latest || task), wait_status: 'TIMEOUT' };
}
