import fs from 'node:fs';
const { BATTERY_TASKS } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-repeat-B9-B11-20261218.json';
const ctx = { b1: { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt', token: 'OTTER-5521' }, b3: { path: 'E:/CipherHome/workspace/r11-battery/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } };
const out = { started_at: new Date().toISOString(), engine: null, runs: [], final: null };
function save() { fs.mkdirSync('E:/cipher-platform/evidence/r11-battery/gemma4-e4b', { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try { const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }); const tb = await res.text(); let json = null; try { json = JSON.parse(tb); } catch {} return { status: res.status, json }; }
  catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
try {
  const t0 = Date.now(); let ready = false; let phase = null;
  while (Date.now() - t0 < 600000) { const r = await api('GET', '/api/engine'); if (r.status === 200 && r.json) { phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null; if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) { ready = true; break; } } await sleep(2000); }
  out.engine = { ready, phase, waited_ms: Date.now() - t0 }; save();
  if (!ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); process.exit(2); }
  const subset = BATTERY_TASKS.filter((t) => ['B9', 'B10', 'B11'].includes(t.id));
  for (let rep = 1; rep <= 3; rep += 1) {
    const results = [];
    for (const task of subset) {
      const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: task.objective, acceptance_criteria: ['completes the battery task ' + task.id] });
      const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
      if (!id) { results.push({ id: task.id, pass: false, error: 'SPAWN_FAILED' }); continue; }
      const w0 = Date.now(); let t = null; const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
      for (;;) { const r = await api('GET', '/api/subagents/status?id=' + id); t = r.json && r.json.task ? r.json.task : null; if (t && terminal.includes(t.status)) break; if (Date.now() - w0 > 240000) break; await sleep(1500); }
      const activity = t && Array.isArray(t.activity) ? t.activity : [];
      const text = t && t.text != null ? String(t.text) : '';
      const sc = task.score({ text, activity }, ctx);
      results.push({ id: task.id, sub: id, status: t && t.status, error: (t && t.error) || null, pass: !!sc.pass, detail: sc.detail || null, text: text.slice(0, 300), events: activity.map((e) => e.event) });
    }
    out.runs.push({ repeat: rep, results }); save();
  }
  out.final = { ok: true, runs: out.runs.map((r) => ({ repeat: r.repeat, pass: Object.fromEntries(r.results.map((x) => [x.id, x.pass])), statuses: r.results.map((x) => x.id + ':' + x.status) })) };
  save(); console.log(JSON.stringify(out.final)); process.exit(0);
} catch (e) { out.final = { ok: false, error: String((e && e.stack) || e) }; save(); console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) })); process.exit(4); }