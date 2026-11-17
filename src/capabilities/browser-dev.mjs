// BROWSER CONTROL - a real browser with developer tools.
//
// Cipher's browser could fetch a URL and regex-strip the HTML. That is not a
// browser: it cannot see a canvas, run a script, read the console, watch the
// network, or CLICK anything. So "build a website, serve it, check it" and
// "build a game, serve it, PLAY it" were both impossible.
//
// playwright-core and Microsoft Edge are ALREADY ON THIS MACHINE. Nothing is
// installed and no dependency is added: playwright-core is loaded by absolute
// path through createRequire, exactly as the existing EARS round-trip script
// does, and pc-manager keeps its zero-dependency promise.
//
// THE LAWS
// --------
// 1. NO BROWSER, NO BROWSER. If playwright-core or Edge is missing, the
//    capability says so by name and refuses. It never pretends to have
//    driven a browser it did not drive.
// 2. EVERY CALL LEAVES EVIDENCE. The console messages, the network requests
//    and the screenshot path are returned, so a claim about what a page did
//    can be checked.
// 3. SCREENSHOTS ARE WRITTEN INSIDE THE ALLOWED ROOTS.
// 4. THE BROWSER IS CLOSED WHEN THE SESSION ENDS. A browser left running is
//    a process left running, and the platform's whole law is that nothing is
//    left behind.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const PLAYWRIGHT_CORE = process.env.CIPHER_PLAYWRIGHT_CORE
  || 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const EDGE = process.env.CIPHER_BROWSER_EXECUTABLE
  || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

let session = null;   // { browser, context, page, console: [], network: [] }

function chromium() {
  let mod;
  try {
    const require = createRequire(import.meta.url);
    mod = require(PLAYWRIGHT_CORE);
  } catch (e) {
    throw mkErr('BROWSER_TOOLING_MISSING', {
      detail: `playwright-core is not loadable at ${PLAYWRIGHT_CORE}: ${String(e?.message || e)}`,
    });
  }
  if (!mod?.chromium) throw mkErr('BROWSER_TOOLING_MISSING', { detail: 'playwright-core has no chromium export' });
  return mod.chromium;
}

export function browserAvailable() {
  const pw = fs.existsSync(PLAYWRIGHT_CORE);
  const edge = fs.existsSync(EDGE);
  return {
    ok: pw && edge,
    playwright_core: { path: PLAYWRIGHT_CORE, present: pw },
    executable: { path: EDGE, present: edge },
    detail: pw && edge ? null : (!pw ? 'playwright-core not found' : 'Edge executable not found'),
  };
}

async function ensureSession({ headless = true } = {}) {
  if (session) { session.touchedAt = Date.now(); return session; }
  const avail = browserAvailable();
  if (!avail.ok) throw mkErr('BROWSER_UNAVAILABLE', { detail: avail.detail, ...avail });
  const { chromium: cr } = { chromium: chromium() };
  const browser = await cr.launch({
    executablePath: EDGE,
    headless,
    args: ['--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-features=Translate'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const console_ = [];
  const network = [];
  page.on('console', (m) => { console_.push({ type: m.type(), text: m.text().slice(0, 500) }); });
  page.on('pageerror', (e) => { console_.push({ type: 'pageerror', text: String(e?.message || e).slice(0, 500) }); });
  page.on('request', (r) => { network.push({ method: r.method(), url: r.url().slice(0, 400), type: r.resourceType() }); });
  page.on('response', (r) => { network.push({ method: 'RESPONSE', url: r.url().slice(0, 400), status: r.status() }); });
  session = { browser, context, page, console: console_, network, touchedAt: Date.now(), startedAt: Date.now() };
  return session;
}

/**
 * Kill the browser PROCESS TREE.
 *
 * MEASURED (2026-11-17): `browser.close()` alone left FOUR orphaned Edge
 * processes holding 2.2 GB of the operator's 16 GB. That was the single
 * biggest cause of the laptop lagging, and it also killed a background
 * download when Windows started terminating processes under the pressure.
 *
 * On Windows, Edge's renderer, GPU and utility processes outlive a soft
 * browser close. The tree is terminated by PID, and only after the PID has
 * been verified to be an Edge process - never by name, never by killing
 * whatever else happens to be on the machine.
 */
function killBrowserTree(browser) {
  let pid = null;
  try { pid = browser?.process?.()?.pid ?? null; } catch { /* not available */ }
  if (!pid) return { ok: false, reason: 'NO_PID' };
  // Verify the image before terminating: this must never touch a process
  // that is not the browser we started.
  try {
    const r = spawnSync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
      windowsHide: true, encoding: 'utf8', timeout: 5000,
    });
    const line = String(r.stdout || '').split(/\r?\n/).find((l) => l.trim().startsWith('"'));
    const image = line ? (line.match(/^"([^"]+)"/) || [])[1] : '';
    if (!image || !/msedge|chrome/i.test(image)) {
      return { ok: false, reason: 'IMAGE_NOT_A_BROWSER', image };
    }
  } catch (err) {
    return { ok: false, reason: 'IMAGE_CHECK_FAILED', detail: String(err?.message || err) };
  }
  try {
    const r = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true, stdio: 'ignore', timeout: 15000,
    });
    return { ok: r.status === 0, pid, status: r.status };
  } catch (err) {
    return { ok: false, reason: 'KILL_FAILED', detail: String(err?.message || err), pid };
  }
}

