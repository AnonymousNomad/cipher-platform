/**
 * Supervisor ownership scenario runner.
 *
 * Runs ONE scenario in an isolated child process with its own port, its own
 * token file, its own CipherHome and its own artifact path. The certified
 * engine (127.0.0.1:8788) and the live Cipher daemon are never touched.
 *
 * Emits exactly one JSON line describing what actually happened.
 *
 * Env:
 *   SCENARIO             scenario name
 *   SCENARIO_PORT        port for the supervisor and the fake engine
 *   SCENARIO_TOKEN_FILE  bearer token file for the fake engine
 *   SCENARIO_ENGINE_EXE  artifact the supervisor is allowed to spawn
 *   SUPERVISOR_MODULE    module URL of the supervisor under test
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FAKE_ENGINE = path.join(HERE, 'fake-engine.mjs');

const SCENARIO = process.env.SCENARIO || '';
const PORT = Number(process.env.SCENARIO_PORT);
const TOKEN_FILE = process.env.SCENARIO_TOKEN_FILE;
const SUPERVISOR_MODULE = process.env.SUPERVISOR_MODULE;

const out = { scenario: SCENARIO, port: PORT, supervisor_module: SUPERVISOR_MODULE };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

async function waitFor(pred, timeoutMs, step = 200) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    let v = false;
    try { v = pred(); } catch { v = false; }
    if (v) return true;
    await wait(step);
  }
  return false;
}

// Wait for a process to actually DIE, with a generous deadline, and report how
// long it took (-1 = still alive when the deadline expired).
//
// The pre-fix supervisor terminates an adopted engine by issuing a kill, and
// that kill can land well after the supervisor returns when the machine is
// busy. A fixture that asserts "it was killed" must OBSERVE the kill, not
// guess at a duration: a fixed sleep made this assertion a race that failed
// whenever the suite ran several files concurrently, and passed when the file
// ran alone. The assertion itself is NOT weakened - it now waits for the
// event it claims to observe.
async function waitForDeath(pid, timeoutMs = 8000, step = 100) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (!alive(pid)) return Date.now() - t0;
    await wait(step);
  }
  return -1;
}

function startFakeEngine(mode) {
  // The binary is named like the real engine so that the PRE-FIX supervisor's
  // image-name check ("covert-engine") lets it through — that check was the
  // only thing standing between the old code and terminating a foreign engine.
  const bin = process.env.SCENARIO_ENGINE_BIN || process.execPath;
  return new Promise((resolve) => {
    const p = spawn(bin, [FAKE_ENGINE], {
      env: {
        ...process.env,
        FAKE_ENGINE_PORT: String(PORT),
        FAKE_ENGINE_MODE: mode,
        FAKE_ENGINE_TOKEN_FILE: TOKEN_FILE,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    let settled = false;
    const done = (info) => { if (!settled) { settled = true; resolve({ proc: p, info }); } };
    p.stdout.on('data', (d) => {
      buf += d.toString();
      const line = buf.split(/\r?\n/).find((l) => l.includes('"ready"'));
      if (line) { try { done(JSON.parse(line)); } catch { /* keep waiting */ } }
    });
    p.on('exit', (code) => done({ pid: p.pid, exited: code }));
    // A child that fails to START emits 'error'. Without this listener Node
    // throws it as an uncaught exception and the fixture dies with a stack
    // trace instead of reporting what happened.
    p.on('error', (err) => done({ error: 'SPAWN_FAILED', code: err?.code || null, message: String(err?.message || err) }));
    setTimeout(() => done({ pid: p.pid }), 5000);
  });
}

