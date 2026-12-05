#!/usr/bin/env node
import './models/boot-selection.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ensureHome } from './home.mjs';
import { loadIdentity } from './identity.mjs';
import { addMemory } from './memory.mjs';
import { sync as syncHelix } from './memory/helix-adapter.mjs';
import { writeJournal } from './journal.mjs';
import { record } from './evidence.mjs';
import { startServer } from './server.mjs';
import { probeBackend as probeBackendImpl, decideBoot } from './boot-guard.mjs';
import { CIPHER_HOME, HOST, PORT } from './config.mjs';
import { providerHealth, startProviderSupervisor, stopProviderSupervisor } from './engine/provider.mjs';
import { buildRegistry } from './workshop/registry.mjs';
import { applyPersistedSelection } from './models/swap.mjs';
import { readHttpToken } from './http-credential.mjs';
import { scrubSecretText } from './execution-trace.mjs';

const args = new Set(process.argv.slice(2));

const pidFile = () => path.join(CIPHER_HOME, 'state', 'cipher.pid');

// `--stop`: graceful shutdown of a running daemon. The HTTP path lets the
// daemon record its own state (journal + evidence) before exiting; the PID
// kill is the fallback when the daemon is not answering. Never kills by name.
async function stopDaemon() {
  const token = readHttpToken(CIPHER_HOME);
  const graceful = new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: '/api/shutdown', method: 'POST', timeout: 4000,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end('{}');
  });
  const viaApi = await graceful;
  if (viaApi) {
    console.log('Cipher stopped gracefully (recorded its own shutdown).');
    return;
  }
  let pid = null;
  try {
    pid = Number(fs.readFileSync(pidFile(), 'utf8').trim());
  } catch {
    pid = null;
  }
  if (Number.isFinite(pid) && pid > 0) {
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('taskkill.exe', ['/PID', String(pid), '/F'], { windowsHide: true });
    console.log(r.status === 0 ? `Cipher (pid ${pid}) terminated (was not answering).` : `No process for pid ${pid}.`);
    try { fs.unlinkSync(pidFile()); } catch { /* already gone */ }
    return;
  }
  console.log('Cipher is not running (no live API, no pid file).');
}

if (args.has('--stop')) {
  stopDaemon()
    .catch((err) => {
      console.error('stop failed:', scrubSecretText(err && err.message ? err.message : err));
      process.exit(1);
    })
    .then(() => process.exit(0));
} else {
  boot().catch((err) => {
    console.error('Cipher failed to boot:', scrubSecretText(err && err.message ? err.message : err));
    process.exit(1);
  });
}

// A daemon that dies without saying why is indistinguishable from a daemon
// that was never started. Every exit path is made observable.
process.on('unhandledRejection', (reason) => {
  console.error('[cipher] unhandled rejection: ' + scrubSecretText(reason && reason.stack ? reason.stack : reason));
});
process.on('uncaughtException', (err) => {
  console.error('[cipher] uncaught exception: ' + scrubSecretText(err && err.stack ? err.stack : err));
  process.exit(1);
});
process.on('exit', (code) => {
  if (code !== 0) console.error(`[cipher] exiting with code ${code}`);
});

