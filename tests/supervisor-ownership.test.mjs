/**
 * CIPHER P0 SAFETY CLOSURE — SUPERVISOR OWNERSHIP
 *
 * A process OCCUPYING PORT 8788 IS NOT AUTOMATICALLY OURS. The certified
 * engine may only be terminated when this supervisor started it and still
 * holds the live child handle with an unchanged process identity. Adopted,
 * borrowed, shared and unidentified engines are NEVER terminated: uncertain
 * ownership is a REFUSAL, not permission to kill.
 *
 * Every scenario runs in its OWN child process with its OWN port, token file,
 * CipherHome and artifact path. The certified engine (127.0.0.1:8788) and the
 * live Cipher daemon (127.0.0.1:8741) are never involved — and their liveness
 * is asserted before and after the whole suite.
 *
 * The same scenarios are replayed against the ARCHIVED PRE-FIX supervisor to
 * prove the defect existed and is now fixed (failing before, passing after).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SCENARIO = path.join(HERE, '_fixtures', 'supervisor-scenario.mjs');
const NEW_SUPERVISOR = pathToFileURL(path.join(REPO, 'src', 'engine', 'supervisor.mjs')).href;
// The ARCHIVED PRE-FIX supervisor lives INSIDE the repository now, so this
// test does not depend on any path outside it. The copy is byte-identical to
// the archived pre-fix tree: src/engine/supervisor.mjs has sha256
// 92cf1229378c9a2ef9a4b1292e17d25a7043e90ec1a625d4bbc5287dc7e38bdd. The
// baseline is what proves the defect existed, so it must not drift.
const BASE_SUPERVISOR = pathToFileURL(
  path.join(HERE, '_fixtures', 'supervisor-baseline', 'src', 'engine', 'supervisor.mjs'),
).href;

// The live stack is DISCOVERED, never hardcoded.
//
// A hardcoded PID made this safety net a false red the moment the live stack
// was legitimately restarted: the assertion then tested a PID that no longer
// existed rather than the thing it exists to protect. The live owners are
// found by the port they serve, and the net then proves that the SAME owners
// are still serving after the suite has run.
const LIVE_CIPHER_PORT = 8741;
const LIVE_ENGINE_PORT = 8788;

function portOwnerPid(port) {
  try {
    const r = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    const line = String(r.stdout || '')
      .split(/\r?\n/)
      .find((l) => l.includes(':' + port + ' ') && l.includes('LISTENING'));
    const pid = line ? Number(line.trim().split(/\s+/).pop()) : 0;
    return Number.isFinite(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

let liveCipherPidAtStart = null;
let liveEnginePidAtStart = null;

// ---- isolated fixture world ------------------------------------------------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-sup-ownership-'));
const HOME = path.join(TMP, 'home');
fs.mkdirSync(HOME, { recursive: true });
const TOKEN_FILE = path.join(TMP, 'token');
const TOKEN = `supervisor-ownership-test-${process.pid}-${Date.now()}`;
fs.writeFileSync(TOKEN_FILE, TOKEN, 'utf8');

// A dummy artifact the supervisor is allowed to spawn and own: a copy of the
// node binary, RENAMED to look like the real engine, in a directory that also
// holds an extensionless `serve` script so the supervisor's own spawn
// arguments (cwd = artifact dir) run it.
//
// The engine-like name matters: the pre-fix supervisor only terminated
// processes whose tasklist image name contained "covert-engine", so a faithful
// reproduction of the defect needs a foreign engine that looks like one.
const ENG_DIR = path.join(TMP, 'eng');
fs.mkdirSync(ENG_DIR, { recursive: true });
fs.writeFileSync(path.join(ENG_DIR, 'serve'), 'setInterval(() => {}, 1000);\n', 'utf8');
const DUMMY_EXE = path.join(ENG_DIR, 'covert-engine-lfm3-fake.exe');
//
// A HARD LINK, not a copy.
//
// Copying the Node executable made this test cost ~98 MB of the operator's
// drive on EVERY run, and the fixture was never removed: 71 runs leaked
// 6.99 GB into the OS temp directory, filled C: to 100%, and stopped the
// certified engine from serving. A hard link gives the same executable with
// the same tasklist image name at ZERO disk cost.
//
// A hard link cannot cross volumes, so the link source must live on the same
// volume as the fixture. The copy remains as a last-resort fallback.
function nodeExeOnVolume(volumeRoot) {
  const candidates = [];
  const roots = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs'),
    path.join(process.env.ProgramFiles || '', 'nodejs'),
    'C:\\NomadicLabs\\runtime',
  ];
  for (const root of roots) {
    if (!root) continue;
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = path.join(root, e.name, e.isDirectory() ? 'runtime' : '', 'node.exe');
      try { if (fs.existsSync(p)) candidates.push(p); } catch { /* ignore */ }
    }
    const direct = path.join(root, 'node.exe');
    try { if (fs.existsSync(direct)) candidates.push(direct); } catch { /* ignore */ }
  }
  candidates.push(process.execPath);
  return candidates.find((p) => {
    try { return path.parse(p).root.toLowerCase() === path.parse(TMP).root.toLowerCase(); }
    catch { return false; }
  }) || null;
}

