import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deviceState } from '../caps/device-state.mjs';
import { hardware, devEnvironment } from './env.mjs';
import { detectProject, status as gitStatus } from './git.mjs';
import { authorityState, processes, ports } from './runtime.mjs';
import { organs } from '../../engine/admission.mjs';
import { supervisorState } from '../../engine/supervisor.mjs';
import { loadIdentity } from '../../identity.mjs';
import { senses as sensesState } from '../../capabilities/state.mjs';
import { CIPHER_HOME, COVERT_VISION_EXE, PORT, VERSION } from '../../config.mjs';
import { homePath } from '../../home.mjs';
import { readJson, readJsonl } from '../../store.mjs';
import * as memory from '../../memory.mjs';
import * as tasks from '../../tasks.mjs';
import * as mesh from './mesh.mjs';
import * as storage from './storage.mjs';
import * as godot from '../caps/godot.mjs';
import * as delegation from '../../delegation/broker.mjs';
import { CERTIFIED_BUILD_ID, CERTIFIED_BINARY_SHA256 } from '../../engine/certified-identity.mjs';
import { actorWorker } from './assignment.mjs';

// The Cipher Workstation Awareness Contract.
//
// A bounded, structured, refreshable statement of what Cipher actually is and
// actually has, right now — NOT a system prompt. Every section carries an
// explicit availability (AVAILABLE | UNAVAILABLE | UNKNOWN | DENIED |
// NOT_AUTHORIZED) and probes fail into the section instead of being omitted
// or invented. Awareness is input to reasoning; it is never itself authority.

// Registered projects are an explicit scope, never a directory scan. The
// operator may edit E:\CipherHome\state\projects.json; otherwise the
// built-in registration applies.
export function registeredProjects() {
  const saved = readJson(homePath('state', 'projects.json'), null);
  const projects = Array.isArray(saved?.projects)
    ? saved.projects.map((p) => (typeof p === 'string' ? p : p?.path)).filter(Boolean)
    : [];
  return { source: saved ? path.join(CIPHER_HOME, 'state', 'projects.json') : 'no project registry file', projects };
}

// Cached project metadata from the discovery registry. Live git probes across
// every registered repository are too slow for a per-turn projection (one
// observed projection took 159 s); the Resident can ask git_status for a
// specific repository when it needs present-tense metadata.
export function cachedProjectMetadata() {
  const saved = readJson(homePath('state', 'projects.json'), null);
  const byPath = new Map();
  for (const p of Array.isArray(saved?.projects) ? saved.projects : []) {
    if (!p || typeof p !== 'object' || !p.path) continue;
    byPath.set(path.resolve(String(p.path)).toLowerCase(), {
      project: p,
      git: p.git || null,
      build_system: Array.isArray(p.build_systems) ? p.build_systems[0] ?? null : null,
      generated_at: saved?.generated_at ?? null,
    });
  }
  return { source: saved ? path.join(CIPHER_HOME, 'state', 'projects.json') : 'no project registry file', generated_at: saved?.generated_at ?? null, byPath };
}

function homeDirState() {
  const dirs = ['identity', 'memory', 'journal', 'tasks', 'state', 'documents', 'scratchpad', 'sandbox'];
  const out = {};
  let present = 0;
  for (const d of dirs) {
    const ok = fs.existsSync(path.join(CIPHER_HOME, d));
    if (ok) present++;
    out[d] = ok ? 'AVAILABLE' : 'UNAVAILABLE';
  }
  return { root: CIPHER_HOME, availability: present === dirs.length ? 'AVAILABLE' : 'UNAVAILABLE', dirs: out, present, expected: dirs.length };
}

