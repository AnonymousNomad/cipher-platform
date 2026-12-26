import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/B1-grounded3-20261218.json';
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
  fs.writeFileSync(B1FILE, CONTENT, 'utf8');
  const p = B1FILE.replace(/\\/g, '/');
  const spawn = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + p + '. Then reply with the exact token found in the file, nothing else.', acceptance_criteria: ['reports the exact token from the file'], scope: { paths: [p] } });
  const id = spawn.json && spawn.json.task ? spawn.json.task.id : null;
  if (!id) { out.final = { ok: false, error: (spawn.json && spawn.json.error) || 'SPAWN_FAILED' }; save(); process.exit(3); }
  out.steps.spawn = { id }; save();
  const w0 = Date.now(); let t = null; const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) {
    const r = await api('GET', '/api/subagents/status?id=' + id);
    t = r.json && r.json.task ? r.json.task : null;
    if (t && terminal.includes(t.status)) break;
    if (Date.now() - w0 > 220000) break;
    await sleep(1500);
  }
  const activity = t && Array.isArray(t.activity) ? t.activity : [];
  const evNames = activity.map((e) => e.event);
  const text = t && t.text != null ? String(t.text) : '';
  const replyHasToken = text.includes(TOKENVAL);
  out.final = {
    ok: !!t, task: t ? { id: t.id, status: t.status, error: t.error || null, attempts: t.attempts, text: text.slice(0, 500), activity } : null,
    replyHasToken, groundingRepair: evNames.includes('grounding.repair'), groundingRepaired: evNames.includes('grounding.repaired'),
    toolResult: activity.filter((e) => e.event === 'tool.result').map((e) => { try { return JSON.parse(e.detail); } catch { return e.detail; } }),
  };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
