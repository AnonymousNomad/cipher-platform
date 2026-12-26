import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/computer-use-live-20261218.json';
const out = { started_at: new Date().toISOString(), steps: {}, final: null };
function save() { fs.mkdirSync('E:/cipher-platform/evidence', { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try { const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }); const tb = await res.text(); let json = null; try { json = JSON.parse(tb); } catch {} return { status: res.status, json }; }
  catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
try {
  const t0 = Date.now(); let ready = false; let phase = null;
  while (Date.now() - t0 < 600000) { const r = await api('GET', '/api/engine'); if (r.status === 200 && r.json) { phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null; if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) { ready = true; break; } } await sleep(2000); }
  out.steps.engine = { ready, phase, waited_ms: Date.now() - t0 }; save();
  if (!ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  const caps = await api('GET', '/api/capabilities');
  let compCaps = null; try { const arr = (caps.json && (caps.json.capabilities || caps.json.tools || caps.json)) || []; const names = Array.isArray(arr) ? arr.map((c) => c && (c.name || c.id || c)) : []; compCaps = names.filter((n) => typeof n === 'string' && n.startsWith('computer_')); } catch {}
  out.steps.capabilities = { status: caps.status, computer_count: compCaps ? compCaps.length : null, names: compCaps }; save();
  const objective = 'Use the computer_desktop_state tool to inspect this computer desktop. Report what the tool returned: the screen size or screenshot reference, and the title of the active window if present. Do not click, type or change anything.';
  const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective, acceptance_criteria: ['reports the observed desktop state'] });
  const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
  if (!id) { out.final = { ok: false, error: (spawn.json && spawn.json.error) || 'SPAWN_FAILED', raw: spawn.json }; save(); process.exit(3); }
  out.steps.spawn = { id }; save();
  const w0 = Date.now(); let t = null; const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) { const r = await api('GET', '/api/subagents/status?id=' + id); t = r.json && r.json.task ? r.json.task : null; if (t && terminal.includes(t.status)) break; if (Date.now() - w0 > 300000) break; await sleep(1500); }
  const activity = t && Array.isArray(t.activity) ? t.activity : [];
  const evNames = activity.map((e) => e.event);
  const called = activity.filter((e) => e.event === 'tool.called').map((e) => e.detail);
  const results = activity.filter((e) => e.event === 'tool.result').map((e) => { try { return JSON.parse(e.detail); } catch { return e.detail; } });
  const text = t && t.text != null ? String(t.text) : '';
  out.final = { ok: !!t && t.status === 'COMPLETE', task: t ? { id: t.id, status: t.status, error: t.error || null, attempts: t.attempts, text: text.slice(0, 1200), activity } : null, calledComputerTools: called.filter((c) => typeof c === 'string' && c.startsWith('computer_')), toolResults: results };
  save(); console.log(JSON.stringify(out.final)); process.exit(0);
} catch (e) { out.final = { ok: false, error: String((e && e.stack) || e) }; save(); console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) })); process.exit(4); }