export async function contract({ fresh = false } = {}) {
  const reg = registeredProjects();
  const [hw, dev, auth, meshState, d, proc, port] = await Promise.all([
    hardware({ fresh }).catch((e) => ({ availability: 'UNKNOWN', error: String(e?.message || e) })),
    devEnvironment({ fresh }).catch((e) => ({ availability: 'UNKNOWN', error: String(e?.message || e) })),
    Promise.resolve(authorityState()).catch((e) => ({ availability: 'UNKNOWN', error: String(e?.message || e) })),
    mesh.meshState().catch((e) => ({ availability: 'UNKNOWN', error: String(e?.message || e) })),
    deviceState({ fresh }).catch((e) => null),
    processes().catch(() => ({ availability: 'UNKNOWN', error: 'probe failed', count: null, top: [] })),
    ports().catch(() => ({ availability: 'UNKNOWN', error: 'probe failed', count: null, ports: [] })),
  ]);

  // ---- MACHINE ----------------------------------------------------------
  const machine = d
    ? {
        availability: 'AVAILABLE',
        hostname: d.host,
        os: d.platform,
        release: d.release,
        arch: os.arch(),
        uptime_s: d.uptime_s,
        cpu: d.cpu,
        mem: d.mem,
        disks: d.disks,
        gpu: hw?.gpu ?? null,
        network: hw?.network ?? null,
        user: os.userInfo ? os.userInfo().username : null,
      }
    : { availability: 'UNKNOWN', error: 'device state probe failed' };
  let storageHealth = null;
  try {
    storageHealth = await storage.storageHealth({ fresh });
  } catch (e) {
    storageHealth = { schema: 'cipher-storage-health/1', ts: new Date().toISOString(), probe_errors: [String(e?.message || e)], disks: [], volumes: [], stale: false };
  }

  // ---- DEVELOPMENT ENVIRONMENT (tool registry) ---------------------------
  let godotState = null;
  try {
    godotState = await Promise.race([
      godot.version(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('GODOT_PROBE_TIMEOUT')), 5000)),
    ]);
  } catch (e) {
    godotState = { ok: false, availability: 'UNKNOWN', error: String(e?.message || e) };
  }
  const development_environment = {
    availability: dev?.availability === 'AVAILABLE' ? 'AVAILABLE' : 'UNKNOWN',
    note: 'Measured tool probes; installed, registered, authorized, available and verified-executable are distinct states. A missing tool is reported MISSING, never assumed.',
    tools: dev?.tools ?? dev ?? null,
    godot: godotState,
    toolchain_inventory: '/api/workstation/toolchain',
    working_directory: process.cwd(),
  };

  // ---- PROJECTS (registered scope only) ----------------------------------
  const projects = [];
  const projectCache = cachedProjectMetadata();
  for (const dir of reg.projects) {
    try {
      const cached = projectCache.byPath.get(path.resolve(dir).toLowerCase());
      const det = cached ? null : detectProject({ dir });
      const g = cached?.git || null;
      projects.push({
        path: cached?.project?.path || det?.dir || dir,
        build_system: cached?.build_system ?? det?.primary ?? null,
        systems: cached?.project?.build_systems ?? det?.systems ?? null,
        repo: g?.repo
          ? { branch: g.branch, head: g.head, dirty: g.dirty, changes: g.changes, remote: g.remote ?? null, source: 'cached project registry', observed_at: cached.generated_at }
          : { availability: 'UNKNOWN', error: 'NOT_IN_PROJECT_CACHE; use git_status for live state', source: 'cached project registry', observed_at: projectCache.generated_at },
      });
    } catch (e) {
      projects.push({ path: dir, repo: { availability: 'UNKNOWN', error: String(e?.message || e) } });
    }
  }
  const projectsSection = {
    availability: projects.length ? 'AVAILABLE' : 'UNAVAILABLE',
    registry_source: reg.source,
    projects,
  };

  // ---- SENSES / ORGANS ----------------------------------------------------
  const organState = organs();
  let supervisor = null;
  try {
    supervisor = supervisorState();
  } catch {
    supervisor = null;
  }
  const sensesSection = {
    availability: 'AVAILABLE',
    brain: {
      architecture: 'certified Covert Engine (post-B5) governed /v1/chat',
      supervisor: supervisor
        ? { running: supervisor.running, ready: supervisor.ready, pid: supervisor.pid, reason: supervisor.reason, restarts: supervisor.restarts, endpoint: supervisor.endpoint }
        : { availability: 'UNKNOWN', error: 'supervisor state unreadable' },
    },
    eyes: {
      organ: organState.vision,
      cli: COVERT_VISION_EXE,
      cli_present: fs.existsSync(COVERT_VISION_EXE) ? 'AVAILABLE' : 'UNAVAILABLE',
      admission: 'Resource Admission enforced inside covert-vision before every inference (no bypass); refusals surface as NOT_ADMITTED',
      authority: 'observe-only: no click/type/execute/apply/authorize',
    },
    ears: organState.audio,
    voice: { admitted: true, engine: 'windows-sapi' },
    vision_mode: (() => {
      try {
        return sensesState().vision?.mode ?? 'UNKNOWN';
      } catch {
        return 'UNKNOWN';
      }
    })(),
  };

  // ---- CURRENT PROJECT / AUTHORIZED ROOTS ---------------------------------
  const actor = actorWorker();
  const actorOwned = new Set(
    (meshState?.assignments || [])
      .filter((a) => String(a.status || '').toUpperCase() === 'ACTIVE' && String(a.owner || '').toLowerCase() === actor.toLowerCase())
      .map((a) => String(a.project || '').toLowerCase()),
  );
  const mutationRoots = [CIPHER_HOME, ...reg.projects.filter((p) => actorOwned.has(path.basename(p).toLowerCase()))];
  const current_project = {
    availability: projects.length ? 'AVAILABLE' : 'UNAVAILABLE',
    working_directory: process.cwd(),
    observed_project_roots: reg.projects,
    mutation_authorized_roots: mutationRoots,
    note: 'Observed registry scope is not ownership. Only CipherHome and projects with an ACTIVE owner=' + actor + ' assignment are mutation-authorized; the assignment gate and Authority still apply.',
  };

  let delegationSummary = null;
  try { delegationSummary = await delegation.summary(); } catch (e) { delegationSummary = { availability: 'UNKNOWN', error: String(e?.message || e) }; }

  // ---- WORKER MESH --------------------------------------------------------
  const worker_mesh = {
    availability: meshState?.availability ?? 'UNKNOWN',
    error: meshState?.error ?? null,
    policy: meshState?.policy ?? null,
    worker_count: meshState?.workers ? Object.keys(meshState.workers).length : null,
    workers: meshState?.workers ?? null,
    assignments: meshState?.assignments ?? null,
    cipher_role: 'local coordinator: reads status/assignments, reports own status; never reassigns or self-grants mutation authority',
  };

  // ---- RECENT TOOL / MISSION EVIDENCE -------------------------------------
  let recentToolResults = [];
  try {
    recentToolResults = readJsonl(homePath('state', 'evidence', 'ledger.jsonl'), 120)
      .filter((e) => ['resident_tool', 'action_receipt', 'mission_receipt'].includes(e.kind))
      .slice(-8)
      .map((e) => ({ ts: e.ts, kind: e.kind, tool: e.tool || e.capability || e.mission || null, ok: e.ok ?? null, error: e.error ?? null, receipt_id: e.receipt_id ?? e.id ?? null }));
  } catch { /* no evidence is reported as an empty list, not invented */ }
