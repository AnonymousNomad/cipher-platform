/**
 * PHASE 7 - per-region drift between the rendered face and the approved reference.
 *
 * The reference file is a JPEG carrying a .png name, so the browser decodes both
 * images and the statistics are computed in the page. Both images are served
 * from ONE local origin, because a file:// image taints a canvas and the pixel
 * read would then be refused.
 *
 * Each region is the element rectangle measured at render time; the reference
 * is sampled at the same rectangle, and a delta is the Euclidean distance
 * between the mean colours.
 *
 * argv: [renderPng] [referencePng] [renderReceiptJson]
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const [renderArg, referenceArg, receiptArg] = process.argv.slice(2);
const render = renderArg || 'E:/cipher-platform/evidence/phase-07-face-1440x900.png';
const reference = referenceArg || 'E:/cipher-platform/references/ui-benchmark-face.png';
const receiptFile = receiptArg || render.replace(/\.png$/, '.render.json');
const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
const rects = Object.entries(receipt.measured || {})
  .filter(([name, rect]) => !name.startsWith('__') && rect)
  .map(([name, rect]) => ({ name, x: rect.x, y: rect.y, w: rect.w, h: rect.h }));

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DEBUG_PORT = 9600 + (process.pid % 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase07-drift-edge-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function edgeForProfile() {
  const cmd = "$p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' } | Select-Object -ExpandProperty ProcessId); if ($p.Count -gt 0) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }";
  try { spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true }); } catch { /* gone */ }
}
function countEdgeForProfile() {
  const cmd = "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' }).Count";
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  return parseInt(String(res.stdout || '').trim(), 10) || 0;
}

const page = '<!doctype html><meta charset="utf-8"><body><img id="a" src="/render.png"><img id="b" src="/reference.png"></body>';
const server = http.createServer((req, res) => {
  const url = String(req.url || '/');
  if (url === '/' || url.indexOf('/drift.html') === 0) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page); return; }
  if (url === '/render.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(fs.readFileSync(render)); return; }
  if (url === '/reference.png') { res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end(fs.readFileSync(reference)); return; }
  res.writeHead(404); res.end('not found');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + DEBUG_PORT, '--remote-allow-origins=*',
  '--window-size=1440,900', 'about:blank',
], { windowsHide: true, stdio: 'ignore' });

const result = { render, reference, regions: rects.length, origin };
try {
  let version = null;
  const started = Date.now();
  while (Date.now() - started < 60000) {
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
  await send('Page.navigate', { url: origin + '/drift.html' }, sid);
  const readyStart = Date.now();
  while (Date.now() - readyStart < 30000) {
    const state = await send('Runtime.evaluate', {
      expression: "(() => { const a = document.getElementById('a'); const b = document.getElementById('b'); return Boolean(a && b && a.complete && b.complete && a.naturalWidth > 0 && b.naturalWidth > 0); })()",
      returnByValue: true,
    }, sid);
    if (state.result && state.result.value === true) break;
    await sleep(300);
  }
  const expression = "(async () => { const rects = " + JSON.stringify(rects) + "; const stats = (img, r) => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const x0 = Math.max(0, r.x); const y0 = Math.max(0, r.y); const x1 = Math.min(c.width, r.x + r.w); const y1 = Math.min(c.height, r.y + r.h); const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data; let n = 0; let R = 0; let G = 0; let B = 0; const lum = []; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n += 1; lum.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); } const mean = [R / n, G / n, B / n]; const ml = lum.reduce((s, v) => s + v, 0) / n; const variance = lum.reduce((s, v) => s + (v - ml) * (v - ml), 0) / n; return { mean: mean, lum_mean: ml, lum_sd: Math.sqrt(variance), pixels: n }; }; const a = document.getElementById('a'); const b = document.getElementById('b'); const out = []; for (const r of rects) { const sa = stats(a, r); const sb = stats(b, r); const delta = Math.sqrt(sa.mean.reduce((s, v, i) => s + (v - sb.mean[i]) * (v - sb.mean[i]), 0)); out.push({ region: r.name, rect: { x: r.x, y: r.y, w: r.w, h: r.h }, render_mean_rgb: sa.mean.map((v) => Math.round(v * 10) / 10), reference_mean_rgb: sb.mean.map((v) => Math.round(v * 10) / 10), delta_rgb: Math.round(delta * 10) / 10, render_lum_sd: Math.round(sa.lum_sd * 10) / 10, reference_lum_sd: Math.round(sb.lum_sd * 10) / 10 }); } return JSON.stringify({ images: { render: { width: a.naturalWidth, height: a.naturalHeight }, reference: { width: b.naturalWidth, height: b.naturalHeight } }, drift: out }); })()";
  const evaluated = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sid);
  if (evaluated.exceptionDetails) throw new Error('IN_PAGE_MEASUREMENT_FAILED: ' + String(evaluated.exceptionDetails.text || evaluated.exceptionDetails.exception?.description || 'unknown'));
  const parsed = JSON.parse(evaluated.result.value);
  result.images = parsed.images;
  result.drift = parsed.drift;
  result.note = 'Each region is the element rectangle measured in the rendered page; the reference is sampled at the same rectangle. delta_rgb is the Euclidean distance between the mean colours; the luminance spread says whether the region carries the same amount of structure.';
  await send('Target.closeTarget', { targetId: created.targetId });
  ws.close();
} catch (error) {
  result.error = String(error && error.message ? error.message : error);
} finally {
  edgeForProfile();
  await sleep(2500);
  result.edge_after = countEdgeForProfile();
  server.close();
}
fs.writeFileSync(render.replace(/\.png$/, '.drift.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(result, null, 1));
