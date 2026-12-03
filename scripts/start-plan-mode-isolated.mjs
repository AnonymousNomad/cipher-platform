// Start only the isolated PLAN MODE daemon/engine binding. No src import occurs
// in this parent process; every CIPHER_HOME/COVERT_* value is set in the child.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertScratchPath } from './plan-live-contract.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function portListening(port, host = '127.0.0.1', timeoutMs = 700) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (value) => { if (!done) { done = true; socket.destroy(); resolve(value); } };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export async function assertPortFree(port) {
  if (await portListening(port)) {
    const error = new Error(`port ${port} is already listening; refusing to adopt or replace it`);
    error.code = 'LIVE_PORT_BUSY';
    throw error;
  }
  return true;
}

export async function waitForPort(port, { open = true, timeoutMs = 120000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await portListening(port) === open) return true;
    await sleep(500);
  }
  return false;
}

export async function startIsolatedDaemon({ scratch }) {
  assertScratchPath(scratch);
  const home = path.join(scratch, 'home');
  const missions = path.join(scratch, 'missions');
  assertScratchPath(home);
  await assertPortFree(8798);
  await assertPortFree(8799);
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(missions, { recursive: true });
  const env = {
    ...process.env,
    CIPHER_HOME: home,
    CIPHER_MISSION_ROOT: missions,
    CIPHER_HOST: '127.0.0.1',
    CIPHER_PORT: '8799',
    CIPHER_PRODUCTION: '0',
    CIPHER_ACTOR_WORKER: 'minimax',
    CIPHER_SAME_DEVICE_BOOTSTRAP: '1',
    COVERT_HOST: '127.0.0.1',
    COVERT_PORT: '8798',
    COVERT_TOKEN_FILE: path.join(scratch, 'engine-token'),
    COVERT_ENGINE_EXE: 'E:\\covert-engine-r7\\covert-engine.exe',
    COVERT_ENGINE_MODEL: 'E:\\models\\gemma4-e4b\\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    COVERT_ENGINE_LLAMA_DLL: 'E:\\covert-engine-r7\\llama.dll',
  };
  if (env.CIPHER_HOME.toLowerCase() === 'e:\\cipherhome') throw new Error('production home refused');
  const logFile = path.join(scratch, 'daemon.log');
  const log = fs.createWriteStream(logFile, { flags: 'a' });
  log.on('error', () => {});
  const child = spawn(process.execPath, ['src/main.mjs'], {
    cwd: ROOT, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  return { child, env, logFile };
}

export function childExit(child, timeoutMs = 30000) {
  if (child.exitCode !== null || child.signalCode) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => { child.off('exit', done); resolve(false); }, timeoutMs);
    const done = () => { clearTimeout(timer); resolve(true); };
    child.once('exit', done);
  });
}

export async function stopTrackedChild(child) {
  if (!child || child.exitCode !== null || child.signalCode) return true;
  child.kill();
  return childExit(child, 90000);
}
