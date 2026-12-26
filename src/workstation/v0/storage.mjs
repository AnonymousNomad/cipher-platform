import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { exec } from './proc.mjs';
import { assertSafeCipherHome } from '../../home-guard.mjs';

// Storage-health projection: live storage truth -> deterministic classification
// -> admission consequence. The model never decides this itself.
//
// Law: probe failures are UNKNOWN. A volume being mounted says nothing about
// whether the physical device underneath is trustworthy for writes.

const PS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');
const STALE_MS = 10 * 60 * 1000; // storage evidence older than 10 min is stale

// ---- pure classifier (fixture-testable, no machine dependence) -----------

// Bad-block / hardware-failure signatures we treat as physical degradation.
const DEGRADE_PATTERNS = [
  /bad block/i,
  /bad sectors?/i,
  /dirty/i, // Ntfs dirty-bit volume events
  /controller error/i,
  /cyclic redundancy/i,
  /i\/o device/i,
  /does not respond/i,
  /timeout.*disk/i,
  /pending sector/i,
  /reallocat/i,
  /uncorrectable/i,
];

export function classifyEvent(msg) {
  const m = String(msg || '');
  for (const p of DEGRADE_PATTERNS) if (p.test(m)) return 'DEGRADED';
  return null;
}

// Classify one physical disk from probe evidence.
//   disk: { index, model, serial, status, ... }
//   reliability: matching reliability row or null
//   events: storage events whose text mentioned this disk or are global
//   nowMs: evaluation clock (injectable for stale tests)
export function classifyDisk(disk, reliability, events, nowMs = Date.now()) {
  const reasons = [];
  let classification = 'HEALTHY';

  if (disk.status && !/ok/i.test(disk.status)) {
    classification = 'DEGRADED';
    reasons.push(`Win32_DiskDrive.Status=${disk.status}`);
  }
  if (reliability) {
    if (reliability.health_status && !/healthy/i.test(reliability.health_status)) {
      classification = 'DEGRADED';
      reasons.push(`PhysicalDisk.HealthStatus=${reliability.health_status}`);
    }
    if (Number(reliability.read_errors_uncorrected) > 0) {
      classification = 'DEGRADED';
      reasons.push(`uncorrected read errors: ${reliability.read_errors_uncorrected}`);
    }
    if (Number(reliability.write_errors_uncorrected) > 0) {
      classification = 'DEGRADED';
      reasons.push(`uncorrected write errors: ${reliability.write_errors_uncorrected}`);
    }
  } else if (reliability === null) {
    // reliability probe failed/unsupported — never silently HEALTHY
    if (classification === 'HEALTHY') classification = 'UNKNOWN';
    reasons.push('SMART/reliability evidence unavailable');
  }
  for (const e of events || []) {
    const hit = classifyEvent(e.message);
    if (hit) {
      classification = 'DEGRADED';
      reasons.push(`event ${e.event_id || ''} ${e.provider || ''}: ${String(e.message || '').slice(0, 120)}`);
    }
  }
  return {
    classification,
    reasons,
    evidence_ts: new Date(nowMs).toISOString(),
    stale: false,
  };
}

// Normalize array-typed payload fields. The probe crosses the PowerShell/JSON
// boundary, and on a fresh home a field can arrive as a non-array object
// (CI class C, run 51991103792: events arrived non-array and the projection
// threw "globalEvents.filter is not a function", failing 18 tests). The
// projection is total by construction: an unexpected shape is treated as
// "no rows", never an error.
function asArray(v) {
  return Array.isArray(v) ? v : [];
}

