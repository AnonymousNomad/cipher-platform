// THE PREREQUISITE MANIFEST (Directive 003 — the accepted pushback lane).
//
// One machine-readable registry of every machine prerequisite the product and
// the test surface consult. Every probe is a REAL probe — the product's own
// surface where one exists (kwsPaths, registryEntry, ROSTER, meshState,
// execPreflight, runnerState, ptyAvailable, executable, the certified-gate
// netstat pattern) — never a hardcoded true/false.
//
// Reason convention: a present prerequisite answers { present: true,
// reason: null } (there is nothing to print); an absent one answers a
// non-empty reason, which is the text the test surface prints when it skips.
// The gate validates exactly that contract and additionally scans tests/ so
// every printed skip reason resolves to a registered entry.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PREREQ_IDS } from './ids.mjs';

const HOME = os.homedir();
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const meshRoot = () => process.env.WORKER_HARNESS_ROOT || 'C:\\NomadicLabs\\WorkerHarness';
const ENGINE_EXE = process.env.COVERT_ENGINE_EXE || 'E:\\covert-engine-r8\\covert-engine.exe';

// Import a product module without taking the daemon down when it cannot load
// (the lazily-loaded-optional-runner law applies to probes too).
async function importProduct(rel) {
  try { return { mod: await import(rel), error: null }; }
  catch (e) { return { mod: null, error: e }; }
}

// The certified-gate's port-owner question, answered the same way the product
// answers it: netstat.exe first (no shell), PowerShell fallback.
function listenerPid(port) {
  const read = (out) => {
    let pid = null;
    for (const line of String(out || '').split(/\r?\n/)) {
      const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/);
      if (m && Number(m[1]) === Number(port)) { pid = Number(m[2]); break; }
    }
    return pid;
  };
  const netstat = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
  let pid = netstat.status === 0 ? read(netstat.stdout) : null;
  if (pid) return pid;
  const ps = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference='SilentlyContinue'; $c = Get-NetTCPConnection -State Listen -LocalPort " + port + "; if ($c) { $c | Select-Object -First 1 -ExpandProperty OwningProcess }"],
    { windowsHide: true, encoding: 'utf8', timeout: 20000 });
  pid = Number(String(ps.stdout || '').trim().split(/\s+/)[0]);
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

// The exact skip-reason texts the test surface prints (registration is by
// VALUE: the gate scans tests/ for these strings). Dynamic tails (ports, pids,
// paths) are covered by the prefix the gate matches.
export const SKIP_REASONS = {
  [PREREQ_IDS.DOSSIER_BINARY]: 'DOSSIER_BINARY_PRESENT: the covert-dossier binary is missing',
  [PREREQ_IDS.LIVE_STACK_OFFLINE]: 'live-stack test skipped in offline mode (CIPHER_TEST_OFFLINE=1)',
  [PREREQ_IDS.LIVE_STACK_RUNNING]: 'the live stack is not running (Cipher ',
  [PREREQ_IDS.LIVE_STACK_RUNNING + ':after-net']: 'the live stack was not running before the suite, so there was nothing to protect',
  [PREREQ_IDS.FFMPEG_AUDIO]: 'live audio capture needs a local ffmpeg build',
  [PREREQ_IDS.KWS_RUNTIME]: 'sherpa-onnx kws runtime not present at',
  [PREREQ_IDS.DSH_SESSION_STORE]: 'the DSH session store is not present on this machine',
  [PREREQ_IDS.DSH_RUNNER_MODULE]: 'the DSH credential runner module is not loadable on this machine',
  [PREREQ_IDS.DSH_RUNNER_INSTALL]: 'the real DeepSeek Harness runner is not installed (CIPHER_DSH_HOME, default E:/DEEPSEEK HARNESS)',
  [PREREQ_IDS.RESIDENT_ARTIFACT]: "the resident model artifact ('cipher' tier) and the engine runtime are not on disk on this machine",
  [PREREQ_IDS.SWAP_FIXTURE_ARTIFACT]: "the 'cipher' roster tier artifact is not on disk at its pinned path on this machine",
  [PREREQ_IDS.WS3_TIER_ARTIFACTS]: 'the roster tiers pinned artifacts (',
  [PREREQ_IDS.MODEL_ROOTS]: 'no scanned model root exists on this machine (E:/models, E:/models-battery, E:/gguf models, L:/models)',
  [PREREQ_IDS.ROSTER_ARTIFACT]: 'no selectable-roster artifact is on disk on this machine',
  [PREREQ_IDS.DEGRADED_MEDIA_VERDICT]: 'the test workspace media does not classify DEGRADED on this machine',
  [PREREQ_IDS.STORAGE_EVIDENCE]: 'machine storage preflight is GATED_UNKNOWN on this machine (no storage evidence)',
  [PREREQ_IDS.LIVE_C_INDEX]: 'the live C: mesh PROJECT_INDEX.json is not present on this machine',
  [PREREQ_IDS.NTFS_DACL_OBSERVABILITY]: 'this execution context bypasses NTFS DACLs (a fresh child read a file with no allow ACEs) - the deny scenario is NOT observable here',
  [PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY]: 'the scenario engine never started on this machine (no pid was acquired)',
  [PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY + ':spawn']: 'the isolated fixture engine could not be started on this machine: ',
  [PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY + ':supervisor-spawn']: 'the supervisor could not start the fixture engine on this machine: ',
  [PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY + ':early-exit']: 'the fixture engine did not stay alive long enough to observe cleanup (pid ',
  [PREREQ_IDS.MESH_LEDGER]: 'the operator mesh ledger (WORKER_HARNESS_ROOT team-state.json) is not readable on this machine',
  [PREREQ_IDS.PTY_HELPER]: 'cipher-pty helper unavailable (needs the .NET 10 SDK: dotnet build tools/cipher-pty -c Release)',
  [PREREQ_IDS.TYPEPERF_BINARY]: 'typeperf is not available on this host',
};

