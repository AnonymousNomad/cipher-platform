// PHASE 9 - measure the LOCAL face layout without a daemon.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve('E:/pc-manager/src/ui/desktop');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DEBUG_PORT = 9400 + (process.pid % 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase09-layout-edge-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function edgeForProfile() {
  const cmd = "$p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' } | Select-Object -ExpandProperty ProcessId); if ($p.Count -gt 0) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }";
  try { spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true }); } catch { /* gone */ }
}
function countEdgeForProfile() {
  const cmd = "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' }).Count";
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  return parseInt(String(r.stdout || '').trim(), 10) || 0;
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const url = String(req.url || '/').split('?')[0];
  const rel = url === '/' ? '/index.html' : url;
  const file = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.toLowerCase().startsWith(ROOT.toLowerCase()) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, '--remote-debugging-port=' + DEBUG_PORT, '--remote-allow-origins=*', '--window-size=1440,900', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
edge.unref();
const result = { origin, profile };
const EXPR = "(() => {\n try {\n  const r = (n) => { if (!n) return null; const b = n.getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height), bottom: Math.round(b.bottom) }; };\n  const gs = (n) => { if (!n) return null; try { return getComputedStyle(n); } catch (e) { return null; } };\n  const colsBox = document.querySelector('main.cols');\n  const cs = gs(colsBox);\n  const columns = Array.from(document.querySelectorAll('.col')).map((c) => ({\n    cls: c.className, rect: r(c), clientH: c.clientHeight, scrollH: c.scrollHeight, gap: gs(c) ? gs(c).rowGap : null, overflowY: gs(c) ? gs(c).overflowY : null,\n    cards: Array.from(c.children).map((k) => ({ id: k.id || null, cls: k.className, rect: r(k), pad: gs(k) ? gs(k).padding : null,\n      kids: Array.from(k.children).map((q) => ({ tag: q.tagName, id: q.id || null, cls: q.className, rect: r(q) })) }))\n  }));\n  const foot = document.querySelector('footer.foot');\n  return JSON.stringify({\n    viewport: { w: innerWidth, h: innerHeight },\n    cols: { rect: r(colsBox), padding: cs ? cs.padding : null, rowGap: cs ? cs.rowGap : null, gridRows: cs ? cs.gridTemplateRows : null },\n    footer: r(foot), columns: columns,\n    counts: { cols: document.querySelectorAll('main.cols').length, col: document.querySelectorAll('.col').length, right: document.querySelectorAll('.col.right').length }\n  });\n } catch (e) { return JSON.stringify({ error: String(e && e.message ? e.message : e) }); }\n})()";
try {
  let version = null;
  const started = Date.now();
  while (Date.now() - started < 45000) {
    try { version = await (await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/version', { signal: AbortSignal.timeout(3000) })).json(); if (version && version.webSocketDebuggerUrl) break; } catch { /* not yet */ }
    await sleep(500);
  }
  if (!version || !version.webSocketDebuggerUrl) throw new Error('DEVTOOLS_ENDPOINT_NEVER_ANSWERED');
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => { const m = JSON.parse(event.data); if (m.id && pending.has(m.id)) { const slot = pending.get(m.id); pending.delete(m.id); if (m.error) slot.reject(new Error(m.error.message)); else slot.resolve(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = (seq += 1); pending.set(id, { resolve, reject }); ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  const created = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId: created.targetId, flatten: true });
  const sid = attached.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
  result.nav = await send('Page.navigate', { url: origin + '/index.html' }, sid);
  const readyStart = Date.now();
  while (Date.now() - readyStart < 30000) {
    const st = await send('Runtime.evaluate', { expression: "document.readyState === 'complete' && Boolean(document.querySelector('main.cols'))", returnByValue: true }, sid);
    if (st.result && st.result.value === true) break;
    await sleep(300);
  }
  await sleep(1200);
  const pinfo = await send('Runtime.evaluate', { expression: "JSON.stringify({ href: location.href, title: document.title, bodyLen: document.body ? document.body.innerHTML.length : -1, head: document.documentElement.outerHTML.slice(0, 240) })", returnByValue: true }, sid);
  result.page = pinfo.result ? JSON.parse(pinfo.result.value) : pinfo;
  const ev = await send('Runtime.evaluate', { expression: EXPR, returnByValue: true }, sid);
  if (ev.exceptionDetails) throw new Error('MEASURE_FAILED: ' + String(ev.exceptionDetails.text || ev.exceptionDetails.exception?.description || 'unknown'));
  result.measured = JSON.parse(ev.result.value);
  await send('Target.closeTarget', { targetId: created.targetId });
  ws.close();
} catch (error) { result.error = String(error && error.message ? error.message : error); }
finally {
  edgeForProfile();
  await sleep(2500);
  result.edge_after = countEdgeForProfile();
  server.close();
}
fs.writeFileSync('E:/cipher-platform/evidence/phase-09-live-layout-measure.json', JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(result));
process.exit(0);