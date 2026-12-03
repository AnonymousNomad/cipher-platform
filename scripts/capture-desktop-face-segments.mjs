// capture-desktop-face-segments.mjs -- below-the-fold acceptance capture for the
// Cipher desktop faces.
//
// capture-desktop-face.mjs proves the silent session and shoots the FIRST
// viewport. A long cockpit page proves nothing below the fold, and "the DOM
// contains a section" is not "the operator can see the section". So this
// harness scrolls the REAL page in REAL viewport-sized steps, captures every
// step, and records per-section geometry so rendered pixels can be separated
// from DOM presence.
//
// It drives a REAL headless Edge against the REAL daemon and does NOT inject
// any cookie: the same-device silent session must fire on navigation.
//
// Usage: node scripts/capture-desktop-face-segments.mjs [baseUrl] [outDir]

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8799';
const outDir = process.argv[3] || 'E:\\pc-manager\\artifacts\\desktop-face-final-20261125\\segments';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9346;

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
  console.log(`SHOT ${name} -> ${file}`);
  return file;
}

async function shootFull(cdp, name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`SHOT ${name} -> ${file}`);
  return file;
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return { __error: r.exceptionDetails.text || 'exception' };
  return r?.result?.value;
}

const SECTION_PROBE = `(() => {
  const out = [];
  for (const h of document.querySelectorAll('.lx-sec-h')) {
    const t = h.querySelector('.t');
    const sec = h.closest('.lx-sec') || h.parentElement;
    const r = sec ? sec.getBoundingClientRect() : null;
    const cs = sec ? getComputedStyle(sec) : null;
    out.push({
      title: t ? t.textContent.trim() : null,
      top: r ? Math.round(r.top + window.scrollY) : null,
      w: r ? Math.round(r.width) : null,
      h: r ? Math.round(r.height) : null,
      display: cs ? cs.display : null,
      visibility: cs ? cs.visibility : null,
      rows: sec ? sec.querySelectorAll('.lx-row').length : 0,
      text: (sec ? (sec.innerText || '') : '').slice(0, 500)
    });
  }
  return out;
})()`;

// Anything that carries readable words but paints NOTHING is a lying surface.
const INVISIBLE_PROBE = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const text = (el.innerText || '').trim();
    if (!text || text.length < 3) continue;
    if (el.children.length > 0) continue; // leaf-ish only
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const painted = cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && r.width > 0 && r.height > 0;
    if (!painted) out.push({ tag: el.tagName, id: el.id || null, cls: el.className || null, text: text.slice(0, 120) });
  }
  return out.slice(0, 80);
})()`;

const PAIR_TRUTH = `(() => {
  const p = document.getElementById('pair');
  const t = document.getElementById('token');
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top + window.scrollY) }; };
  return {
    pairPresent: !!p,
    pairHiddenAttr: p ? !!p.hidden : null,
    pairRect: rect(p),
    pairDisplay: p ? getComputedStyle(p).display : null,
    pairText: p ? (p.innerText || '').slice(0, 200) : null,
    tokenPresent: !!t,
    tokenHiddenAttr: t ? !!t.hidden : null,
    tokenRect: rect(t),
    tokenType: t ? t.type : null
  };
})()`;

async function captureSurface(cdp, label, url, waitMs) {
  const loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url });
  await loaded;
  await sleep(waitMs);

  const metrics = await evalJs(cdp, `(() => ({
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    innerW: window.innerWidth,
    title: document.title
  }))()`);
  console.log(`METRICS ${label} ${JSON.stringify(metrics)}`);

  const result = { label, url, metrics, segments: [], sections: [], invisibleWithText: [], pair: null };

  // Geometry FIRST, measured from the top of the document.
  await evalJs(cdp, 'window.scrollTo(0,0); true');
  await sleep(400);
  result.sections = await evalJs(cdp, SECTION_PROBE);
  result.invisibleWithText = await evalJs(cdp, INVISIBLE_PROBE);
  result.pair = await evalJs(cdp, PAIR_TRUTH);

  const step = Math.max(400, Math.floor((metrics?.innerH || 1050) * 0.92));
  const count = Math.max(1, Math.ceil((metrics?.scrollH || 1050) / step));
  for (let i = 0; i < count; i++) {
    const y = i * step;
    await evalJs(cdp, `window.scrollTo(0, ${y}); true`);
    await sleep(1000);
    const name = `${label}-seg-${String(i + 1).padStart(2, '0')}`;
    await shoot(cdp, name);
    result.segments.push({ name, scrollY: y });
  }
  await evalJs(cdp, 'window.scrollTo(0,0); true');
  await sleep(600);
  await shootFull(cdp, `${label}-full`);
  return result;
}

const userDataDir = path.join('C:\\Users\\Grey_\\AppData\\Local\\Temp', 'cipher-edge-face-profile');
fs.mkdirSync(userDataDir, { recursive: true });
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`,
  '--window-size=1680,1050', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

const observations = { baseUrl, at: new Date().toISOString(), consoleErrors: [], pageErrors: [], surfaces: [] };
let cdp = null;
try {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(500); }
  }
  cdp = await connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.listeners.set('Runtime.consoleAPICalled', [(p) => {
    if (p.type === 'error') observations.consoleErrors.push(String(p.args?.[0]?.value ?? p.args?.[0]?.description ?? '').slice(0, 300));
  }]);
  cdp.listeners.set('Runtime.exceptionThrown', [(p) => {
    observations.pageErrors.push(String(p.exceptionDetails?.text ?? p.exceptionDetails?.exception?.description ?? '').slice(0, 300));
  }]);

  observations.surfaces.push(await captureSurface(cdp, 'work', `${baseUrl}/desktop/work.html`, 5000));
  observations.surfaces.push(await captureSurface(cdp, 'chat', `${baseUrl}/desktop/index.html`, 6000));
  observations.verdict = 'CAPTURED';
} catch (err) {
  observations.verdict = 'ERROR';
  observations.error = String(err?.message ?? err);
  console.log('ERROR ' + observations.error);
} finally {
  try { cdp?.ws?.close(); } catch { /* ignore */ }
  try { edge.kill(); } catch { /* ignore */ }
}

fs.writeFileSync(path.join(outDir, 'observations-segments.json'), JSON.stringify(observations, null, 2));
console.log('OBSERVATIONS -> ' + path.join(outDir, 'observations-segments.json'));
console.log('VERDICT ' + observations.verdict);