async function boot() {
  ensureHome();
  const identity = loadIdentity();

  if (args.has('--status')) {
    const h = await providerHealth();
    console.log(JSON.stringify({ identity: { id: identity.id, name: identity.name, born: identity.born }, home: CIPHER_HOME, engine: h }, null, 2));
    return;
  }

  // Single-instance lock, acquired BEFORE any slow boot work. Overnight the
  // watchdog kept spawning launchers while a wedged listener held the port,
  // and three boot-losers hung before reaching the bind — four concurrent
  // daemons. The lock makes duplicate instances impossible deterministically:
  // 'wx' fails if the file exists; the loser reads the winner's pid, reports,
  // and exits 0 (a duplicate starting is success of the service, not an error).
  const lockPath = path.join(CIPHER_HOME, 'state', 'cipher.lock');
  const pidAlive = (pid) => {
    try { process.kill(Number(pid), 0); return true; } catch (e) { return e?.code === 'EPERM'; }
  };
  const lockHolder = () => {
    try {
      return { pid: fs.readFileSync(lockPath, 'utf8').trim(), ageMs: Date.now() - fs.statSync(lockPath).mtimeMs };
    } catch { return { pid: null, ageMs: Number.POSITIVE_INFINITY }; }
  };
  const ownsLock = () => {
    try { return fs.readFileSync(lockPath, 'utf8').trim() === String(process.pid); } catch { return false; }
  };
  const removeLock = () => {
    // Only the owner may remove the lock. A daemon that lost the race must
    // never delete the winner's lock on its way out.
    if (!ownsLock()) return;
    try { fs.unlinkSync(lockPath); } catch { /* already gone */ }
  };

  // The probe and the decision it feeds live in src/boot-guard.mjs: the part
  // of the boot that must be PROVABLE is pure and tested there rather than
  // inline here.

  // The PORT is the mutex. Only one daemon can bind it, so the daemon that
  // binds it is the daemon. The lock file is a recovery hint for a daemon
  // that was hard-killed; it is written by the owner after the bind and
  // removed by the owner only.
  //
  // MEASURED (R4a): the previous guard asked the incumbent whether it was
  // alive before deciding to reclaim the lock, but (a) it referenced HOST
  // without importing it, so the probe threw a ReferenceError and every
  // answer was "nobody is there", and (b) its 1800 ms budget could not
  // survive a busy daemon. A HEALTHY backend was therefore judged dead, the
  // lock was reclaimed, the bind collided with EADDRINUSE and the daemon
  // exited 1 - which the desktop app reports as "Cipher is not working".
  //
  // The slow work now happens AFTER the bind, so only one daemon ever loads
  // the engine and the others fail fast on the bind instead of hanging
  // before it.
  let url = null;
  for (let attempt = 1; ; attempt++) {
    try {
      ({ url } = await startServer());
      break;
    } catch (err) {
      if (err?.code !== 'EADDRINUSE') throw err;
      const probe = await probeBackendImpl({ host: HOST, port: PORT, home: CIPHER_HOME, bearer: readHttpToken(CIPHER_HOME), requireAuth: true });
      const decision = decideBoot({ probe, host: HOST, port: PORT, home: CIPHER_HOME, attempt, maxAttempts: 3 });
      if (decision.action === 'attach') {
        console.log(scrubSecretText(decision.message));
        // This loser owns no listener/model. Let pending native HTTP handles
        // finish closing rather than forcing process exit during their teardown.
        process.exitCode = 0;
        return;
      }
      if (decision.action === 'retry') {
        console.log(scrubSecretText(decision.message));
        continue;
      }
      console.error(scrubSecretText(decision.message));
      process.exitCode = 1;
      return;
    }
  }

  // We own the port. Now, and only now, we own the lock. A lock left behind
  // by a live pid means the pid was reused: we hold the port, so we take the
  // lock and say so.
  const previous = lockHolder();
  if (previous.pid && previous.pid !== String(process.pid) && pidAlive(previous.pid)) {
    console.log(`[cipher] took the lock from pid ${previous.pid} (it does not hold ${HOST}:${PORT}).`);
  }
  try {
    fs.writeFileSync(lockPath, String(process.pid));
  } catch { /* non-fatal: the port is the real mutex */ }
  // The HTTP listener can accept a shutdown request before the remaining boot
  // work completes. Install ownership-checked cleanup now so an early exit
  // cannot strand this lock.
  process.on('exit', removeLock);

  // The certified engine is Cipher's brain. The supervisor starts it and keeps
  // exactly one certified instance alive; it reports honestly when the brain
  // is not yet ready rather than pretending.
  //
  // The ROSTER's selection is applied BEFORE the supervisor starts anything,
  // so the engine's FIRST load already uses the tier the operator chose.
  // Otherwise every boot would load the resident and then immediately throw
  // it away to load the chosen model - two 254-second loads instead of one.
  try {
    const selection = await applyPersistedSelection();
    if (selection.applied) {
      record('boot', { roster_tier: selection.tier, roster_label: selection.label, roster_model: selection.model });
    } else if (selection.reason && selection.requested && selection.requested !== 'cipher') {
      record('boot', { roster_tier_fallback: selection.requested, reason: selection.reason, detail: selection.detail });
    }
  } catch (e) {
    record('boot', { roster_selection_error: String(e?.message || e) });
  }
  startProviderSupervisor();

  const h = await providerHealth();
  record('boot', { engine_reachable: h.reachable, engine_reason: h.reason || null });

  // The capability registry is measured with real probes, which takes about
  // half a minute. It is warmed in the BACKGROUND so the control deck has
  // real data by the time anyone looks at it, and the server never waits
  // for it on a request.
  buildRegistry()
    .then((r) => {
      console.log(`  workshop: ${r.entries.length} capabilities measured (${r.counts.READY ?? 0} ready)`);
    })
    .catch(() => {
      console.log('  workshop: capability measurement failed; the deck will say so');
    });

  console.log(`Cipher online.`);
  console.log(`  identity : ${identity.name} (${identity.id})`);
  console.log(`  home     : ${CIPHER_HOME}`);
  console.log(`  url      : ${url}`);
  console.log(`  engine   : ${h.reachable ? 'reachable' : `starting (${scrubSecretText(h.reason)})`}`);

  // PID file: the service launcher and --stop use it to address THIS daemon
  // precisely (never kill-by-name, which would endanger unrelated node runs).
  try {
    fs.mkdirSync(path.dirname(pidFile()), { recursive: true });
    fs.writeFileSync(pidFile(), String(process.pid), 'utf8');
  } catch { /* non-fatal: --stop falls back to the HTTP path */ }

  addMemory({ form: 'self', text: 'Cipher came online.', tags: ['boot'], source: 'system' });
  writeJournal('Came online.', { event: 'boot' });
  try { syncHelix(); } catch { /* sidecar mirror is best-effort; Tier-A remains authoritative */ }

  const shutdown = () => {
    console.log('\nCipher going quiet.');
    record('shutdown', {});
    try { fs.unlinkSync(pidFile()); } catch { /* already gone */ }
    removeLock();
    stopProviderSupervisor();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  // A hard kill (taskkill /F) cannot run handlers — the lock would strand and
  // block every future boot. The lock is therefore liveness-checked, not
  // trusted blindly: on EEXIST the winner verifies the recorded pid is still
  // running before refusing; a dead holder's lock is reclaimed.
}
