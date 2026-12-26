import fs from 'node:fs';
import { createRequire } from 'node:module';
const BASE = 'http://127.0.0.1:8741';
const OUT = 'E:/cipher-platform/evidence/model-lineup-closure-20261218.json';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { at: new Date().toISOString(), steps: {} };
function save() { fs.writeFileSync(OUT, JSON.stringify(out, null, 2)); }
async function get(p, opts = {}, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { ...opts, signal: ctl.signal });
    const tb = await res.text(); let json = null; try { json = JSON.parse(tb); } catch {}
    return { status: res.status, json, headers: res.headers };
  } catch (e) { return { status: 0, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
const t0 = Date.now(); let ready = false; let phase = null;
while (Date.now() - t0 < 230000) {
  const r = await get('/api/engine', { headers: { authorization: 'Bearer ' + TOKEN } }, 8000);
  if (r.status === 200 && r.json) {
    phase = (r.json.supervisor && r.json.supervisor.phase) || (r.json.ready ? 'READY' : null);
    if (phase === 'READY') { ready = true; break; }
  }
  await sleep(2500);
}
out.steps.engine = { ready, phase, waited_ms: Date.now() - t0 };
save();
const models = await get('/api/models', { headers: { authorization: 'Bearer ' + TOKEN } }, 20000);
const mj = models.json || {};
out.steps.models = {
  status: models.status, active_tier: mj.active_tier, live_tier: mj.live_tier,
  tiers: (mj.tiers || []).map((t) => ({ id: t.id, label: t.label, present: t.present, ready: t.ready, identity_state: t.identity_state, verification: t.verification, file: t.file })),
  considered_count: (mj.considered || []).length,
  considered_ids: (mj.considered || []).map((c) => c.id),
};
save();
const ss = await fetch(BASE + '/api/session/start', { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: '{}' });
const cookiePairs = (ss.headers.getSetCookie ? ss.headers.getSetCookie() : []).map((c) => c.split(';')[0]);
await ss.json();
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
let browser;
try {
  browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true, args: ['--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-features=Translate'] });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addCookies(cookiePairs.map((p) => { const i = p.indexOf('='); return { name: p.slice(0, i), value: p.slice(i + 1), domain: '127.0.0.1', path: '/' }; }));
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + String((e && e.message) || e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE + '/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => { const el = document.getElementById('cc-lineup-note'); return !!el && /tier\(s\) ready/.test(el.textContent || ''); }, { timeout: 20000 });
  out.steps.ui = await page.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('#cc-lineup-tiers li')).map((li) => li.textContent.replace(/\s+/g, ' ').trim().slice(0, 170)),
    note: document.getElementById('cc-lineup-note').textContent,
    swap_buttons: document.querySelectorAll('#cc-lineup-tiers button').length,
  }));
  out.steps.ui_errors = errs.slice(0, 10);
  await page.screenshot({ path: 'E:/cipher-platform/evidence/model-lineup-closure-20261218.png' });
  save();
  out.final = { ok: ready && models.status === 200 && out.steps.ui.rows.length === 5, ready, models_status: models.status, rows: out.steps.ui.rows.length, swap_buttons: out.steps.ui.swap_buttons };
  save();
  console.log(JSON.stringify(out.final));
  await context.close();
  await browser.close();
  process.exit(0);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e).slice(0, 800) };
  save(); console.log(JSON.stringify(out.final));
  try { if (browser) await browser.close(); } catch {}
  process.exit(4);
}