// Build the full storage projection from a raw storage-health.ps1 payload.
export function projectStorage(raw, nowMs = Date.now()) {
  const reliabilityByDevice = new Map();
  for (const r of asArray(raw.reliability)) {
    reliabilityByDevice.set(String(r.device_id), r);
  }
  const globalEvents = asArray(raw.events);

  const disks = asArray(raw.disks).map((d) => {
    const rel = reliabilityByDevice.get(String(d.index));
    // Events are attributed to a disk when the message names it: model,
    // serial, OR the standard Windows device path "\Device\Harddisk<index>".
    // Windows disk events conventionally reference the device path, so that
    // form is the most reliable attribution signal.
    const devicePath = `harddisk${d.index}`;
    const named = globalEvents.filter(
      (e) => {
        if (!e.message) return false;
        const msg = e.message.toLowerCase();
        return (d.model && msg.includes(String(d.model).toLowerCase().split(' ').slice(-1)[0])) ||
               (d.serial && msg.includes(String(d.serial).toLowerCase())) ||
               msg.includes(devicePath);
      },
    );
    const cls = classifyDisk(d, rel === undefined ? null : rel, named, nowMs);
    return { ...d, classification: cls.classification, reasons: cls.reasons, evidence_ts: cls.evidence_ts, stale: cls.stale };
  });

  const diskByIndex = new Map(disks.map((d) => [d.index, d]));
  const volumes = asArray(raw.volumes).map((v) => {
    const indices = asArray(raw.mapping).find((m) => m.letter === v.letter)?.disk_indices ?? [];
    const backing = indices.map((i) => diskByIndex.get(i)).filter(Boolean);
    // Volume inherits the WORST backing-disk classification.
    let worst = 'HEALTHY';
    const reasons = [];
    for (const b of backing) {
      if (b.classification === 'DEGRADED') { worst = 'DEGRADED'; reasons.push(...b.reasons); }
      else if (b.classification === 'UNKNOWN' && worst !== 'DEGRADED') { worst = 'UNKNOWN'; reasons.push(...b.reasons); }
    }
    if (!backing.length && worst === 'HEALTHY') {
      worst = 'UNKNOWN';
      reasons.push('no volume→physical-disk mapping resolved');
    }
    return {
      letter: v.letter,
      fs: v.fs,
      total_bytes: v.total_bytes,
      free_bytes: v.free_bytes,
      volume_health: v.volume_health,
      physical_disk_indices: indices,
      backing_models: backing.map((b) => b.model),
      classification: worst,
      reasons,
      evidence_ts: new Date(nowMs).toISOString(),
    };
  });

  return {
    schema: 'cipher-storage-health/1',
    ts: new Date(nowMs).toISOString(),
    probe_ts: raw.ts || null,
    probe_errors: raw.probe_errors || [],
    disks,
    volumes,
    stale: false,
  };
}

// ---- deterministic admission consequence ----------------------------------

export const WORKLOAD_CLASSES = ['READ_LIGHT', 'WRITE_LIGHT', 'WRITE_HEAVY', 'VERIFY_HEAVY', 'BUILD_HEAVY'];
// Terminal commands are another execution surface for the same storage
// admission matrix. On a DEGRADED volume only a small read-only allowlist is
// light; everything else (tests, builds, scripts, package managers, any
// interpreter invocation that is not an explicit version/help probe) is
// classified heavy and must not bypass test_execute's preflight.
const READ_ONLY_WINDOWS = new Set(['dir','ls','type','cat','where','which','echo','ver','pwd','uname']);
const READ_ONLY_GIT = new Set(['status','log','diff','show','rev-parse']);
const READ_ONLY_INTERPRETER = new Set(['--version','-v','--help']);
const READ_ONLY_POWERSHELL = new Set(['get-childitem','get-content','get-item','get-process','get-nettcpconnection','get-date','test-path']);


export function terminalWorkload(argv = [], env = 'windows') {
  const list = Array.isArray(argv) ? argv.map(String) : [];
  if (list.length === 0) return 'VERIFY_HEAVY';
  let head = list[0].toLowerCase();
  let second = (list[1] || '').toLowerCase();
  if (env === 'powershell' && head === '-command') {
    head = (list[1] || '').toLowerCase();
    second = (list[2] || '').toLowerCase();
  }
  if (READ_ONLY_POWERSHELL.has(head)) return 'READ_LIGHT';
  if (head === 'git') return READ_ONLY_GIT.has(second) ? 'READ_LIGHT' : 'VERIFY_HEAVY';
  if (READ_ONLY_WINDOWS.has(head)) return 'READ_LIGHT';
  if (['node', 'npm', 'python', 'python3', 'cargo'].includes(head)) {
    return READ_ONLY_INTERPRETER.has(second) ? 'READ_LIGHT' : 'VERIFY_HEAVY';
  }
  return 'VERIFY_HEAVY';
}

export function terminalAdmission(classification, argv = [], { env = 'windows', approval = false } = {}) {
  return storageAdmission(classification, terminalWorkload(argv, env), { approval });
}