let dummyCost = 'copy';
const linkSource = nodeExeOnVolume(path.parse(TMP).root);
if (linkSource) {
  try {
    fs.linkSync(linkSource, DUMMY_EXE);
    dummyCost = 'hardlink';
  } catch {
    // fall through to the copy
  }
}
if (dummyCost === 'copy') {
  try {
    // A HARD LINK, as the comment above says. copyFileSync put a full copy of
    // the 103 MB node binary on C: for every run of this suite, and if the
    // fake engine still held the file when the suite ended the whole
    // directory leaked - which is how C: reached 100% and took the machine
    // down. A hard link costs no space.
    try {
      fs.linkSync(process.execPath, DUMMY_EXE);
    } catch {
      fs.copyFileSync(process.execPath, DUMMY_EXE);
    }
  } catch (e) {
    // A fixture that cannot be created must fail loudly, not silently.
    throw new Error('SUPERVISOR OWNERSHIP: the fake engine executable could not be created: ' + e.message);
  }
}
const MISSING_EXE = path.join(TMP, 'absent', 'engine.exe');

// The fixture is removed when the suite ends, so a run leaves nothing behind.
// The removal retries, because the scenario kills the fake engine just before
// the suite ends and Windows can hold the file open for a moment afterwards.
test.after('SUPERVISOR OWNERSHIP: the fixture is removed when the suite ends', () => {
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    // A fixture that cannot be removed must never fail the suite; with a hard
    // link it costs no disk space anyway.
  }
});

// ---- helpers ---------------------------------------------------------------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

function portOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    const done = (v) => { try { sock.destroy(); } catch { /* ignore */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}

async function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

// The scenario needs its port before it starts, so the port is allocated
// asynchronously by the caller.
async function scenario(name, supervisorModule, { engineExe = DUMMY_EXE, timeoutMs = 90000 } = {}) {
  const port = await freePort();
  const env = {
    ...process.env,
    SCENARIO: name,
    SCENARIO_PORT: String(port),
    SCENARIO_TOKEN_FILE: TOKEN_FILE,
    SCENARIO_ENGINE_EXE: engineExe,
    SCENARIO_ENGINE_BIN: DUMMY_EXE,
    SUPERVISOR_MODULE: supervisorModule,
    CIPHER_HOME: HOME,
    COVERT_PORT: String(port),
    COVERT_TOKEN_FILE: TOKEN_FILE,
    COVERT_ENGINE_EXE: engineExe,
    COVERT_WEDGE_GRACE_MS: '1200',
    COVERT_BUSY_GRACE_MS: '1200',
  };
  const r = spawnSync(process.execPath, [SCENARIO], { env, encoding: 'utf8', timeout: timeoutMs });
  const line = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
  let result;
  try {
    result = line ? JSON.parse(line) : null;
  } catch {
    result = null;
  }
  return {
    port,
    result,
    stdout: String(r.stdout || ''),
    stderr: String(r.stderr || ''),
    status: r.status,
    signal: r.signal,
  };
}

// ---- global safety net -----------------------------------------------------
test('SUPERVISOR SAFETY: the certified engine and live Cipher are alive before the suite', async () => {
  liveCipherPidAtStart = portOwnerPid(LIVE_CIPHER_PORT);
  liveEnginePidAtStart = portOwnerPid(LIVE_ENGINE_PORT);
  assert.ok(liveCipherPidAtStart, `live Cipher daemon must be serving ${LIVE_CIPHER_PORT}`);
  assert.ok(liveEnginePidAtStart, `certified engine must be serving ${LIVE_ENGINE_PORT}`);
  assert.ok(alive(liveCipherPidAtStart), 'live Cipher daemon must be alive');
  assert.ok(alive(liveEnginePidAtStart), 'certified engine must be alive');
  assert.ok(await portOpen(LIVE_CIPHER_PORT), 'live Cipher port must be open');
  assert.ok(await portOpen(LIVE_ENGINE_PORT), 'certified engine port must be open');
});

// This MUST run after every scenario in this file. As a plain top-level test it
// ran BEFORE them, which made the name a lie: it asserted liveness before the
// scenarios had done anything. `after` is the primitive that means what the
// name says.
test.after('SUPERVISOR SAFETY: the certified engine and live Cipher survived the suite', async () => {
  assert.ok(liveCipherPidAtStart, 'the live Cipher owner was recorded before the suite');
  assert.ok(liveEnginePidAtStart, 'the certified engine owner was recorded before the suite');
  assert.ok(alive(liveCipherPidAtStart), 'live Cipher daemon must still be alive');
  assert.ok(alive(liveEnginePidAtStart), 'certified engine must still be alive');
  assert.equal(portOwnerPid(LIVE_CIPHER_PORT), liveCipherPidAtStart, 'the live Cipher port must still have the SAME owner');
  assert.equal(portOwnerPid(LIVE_ENGINE_PORT), liveEnginePidAtStart, 'the certified engine port must still have the SAME owner');
  assert.ok(await portOpen(LIVE_CIPHER_PORT), 'live Cipher port must still be open');
  assert.ok(await portOpen(LIVE_ENGINE_PORT), 'certified engine port must still be open');
});

// ---- the ownership rule, as a pure function --------------------------------
test('SUPERVISOR OWNERSHIP: the decision rule refuses every engine we did not start', async () => {
  const { ownershipDecision } = await import(pathToFileURL(path.join(REPO, 'src', 'engine', 'supervisor.mjs')).href);
  assert.deepEqual(
    ownershipDecision({ ownedPid: null, portOwner: null }),
    { action: 'spawn', ownership: 'none', reason: 'PORT_FREE' },
  );
  assert.equal(
    ownershipDecision({ ownedPid: 100, portOwner: 100, engineReachable: true, engineBusy: false }).action,
    'recycle_eligible',
  );
  assert.equal(
    ownershipDecision({ ownedPid: 100, portOwner: 100, engineReachable: true, engineBusy: true }).action,
    'wait',
  );
  // a foreign holder, reachable or not
  assert.equal(ownershipDecision({ ownedPid: 100, portOwner: 999 }).action, 'refuse');
  assert.equal(ownershipDecision({ ownedPid: null, portOwner: 999 }).action, 'refuse');
  assert.equal(ownershipDecision({ ownedPid: null, portOwner: 999, engineReachable: true }).action, 'refuse');
});

// ---- structural guard ------------------------------------------------------
test('SUPERVISOR OWNERSHIP: there is exactly one kill path and it targets the owned child', () => {
  const src = fs.readFileSync(path.join(REPO, 'src', 'engine', 'supervisor.mjs'), 'utf8');
  const kills = src.match(/taskkill\.exe/g) || [];
  assert.equal(kills.length, 1, `expected one kill site, found ${kills.length}`);
  assert.match(src, /taskkill\.exe', \['\/PID', String\(record\.pid\)/, 'the kill must target the owned record pid');
  // the port owner is observed, never killed
  const killIdx = src.indexOf('taskkill.exe');
  assert.doesNotMatch(
    src.slice(killIdx, killIdx + 200),
    /portOwner/,
    'the port owner must never appear in a kill target',
  );
  assert.match(src, /NOT_OWNED_BY_THIS_SUPERVISOR/, 'the refusal must be recorded');
});

// ---- the busy rule, as a structural guard -----------------------------------
//
// MEASURED (live Qwen3.5-4B through the certified Covert Engine): the engine
// answers GET /v1/system in 4-103 ms WHILE it is generating, so a busy engine
// is provably responsive.
//
// MEASURED (frozen v5 acceptance run 9): the acceptance suite keeps the
// engine's single Engine-owned session ACTIVE almost continuously - the
// measured gap between cases is ~0.1 s, far shorter than the 4 s poll - so a
// wall-clock busy timer never resets. The old ceiling killed that HEALTHY,
// WORKING engine about 15 minutes into the run (terminated 11 seconds inside
// the predicted mark) and every remaining case failed with ENGINE_UNAVAILABLE
// in 0.7 s: the suite went from 25/28 to 15/28.
//
// A busy engine is doing the operator's work. It is never recycled on a
// timer. The ways out are the engine's OWN fatal phase and a probe that
// cannot reach it at all.
test('SUPERVISOR OWNERSHIP: a busy engine is never recycled on a wall clock', () => {
  const src = fs.readFileSync(path.join(REPO, 'src', 'engine', 'supervisor.mjs'), 'utf8');
  assert.doesNotMatch(src, /BUSY_TIMEOUT/, 'a busy engine must not be killed by a timer');
  assert.doesNotMatch(
    src,
    /busyMs\s*>\s*BUSY_GRACE_MS[\s\S]{0,240}?recycleEngine/i,
    'the busy grace must never decide a kill',
  );
  assert.match(src, /FATAL_SESSION_PHASE/, "the engine's own fatal phase must still recycle it");
  assert.match(src, /WEDGE_TIMEOUT/, 'an engine the probe cannot reach must still be recycled');
});

// ---- negative scenarios (isolated) ----------------------------------------
test('SUPERVISOR OWNERSHIP: graceful shutdown does not terminate an adopted engine', async () => {
  const { result } = await scenario('foreign-graceful-shutdown', NEW_SUPERVISOR);
  assert.ok(result, 'scenario produced no result');
  assert.equal(result.error, undefined, String(result.error || ''));
  assert.equal(result.foreign_alive_after_stop, true, 'an adopted engine MUST survive a graceful shutdown');
  assert.deepEqual(result.stop.stopped, [], 'nothing may be terminated');
  assert.equal(result.stop.refused.length, 1, 'the port holder must be recorded as refused');
  assert.equal(result.stop.refused[0].pid, result.foreign_pid);
  assert.equal(result.stop.refused[0].reason, 'NOT_OWNED_BY_THIS_SUPERVISOR');
  assert.equal(result.observed.ownership, 'not_owned');
  assert.equal(result.observed.adopted, true);
});

test('SUPERVISOR OWNERSHIP: recycling does not terminate an engine we did not start', async () => {
  const { result } = await scenario('foreign-recycle', NEW_SUPERVISOR);
  assert.ok(result, 'scenario produced no result');
  assert.equal(result.error, undefined, String(result.error || ''));
  assert.match(String(result.observed.reason || ''), /not owned|REFUS/i, `unexpected reason: ${result.observed.reason}`);
  assert.equal(result.observed.ownership, 'not_owned');
  assert.equal(result.foreign_alive_before_stop, true);
  assert.equal(result.foreign_alive_after_stop, true, 'a wedge must NOT trigger the termination of a foreign engine');
});

test('SUPERVISOR OWNERSHIP: a port conflict does not terminate the holder or spawn a second engine', async () => {
  const { result } = await scenario('foreign-port-conflict', NEW_SUPERVISOR);
  assert.ok(result, 'scenario produced no result');
  assert.equal(result.error, undefined, String(result.error || ''));
  assert.equal(result.observed.ownership, 'not_owned');
  assert.equal(result.spawned_our_own, false, 'no second engine may be started on a held port');
  assert.equal(result.foreign_alive_after_stop, true, 'the port holder MUST survive');
  assert.deepEqual(result.stop.stopped, []);
});

test('SUPERVISOR OWNERSHIP: a failed startup terminates nothing', async () => {
  const { result } = await scenario('failed-startup', NEW_SUPERVISOR, { engineExe: MISSING_EXE });
  assert.ok(result, 'scenario produced no result');
  assert.equal(result.error, undefined, String(result.error || ''));
  assert.equal(result.observed.reason, 'CERTIFIED_ARTIFACT_MISSING');
  assert.equal(result.killed_anyone, false, 'a failed startup must not terminate anything');
  assert.deepEqual(result.stop.stopped, []);
});

// ---- positive scenario ------------------------------------------------------
test('SUPERVISOR OWNERSHIP: an engine this supervisor started IS cleaned up', async () => {
  const { result } = await scenario('owned-child-cleanup', NEW_SUPERVISOR);
  assert.ok(result, 'scenario produced no result');
  assert.equal(result.error, undefined, String(result.error || ''));
  assert.equal(result.observed.ownership, 'owned');
  assert.equal(result.child_alive_before_stop, true, 'the owned child must be running');
  assert.equal(result.child_alive_after_stop, false, 'the owned child MUST be terminated on shutdown');
  assert.ok(result.stop.stopped.includes(result.observed.pid), 'the owned child must be reported as stopped');
});

// ---- the defect, proven against the archived pre-fix supervisor --------------
test('SUPERVISOR OWNERSHIP (BASELINE): the pre-fix supervisor DID kill an adopted engine', async () => {
  const { result } = await scenario('foreign-graceful-shutdown', BASE_SUPERVISOR);
  assert.ok(result, 'baseline scenario produced no result');
  assert.equal(
    result.foreign_alive_after_stop,
    false,
    'baseline (pre-fix) supervisor is expected to kill the adopted engine — that is the defect. scenario: '
      + JSON.stringify(result),
  );
  assert.ok(result.stop.stopped.length >= 1, 'the pre-fix supervisor terminated the port holder: ' + JSON.stringify(result.stop));
});
