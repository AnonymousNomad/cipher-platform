import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Droid supervisor.
//
// The droid overlay is a small native process. The daemon starts it, keeps it
// alive, and reports its state honestly.
//
// It is NOT started automatically on boot: the overlay is a visible
// always-on-top window, and putting a window on the operator's screen
// without being asked is a surprise. The daemon exposes it as a capability
// and the operator turns it on.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

export const DROID_EXE =
  process.env.CIPHER_DROID_EXE ||
  path.join(ROOT, 'artifacts', 'cipher-droid', 'CipherDroid.exe');

let child = null;
let state = { running: false, pid: null, reason: 'NOT_STARTED', available: false, path: DROID_EXE };

function exePresent() {
  try {
    return fs.existsSync(DROID_EXE);
  } catch {
    return false;
  }
}

export function droidSupervisorState() {
  return { ...state, available: exePresent() };
}

export function startDroid({ api = 'http://127.0.0.1:8741' } = {}) {
  if (child) return { ...state, already: true };
  if (!exePresent()) {
    state = { ...state, reason: 'NOT_BUILT', available: false };
    return { ...state };
  }
  try {
    child = spawn(DROID_EXE, ['--api', api], {
      windowsHide: true,
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    state = { running: true, pid: child.pid, reason: 'STARTED', available: true, path: DROID_EXE };
    child.on('exit', (code) => {
      child = null;
      state = { running: false, pid: null, reason: `EXITED:${code}`, available: true, path: DROID_EXE };
    });
    child.on('error', (err) => {
      child = null;
      state = { running: false, pid: null, reason: 'SPAWN_FAILED', available: true, path: DROID_EXE, error: String(err?.message || err) };
    });
  } catch (err) {
    state = { running: false, pid: null, reason: 'SPAWN_FAILED', available: true, path: DROID_EXE, error: String(err?.message || err) };
  }
  return { ...state };
}

export function stopDroid() {
  if (!child) return { ...state };
  try {
    spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } catch { /* already gone */ }
  child = null;
  state = { running: false, pid: null, reason: 'STOPPED', available: exePresent(), path: DROID_EXE };
  return { ...state };
}
