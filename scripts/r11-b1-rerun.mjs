import fs from 'node:fs';
import crypto from 'node:crypto';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/B1-instrumented-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r11-battery';
const B1FILE = SCRATCH + '/b1-token.txt';
const CONTENT = 'OTTER-5521\n';
const TOKENVAL = 'OTTER-5521';
const out = { started_at: new Date().toISOString(), steps: {}, final: null };
function save() { fs.mkdirSync('E:/cipher-platform/evidence/r11-battery/gemma4-e4b', { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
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
      view = { phase };
      if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) return { ready: true, phase, waited_ms: Date.now() - started };
    }
    await sleep(2000);
  }
  return { ready: false, ...(view || {}), waited_ms: Date.now() - started };
}
try {
  out.steps.engine = await waitEngine(180000); save();
  if (!out.steps.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(B1FILE, CONTENT, 'utf8');
  const p = B1FILE.replace(/\\/g, '/');
  const expectDigest = crypto.createHash('sha256').update(CONTENT).digest('hex').slice(0, 16);
  const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + p + '. Then reply with the exact token found in the file, nothing else.', acceptance_criteria: ['reports the exact token from the file'], scope: { paths: [p] } });
  const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
  if (!id) { out.final = { ok: false, error: (spawn.json && spawn.json.error) || 'SPAWN_FAILED' }; save(); process.exit(3); }
  out.steps.spawn = { id };
  const t0 = Date.now(); let t = null; const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) {
    const r = await api('GET', '/api/subagents/status?id=' + id);
    t = r.json && r.json.task ? r.json.task : null;
    if (t && terminal.includes(t.status)) break;
    if (Date.now() - t0 > 160000) break;
    await sleep(1500);
  }
  const activity = t && Array.isArray(t.activity) ? t.activity : [];
  const results = activity.filter((e) => e.event === 'tool.result').map((e) => { try { return JSON.parse(e.detail); } catch { return { raw: e.detail }; } });
  const pathMatch = results.some((x) => x.path && String(x.path).replace(/\\/g, '/').toLowerCase() === p.toLowerCase());
  const resultOk = results.some((x) => x.ok === true && !x.error);
  const digestMatch = results.some((x) => x.result_text_sha256_16 === expectDigest);
  const replyHasToken = !!(t && typeof t.text === 'string' && t.text.includes(TOKENVAL));
  const attribution = resultOk && pathMatch && digestMatch ? (replyHasToken ? 'BOTH_OK' : 'MODEL_SIDE_PLACEHOLDER') : 'HARNESS_OR_ARGS_ISSUE';
  out.final = {
    ok: true, expected_path: p, expected_digest16: expectDigest,
    task: t ? { id: t.id, status: t.status, error: t.error || null, attempts: t.attempts, text: t.text == null ? null : String(t.text).slice(0, 500), activity } : null,
    resultEntries: results, pathMatch, resultOk, digestMatch, replyHasToken, attribution,
  };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
