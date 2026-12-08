/**
 * PHASE 7 - what does the telemetry route actually answer?
 *
 * The metrics panel stayed NOT MEASURED although the route answered on the first
 * render, so this reads the route directly and prints the KEYS and the STATE of
 * each signal. No value is invented and nothing here is a credential.
 *
 * argv: [daemonPort] [enginePort]
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = Number(process.argv[2] || 8742);
const enginePort = Number(process.argv[3] || 8792);
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase07-telemetry-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};

const daemon = spawn(process.execPath, ['E:/pc-manager/src/main.mjs'], { env, cwd: 'E:/pc-manager', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
const out = { home };
try {
  const base = 'http://127.0.0.1:' + port;
  const started = Date.now();
  let up = false;
  while (Date.now() - started < 120000) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) { up = true; break; } } catch { /* not up */ }
    await sleep(500);
  }
  out.daemon_up = up;
  const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
  const headers = { Authorization: 'Bearer ' + token };
  const began = Date.now();
  const res = await fetch(base + '/api/workshop/telemetry', { headers, signal: AbortSignal.timeout(90000) });
  const text = await res.text();
  out.status = res.status;
  out.ms = Date.now() - began;
  out.content_type = res.headers.get('content-type');
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (body && typeof body === 'object') {
    out.keys = Object.keys(body);
    out.signals = {};
    for (const [key, value] of Object.entries(body)) {
      out.signals[key] = value && typeof value === 'object'
        ? { state: value.state ?? null, value: value.value ?? null, unit: value.unit ?? null, source: value.source ?? null, reason: value.reason ?? null }
        : { raw: String(value).slice(0, 80) };
    }
  } else {
    out.body_head = String(text).slice(0, 300);
  }
} catch (error) {
  out.error = String(error && error.message ? error.message : error);
} finally {
  const stop = spawnSync(process.execPath, ['E:/pc-manager/src/main.mjs', '--stop'], { env, cwd: 'E:/pc-manager', encoding: 'utf8', timeout: 60000, windowsHide: true });
  out.stop = { exit_code: stop.status, stdout: String(stop.stdout || '').slice(-120) };
}
fs.writeFileSync('E:/cipher-platform/evidence/phase-07-telemetry-probe.json', JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(out, null, 1));
