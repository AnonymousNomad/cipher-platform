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
import { CIPHER_HOME, PORT } from './config.mjs';
import { providerHealth, startProviderSupervisor, stopProviderSupervisor } from './engine/provider.mjs';
import { buildRegistry } from './workshop/registry.mjs';

const args = new Set(process.argv.slice(2));

const pidFile = () => path.join(CIPHER_HOME, 'state', 'cipher.pid');

// `--stop`: graceful shutdown of a running daemon. The HTTP path lets the
// daemon record its own state (journal + evidence) before exiting; the PID
// kill is the fallback when the daemon is not answering. Never kills by name.
async function stopDaemon() {
  const graceful = new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: '/api/shutdown', method: 'POST', timeout: 4000 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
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
      console.error('stop failed:', err);
      process.exit(1);
    })
    .then(() => process.exit(0));
} else {
  boot().catch((err) => {
    console.error('Cipher failed to boot:', err);
    process.exit(1);
  });
}

// A daemon that dies without saying why is indistinguishable from a daemon
// that was never started. Every exit path is made observable.
process.on('unhandledRejection', (reason) => {
  console.error(`[cipher] unhandled rejection: ${reason?.stack || reason}`);
});
process.on('uncaughtException', (err) => {
  console.error(`[cipher] uncaught exception: ${err?.stack || err}`);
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
  const matchingBackendAnswers = async () => {
    try {
      const res = await fetch(`http://${HOST}:${PORT}/api/status`, { signal: AbortSignal.timeout(1800) });
      if (!res.ok) return false;
      const body = await res.json();
      return String(body?.home || '').toLowerCase() === String(CIPHER_HOME).toLowerCase();
    } catch { return false; }
  };
  try {
    fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx' });
  } catch {
    let holder = null;
    let lockAgeMs = Number.POSITIVE_INFINITY;
    try {
      holder = fs.readFileSync(lockPath, 'utf8').trim();
      lockAgeMs = Date.now() - fs.statSync(lockPath).mtimeMs;
    } catch { /* unreadable */ }
    // A live holder is respected while it is still booting (short grace) or
    // while its configured API answers with the same home. A reused PID on a
    // stale lock must not wedge the home forever.
    if (holder && pidAlive(holder) && lockAgeMs < 120000) {
      console.log(`[cipher] another daemon is starting (pid ${holder}); exiting.`);
      process.exit(0);
    }
    if (holder && await matchingBackendAnswers()) {
      console.log(`[cipher] another daemon already serves this home (pid ${holder}); exiting.`);
      process.exit(0);
    }
    // Stale lock from a hard-killed daemon (or a reused PID): reclaim it.
    console.log(`[cipher] stale lock from pid ${holder || 'unknown'}; reclaiming.`);
    try { fs.writeFileSync(lockPath, String(process.pid)); } catch { /* raced loser exits below */ }
  }
  const removeLock = () => { try { fs.unlinkSync(lockPath); } catch { /* already gone */ } };

  // The certified engine is Cipher's brain. The supervisor starts it and keeps
  // exactly one certified instance alive; it reports honestly when the brain
  // is not yet ready rather than pretending.
  startProviderSupervisor();

  const h = await providerHealth();
  record('boot', { engine_reachable: h.reachable, engine_reason: h.reason || null });

  const { url } = await startServer();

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
  console.log(`  engine   : ${h.reachable ? 'reachable' : `starting (${h.reason})`}`);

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
  process.on('exit', () => removeLock());
}
