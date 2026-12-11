/**
 * PHASE 7 - render the real client against the real daemon, measure every
 * region, and compare it with the approved reference.
 *
 * It starts the product's own daemon on a scratch home, waits for the certified
 * resident, drives a headless browser on its OWN profile directory over the
 * DevTools protocol, measures each panel's real rectangle in the page, captures
 * a 1440x900 PNG, decodes both images and reports the per-region drift against
 * references/ui-benchmark-face.png. Everything it starts, it stops.
 *
 * argv: <outPng> [daemonPort] [enginePort] [pagePath] [liveAction: on]
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const [outArg, portArg, enginePortArg, pagePath, liveAction] = process.argv.slice(2);
const out = outArg || 'E:/cipher-platform/evidence/phase-07-face-1440x900.png';
const port = Number(portArg || 8742);
const enginePort = Number(enginePortArg || 8792);
const page = pagePath || '/desktop/index.html';
const REFERENCE = 'E:/cipher-platform/references/ui-benchmark-face.png';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DEBUG_PORT = 9400 + (process.pid % 200);
const W = 1440;
const H = 900;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase07-home-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase07-edge-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};
try {
  const bytes = fs.readFileSync('E:/CipherHome/state/model-certifications.json');
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

function edgeForProfile() {
  const cmd = "$p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' } | Select-Object -ExpandProperty ProcessId); if ($p.Count -gt 0) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }";
  try { spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true }); } catch { /* gone */ }
}
function countEdgeForProfile() {
  const cmd = "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' }).Count";
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  return parseInt(String(r.stdout || '').trim(), 10) || 0;
}
const countEdge = () => {
  const r = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq msedge.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  const lines = String(r.stdout || '').split(/\r?\n/).filter((l) => l.includes('msedge.exe'));
  return lines.length;
};

const daemon = spawn(process.execPath, ['E:/pc-manager/src/main.mjs'], { env, cwd: 'E:/pc-manager', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let edge = null;
const receipt = { out, home, port, enginePort, page, started_at: new Date().toISOString(), edge_before: countEdge() };

function decodePng(file) {
  const buf = fs.readFileSync(file);
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (name === 'IDAT') idat.push(data);
    else if (name === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace !== 0 || (type !== 2 && type !== 6)) throw new Error('unsupported png depth=' + depth + ' type=' + type + ' interlace=' + interlace);
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * 3);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += Math.floor((a + b) / 2);
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
      }
      line[i] = v & 255;
    }
    for (let x = 0; x < width; x += 1) {
      const s = x * bpp;
      const d = (y * width + x) * 3;
      pixels[d] = line[s];
      pixels[d + 1] = line[s + 1];
      pixels[d + 2] = line[s + 2];
    }
    prev = line;
  }
  return { width, height, pixels };
}

function regionStats(img, rect) {
  const x0 = Math.max(0, Math.round(rect.x));
  const y0 = Math.max(0, Math.round(rect.y));
  const x1 = Math.min(img.width, Math.round(rect.x + rect.w));
  const y1 = Math.min(img.height, Math.round(rect.y + rect.h));
  let n = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  const lum = [];
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const d = (y * img.width + x) * 3;
      const pr = img.pixels[d];
      const pg = img.pixels[d + 1];
      const pb = img.pixels[d + 2];
      r += pr; g += pg; b += pb; n += 1;
      lum.push(0.2126 * pr + 0.7152 * pg + 0.0722 * pb);
    }
  }
  if (!n) return null;
  const mean = [r / n, g / n, b / n];
  const meanLum = lum.reduce((s, v) => s + v, 0) / n;
  const variance = lum.reduce((s, v) => s + (v - meanLum) * (v - meanLum), 0) / n;
  return { mean: mean.map((v) => Math.round(v * 10) / 10), lum_mean: Math.round(meanLum * 10) / 10, lum_sd: Math.round(Math.sqrt(variance) * 10) / 10, pixels: n };
}