export async function terminalPreflight({ cwd, argv, env = 'windows', approval = false, projection = null } = {}) {
  const workload = terminalWorkload(argv, env);
  const pre = await execPreflight(cwd || process.cwd(), workload, { approval, projection });
  return { ...pre, workload, argv: Array.isArray(argv) ? argv.map(String) : [] };
}


// storageAdmission(classification, workloadClass) -> deterministic verdict.
//   DEGRADED + WRITE_HEAVY / VERIFY_HEAVY / BUILD_HEAVY -> RESTRICTED (needs
//     existing Authority approval to override; never silent)
//   DEGRADED + READ_LIGHT / WRITE_LIGHT -> PERMITTED_WITH_WARNING
//   UNKNOWN -> GATED_UNKNOWN (never silently HEALTHY)
//   HEALTHY -> PERMITTED
export function storageAdmission(classification, workloadClass, { approval = false } = {}) {
  const wc = String(workloadClass || '').toUpperCase();
  if (!WORKLOAD_CLASSES.includes(wc)) {
    return { verdict: 'UNKNOWN', reason: `unknown workload class: ${workloadClass}` };
  }
  if (classification === 'HEALTHY') {
    return { verdict: 'PERMITTED', reason: 'storage classified HEALTHY' };
  }
  if (classification === 'UNKNOWN') {
    return { verdict: 'GATED_UNKNOWN', reason: 'storage evidence unavailable/contradictory; never silently HEALTHY' };
  }
  if (classification === 'DEGRADED') {
    const heavy = ['WRITE_HEAVY', 'VERIFY_HEAVY', 'BUILD_HEAVY'].includes(wc);
    if (!heavy) {
      return {
        verdict: 'PERMITTED_WITH_WARNING',
        reason: `DEGRADED storage + ${wc}: permitted with warning; evidence retained`,
      };
    }
    if (approval) {
      return {
        verdict: 'PERMITTED_WITH_WARNING',
        reason: `DEGRADED storage + ${wc}: operator-approved override recorded`,
      };
    }
    return {
      verdict: 'RESTRICTED',
      reason: `DEGRADED storage + ${wc}: heavy writes/reflection against degraded media require explicit operator approval`,
    };
  }
  return { verdict: 'GATED_UNKNOWN', reason: `unrecognized classification: ${classification}` };
}

// Convenience: resolve a drive letter -> volume projection -> admission.
// nowMs is injectable so tests can exercise freshness deterministically.
export function admissionForLetter(projection, letter, workloadClass, opts = {}) {
  const nowMs = opts.nowMs ?? Date.now();
  const vol = (projection.volumes || []).find(
    (v) => String(v.letter).toUpperCase().startsWith(String(letter).toUpperCase()),
  );
  if (!vol) {
    return {
      verdict: 'GATED_UNKNOWN',
      reason: `no storage projection for drive ${letter}`,
      classification: 'UNKNOWN',
    };
  }
  const ageMs = nowMs - Date.parse(projection.ts);
  const stale = !(ageMs >= 0 && ageMs <= STALE_MS);
  const result = storageAdmission(stale ? 'UNKNOWN' : vol.classification, workloadClass, opts);
  return { ...result, classification: stale ? 'UNKNOWN' : vol.classification, stale, letter: vol.letter };
}

// ---- live probe ------------------------------------------------------------

let _cache = null;
let _at = 0;
const TTL = 60000;

// Where the last GOOD projection is kept on disk.
//
// MEASURED (2026-11-17): the storage probe runs powershell.exe and queries
// disk reliability counters and the Windows event log. On this machine that
// regularly takes LONGER than the 60 s command timeout, so the probe returns
// nothing, JSON.parse fails, and the projection degrades to EMPTY. The
// admission gate then cannot resolve ANY volume and refuses every heavy
// command with GATED_UNKNOWN - the verifier cannot run a single test.
//
// The bug that made it worse: a FAILED refresh REPLACED a good projection with
// an empty one. A probe that cannot answer is not evidence that the disk is
// unknown; it is evidence that the probe is late. So the last good projection
// is kept, marked stale, and the failure is recorded alongside it. The gate
// still fails closed on what it does not know - it just no longer forgets
// what it did know.
// This module does not import src/config.mjs, so the boot-time guard there
// never sees it. The guard is called OUTSIDE any try/catch on purpose: a guarded
// home must refuse loudly at import, not degrade to "no projection".
const PROJECTION_FILE = (() => {
  const home = process.env.CIPHER_HOME || '';
  if (!home) return null;
  return path.join(assertSafeCipherHome(home, 'the storage projection'), 'state', 'storage-projection.json');
})();

