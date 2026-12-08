/**
 * Phase 2 work item: the loud device report, confirmed on the real engine.
 *
 * The fake-engine test proves the refusal. This proves the live projection:
 * what the serving engine actually reports about its device, and that the
 * platform does not refuse a GPU resolution.
 */
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;
const PORT = Number(process.env.CIPHER_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const MAIN = 'E:/pc-manager/src/main.mjs';
const TOKEN_FILE = path.join(HOME, 'state', 'http-auth', 'operator.token');
const OUT = path.join(root, 'evidence', 'phase-02-device-report.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), home_is_scratch: true, port: PORT, steps: {} };
const authHeaders = (t) => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + t });

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-device-daemon.log', { flags: 'a' });
  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_pid = child.pid;

  try {
    let token = null;
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline && !token) {
      if (existsSync(TOKEN_FILE)) {
        try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (/^[a-f0-9]{64}$/.test(raw)) token = raw; } catch { /* not ready */ }
      }
      if (!token) await sleep(2000);
    }
    if (!token) throw new Error('TOKEN_NEVER_APPEARED');

    const started = Date.now();
    let body = null;
    let ready = false;
    while (Date.now() - started < 300_000) {
      try {
        const r = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) });
        body = await r.json().catch(() => null);
        ready = Boolean(body && body.ready === true);
        if (ready) break;
      } catch { /* not up yet */ }
      await sleep(4000);
    }
    report.steps.engine_ready_ms = Math.round(Date.now() - started);
    report.steps.ready = ready;
    if (!ready) throw new Error('ENGINE_NEVER_READY');

    report.steps.device = body.device ?? null;
    report.steps.ready_after_device_check = body.ready ?? null;
    report.steps.reason = body.reason ?? null;
    report.steps.certified = body.certified ?? null;
    report.steps.supervisor_n_gpu_layers = body.supervisor?.n_gpu_layers ?? null;
    report.steps.build_id_observed = body.build_id_observed ?? null;
  } finally {
    const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
    await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 60000); });
    await sleep(5000);
    let stillUp = null;
    try {
      const t = await readFile(TOKEN_FILE, 'utf8').then((s) => s.trim()).catch(() => null);
      await fetch(BASE + '/api/status', { headers: t ? { Authorization: 'Bearer ' + t } : {}, signal: AbortSignal.timeout(4000) });
      stillUp = true;
    } catch { stillUp = false; }
    report.steps.daemon_stopped = !stillUp;
  }

  await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('DEVICE=' + JSON.stringify(report.steps.device));
  console.log('READY=' + report.steps.ready_after_device_check + ' REASON=' + report.steps.reason + ' CERTIFIED=' + report.steps.certified);
  console.log('SUPERVISOR_N_GPU_LAYERS=' + report.steps.supervisor_n_gpu_layers);
  console.log('ENGINE_READY_MS=' + report.steps.engine_ready_ms);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE ' + OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('DEVICE_FAILED=' + report.error);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  process.exit(1);
});
