// COMPUTER USE LIVE PROOF - natural request -> approval -> real desktop APPROVE
// button -> computer_click runs -> neon purple cursor + pink edge glow.
//
// The operator message names no capability. The model chooses computer_click.
// Authority refuses class 1 without a grant; the resident opens the approval
// record with the exact args; the script checks the LEDGER args are the
// intended harmless point (1450, 520) before approving; then the real
// command-centre.js in headless Edge is driven: #cc-approve is clicked, the
// patched decide() calls /api/pending/decide then /api/pending/execute.
// A screen-capture loop (CAPTUREBLT, so layered windows are included) runs
// across the click and writes frames for visual inspection.

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const BASE = 'http://127.0.0.1:8741';
const STEM = 'E:/cipher-platform/evidence/cu-live-approval-20261218';
const OUT_JSON = STEM + '.json';
const FRAMES = STEM + '-frames';
const LEDGER = 'E:/CipherHome/state/pending.jsonl';
const TARGET = { x: 1450, y: 520 };
const MESSAGE = 'Click with the mouse at 1450, 520 on the desktop. That spot is an empty dark part of the screen and harmless.';

fs.mkdirSync(FRAMES, { recursive: true });
const out = { started_at: new Date().toISOString(), target: TARGET, message: MESSAGE, steps: {}, frames: [], final: null };
function save() { fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function ledgerState(id) {
  let last = null;
  if (!fs.existsSync(LEDGER)) return null;
  for (const line of fs.readFileSync(LEDGER, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row.id === id) last = row; } catch {}
  }
  return last;
}
function edgePids() {
  try {
    const r = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq msedge.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, encoding: 'utf8', timeout: 8000 });
    return String(r.stdout || '').split(/\r?\n/).map((l) => (l.match(/^"msedge\.exe","(\d+)"/i) || [])[1]).filter(Boolean);
  } catch { return []; }
}