;

  // ---- PERSISTENCE --------------------------------------------------------
  let memorySummary = null;
  try {
    memorySummary = memory.memorySummary();
  } catch {
    memorySummary = null;
  }
  let openTasks = null;
  try {
    openTasks = tasks.openTasks().length;
  } catch {
    openTasks = null;
  }
  let identity = null;
  try {
    identity = loadIdentity();
  } catch {
    identity = null;
  }
  const persistence = {
    availability: 'AVAILABLE',
    home: homeDirState(),
    identity: identity ? { id: identity.id, name: identity.name, born: identity.born } : { availability: 'UNKNOWN' },
    memory_records: memorySummary ?? { availability: 'UNKNOWN' },
    open_tasks: openTasks,
    survives_restart: 'identity/memory/journal/tasks/state live under E:\\CipherHome and are not tied to process lifetime',
  };

  // ---- GOVERNANCE ---------------------------------------------------------
  const governance = {
    availability: 'AVAILABLE',
    authority: auth ?? { availability: 'UNKNOWN' },
    capability_policy: { 0: 'read — free', 1: 'action — requires operator grant or per-call approval', 2: 'destructive — explicit per-call approval, never standing' },
    operator: meshState?.operator ?? { id: 'nomad', authority: 'FINAL' },
    memory_is_not_authorization: true,
    credential_refs: [],
    note: 'Credential secret values never appear here, in the UI, in model context, or in logs.',
  };

  // ---- RESOURCES (pressure classification from live probes) ---------------
  const mem = d?.mem ?? {};
  const memUsedPct = mem.used_pct ?? null;
  let resourcePressure = 'UNKNOWN';
  if (memUsedPct !== null) {
    if (memUsedPct >= 95) resourcePressure = 'CRITICAL';
    else if (memUsedPct >= 85) resourcePressure = 'HIGH';
    else if (memUsedPct >= 70) resourcePressure = 'ELEVATED';
    else resourcePressure = 'NORMAL';
  }
  const resources = {
    availability: d ? 'AVAILABLE' : 'UNKNOWN',
    cpu: { ...d?.cpu, loadavg: d?.loadavg },
    memory: mem,
    gpu: hw?.gpu ?? { availability: 'UNKNOWN' },
    disks: d?.disks ?? [],
    pressure: resourcePressure,
    observed_at: new Date().toISOString(),
  };

  // ---- STORAGE heavy-workload eligibility per volume -----------------------
  const storageEligibility = (storageHealth.volumes || []).map((v) => ({
    letter: v.letter,
    classification: v.classification,
    heavy_write_eligibility: v.classification === 'HEALTHY'
      ? 'PERMITTED'
      : v.classification === 'DEGRADED' ? 'RESTRICTED' : 'GATED_UNKNOWN',
  }));

  // ---- WORKER heartbeat freshness ------------------------------------------
  const workerHeartbeats = Object.fromEntries(
    Object.entries(meshState?.workers || {}).map(([id, w]) => {
      const age = w.lastSeenAt ? Date.now() - Date.parse(w.lastSeenAt) : null;
      return [id, {
        status: w.status ?? 'UNKNOWN',
        mesh_online: w.mesh_online ?? false,
        last_seen_age_s: age !== null ? Math.round(age / 1000) : null,
      }];
    }),
  );

  // ---- PROJECT source/freshness + accepted checkpoint ----------------------
  let latestMission = null;
  try {
    const receipts = readJsonl(homePath('state', 'evidence', 'ledger.jsonl'), 200)
      .filter((e) => e.kind === 'mission_receipt')
      .slice(-1);
    if (receipts.length) latestMission = receipts[0];
  } catch { /* deterministic: no mission receipts = UNAVAILABLE */ }
  for (const p of projects) {
    p.source = 'cached project registry (discovery metadata)';
    p.freshness = projectCache.generated_at ? 'CACHED' : 'UNKNOWN';
    if (latestMission && p.repo?.head && latestMission.head === p.repo.head) {
      p.latest_accepted_checkpoint = { receipt_id: latestMission.receipt_id ?? latestMission.id, ts: latestMission.ts };
    }
  }

  // ---- MODELS AND RUNTIMES --------------------------------------------------
  const engineListening = (port?.ports || []).some((p) => p.port === 8788 || String(p).includes('8788'));
  const models_and_runtimes = {
    availability: 'AVAILABLE',
    certified_engine: {
      runtime: 'Covert Engine (post-B5)',
      build_id: CERTIFIED_BUILD_ID,
      running: engineListening,
      endpoint: 'http://127.0.0.1:8788',
      provider: 'local',
    },
    vision_organ: {
      runtime: 'llama.cpp Vulkan (b11829)',
      running: false,
      endpoint: null,
      provider: 'local',
      note: 'admission-gated; frozen at Qwen35 candidate 4038553',
    },
    model_artifacts: {
      volumes: ['L:\\models', 'E:\\models'],
      provider: 'local files',
      running: false,
    },
    unsloth_python: {
      runtime: 'Python 3.13.14 (E:\\Unsloth-Python-31314-runtime-lab)',
      running: false,
      provider: 'local',
    },
  };

  // ---- MAINTENANCE (read-only actionable conditions) ------------------------
  const maintenance = [];
  for (const v of storageHealth.volumes || []) {
    const freePct = v.total_bytes > 0 ? Math.round((v.free_bytes / v.total_bytes) * 100) : null;
    if (freePct !== null && freePct < 10) maintenance.push({ condition: 'LOW_DISK', detail: `${v.letter} has ${freePct}% free` });
    if (v.classification === 'DEGRADED') maintenance.push({ condition: 'DEGRADED_STORAGE', detail: `${v.letter} maps to a degraded physical disk` });
  }
  for (const [id, hb] of Object.entries(workerHeartbeats)) {
    if (hb.last_seen_age_s !== null && hb.last_seen_age_s > 600) maintenance.push({ condition: 'STALE_WORKER', detail: `${id} last seen ${hb.last_seen_age_s}s ago` });
  }
  if (supervisor && !supervisor.ready) maintenance.push({ condition: 'ENGINE_NOT_READY', detail: `certified engine not ready: ${supervisor.reason || 'unknown'}` });
  // maintenance is always available — it's derived from other blocks

  // ---- AUTHORITY STATE (per-capability visibility/authorization) ------------
  const authority_state = {
    availability: 'AVAILABLE',
    policy: { 0: 'read', 1: 'action', 2: 'destructive' },
    standing_grants: (auth?.granted_capabilities || []).map((g) => g.capability),
    recent_denials: (auth?.denied_capabilities || []).slice(0, 10).map((d) => ({
      capability: d.capability, reason: d.reason, at: d.at,
    })),
    vocabulary: ['EXISTS', 'VISIBLE', 'AUTHORIZED', 'GATED', 'UNAVAILABLE'],
    note: 'Awareness of a capability NEVER implies permission to use it.',
  };

  // ---- RUNTIME (processes / ports / owned services) ------------------------
  const runtime = {
    availability: (proc?.availability === 'AVAILABLE' && port?.availability === 'AVAILABLE') ? 'AVAILABLE' : 'UNKNOWN',
    processes: proc?.availability === 'AVAILABLE'
      ? { count: proc.count, top: (proc.top || []).slice(0, 5) }
      : { error: proc?.error || 'probe failed' },
    ports: port?.availability === 'AVAILABLE'
      ? { count: port.count, listening: (port.ports || []).slice(0, 10) }
      : { error: port?.error || 'probe failed' },
    owned_services: {
      cipher_daemon: { listening: PORT, identity: identity?.id ?? null },
      covert_engine: {
        port: 8788,
        build_id: CERTIFIED_BUILD_ID,
        running: supervisor?.running ?? false,
        ready: supervisor?.ready ?? false,
      },
    },
  };

  // ---- PROVENANCE (Cipher's own source + engine identity) ------------------
  let ownRepo = null;
  try {
    const selfDir = path.resolve(import.meta.dirname || '.', '..', '..', '..');
    const g = await gitStatus({ repo: selfDir });
    ownRepo = g?.ok
      ? { branch: g.branch, head: g.head, dirty: g.dirty, remote: g.remote ?? null }
      : { availability: 'UNKNOWN', error: g?.error || 'git probe failed' };
  } catch (e) {
    ownRepo = { availability: 'UNKNOWN', error: String(e?.message || e) };
  }
  const provenance = {
    availability: ownRepo ? 'AVAILABLE' : 'UNKNOWN',
    pc_manager: ownRepo,
    certified_engine: {
      build_id: CERTIFIED_BUILD_ID,
      binary_sha256: CERTIFIED_BINARY_SHA256,
      note: 'Cipher inference terminates in this certified binary — hash-verified at boot by the identity gate',
    },
    vision_candidate: 'Qwen3.5-2B-Uncensored (frozen; resource-gated; see Qwen35 lane evidence)',
  };

  // ---- MISSION STATE (latest mission receipt from evidence ledger) ---------
  let mission_state = { availability: 'UNAVAILABLE', reason: 'no mission receipts found' };
  try {
    const receipts = readJsonl(homePath('state', 'evidence', 'ledger.jsonl'), 200)
      .filter((e) => e.kind === 'mission_receipt')
      .slice(-1);
    if (receipts.length) {
      const r = receipts[0];
      mission_state = {
        availability: 'AVAILABLE',
        mission: r.mission ?? r.capability ?? 'unnamed',
        project: r.project ?? null,
        head: r.head ?? null,
        branch: r.branch ?? null,
        verification: r.verification ?? null,
        ts: r.ts,
        receipt_id: r.receipt_id ?? r.id,
      };
    }
  } catch (e) {
    mission_state = { availability: 'UNKNOWN', error: String(e?.message || e) };
  }
  mission_state.open_tasks = openTasks;
  mission_state.recent_tool_results = recentToolResults;

  // ---- PROJECT STORAGE ADMISSION (per-project, deterministic) --------------
  let storageProj = null;
  try {
    storageProj = await storage.storageHealth({ fresh });
  } catch { /* storage block already handles probe failure */ }
  if (storageProj && storageProj.volumes?.length) {
    for (const p of projects) {
      const letter = (p.path || '').match(/^([A-Za-z]:)/)?.[1];
      if (!letter) continue;
      const vol = storageProj.volumes.find((v) => v.letter.toUpperCase() === letter.toUpperCase());
      if (vol) {
        p.storage_class = vol.classification;
        p.physical_disks = vol.backing_models ?? [];
        p.build_admission = storage.storageAdmission(vol.classification, 'BUILD_HEAVY').verdict;
      } else {
        p.storage_class = 'UNKNOWN';
        p.build_admission = 'GATED_UNKNOWN';
      }
    }
  }

  return {
    schema: 'cipher-workstation-awareness-contract/1',
    ts: new Date().toISOString(),
    cipher_version: VERSION,
    machine,
    storage: {
      schema: storageHealth.schema,
      ts: storageHealth.ts,
      stale: storageHealth.stale,
      disks: (storageHealth.disks || []).map((d) => ({
        index: d.index, model: d.model, classification: d.classification,
        reasons: (d.reasons || []).slice(0, 3),
      })),
      volumes: (storageHealth.volumes || []).map((v) => ({
        letter: v.letter, classification: v.classification,
        physical_disk_indices: v.physical_disk_indices,
        free_bytes: v.free_bytes, total_bytes: v.total_bytes,
      })),
      probe_errors: storageHealth.probe_errors,
      heavy_write_eligibility: storageEligibility,
    },
    development_environment,
    projects: projectsSection,
    resources,
    runtime,
    provenance,
    models_and_runtimes,
    maintenance,
    authority_state,
    senses: sensesSection,
    worker_mesh,
    delegation: delegationSummary,
    current_project,
    mission_state,
    persistence,
    governance,
  };
}

