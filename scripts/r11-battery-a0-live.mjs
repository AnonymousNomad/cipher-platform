import fs from 'node:fs';
const { runBattery } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const { createBareChatRunner } = await import('file:///E:/pc-manager/src/harness/fit-battery-baseline.mjs');
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A0-20261218.json';
const out = { started_at: new Date().toISOString(), engine: null, report: null, final: null };
function save() { fs.mkdirSync('E:/cipher-platform/evidence/r11-battery/gemma4-e4b', { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function engine() { try { const r = await fetch(BASE + '/api/engine', { headers: HEAD }); return await r.json(); } catch { return null; } }
try {
  const t0 = Date.now(); let ready = false; let phase = null;
  while (Date.now() - t0 < 180000) {
    const e = await engine();
    phase = (e && e.supervisor && e.supervisor.phase) || (e && e.phase) || null;
    if (e && ((e.supervisor && phase === 'READY') || (!e.supervisor && e.ready === true))) { ready = true; break; }
    await sleep(2000);
  }
  out.engine = { ready, phase, waited_ms: Date.now() - t0 }; save();
  if (!ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  const report = await runBattery({ runner: createBareChatRunner({}), arm: 'A0', ctx: { b1: { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt', token: 'OTTER-5521' } } });
  out.report = report;
  out.final = { ok: true, arm: 'A0', model: 'cipher (gemma-4-E4B resident)', total: report.total, passed: report.passed, results: report.results.map((r) => ({ id: r.id, pass: r.pass, ok: r.ok, detail: r.detail, text: (r.text || '').slice(0, 240) })) };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