function readPersistedProjection() {
  if (!PROJECTION_FILE) return null;
  try {
    const raw = fs.readFileSync(PROJECTION_FILE, 'utf8').replace(/^\uFEFF/, '');
    const j = JSON.parse(raw);
    if (j && Array.isArray(j.volumes) && j.volumes.length) return j;
  } catch { /* a missing or unreadable projection is simply none */ }
  return null;
}

function persistProjection(proj) {
  if (!PROJECTION_FILE) return;
  try {
    fs.mkdirSync(path.dirname(PROJECTION_FILE), { recursive: true });
    fs.writeFileSync(PROJECTION_FILE, JSON.stringify(proj), 'utf8');
  } catch { /* persistence is an optimisation, never a dependency */ }
}

export async function storageHealth({ fresh = false } = {}) {
  if (!fresh && _cache && Date.now() - _at < TTL) return _cache;
  const r = await exec(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS_DIR, 'storage-health.ps1')],
    // The probe is slow on this machine because it reads disk reliability
    // counters and the event log. A timeout that used to be 60 s produced an
    // EMPTY projection and silently refused every heavy command.
    { timeoutMs: 240000 },
  );
  let raw = null;
  try { raw = JSON.parse(r.stdout); } catch { raw = null; }
  if (!raw || !raw.disks) {
    const errors = ['probe failed or produced unparseable output', (r.stderr || r.error || '').slice(0, 200)];
    // Keep what we knew. A late probe is not an unknown disk.
    const previous = _cache && _cache.volumes?.length ? _cache : readPersistedProjection();
    if (previous) {
      _cache = {
        ...previous,
        stale: true,
        probe_errors: errors,
        probe_failed_at: new Date().toISOString(),
      };
      _at = Date.now();
      return _cache;
    }
    _cache = {
      schema: 'cipher-storage-health/1',
      ts: new Date().toISOString(),
      probe_errors: errors,
      disks: [], volumes: [], stale: false,
    };
    _at = Date.now();
    return _cache;
  }
  _cache = projectStorage(raw);
  _at = Date.now();
  persistProjection(_cache);
  return _cache;
}


// ---- execution preflight (shared by build_execute / test_execute) ---------
//
// Resolves the EFFECTIVE execution path (cwd) — not a caller-supplied drive
// letter — to a volume → physical disk → classification, then applies the
// deterministic admission matrix. A RESTRICTED verdict MUST be checked by
// the caller BEFORE any process spawn; the return carries `spawned: false`
// so evidence can prove the refusal happened before process creation.
//
// projection is injectable for deterministic tests (synthetic fixtures);
// production callers omit it and get the live probe.
export async function execPreflight(execPath, workloadClass, { approval = false, projection = null } = {}) {
  const proj = projection || await storageHealth({ fresh: false });
  const abs = path.resolve(String(execPath || ''));
  const letter = (abs.match(/^([A-Za-z]:)/) || [])[1] || null;
  const vol = letter
    ? (proj.volumes || []).find((v) => String(v.letter).toUpperCase().startsWith(letter.toUpperCase()))
    : null;
  if (!letter || !vol) {
    return {
      allowed: false, verdict: 'GATED_UNKNOWN', spawned: false,
      classification: 'UNKNOWN', workload: workloadClass.toUpperCase(),
      letter: letter || null, physical_disks: [],
      reason: `effective execution path ${abs} could not be resolved to a storage projection; fail-closed`,
      evidence_ts: proj.ts, stale: proj.stale ?? true,
    };
  }
  const result = admissionForLetter(proj, letter, workloadClass, { approval, nowMs: Date.now() });
  const allowed = ['PERMITTED', 'PERMITTED_WITH_WARNING'].includes(result.verdict);
  const backing = vol.backing_models || [];
  return {
    allowed,
    verdict: result.verdict,
    spawned: false,
    classification: result.classification,
    workload: workloadClass.toUpperCase(),
    letter: vol.letter,
    physical_disks: backing,
    reason: result.reason,
    evidence_ts: proj.ts,
    stale: result.stale || false,
  };
}