// A bounded prose rendering of the contract for chat replies. Deterministic —
// the same contract state always produces the same summary.
export function summarize(c) {
  if (!c) return 'My workstation contract is not built yet.';
  const m = c.machine ?? {};
  const mem = m.mem ?? {};
  const readyTools = c.development_environment?.tools
    ? Object.values(c.development_environment.tools).filter((t) => t?.availability === 'AVAILABLE').length
    : null;
  const sensesBits = [];
  const brain = c.senses?.brain?.supervisor;
  sensesBits.push(`brain ${brain ? (brain.ready ? 'READY (certified engine)' : `starting (${brain.reason || 'not ready'})`) : 'UNKNOWN'}`);
  sensesBits.push(`eyes ${c.senses?.eyes?.organ?.admitted ? 'READY (R1 organ, admission-gated)' : `OFF (${c.senses?.eyes?.organ?.reason || 'unavailable'})`}`);
  const godot = c.development_environment?.godot;
  const godotBit = godot?.availability === 'AVAILABLE' ? `Godot ${godot.version || '?'} AVAILABLE at ${godot.path || '?'}` : `Godot ${godot?.availability || 'UNKNOWN'}`;
  const workers = c.worker_mesh?.worker_count;
  const assignments = Array.isArray(c.worker_mesh?.assignments) ? c.worker_mesh.assignments.length : null;
  const proj = Array.isArray(c.projects?.projects) ? c.projects.projects : [];
  const projBits = proj
    .map((p) => `${p.path} [${p.repo?.branch ?? 'repo?'}, ${p.repo?.dirty ? 'dirty' : 'clean'}]`)
    .join('; ');
  return [
    `Workstation ${m.hostname ?? 'UNKNOWN'} (${m.os ?? 'UNKNOWN OS'}, RAM ${mem.free_gb ?? '?'} GB free of ${mem.total_gb ?? '?'} GB).`,
    `Senses: ${sensesBits.join('; ')}.`,
    readyTools != null ? `Developer tools measured READY: ${readyTools}.` : null,
    godotBit,
    proj.length ? `Registered projects: ${projBits}.` : 'No projects registered.',
    `Worker mesh: ${workers ?? '?'} workers, ${assignments ?? '?'} assignments (I coordinate and report; I never reassign).`,
    'Authority: I observe and advise freely; actions need your grant; destructive needs explicit approval. Memory is not authorization.',
  ]
    .filter(Boolean)
    .join(' ');
}
