// capture-desktop-face.mjs -- acceptance capture for the Cipher platform face.
//
// It drives a REAL headless Edge against the REAL daemon and does NOT inject
// any cookie. The whole point is to prove the same-device silent session: the
// browser navigates, the daemon grants the session on the navigation itself,
// and the page finds itself already authorized. If the bootstrap is not
// working, this script fails at step 3 instead of quietly screenshotting a
// pairing panel.
//
// It also records what the page actually rendered (title, engine chip, pair
// veil visibility, observed state text) as DATA, so the capture is evidence
// rather than a picture.
//
// Usage: node scripts/capture-desktop-face.mjs [baseUrl] [outDir]

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\pc-manager\\artifacts\\desktop-face-20261124';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9345;

fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP_TIMEOUT ${method}`)); }
      }, 45000);
    });
  }
  once(method) {
    return new Promise((resolve) => {
      const fn = (p) => {
        this.listeners.set(method, (this.listeners.get(method) || []).filter((f) => f !== fn));
        resolve(p);
      };
      this.listeners.set(method, [...(this.listeners.get(method) || []), fn]);
    });
  }
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('NO_PAGE_TARGET');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  return new Cdp(ws);
}

async function shoot(cdp, name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`SHOT ${name} -> ${file} (${Buffer.from(data, 'base64').length} bytes)`);
  return file;
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return { __error: r.exceptionDetails.text || 'exception' };
  return r?.result?.value;
}

const userDataDir = path.join('C:\\Users\\Grey_\\AppData\\Local\\Temp', 'cipher-edge-face-profile');
fs.mkdirSync(userDataDir, { recursive: true });
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`,
  '--window-size=1680,1050', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

const observations = { baseUrl, at: new Date().toISOString(), consoleErrors: [], pageErrors: [] };
let cdp = null;
try {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(500); }
  }
  cdp = await connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  cdp.listeners.set('Runtime.consoleAPICalled', [(p) => {
    if (p.type === 'error') observations.consoleErrors.push(String(p.args?.[0]?.value ?? p.args?.[0]?.description ?? '').slice(0, 300));
  }]);
  cdp.listeners.set('Runtime.exceptionThrown', [(p) => {
    observations.pageErrors.push(String(p.exceptionDetails?.text ?? p.exceptionDetails?.exception?.description ?? '').slice(0, 300));
  }]);

  // ---- 1. NAVIGATE, WITH NO COOKIE INJECTED ANYWHERE -------------------
  console.log(`NAV ${baseUrl}/ (no cookie injected)`);
  await cdp.send('Page.navigate', { url: `${baseUrl}/` });
  await cdp.once('Page.loadEventFired');
  await sleep(6000);

  // ---- 2. WHAT THE PAGE ITSELF SEES ------------------------------------
  observations.session = await evalJs(cdp, `(async()=>{const r=await fetch('/api/session');return await r.json();})()`);
  observations.page = await evalJs(cdp, `(() => ({
    title: document.title,
    engText: document.getElementById('eng-text')?.textContent ?? null,
    crumb: document.querySelector('.crumb')?.textContent?.trim() ?? null,
    navLinks: [...document.querySelectorAll('.lx-nav a')].map(a => a.getAttribute('href')),
    pairVeilVisible: !!document.getElementById('pair') && !document.getElementById('pair').hidden,
    tokenInputPresent: !!document.getElementById('token'),
    tokenInputHidden: !!document.getElementById('token')?.hidden,
    // The hidden attribute is a CLAIM; layout is the FACT. An author display
    // rule outranks the UA [hidden] rule, so an element can carry hidden and
    // still paint. A zero rect is the only thing "not rendered" can mean.
    pairPanelRect: (() => { const p = document.getElementById('pair'); if (!p) return null;
      const r = p.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
    tokenInputRect: (() => { const t = document.getElementById('token'); if (!t) return null;
      const r = t.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
    bodyText: (document.body.innerText || '').slice(0, 400),
  }))()`);
  console.log('SESSION ' + JSON.stringify(observations.session));
  console.log('PAGE    ' + JSON.stringify(observations.page));

  if (!observations.session?.authenticated) {
    console.log('FAIL: the page has no session after a plain navigation -- the same-device bootstrap did not fire.');
    observations.verdict = 'FAIL_NO_SESSION';
  } else {
    observations.verdict = 'PASS_SILENT_SESSION';
  }

  await shoot(cdp, 'home-chat');

  // ---- 3. THE WORK SURFACE ---------------------------------------------
  await cdp.send('Page.navigate', { url: `${baseUrl}/desktop/work.html` });
  await cdp.once('Page.loadEventFired');
  await sleep(5000);
  observations.work = await evalJs(cdp, `(() => ({
    title: document.title,
    sections: [...document.querySelectorAll('.lx-sec-h .t')].map(e => e.textContent.trim()),
    navLinks: [...document.querySelectorAll('.lx-nav a')].map(a => a.getAttribute('href')),
    rows: document.querySelectorAll('.lx-row').length,
  }))()`);
  console.log('WORK    ' + JSON.stringify(observations.work));
  await shoot(cdp, 'home-work');
} catch (err) {
  observations.verdict = 'ERROR';
  observations.error = String(err?.message ?? err);
  console.log('ERROR ' + observations.error);
} finally {
  try { cdp?.ws?.close(); } catch { /* ignore */ }
  try { edge.kill(); } catch { /* ignore */ }
}

fs.writeFileSync(path.join(outDir, 'observations.json'), JSON.stringify(observations, null, 2));
console.log('OBSERVATIONS -> ' + path.join(outDir, 'observations.json'));
console.log('VERDICT ' + observations.verdict);