export async function closeSession() {
  if (!session) return { ok: true, closed: false, note: 'no session was open' };
  const s = session;
  session = null;
  let tree = { ok: false, reason: 'NOT_ATTEMPTED' };
  try { await s.browser.close(); } catch { /* the browser may already be gone */ }
  // The soft close can leave the tree behind. Terminate it.
  tree = killBrowserTree(s.browser);
  return {
    ok: true,
    closed: true,
    console_messages: s.console.length,
    network_events: s.network.length,
    process_tree: tree,
  };
}

/**
 * Reap a session that nobody is using.
 *
 * A browser left open is a browser eating the operator's RAM. The session is
 * closed after the idle window, and the tree is terminated with it.
 */
export function reapIdleSession({ idleMs = 5 * 60 * 1000 } = {}) {
  if (!session) return { ok: true, reaped: false };
  if (Date.now() - (session.touchedAt || 0) < idleMs) return { ok: true, reaped: false };
  const s = session;
  session = null;
  try { s.browser.close().catch(() => {}); } catch { /* ignore */ }
  const tree = killBrowserTree(s.browser);
  return { ok: true, reaped: true, process_tree: tree };
}

// If the daemon dies while a browser is open, the tree must not survive it.
if (typeof process !== 'undefined' && typeof process.on === 'function') {
  const reap = () => {
    if (!session) return;
    const s = session;
    session = null;
    try { killBrowserTree(s.browser); } catch { /* ignore */ }
  };
  process.on('exit', reap);
  process.on('SIGINT', reap);
  process.on('SIGTERM', reap);
}

// The idle reaper runs on its own. A browser left open is a browser eating
// the operator's RAM, and it must be reclaimed whether or not anybody asks
// for another page.
if (typeof setInterval === 'function' && typeof setInterval === 'function') {
  const timer = setInterval(() => {
    try { reapIdleSession(); } catch { /* the reaper must never throw */ }
  }, 60_000);
  if (typeof timer?.unref === 'function') timer.unref();
}

/** Navigate and report what actually happened. */
export async function open({ url, waitUntil = 'load', timeoutMs = 30000, headless = true } = {}) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    throw mkErr('URL_REQUIRED', { detail: 'only http(s) URLs are driven' });
  }
  const s = await ensureSession({ headless });
  let response = null;
  let navError = null;
  try {
    response = await s.page.goto(url, { waitUntil, timeout: timeoutMs });
  } catch (e) {
    navError = String(e?.message || e).split('\n')[0];
  }
  const title = await s.page.title().catch(() => null);
  const urlNow = s.page.url();
  return {
    ok: true,
    url: urlNow,
    requested_url: url,
    status: response ? response.status() : null,
    title,
    nav_error: navError,
    console_messages: s.console.length,
    network_events: s.network.length,
    note: navError ? 'the page did not load cleanly - the evidence below says why' : null,
  };
}

