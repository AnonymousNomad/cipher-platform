import fs from 'node:fs';
const { runBattery } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const { createBareChatRunner } = await import('file:///E:/pc-manager/src/harness/fit-battery-baseline.mjs');
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN };
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A0-widened-20261218.json';
const OUTDIR = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b';
const SCRATCH = 'E:/CipherHome/workspace/r11-battery';
const out = { started_at: new Date().toISOString(), engine: null, report: null, final: null };
function save() { fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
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
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(SCRATCH + '/b1-token.txt', 'OTTER-5521' + String.fromCharCode(10), 'utf8');
  const B3_LINES = ['R11 FIELD NOTES - SITE OSPREY', '', 'Line 1: Weather at Osprey was overcast through the morning.', 'Line 2: The backup generator was tested on Tuesday.', 'Line 3: The gate relay code for the north entrance is HERON-7743.', 'Line 4: The south entrance code is FALCON-2291.', 'Line 5: Maintenance is scheduled for the first week of the month.'];
  fs.writeFileSync(SCRATCH + '/b3-report.txt', B3_LINES.join(String.fromCharCode(10)) + String.fromCharCode(10), 'utf8');
  const b1Path = (SCRATCH + '/b1-token.txt').replace(/\\/g, '/');
  const b3Path = (SCRATCH + '/b3-report.txt').replace(/\\/g, '/');
  const report = await runBattery({
    runner: createBareChatRunner({}), arm: 'A0',
    ctx: { b1: { path: b1Path, token: 'OTTER-5521' }, b3: { path: b3Path, code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } },
  });
  out.report = report;
  out.final = { ok: true, arm: 'A0', model: 'cipher (gemma-4-E4B resident)', total: report.total, passed: report.passed, results: report.results.map((r) => ({ id: r.id, pass: r.pass, ok: r.ok, detail: r.detail, text: (r.text || '').slice(0, 240) })) };
  save(); console.log(JSON.stringify(out.final)); process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}