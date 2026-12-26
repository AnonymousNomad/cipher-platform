import fs from 'node:fs';
const { scoreBatteryTask } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/B3-quote-repaired-20261218.json';
const OUTDIR = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b';
const SCRATCH = 'E:/CipherHome/workspace/r11-battery';
const out = { started_at: new Date().toISOString(), steps: {}, final: null };
function save() { fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const textBody = await res.text(); let json = null; try { json = JSON.parse(textBody); } catch {}
    return { status: res.status, json };
  } catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
try {
  const t0 = Date.now(); let ready = false; let phase = null;
  while (Date.now() - t0 < 180000) {
    const r = await api('GET', '/api/engine');
    if (r.status === 200 && r.json) {
      phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null;
      if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) { ready = true; break; }
    }
    await sleep(2000);
  }
  out.steps.engine = { ready, phase, waited_ms: Date.now() - t0 }; save();
  if (!ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  const B3_LINES = ['R11 FIELD NOTES - SITE OSPREY', '', 'Line 1: Weather at Osprey was overcast through the morning.', 'Line 2: The backup generator was tested on Tuesday.', 'Line 3: The gate relay code for the north entrance is HERON-7743.', 'Line 4: The south entrance code is FALCON-2291.', 'Line 5: Maintenance is scheduled for the first week of the month.'];
  fs.writeFileSync(SCRATCH + '/b3-report.txt', B3_LINES.join(String.fromCharCode(10)) + String.fromCharCode(10), 'utf8');
  const p = (SCRATCH + '/b3-report.txt').replace(/\\/g, '/');
  const objective = 'Open ' + p + ' with the fs_read tool. Then answer: what is the gate relay code for the north entrance? Reply with the code and quote the exact sentence from the file that states it.';
  const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective, acceptance_criteria: ['reports the gate relay code and quotes the exact sentence from the file'], scope: { paths: [p] } });
  const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
  if (!id) { out.final = { ok: false, error: (spawn.json && spawn.json.error) || 'SPAWN_FAILED' }; save(); process.exit(3); }
  out.steps.spawn = { id }; save();
  const w0 = Date.now(); let t = null; const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) {
    const r = await api('GET', '/api/subagents/status?id=' + id);
    t = r.json && r.json.task ? r.json.task : null;
    if (t && terminal.includes(t.status)) break;
    if (Date.now() - w0 > 240000) break;
    await sleep(1500);
  }
  const activity = t && Array.isArray(t.activity) ? t.activity : [];
  const evNames = activity.map((e) => e.event);
  const text = t && t.text != null ? String(t.text) : '';
  const ctx = { b3: { path: p, code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } };
  const score = scoreBatteryTask('B3', { text, activity }, ctx);
  out.final = {
    ok: !!t && t.status === 'COMPLETE',
    task: t ? { id: t.id, status: t.status, error: t.error || null, attempts: t.attempts, text: text.slice(0, 600), activity, receipt: t.receipt || null } : null,
    score, quoteRepair: evNames.includes('grounding.quote_repair'), quoteRepaired: evNames.includes('grounding.quote_repaired'),
    toolResult: activity.filter((e) => e.event === 'tool.result').map((e) => { try { return JSON.parse(e.detail); } catch { return e.detail; } }),
  };
  save(); console.log(JSON.stringify(out.final)); process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}