let browser = null;
try {
  const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
  const ss = await fetch(BASE + '/api/session/start', { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: '{}' });
  const setCookies = ss.headers.getSetCookie ? ss.headers.getSetCookie() : [];
  const cookiePairs = setCookies.map((c) => c.split(';')[0]);
  const ssBody = await ss.json();
  const CSRF = ssBody.csrf;
  const cookieHeader = cookiePairs.join('; ');
  out.steps.session = { status: ss.status, csrf_present: !!CSRF, cookies: cookiePairs.length };
  save();
  if (ss.status !== 200 || !CSRF) throw new Error('SESSION_FAILED ' + ss.status);

  async function api(method, p, body, timeoutMs = 300000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    const headers = { 'content-type': 'application/json', cookie: cookieHeader, 'x-cipher-csrf': CSRF };
    try {
      const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
      const tb = await res.text(); let json = null; try { json = JSON.parse(tb); } catch {}
      return { status: res.status, json, text: tb.slice(0, 500) };
    } catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
  }

  // 1. THE NATURAL REQUEST - no capability name in the text.
  const t0 = Date.now();
  const chat = await api('POST', '/api/chat', { message: MESSAGE }, 280000);
  const cj = chat.json || {};
  const traceEvents = cj.execution_trace && Array.isArray(cj.execution_trace.events) ? cj.execution_trace.events : [];
  out.steps.chat = {
    status: chat.status, ms: Date.now() - t0,
    keys: cj && typeof cj === 'object' ? Object.keys(cj).slice(0, 25) : [],
    reply: cj.reply ? String(cj.reply).slice(0, 1000) : null,
    state: cj.state || null,
    failure: cj.failure ? (cj.failure.kind || cj.failure) : null,
    tool_calls: cj.data && Array.isArray(cj.data.tool_calls) ? cj.data.tool_calls.map((c) => ({ tool: c.tool, ok: c.ok, error: c.error || null, authority: c.authority || null, args: c.args || null })) : null,
    pending_approvals: cj.data ? (cj.data.pending_approvals || null) : null,
    trace_tools: traceEvents.filter((e) => String(e.kind || '').startsWith('tool.')).map((e) => ({ kind: e.kind, tool: e.data && e.data.tool || null, ok: e.data ? e.data.ok : undefined, error: e.data ? e.data.error || null : undefined })),
    raw: chat.status !== 200 ? chat.text : undefined,
  };
  save();

  // 2. THE PENDING RECORD - read the ledger, verify the intended harmless args.
  const pend = await api('GET', '/api/pending');
  const open = (pend.json && Array.isArray(pend.json.pending)) ? pend.json.pending : [];
  const rec = open.find((r) => r.kind === 'approval' && r.capability === 'computer_click');
  out.steps.pending = {
    open_count: open.length,
    projected: rec ? { id: rec.id, kind: rec.kind, status: rec.status, question: rec.question, capability: rec.capability, args_summary: rec.args_summary, args_withheld: rec.args_withheld } : null,
  };
  const stored = rec ? ledgerState(rec.id) : null;
  out.steps.pending.stored_args = stored ? stored.args : null;
  out.steps.pending.target = TARGET;
  const ax = stored && stored.args ? Number(stored.args.x) : NaN;
  const ay = stored && stored.args ? Number(stored.args.y) : NaN;
  const intended = ax === TARGET.x && ay === TARGET.y;
  out.steps.pending.intended = intended;
  save();
  if (!rec || !stored) { out.final = { ok: false, stage: 'NO_APPROVAL_RECORD' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  if (!intended) {
    const d = await api('POST', '/api/pending/decide', { id: rec.id, decision: 'denied', by: 'operator', reason: 'args not the intended harmless point' });
    out.final = { ok: false, stage: 'UNINTENDED_ARGS', args: stored.args, denied_status: d.status };
    save(); console.log(JSON.stringify(out.final)); process.exit(3);
  }

  // 3. THE REAL DESKTOP UI - headless Edge on the daemon's own page.
  const require = createRequire(import.meta.url);
  const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
  const edgeBefore = edgePids();
  browser = await chromium.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: true,
    args: ['--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-features=Translate'],
  });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addCookies(cookiePairs.map((p) => {
    const i = p.indexOf('=');
    return { name: p.slice(0, i), value: p.slice(i + 1), domain: '127.0.0.1', path: '/' };
  }));
  const page = await context.newPage();
  const consoleLines = [];
  page.on('console', (m) => consoleLines.push(m.type() + ': ' + m.text().slice(0, 220)));
  page.on('pageerror', (e) => consoleLines.push('pageerror: ' + String((e && e.message) || e).slice(0, 220)));
  const netPosts = [];
  page.on('request', (r) => { if (r.method() !== 'GET') netPosts.push({ method: r.method(), url: r.url().slice(0, 200), body: String(r.postData() || '').slice(0, 200) }); });
  await page.goto(BASE + '/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => { const el = document.getElementById('cc-approval-title'); return !!el && /computer_click/.test(el.textContent || ''); }, { timeout: 25000 });
  out.steps.ui_before = await page.evaluate(() => ({
    title: document.getElementById('cc-approval-title').textContent,
    note: document.getElementById('cc-approval-note').textContent,
    path: document.getElementById('cc-approval-path').textContent,
    approve_disabled: document.getElementById('cc-approve').disabled === true,
  }));
  save();

  // 4. FRAME CAPTURE + REAL BUTTON CLICK.
  const frameProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', 'E:/cipher-platform/scripts/cu-live-frames.ps1', '-OutDir', FRAMES, '-Count', '18', '-IntervalMs', '220'], { stdio: 'ignore', windowsHide: true });
  const frameDone = new Promise((res) => frameProc.on('exit', (code) => res(code)));
  await sleep(900);
  const tClick = Date.now();
  await page.click('#cc-approve');
  await page.waitForFunction(() => {
    const el = document.getElementById('cc-approval-note');
    const t = el ? el.textContent || '' : '';
    return /Approved and executed|did not run|could not be sent|refused/i.test(t);
  }, { timeout: 40000 });
  const clickMs = Date.now() - tClick;
  out.steps.ui_after = await page.evaluate(() => ({
    title: document.getElementById('cc-approval-title').textContent,
    note: document.getElementById('cc-approval-note').textContent,
    path: document.getElementById('cc-approval-path').textContent,
  }));
  out.steps.click = { ms: clickMs, posts: netPosts.filter((p) => p.url.includes('/api/pending/')) };
  // cursor + overlay hosts (spawned by the daemon when computer_click ran)
  const stFile = 'E:/CipherHome/state/computer-use-cursor.state';
  const pidFile = 'E:/CipherHome/state/computer-use-cursor.pid';
  const ovFile = 'E:/CipherHome/state/computer-use-overlay.pid';
  const readTrim = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : null);
  const curPid = Number(readTrim(pidFile) || 0);
  const ovPid = Number(readTrim(ovFile) || 0);
  const alive = (pid) => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch { return false; } };
  out.steps.cursor = { state: readTrim(stFile), pid: curPid || null, pid_alive: alive(curPid) };
  out.steps.overlay = { pid: ovPid || null, pid_alive: alive(ovPid) };
  const lst = ledgerState(rec.id);
  out.steps.ledger_after = lst ? {
    status: lst.status, decided_by: lst.decided_by || null,
    result_ok: lst.result ? lst.result.ok : null,
    result_error: lst.result ? (lst.result.error || null) : null,
    result_name: lst.result ? (lst.result.name || null) : null,
    authority: lst.result ? (lst.result.authority || null) : null,
    receipt_id: lst.result ? (lst.result.receipt_id || null) : null,
    op_result: lst.result && lst.result.result ? lst.result.result : null,
  } : null;
  out.steps.console = consoleLines.slice(0, 25);
  save();
  await page.screenshot({ path: STEM + '-panel.png' });
  await context.close();
  await browser.close();
  browser = null;
  const frameCode = await frameDone;
  out.steps.frames_exit = frameCode;
  const frames = fs.readdirSync(FRAMES).filter((f) => f.endsWith('.png')).sort();
  out.frames = frames.map((f) => ({ file: f, bytes: fs.statSync(path.join(FRAMES, f)).size }));
  save();

  // 5. Cleanup of any Edge child the close left behind (only new pids).
  await sleep(600);
  const edgeAfter = edgePids();
  const leaked = edgeAfter.filter((p) => !edgeBefore.includes(p));
  for (const pid of leaked) { try { spawnSync('taskkill.exe', ['/PID', pid, '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 15000 }); } catch {} }
  out.steps.edge = { before: edgeBefore.length, after_close_new: leaked.length, cleaned: leaked.length };
  save();

  const ran = /Approved and executed: computer_click ran/.test(out.steps.ui_after.note || '');
  out.final = {
    ok: ran,
    ui_note: out.steps.ui_after.note,
    pending_question: out.steps.pending.projected ? out.steps.pending.projected.question : null,
    args: stored.args,
    cursor_state: out.steps.cursor.state,
    cursor_pid_alive: out.steps.cursor.pid_alive,
    overlay_pid_alive: out.steps.overlay.pid_alive,
    frames: frames.length,
    click_ms: clickMs,
  };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(ran ? 0 : 4);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e).slice(0, 1500) };
  save();
  console.log(JSON.stringify(out.final));
  try { if (browser) await browser.close(); } catch {}
  process.exit(5);
}