// ---------------------------- probes ---------------------------------------

function probeDossier() {
  const bin = process.env.CIPHER_DOSSIER_BIN || 'E:/covert-engine/target/debug/covert-dossier.exe';
  return isFile(bin)
    ? { present: true, reason: null }
    : { present: false, reason: 'covert-dossier binary absent at ' + bin + ' (CIPHER_DOSSIER_BIN)' };
}

function probeLiveStackOffline() {
  const offline = process.env.CIPHER_TEST_OFFLINE === '1';
  return offline
    ? { present: false, reason: 'CIPHER_TEST_OFFLINE=1: the live stack is not consulted in offline mode' }
    : { present: true, reason: null };
}

function probeLiveStackRunning() {
  const cipher = listenerPid(8741);
  const engine = listenerPid(8788);
  return cipher && engine
    ? { present: true, reason: null }
    : { present: false, reason: 'the live stack is not running (Cipher 8741: ' + (cipher || 'down') + ', certified engine 8788: ' + (engine || 'down') + ')' };
}

function probeFfmpeg() {
  const candidates = [
    process.env.CIPHER_FFMPEG,
    'C:\\CipherModels\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe',
    'C:\\CipherModels\\ffmpeg\\bin\\ffmpeg.exe',
  ].filter(Boolean);
  if (candidates.some(isFile)) return { present: true, reason: null };
  let ok = false;
  try { ok = spawnSync('where.exe', ['ffmpeg.exe'], { encoding: 'utf8', windowsHide: true }).status === 0; } catch { ok = false; }
  return ok
    ? { present: true, reason: null }
    : { present: false, reason: 'no ffmpeg build found (CIPHER_FFMPEG, C:\\CipherModels\\ffmpeg\\bin\\ffmpeg.exe, or ffmpeg.exe on PATH)' };
}