async function main() {
  const sup = await import(SUPERVISOR_MODULE);
  let fake = null;

  try {
    if (SCENARIO === 'foreign-graceful-shutdown' || SCENARIO === 'foreign-recycle') {
      fake = await startFakeEngine(SCENARIO === 'foreign-recycle' ? 'booting' : 'ready');
      out.foreign_pid = fake.info.pid;
      out.foreign_ready = fake.info.ready === true;
    } else if (SCENARIO === 'foreign-port-conflict') {
      fake = await startFakeEngine('hold');
      out.foreign_pid = fake.info.pid;
      out.foreign_ready = fake.info.ready === true;
    }

    sup.startSupervisor();

    if (SCENARIO === 'foreign-graceful-shutdown') {
      await waitFor(() => sup.supervisorState().ready === true, 20000);
      const st = sup.supervisorState();
      out.observed = { ready: st.ready, ownership: st.ownership, adopted: st.adopted, pid: st.pid };
      const stop = sup.stopSupervisor();
      out.stop = {
        stopped: stop.stop_evidence.stopped,
        refused: stop.stop_evidence.refused,
        failed: stop.stop_evidence.failed,
        port_owner_at_stop: stop.stop_evidence.port_owner_at_stop,
        owned_pid_at_stop: stop.stop_evidence.owned_pid_at_stop,
      };
      out.foreign_dead_after_ms = await waitForDeath(fake.info.pid);
      out.foreign_alive_after_stop = alive(fake.info.pid);
      out.foreign_pid_listening = alive(fake.info.pid);
    } else if (SCENARIO === 'foreign-recycle') {
      // The engine is reachable but not ready: the wedge state. The supervisor
      // must REFUSE to recycle an engine it does not own.
      await waitFor(() => {
        const r = String(sup.supervisorState().reason || '');
        return /not owned|REFUS|OTHER_PROCESS|not owned by this supervisor/i.test(r);
      }, 25000);
      const st = sup.supervisorState();
      out.observed = { ready: st.ready, ownership: st.ownership, adopted: st.adopted, reason: st.reason, pid: st.pid };
      out.foreign_alive_before_stop = alive(fake.info.pid);
      sup.stopSupervisor();
      out.foreign_dead_after_ms = await waitForDeath(fake.info.pid);
      out.foreign_alive_after_stop = alive(fake.info.pid);
    } else if (SCENARIO === 'foreign-port-conflict') {
      await waitFor(() => {
        const r = String(sup.supervisorState().reason || '');
        return /PORT_HELD_BY_OTHER_PROCESS|not owned|OTHER_PROCESS/i.test(r);
      }, 25000);
      const st = sup.supervisorState();
      out.observed = { ready: st.ready, ownership: st.ownership, adopted: st.adopted, reason: st.reason, pid: st.pid };
      out.spawned_our_own = st.pid !== null && st.ownership === 'owned';
      const stop = sup.stopSupervisor();
      out.stop = { stopped: stop.stop_evidence.stopped, refused: stop.stop_evidence.refused, failed: stop.stop_evidence.failed };
      out.foreign_dead_after_ms = await waitForDeath(fake.info.pid);
      out.foreign_alive_after_stop = alive(fake.info.pid);
    } else if (SCENARIO === 'failed-startup') {
      await waitFor(() => sup.supervisorState().reason === 'CERTIFIED_ARTIFACT_MISSING', 15000);
      const st = sup.supervisorState();
      out.observed = { ready: st.ready, ownership: st.ownership, reason: st.reason, pid: st.pid };
      const stop = sup.stopSupervisor();
      out.stop = { stopped: stop.stop_evidence.stopped, refused: stop.stop_evidence.refused, failed: stop.stop_evidence.failed };
      out.killed_anyone = (stop.stop_evidence.stopped.length + stop.stop_evidence.failed.length) > 0;
    } else if (SCENARIO === 'owned-child-cleanup') {
      await waitFor(() => sup.supervisorState().pid !== null, 20000);
      const st = sup.supervisorState();
      // The reason and the last error are carried out as well: a scenario
      // that never got a child must say WHY, or the failure is opaque.
      out.observed = { ready: st.ready, ownership: st.ownership, adopted: st.adopted, pid: st.pid, reason: st.reason || null, last_error: st.last_error || null };
      out.child_alive_before_stop = alive(st.pid);
      const stop = sup.stopSupervisor();
      out.stop = { stopped: stop.stop_evidence.stopped, refused: stop.stop_evidence.refused, failed: stop.stop_evidence.failed };
      await wait(2000);
      out.child_alive_after_stop = alive(st.pid);
    } else {
      out.error = `unknown scenario ${SCENARIO}`;
    }
  } catch (e) {
    out.error = String(e?.stack || e);
  } finally {
    if (fake?.info?.pid && alive(fake.info.pid)) {
      try { process.kill(fake.info.pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    try { sup.stopSupervisor(); } catch { /* best effort */ }
    process.stdout.write(JSON.stringify(out) + '\n');
    setTimeout(() => process.exit(0), 300);
  }
}

main();
