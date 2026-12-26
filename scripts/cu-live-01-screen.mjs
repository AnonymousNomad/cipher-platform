import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try { const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }); const tb = await res.text(); let json = null; try { json = JSON.parse(tb); } catch {} return { status: res.status, json }; }
  catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
const eng = await api('GET', '/api/engine');
const ej = eng.json || {};
const out = { engine: { status: eng.status, reachable: ej.reachable, ready: ej.ready, phase: ej.supervisor && ej.supervisor.phase, reason: ej.reason || null, model: ej.system && ej.system.engine && ej.system.engine.model || null } };
const computer = await import('file:///E:/pc-manager/src/capabilities/computer.mjs');
const d = await computer.displayList();
out.displays = d;
const s = await computer.desktopState();
out.desktop = s;
out.cursorState = fs.existsSync('E:/CipherHome/state/computer-use-cursor.state') ? fs.readFileSync('E:/CipherHome/state/computer-use-cursor.state', 'utf8') : null;
out.overlayPid = fs.existsSync('E:/CipherHome/state/computer-use-overlay.pid') ? fs.readFileSync('E:/CipherHome/state/computer-use-overlay.pid', 'utf8').trim() : null;
console.log(JSON.stringify(out));