/** Evaluate an expression in the page and return a JSON-able result. */
export async function evaluate({ expression, timeoutMs = 20000 } = {}) {
  if (typeof expression !== 'string' || !expression.trim()) throw mkErr('EXPRESSION_REQUIRED');
  const s = await ensureSession();
  try {
    const value = await s.page.evaluate(expression, undefined, { timeout: timeoutMs });
    return { ok: true, value, url: s.page.url() };
  } catch (e) {
    throw mkErr('EVALUATION_FAILED', { detail: String(e?.message || e).split('\n')[0] });
  }
}

/** Click a selector. */
export async function click({ selector, timeoutMs = 10000 } = {}) {
  if (typeof selector !== 'string' || !selector.trim()) throw mkErr('SELECTOR_REQUIRED');
  const s = await ensureSession();
  try {
    await s.page.waitForSelector(selector, { timeout: timeoutMs });
    await s.page.click(selector);
    return { ok: true, clicked: selector, url: s.page.url() };
  } catch (e) {
    throw mkErr('CLICK_FAILED', { selector, detail: String(e?.message || e).split('\n')[0] });
  }
}

/** Fill an input and optionally press a key. */
export async function type({ selector, text, press, timeoutMs = 10000 } = {}) {
  if (typeof selector !== 'string' || !selector.trim()) throw mkErr('SELECTOR_REQUIRED');
  const s = await ensureSession();
  try {
    await s.page.waitForSelector(selector, { timeout: timeoutMs });
    await s.page.fill(selector, String(text ?? ''));
    if (press) await s.page.keyboard.press(String(press));
    return { ok: true, filled: selector, pressed: press || null, value: await s.page.inputValue(selector).catch(() => null) };
  } catch (e) {
    throw mkErr('TYPE_FAILED', { selector, detail: String(e?.message || e).split('\n')[0] });
  }
}

/** Press a key on the page. */
export async function keys({ key, presses = 1 } = {}) {
  if (!key) throw mkErr('KEY_REQUIRED');
  const s = await ensureSession();
  for (let i = 0; i < Math.max(1, Number(presses) || 1); i++) await s.page.keyboard.press(String(key));
  return { ok: true, pressed: key, times: Math.max(1, Number(presses) || 1) };
}

/** The text of the page, so a claim about what it showed can be checked. */
export async function snapshot({ selector = null, limit = 6000 } = {}) {
  const s = await ensureSession();
  const text = await s.page.evaluate((sel) => {
    const el = sel ? document.querySelector(sel) : document.body;
    return el ? (el.innerText || el.textContent || '') : '';
  }, selector);
  const title = await s.page.title().catch(() => null);
  return { ok: true, url: s.page.url(), title, text: String(text).slice(0, limit), chars: String(text).length };
}

/** Console messages and network requests, as evidence. */
export async function evidence({ limit = 100 } = {}) {
  const s = await ensureSession();
  return {
    ok: true,
    url: s.page.url(),
    console: s.console.slice(-limit),
    network: s.network.slice(-limit),
    console_count: s.console.length,
    network_count: s.network.length,
  };
}

/** Screenshot into an allowed root. */
export async function screenshot({ roots, path: target = 'screenshot.png', fullPage = false } = {}) {
  const s = await ensureSession();
  const dir = Array.isArray(roots) && roots.length ? roots[0] : process.cwd();
  const file = path.resolve(dir, String(target));
  if (!file.startsWith(path.resolve(dir) + path.sep) && file !== path.resolve(dir)) {
    throw mkErr('PATH_OUTSIDE_ROOT', { path: file });
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await s.page.screenshot({ path: file, fullPage: Boolean(fullPage) });
  const st = fs.statSync(file);
  return { ok: true, path: file, bytes: st.size };
}