try {
  const base = 'http://127.0.0.1:' + port;
  const upStart = Date.now();
  let up = false;
  while (Date.now() - upStart < 120000) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) { up = true; break; } } catch { /* not up */ }
    await sleep(500);
  }
  receipt.daemon_up = up;
  receipt.daemon_up_ms = Date.now() - upStart;
  const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
  const engineStart = Date.now();
  let engine = null;
  while (Date.now() - engineStart < 300000) {
    try {
      const r = await fetch(base + '/api/engine', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
      engine = await r.json();
      if (engine && engine.supervisor && engine.supervisor.ready === true) break;
    } catch { /* not yet */ }
    await sleep(2000);
  }
  receipt.engine_wait_ms = Date.now() - engineStart;
  receipt.engine = engine ? {
    ready: engine.supervisor ? engine.supervisor.ready : null,
    phase: engine.supervisor ? engine.supervisor.phase : null,
    model: engine.supervisor ? engine.supervisor.model : null,
    serving_sha256: engine.model_identity ? engine.model_identity.sha256_observed : null,
  } : null;

  edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=' + DEBUG_PORT, '--remote-allow-origins=*',
    '--window-size=' + W + ',' + H, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });

  let version = null;
  const vStart = Date.now();
  while (Date.now() - vStart < 60000) {
    try { version = await (await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/version', { signal: AbortSignal.timeout(3000) })).json(); if (version && version.webSocketDebuggerUrl) break; } catch { /* not yet */ }
    await sleep(500);
  }
  if (!version || !version.webSocketDebuggerUrl) throw new Error('DEVTOOLS_ENDPOINT_NEVER_ANSWERED');

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const slot = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) slot.reject(new Error(message.error.message));
      else slot.resolve(message.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = (seq += 1);
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });

  const created = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId: created.targetId, flatten: true });
  const sid = attached.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }, sid);
  await send('Page.navigate', { url: base + page }, sid);

  const readyStart = Date.now();
  while (Date.now() - readyStart < 30000) {
    const state = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }, sid);
    if (state.result && state.result.value === 'complete') break;
    await sleep(300);
  }
  // The panels read their routes after load, and the FIRST telemetry read waits
  // for a counter sample, so the capture waits until the metrics settle rather
  // than for a fixed delay. A capture taken before they settle would show
  // NOT MEASURED for a machine that can measure.
  const settleStart = Date.now();
  while (Date.now() - settleStart < 60000) {
    const state = await send('Runtime.evaluate', {
      expression: "(() => { const cpu = document.getElementById('res-cpu'); return cpu ? String(cpu.textContent) : ''; })()",
      returnByValue: true,
    }, sid);
    if (state.result && state.result.value && state.result.value !== 'NOT MEASURED') break;
    await sleep(1000);
  }
  receipt.settle_ms = Date.now() - settleStart;
  await sleep(1500);

  if (liveAction === 'on') {
    const liveText = "(() => JSON.stringify({ state: (document.getElementById('live-state') || {}).textContent || null, capture: (document.getElementById('live-capture') || {}).textContent || null, note: (document.getElementById('live-note') || {}).textContent || null, disabled: (document.getElementById('live-toggle') || {}).disabled ?? null }))()";
    const offStart = Date.now();
    while (Date.now() - offStart < 90000) {
      const current = JSON.parse((await send('Runtime.evaluate', { expression: liveText, returnByValue: true }, sid)).result.value);
      receipt.live_before = current;
      if (current.state === 'OFF') break;
      await sleep(1000);
    }
    const offShot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } }, sid);
    const offOut = out.replace(/\.png$/, '.off.png');
    fs.writeFileSync(offOut, Buffer.from(offShot.data, 'base64'));
    receipt.live_off_png = offOut;
    await send('Runtime.evaluate', { expression: "document.getElementById('live-toggle').click()", returnByValue: true }, sid);
    const onStart = Date.now();
    while (Date.now() - onStart < 90000) {
      const current = JSON.parse((await send('Runtime.evaluate', { expression: liveText, returnByValue: true }, sid)).result.value);
      receipt.live_after = current;
      if (current.state === 'ARMED' || current.state === 'REFUSED' || current.state === 'UNREADABLE') break;
      await sleep(1000);
    }
    receipt.live_click_wait_ms = Date.now() - onStart;
  }

  const measure = "(() => { const pick = (name, selector) => { const n = document.querySelector(selector); if (!n) return [name, null]; const r = n.getBoundingClientRect(); const cs = getComputedStyle(n); return [name, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), background: cs.backgroundColor, color: cs.color }]; }; const regions = [['top bar', 'header.top'], ['sub bar', '.sub'], ['mission', '.col.left .card:nth-child(1)'], ['current', '.col.left .card:nth-child(2)'], ['activity', '.col.left .card:nth-child(3)'], ['authority', '.col.left .card:nth-child(4)'], ['objective', '.col.centre .card:nth-child(1)'], ['steps', '.col.centre .card:nth-child(2)'], ['transcript', '.col.centre .card:nth-child(3)'], ['engine pulse', '.col.right .card:nth-child(1)'], ['model identity', '.col.right .card:nth-child(2)'], ['live control', '#live-control'], ['live metrics', '.col.right .card:nth-child(3)'], ['approval', '.col.right .card:nth-child(4)'], ['memory', '.col.right .card:nth-child(5)'], ['footer', 'footer.foot']]; const out = {}; for (const [name, selector] of regions) { const [key, value] = pick(name, selector); out[key] = value; } out.__text = { chip: (document.getElementById('eng-text') || {}).textContent || null, pulse: (document.getElementById('cc-pulse-big') || {}).textContent || null, model: (document.getElementById('ec-model') || {}).textContent || null, detail: (document.getElementById('ec-detail') || {}).textContent || null, line: (document.getElementById('cc-status-line') || {}).textContent || null, cpu: (document.getElementById('res-cpu') || {}).textContent || null, memory: (document.getElementById('cc-memory-count') || {}).textContent || null, events: (document.getElementById('cc-events') || {}).textContent || null, waiting: (document.getElementById('cc-waiting') || {}).textContent || null, liveState: (document.getElementById('live-state') || {}).textContent || null, liveCapture: (document.getElementById('live-capture') || {}).textContent || null, liveNote: (document.getElementById('live-note') || {}).textContent || null, presence: (document.getElementById('presence-word') || {}).textContent || null }; out.__viewport = { w: window.innerWidth, h: window.innerHeight }; return JSON.stringify(out); })()";
  const measured = JSON.parse((await send('Runtime.evaluate', { expression: measure, returnByValue: true }, sid)).result.value);
  receipt.measured = measured;

  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } }, sid);
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  receipt.png_exists = fs.existsSync(out);
  receipt.png_bytes = receipt.png_exists ? fs.statSync(out).size : 0;

  // The operator control must be reversible in the browser, not only at the
  // daemon: arm it, then switch it back off and record what the face says.
  if (liveAction === 'on') {
    const rtText = "(() => JSON.stringify({ state: (document.getElementById('live-state') || {}).textContent || null, capture: (document.getElementById('live-capture') || {}).textContent || null, note: (document.getElementById('live-note') || {}).textContent || null, disabled: (document.getElementById('live-toggle') || {}).disabled ?? null }))()";
    await send('Runtime.evaluate', { expression: "document.getElementById('live-toggle').click()", returnByValue: true }, sid);
    const rtStart = Date.now();
    while (Date.now() - rtStart < 90000) {
      const current = JSON.parse((await send('Runtime.evaluate', { expression: rtText, returnByValue: true }, sid)).result.value);
      receipt.live_roundtrip = current;
      if (current.state === 'OFF' || current.state === 'REFUSED' || current.state === 'UNREADABLE') break;
      await sleep(1000);
    }
    receipt.live_roundtrip_wait_ms = Date.now() - rtStart;
    const rtShot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } }, sid);
    const rtOut = out.replace(/\.png$/, '.roundtrip.png');
    fs.writeFileSync(rtOut, Buffer.from(rtShot.data, 'base64'));
    receipt.live_roundtrip_png = rtOut;
  }

  await send('Target.closeTarget', { targetId: created.targetId });
  ws.close();

  if (receipt.png_exists) {
    const mine = decodePng(out);
    // The reference carries a .png name and JPEG bytes, so this decoder cannot
    // read it. The browser can, and scripts/phase07-drift.mjs measures there.
    let reference = null;
    try { reference = decodePng(REFERENCE); } catch { reference = null; }
    if (!reference) receipt.drift = 'NOT COMPUTED HERE: the reference is not a PNG; scripts/phase07-drift.mjs measures it in the browser';
    receipt.images = { render: { width: mine.width, height: mine.height }, reference: reference ? { width: reference.width, height: reference.height } : 'NOT A PNG' };
    const drift = [];
    if (reference) for (const [name, rect] of Object.entries(measured)) {
      if (name.startsWith('__') || !rect) continue;
      const a = regionStats(mine, rect);
      const b = regionStats(reference, rect);
      if (!a || !b) continue;
      const delta = Math.sqrt(a.mean.reduce((s, v, i) => s + (v - b.mean[i]) * (v - b.mean[i]), 0));
      drift.push({
        region: name,
        rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
        render_mean_rgb: a.mean,
        reference_mean_rgb: b.mean,
        delta_rgb: Math.round(delta * 10) / 10,
        render_lum_sd: a.lum_sd,
        reference_lum_sd: b.lum_sd,
      });
    }
    receipt.drift = drift;
    receipt.drift_note = 'Each region is the element rectangle measured in the rendered page; the reference is sampled at the same rectangle. A delta is the Euclidean distance between the mean colours; the luminance spread says whether the region carries the same amount of structure.';
  }
  receipt.finished_at = new Date().toISOString();
} catch (error) {
  receipt.error = String(error && error.message ? error.message : error);
} finally {
  edgeForProfile();
  await sleep(3000);
  receipt.edge_after = countEdge();
  receipt.edge_after_owned = countEdgeForProfile();
  const stop = spawnSync(process.execPath, ['E:/pc-manager/src/main.mjs', '--stop'], { env, cwd: 'E:/pc-manager', encoding: 'utf8', timeout: 60000, windowsHide: true });
  receipt.stop = { exit_code: stop.status, stdout: String(stop.stdout || '').slice(-200) };
  const deadline = Date.now() + 30000;
  const open = (p) => new Promise((resolve) => {
    const net = require_net();
    const sock = net.connect({ host: '127.0.0.1', port: p });
    sock.setTimeout(1500);
    sock.on('connect', () => { sock.destroy(); resolve(true); });
    sock.on('error', () => resolve(false));
    sock.on('timeout', () => { sock.destroy(); resolve(false); });
  });
  while (Date.now() < deadline) { if (!(await open(port)) && !(await open(enginePort))) break; await sleep(1000); }
  receipt.stop.daemon_port_open = await open(port);
  receipt.stop.engine_port_open = await open(enginePort);
  const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
  receipt.stop.covert_engine_processes = String(tl.stdout || '').trim() || 'none';
  fs.writeFileSync(out.replace(/\.png$/, '.render.json'), JSON.stringify(receipt, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(receipt, null, 1));
}

function require_net() {
  return netModule;
}
import * as netModule from 'node:net';
