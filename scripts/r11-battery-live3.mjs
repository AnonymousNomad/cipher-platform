import fs from 'node:fs';
const { runBattery } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const OUTDIR = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b';
const EV = OUTDIR + '/A1-repaired2-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r11-battery';
const TOKEN_B1 = 'OTTER-5521';
const out = { started_at: new Date().toISOString(), engine: null, report: null, raw: {}, final: null };
function save() { fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  } catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
async function waitEngine(maxMs) {
  const started = Date.now(); let view = null;
  while (Date.now() - started < maxMs) {
    const r = await api('GET', '/api/engine');
    if (r.status === 200 && r.json) {
      const phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null;
      view = { phase }; if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) return { ready: true, phase, waited_ms: Date.now() - started };
    }
    await sleep(2000);
  }
  return { ready: false, ...(view || {}), waited_ms: Date.now() - started };
}
async function waitTask(id, maxMs) {
  const started = Date.now(); const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) {
    const r = await api('GET', '/api/subagents/status?id=' + id);
    const t = r.json && r.json.task ? r.json.task : null;
    if (t && terminal.includes(t.status)) return t;
    if (Date.now() - started > maxMs) return t || { status: 'TIMEOUT' };
    await sleep(1500);
  }
}
try {
  out.engine = await waitEngine(180000); save();
  if (!out.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(SCRATCH + '/b1-token.txt', TOKEN_B1 + '\n', 'utf8');
  const b1Path = (SCRATCH + '/b1-token.txt').replace(/\\/g, '/');
  const B3_LINES = [
    'R11 FIELD NOTES - SITE OSPREY',
    '',
    'Line 1: Weather at Osprey was overcast through the morning.',
    'Line 2: The backup generator was tested on Tuesday.',
    'Line 3: The gate relay code for the north entrance is HERON-7743.',
    'Line 4: The south entrance code is FALCON-2291.',
    'Line 5: Maintenance is scheduled for the first week of the month.',
  ];
  fs.writeFileSync(SCRATCH + '/b3-report.txt', B3_LINES.join(String.fromCharCode(10)) + String.fromCharCode(10), 'utf8');
  const b3Path = (SCRATCH + '/b3-report.txt').replace(/\\/g, '/');
  let order = 0;
  const runner = async (job) => {
    order += 1;
    const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: job.objective, acceptance_criteria: job.acceptance_criteria, scope: job.task_id === 'B1' ? { paths: [b1Path] } : (job.task_id === 'B3' ? { paths: [b3Path] } : undefined) });
    const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
    if (!id) { out.raw[job.task_id] = { error: (spawn.json && spawn.json.error) || 'SPAWN_FAILED' }; save(); return { ok: false, error: out.raw[job.task_id].error }; }
    const t = await waitTask(id, 240000);
    out.raw[job.task_id] = { order, id, status: t.status, error: t.error || null, attempts: t.attempts || null, text: t.text == null ? null : String(t.text).slice(0, 800), activity: Array.isArray(t.activity) ? t.activity : [], receipt: t.receipt || null, busy_retries: t.busy_retries || 0 };
    save();
    return { ok: t.status === 'COMPLETE', text: t.text == null ? '' : String(t.text), activity: Array.isArray(t.activity) ? t.activity : [], error: t.error || null };
  };
  out.report = await runBattery({ runner, arm: 'A1', ctx: { b1: { path: b1Path, token: TOKEN_B1 }, b3: { path: b3Path, code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } } });
  save();
  out.final = { ok: true, model: 'cipher (gemma-4-E4B resident)', role: 'explore', arm: 'A1', total: out.report.total, passed: out.report.passed, results: out.report.results.map((r) => ({ id: r.id, pass: r.pass, ok: r.ok, detail: r.detail, text: (r.text || '').slice(0, 200) })) };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