async function probeKwsRuntime() {
  const { mod, error } = await importProduct('../voice/kws-runtime.mjs');
  if (!mod) return { present: false, reason: 'kws runtime probe could not load kws-runtime.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const bin = mod.kwsPaths().bin;
  return isFile(bin)
    ? { present: true, reason: null }
    : { present: false, reason: 'sherpa-onnx kws runtime not present at ' + bin + ' (kwsPaths)' };
}

function probeDshSessionStore() {
  const store = path.join(HOME, '.dsh', 'storages', 'session_projcache', 'sessions');
  return isDir(store)
    ? { present: true, reason: null }
    : { present: false, reason: 'the DSH session store is not present on this machine (' + store + ')' };
}

async function probeDshRunnerModule() {
  const { mod, error } = await importProduct('../delegation/dsh-adapter.mjs');
  if (!mod) return { present: false, reason: 'the DSH credential runner module is not loadable on this machine (' + String(error && error.code || error && error.message || 'error') + ')' };
  const st = mod.runnerState();
  return st.available
    ? { present: true, reason: null }
    : { present: false, reason: 'the DSH credential runner module is not loadable on this machine (' + String(st.detail || 'DSH_RUNNER_UNAVAILABLE') + ')' };
}

function probeDshRunnerInstall() {
  const dshHome = process.env.CIPHER_DSH_HOME || 'E:/DEEPSEEK HARNESS';
  const present = isFile(path.join(dshHome, 'DeepSeek Harness.exe')) && isFile(path.join(dshHome, 'resources', 'app.asar'));
  return present
    ? { present: true, reason: null }
    : { present: false, reason: 'the real DeepSeek Harness runner is not installed (CIPHER_DSH_HOME, default E:/DEEPSEEK HARNESS); absent at ' + dshHome };
}

async function probeRegistryArtifact(what) {
  const { mod, error } = await importProduct('../models/registry.mjs');
  if (!mod) return { present: false, reason: what + ' probe could not load registry.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const rec = mod.registryEntry('cipher');
  return rec && rec.file && isFile(rec.file)
    ? { present: true, reason: null }
    : { present: false, reason: what + ' is absent at ' + ((rec && rec.file) || 'unknown pinned path') + ' (MODEL_FILE_MISSING by design)' };
}

async function probeWs3TierArtifacts() {
  const { mod, error } = await importProduct('../models/roster.mjs');
  if (!mod) return { present: false, reason: 'ws3 tier probe could not load roster.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const ids3 = ['cipher', 'glm-4.7-flash-reap-23b-a3b', 'nemotron-3.5-bolt-e4b'];
  const missing = ids3.filter((id) => { const t = mod.ROSTER.find((x) => x.id === id); return !(t && t.file && isFile(t.file)); });
  return missing.length === 0
    ? { present: true, reason: null }
    : { present: false, reason: 'the roster tiers pinned artifacts (' + missing.join(', ') + ') are not all on disk on this machine' };
}

async function probeRosterArtifact() {
  const { mod, error } = await importProduct('../models/roster.mjs');
  if (!mod) return { present: false, reason: 'roster probe could not load roster.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const any = mod.ROSTER.some((t) => t.file && isFile(t.file));
  return any
    ? { present: true, reason: null }
    : { present: false, reason: 'no selectable-roster artifact is on disk on this machine' };
}

function probeModelRoots() {
  const roots = ['E:/models', 'E:/models-battery', 'E:/gguf models', 'L:/models'];
  return roots.some(isDir)
    ? { present: true, reason: null }
    : { present: false, reason: 'no scanned model root exists on this machine (E:/models, E:/models-battery, E:/gguf models, L:/models)' };
}

async function probeMedia(kind) {
  const { mod, error } = await importProduct('../workstation/v0/storage.mjs');
  if (!mod) return { present: false, reason: 'storage probe could not load storage.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const scratch = process.env.CIPHER_TEST_SCRATCH || (isDir('E:/') ? 'E:\\CipherScratch' : os.tmpdir());
  try {
    if (kind === 'degraded') {
      const p = await mod.execPreflight(scratch, 'VERIFY_HEAVY', { approval: false });
      return p.verdict === 'RESTRICTED'
        ? { present: true, reason: null }
        : { present: false, reason: 'the test workspace media does not classify DEGRADED on this machine (verdict ' + (p.verdict || 'UNKNOWN') + ' under VERIFY_HEAVY); the degraded-media refusal run is NOT_TESTED on healthy media' };
    }
    const p = await mod.execPreflight(os.tmpdir(), 'VERIFY_HEAVY', { approval: true });
    return p.allowed === true
      ? { present: true, reason: null }
      : { present: false, reason: 'machine storage preflight is GATED_UNKNOWN on this machine (no storage evidence); verdict ' + (p.verdict || 'UNKNOWN') };
  } catch (e) {
    return { present: false, reason: 'storage preflight failed: ' + String(e && e.message || e).slice(0, 160) };
  }
}

function probeLiveCIndex() {
  const p = path.join(meshRoot(), 'PROJECT_INDEX.json');
  return isFile(p)
    ? { present: true, reason: null }
    : { present: false, reason: 'the live C: mesh PROJECT_INDEX.json is not present on this machine (' + p + ')' };
}

// The l3-dispatch-integrity negative control, replicated: a file with NO allow
// ACEs must be unreadable by a fresh child; a child that reads it proves this
// context bypasses DACLs, so no deny scenario is observable here.
function probeNtfsDacl() {
  if (process.platform !== 'win32') return { present: false, reason: 'NTFS DACL scenarios are only observable on Windows' };
  const target = path.join(os.tmpdir(), 'cipher-dacl-probe-' + process.pid + '.txt');
  try {
    fs.writeFileSync(target, 'dacl probe', 'utf8');
    const ic = spawnSync('icacls.exe', [target, '/inheritance:r'], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
    if (ic.status !== 0) return { present: true, reason: 'icacls could not strip the probe file; the deny scenario is assumed observable (the suite verifies its own control)' };
    const child = spawnSync('cmd.exe', ['/d', '/c', 'type', target], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
    return child.status === 0
      ? { present: false, reason: 'this execution context bypasses NTFS DACLs (a fresh child read a file with no allow ACEs) - the deny scenario is NOT observable here' }
      : { present: true, reason: null };
  } catch (e) {
    return { present: true, reason: 'DACL probe failed (' + String(e && e.message || e).slice(0, 120) + '); the suite verifies its own control' };
  } finally {
    try { fs.rmSync(target, { force: true }); } catch { /* scratch */ }
  }
}

// Per the directive's real-probe law: the fixture engine can only be observed
// when the engine executable itself is present to spawn.
function probeSupervisorOwnership() {
  return isFile(ENGINE_EXE)
    ? { present: true, reason: null }
    : { present: false, reason: 'the fixture engine executable is absent at ' + ENGINE_EXE + ' (COVERT_ENGINE_EXE); ownership scenarios could not start it' };
}

async function probeMeshLedger() {
  const { mod, error } = await importProduct('../workstation/v0/mesh.mjs');
  if (!mod) return { present: false, reason: 'the operator mesh ledger (WORKER_HARNESS_ROOT team-state.json) is not readable on this machine (' + String(error && error.code || error && error.message || 'error') + ')' };
  try {
    const s = await mod.meshState({ activityLimit: 0 });
    const n = s && s.workers ? Object.keys(s.workers).length : 0;
    return n > 0
      ? { present: true, reason: null }
      : { present: false, reason: 'the operator mesh ledger (WORKER_HARNESS_ROOT team-state.json) is not readable on this machine (no workers registered at ' + meshRoot() + ')' };
  } catch (e) {
    return { present: false, reason: 'the operator mesh ledger (WORKER_HARNESS_ROOT team-state.json) is not readable on this machine (' + String(e && e.code || e && e.message || 'error') + ')' };
  }
}

async function probeGodot() {
  const { mod, error } = await importProduct('../workstation/caps/godot.mjs');
  if (!mod) return { present: false, reason: 'godot probe could not load godot.mjs: ' + String(error && error.message || error).slice(0, 160) };
  const exe = mod.executable();
  return exe
    ? { present: true, reason: null }
    : { present: false, reason: 'no Godot executable found (GODOT_EXE, E:/Tools, L:/Godot, C:/Godot); GODOT_NOT_FOUND' };
}

// Reads the helper's availability; the suite's own build-on-demand stays in
// the suite. The probe answers the state the product reports.
async function probePtyHelper() {
  const { mod, error } = await importProduct('../terminal/pty-sessions.mjs');
  if (!mod) return { present: false, reason: 'pty helper probe could not load pty-sessions.mjs: ' + String(error && error.message || error).slice(0, 160) };
  return mod.ptyAvailable()
    ? { present: true, reason: null }
    : { present: false, reason: 'cipher-pty helper unavailable (needs the .NET 10 SDK: dotnet build tools/cipher-pty -c Release)' };
}

function probeWindowsPlatform() {
  return process.platform === 'win32'
    ? { present: true, reason: null }
    : { present: false, reason: 'the PowerShell hardening step is Windows-only; NOT_TESTED on ' + process.platform };
}

function probeTestSandbox() {
  const v = process.env.CIPHER_TEST_SANDBOX;
  if (!v) return { present: true, reason: 'unset - the os.tmpdir() default applies (registered, not required)' };
  return isDir(v)
    ? { present: true, reason: null }
    : { present: false, reason: 'CIPHER_TEST_SANDBOX is set but is not a directory on this machine: ' + v };
}

// The workshop telemetry suite skips when the System32 typeperf.exe binary is
// absent (non-Windows or stripped installs); the probe checks the same path
// the suite checks.
function probeTypeperf() {
  const typeperf = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'typeperf.exe');
  return isFile(typeperf)
    ? { present: true, reason: null }
    : { present: false, reason: 'typeperf is not available on this host (' + typeperf + ' is absent); the workshop telemetry stop suite is NOT_TESTED without it' };
}

// ---------------------------- manifest -------------------------------------

export const MANIFEST = [
  { id: PREREQ_IDS.DOSSIER_BINARY, kind: 'binary', probe: probeDossier, gates: ['cloud-dossier-roles', 'dossier-qualification', 'dossier-read-path', 'serving-model-evidence'], skip_reason: SKIP_REASONS[PREREQ_IDS.DOSSIER_BINARY] },
  { id: PREREQ_IDS.LIVE_STACK_OFFLINE, kind: 'env', probe: probeLiveStackOffline, gates: ['delegation-turn', 'l3-goal-recovery', 'runtime-identity'], skip_reason: SKIP_REASONS[PREREQ_IDS.LIVE_STACK_OFFLINE] },
  { id: PREREQ_IDS.LIVE_STACK_RUNNING, kind: 'daemon', probe: probeLiveStackRunning, gates: ['supervisor-ownership (safety net + after net)'], skip_reason: SKIP_REASONS[PREREQ_IDS.LIVE_STACK_RUNNING] },
  { id: PREREQ_IDS.FFMPEG_AUDIO, kind: 'binary', probe: probeFfmpeg, gates: ['audio-utterance'], skip_reason: SKIP_REASONS[PREREQ_IDS.FFMPEG_AUDIO] },
  { id: PREREQ_IDS.KWS_RUNTIME, kind: 'binary', probe: probeKwsRuntime, gates: ['voice-kws-runtime'], skip_reason: SKIP_REASONS[PREREQ_IDS.KWS_RUNTIME] },
  { id: PREREQ_IDS.DSH_SESSION_STORE, kind: 'store', probe: probeDshSessionStore, gates: ['dsh-adapter (live store)'], skip_reason: SKIP_REASONS[PREREQ_IDS.DSH_SESSION_STORE] },
  { id: PREREQ_IDS.DSH_RUNNER_MODULE, kind: 'binary', probe: probeDshRunnerModule, gates: ['dsh-credential-env'], skip_reason: SKIP_REASONS[PREREQ_IDS.DSH_RUNNER_MODULE] },
  { id: PREREQ_IDS.DSH_RUNNER_INSTALL, kind: 'binary', probe: probeDshRunnerInstall, gates: ['dsh-external-runner-isolation'], skip_reason: SKIP_REASONS[PREREQ_IDS.DSH_RUNNER_INSTALL] },
  { id: PREREQ_IDS.RESIDENT_ARTIFACT, kind: 'artifact', probe: () => probeRegistryArtifact("the resident model artifact ('cipher' tier) and the engine runtime"), gates: ['r3n-model-binding'], skip_reason: SKIP_REASONS[PREREQ_IDS.RESIDENT_ARTIFACT] },
  { id: PREREQ_IDS.SWAP_FIXTURE_ARTIFACT, kind: 'artifact', probe: () => probeRegistryArtifact("the swap fixture 'cipher' roster tier artifact"), gates: ['model-swap-identity'], skip_reason: SKIP_REASONS[PREREQ_IDS.SWAP_FIXTURE_ARTIFACT] },
  { id: PREREQ_IDS.WS3_TIER_ARTIFACTS, kind: 'artifact', probe: probeWs3TierArtifacts, gates: ['serving-truth-ws3'], skip_reason: SKIP_REASONS[PREREQ_IDS.WS3_TIER_ARTIFACTS] },
  { id: PREREQ_IDS.MODEL_ROOTS, kind: 'artifact', probe: probeModelRoots, gates: ['model-lineup-closure'], skip_reason: SKIP_REASONS[PREREQ_IDS.MODEL_ROOTS] },
  { id: PREREQ_IDS.ROSTER_ARTIFACT, kind: 'artifact', probe: probeRosterArtifact, gates: ['unknown-model-gate'], skip_reason: SKIP_REASONS[PREREQ_IDS.ROSTER_ARTIFACT] },
  { id: PREREQ_IDS.DEGRADED_MEDIA_VERDICT, kind: 'media', probe: () => probeMedia('degraded'), gates: ['goals-verifier (degraded refusal)'], skip_reason: SKIP_REASONS[PREREQ_IDS.DEGRADED_MEDIA_VERDICT] },
  { id: PREREQ_IDS.STORAGE_EVIDENCE, kind: 'media', probe: () => probeMedia('evidence'), gates: ['goals-verifier (live verify runs)'], skip_reason: SKIP_REASONS[PREREQ_IDS.STORAGE_EVIDENCE] },
  { id: PREREQ_IDS.LIVE_C_INDEX, kind: 'index', probe: probeLiveCIndex, gates: ['excluded-path-gate (live default root)'], skip_reason: SKIP_REASONS[PREREQ_IDS.LIVE_C_INDEX] },
  { id: PREREQ_IDS.NTFS_DACL_OBSERVABILITY, kind: 'env', probe: probeNtfsDacl, gates: ['l3-dispatch-integrity'], skip_reason: SKIP_REASONS[PREREQ_IDS.NTFS_DACL_OBSERVABILITY] },
  { id: PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY, kind: 'env', probe: probeSupervisorOwnership, gates: ['supervisor-ownership'], skip_reason: SKIP_REASONS[PREREQ_IDS.SUPERVISOR_OWNERSHIP_OBSERVABILITY] },
  { id: PREREQ_IDS.MESH_LEDGER, kind: 'store', probe: probeMeshLedger, gates: ['mission-dispatch (external specialist)'], skip_reason: SKIP_REASONS[PREREQ_IDS.MESH_LEDGER] },
  { id: PREREQ_IDS.GODOT_BINARY, kind: 'binary', probe: probeGodot, gates: ['workstation caps godot (run/export availability)'], skip_reason: 'no Godot executable found (GODOT_EXE, E:/Tools, L:/Godot, C:/Godot); the godot run/export capabilities answer GODOT_NOT_FOUND without it' },
  { id: PREREQ_IDS.PTY_HELPER, kind: 'binary', probe: probePtyHelper, gates: ['pty-sessions', 'terminal-model-caps'], skip_reason: SKIP_REASONS[PREREQ_IDS.PTY_HELPER] },
  { id: PREREQ_IDS.WINDOWS_PLATFORM, kind: 'env', probe: probeWindowsPlatform, gates: ['http-credential-hardening'], skip_reason: 'the PowerShell hardening step is Windows-only; NOT_TESTED on other platforms' },
  { id: PREREQ_IDS.CIPHER_TEST_SANDBOX, kind: 'env', probe: probeTestSandbox, gates: ['goals-verifier (sandbox placement)'], skip_reason: 'CIPHER_TEST_SANDBOX is set but is not a directory on this machine; goals-verifier cannot place its sandbox there' },
  { id: PREREQ_IDS.TYPEPERF_BINARY, kind: 'binary', probe: probeTypeperf, gates: ['workshop-telemetry-stop'], skip_reason: SKIP_REASONS[PREREQ_IDS.TYPEPERF_BINARY] },
];

export const MANIFEST_BY_ID = new Map(MANIFEST.map((e) => [e.id, e]));

export function entryFor(id) { return MANIFEST_BY_ID.get(id) || null; }

export async function probeAll() {
  const results = [];
  for (const entry of MANIFEST) {
    try {
      const r = await entry.probe();
      const present = r && r.present === true;
      let reason = r && typeof r.reason === 'string' && r.reason.trim().length > 0 ? r.reason : null;
      if (!reason) reason = present ? ('present: ' + entry.kind + ' verified by the ' + entry.id + ' probe') : null;
      results.push({
        id: entry.id,
        present,
        reason,
        ok_shape: !!r
          && typeof r.present === 'boolean'
          && typeof reason === 'string'
          && reason.length > 0,
      });
    } catch (e) {
      results.push({ id: entry.id, present: false, reason: String(e && e.message || e), ok_shape: false });
    }
  }
  return results;
}

export async function probeOne(id) {
  const entry = MANIFEST_BY_ID.get(id);
  if (!entry) return null;
  const r = await entry.probe();
  const present = r && r.present === true;
  let reason = r && typeof r.reason === 'string' && r.reason.trim().length > 0 ? r.reason : null;
  if (!reason) reason = present ? ('present: ' + entry.kind + ' verified by the ' + entry.id + ' probe') : null;
  return { id: entry.id, present, reason };
}

export function registeredReasonPrefixes() {
  return Object.entries(SKIP_REASONS).map(([id, text]) => ({ id, text }));
}

export function registeredReasons() {
  return Object.values(SKIP_REASONS);
}
