// UI acceptance capture: drives a real browser against a real Cipher daemon,
// with a real operator session, and writes PNG evidence.
//
// It does not mock the product. It:
//   1. mints an operator session with the native bearer (the same bootstrap the
//      desktop application uses),
//   2. injects that session cookie into a headless Edge via the DevTools
//      protocol (no Playwright dependency),
//   3. captures the IDLE state,
//   4. sends a real chat turn and captures the THINKING state mid-flight,
//   5. waits for the turn to finish and captures the COMPLETED state,
//   6. opens the Thinking trace panel and captures the METACOGNITION view,
//   7. records the observed UI state signals (orb state, pills) as data.
//
// Usage: node scripts/capture-ui.mjs <baseUrl> <tokenFile> <outDir> [message]

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8742';
const tokenFile = process.argv[3];
const outDir = process.argv[4] || 'C:\\NomadicLabs\\StorageIncidents\\ui';
const message = process.argv[5] || 'what apps are open';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;

fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function operatorSession() {
  const token = fs.readFileSync(tokenFile, 'utf8').trim();
  const res = await fetch(`${baseUrl}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) throw new Error(`SESSION_START_FAILED ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  const match = /cipher_session=([^;]+)/.exec(setCookie);
  if (!match) throw new Error('NO_SESSION_COOKIE');
  const body = await res.json();
  return { cookie: match[1], csrf: body.csrf };
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message}`)); else resolve(msg.result);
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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP_TIMEOUT ${method}`)); } }, 60000);
    });
  }
  once(method) { return new Promise((resolve) => {
    const fn = (p) => { this.listeners.set(method, (this.listeners.get(method) || []).filter((f) => f !== fn)); resolve(p); };
    this.listeners.set(method, [...(this.listeners.get(method) || []), fn]);
  }); }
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
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`SHOT ${name} -> ${file} (${Buffer.from(data, 'base64').length} bytes)`);
  return file;
}

async function evalJs(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r?.result?.value;
}

async function waitFor(cdp, expression, timeoutMs = 90000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = await evalJs(cdp, expression);
    if (v) return v;
    await sleep(700);
  }
  throw new Error(`TIMEOUT_WAITING ${label}`);
}

const session = await operatorSession();
console.log(`SESSION role=operator csrf=${session.csrf ? 'yes' : 'no'}`);

const userDataDir = path.join('C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode', 'edge-ui-profile');
fs.mkdirSync(userDataDir, { recursive: true });
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`,
  '--window-size=1680,1050', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

let cdp = null;
try {
  for (let i = 0; i < 40; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(500); }
  }
  cdp = await connect();
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.setCookie', {
    name: 'cipher_session', value: session.cookie, url: `${baseUrl}/`, path: '/',
  });
  await cdp.send('Page.navigate', { url: `${baseUrl}/` });
  await cdp.once('Page.loadEventFired');
  await sleep(4500);

  const auth = await evalJs(cdp, `(async()=>{const r=await fetch('/api/session');return await r.json();})()`);
  console.log('UI_SESSION=' + JSON.stringify(auth));

  // Discover the REAL state carriers in this build instead of guessing ids.
  const carriers = await evalJs(cdp, `JSON.stringify([...document.querySelectorAll('[data-state]')]
    .map(e=>({tag:e.tagName,id:e.id||null,cls:(e.className&&e.className.baseVal!==undefined?e.className.baseVal:String(e.className||'')).slice(0,40),state:e.dataset.state}))
    .slice(0,24))`);
  console.log('STATE_CARRIERS=' + carriers);

  const idleState = await evalJs(cdp, `JSON.stringify({
    tracePanels: document.querySelectorAll('.execution-trace').length,
    states: [...document.querySelectorAll('[data-state]')].map(e=>(e.id||e.tagName)+':'+e.dataset.state).slice(0,12),
    panels: [...document.querySelectorAll('h2,h3')].map(e=>e.textContent.trim()).slice(0,12),
  })`);
  console.log('IDLE_STATE=' + idleState);

  // The first-run survey card is part of the product. Capture it as its own
  // evidence, then dismiss it so the operator surfaces are actually visible.
  const firstRun = await evalJs(cdp, `(()=>{const b=[...document.querySelectorAll('button')].find(x=>/not now/i.test(x.textContent||''));
    const card=document.body.innerText.includes('SURVEY COMPLETE')||document.body.innerText.includes('survey complete');
    return JSON.stringify({card, button: !!b});})()`);
  console.log('FIRST_RUN=' + firstRun);
  if (JSON.parse(firstRun).card) await shoot(cdp, '00-first-run-onboarding');
  await evalJs(cdp, `(()=>{const b=[...document.querySelectorAll('button')].find(x=>/not now/i.test(x.textContent||''));if(b){b.click();return true;}return false;})()`);
  await sleep(1800);
  await shoot(cdp, '01-idle-authenticated');

  const before = await evalJs(cdp, `document.querySelectorAll('.execution-trace').length`);
  // Send a real turn.
  await evalJs(cdp, `(()=>{const i=document.querySelector('#input');i.value=${JSON.stringify(message)};
    i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#send').click();return true;})()`);
  await sleep(900);
  const midState = await evalJs(cdp, `JSON.stringify({
    states: [...document.querySelectorAll('[data-state]')].map(e=>(e.id||e.tagName)+':'+e.dataset.state).slice(0,12),
    tracePanels: document.querySelectorAll('.execution-trace').length,
  })`);
  console.log('THINKING_STATE=' + midState);
  await shoot(cdp, '02-thinking-live');

  // Wait for THIS turn: the panel count must grow, and the NEWEST panel must
  // reach a terminal state. Reading the first panel reads an old turn.
  await waitFor(cdp, `document.querySelectorAll('.execution-trace').length > ${before}`, 120000, 'new trace panel');
  await waitFor(cdp, `(()=>{const p=[...document.querySelectorAll('.execution-trace')].pop();
      return p && ['completed','completed-with-failure','failed'].includes(p.dataset.status);})()`, 180000, 'turn terminal');
  await sleep(1200);
  const doneState = await evalJs(cdp, `(()=>{const p=[...document.querySelectorAll('.execution-trace')].pop();
    return JSON.stringify({
      traceStatus: p?.dataset?.status ?? null,
      traceEvents: p?.dataset?.eventCount ?? null,
      summary: p?.querySelector('.trace-summary-copy')?.textContent?.slice(0,260) ?? null,
      states: [...document.querySelectorAll('[data-state]')].map(e=>(e.id||e.tagName)+':'+e.dataset.state).slice(0,12),
    });})()`);
  console.log('COMPLETED_STATE=' + doneState);
  await shoot(cdp, '03-completed-trace');

  // Expand the thinking/metacognition panel of THIS turn, make sure it is
  // actually visible (the composer toggle hides every .execution-trace), and
  // bring it into the viewport so the screenshot shows it.
  await evalJs(cdp, `(()=>{const p=[...document.querySelectorAll('.execution-trace')].pop();
    const b=p?.querySelector('button[aria-label*="Thinking"]') || [...document.querySelectorAll('button')].find(x=>/Thinking trace/i.test(x.getAttribute('aria-label')||''));
    if(b) b.click();
    const panels=[...document.querySelectorAll('.execution-trace')];
    for(const el of panels) el.hidden=false;
    const last=panels[panels.length-1];
    if(last){ last.open=true; last.scrollIntoView({block:'center'}); }
    return 'expanded';})()`);
  await sleep(1400);
  const traceState = await evalJs(cdp, `(()=>{const p=[...document.querySelectorAll('.execution-trace')].pop();
    const r=p?.getBoundingClientRect();
    return JSON.stringify({
      open: p?.open ?? null,
      hidden: p?.hidden ?? null,
      visibleInViewport: r ? (r.top < window.innerHeight && r.bottom > 0) : null,
      events: p?.querySelectorAll('.trace-event').length ?? null,
      progress: p?.querySelectorAll('.trace-progress').length ?? null,
      modelSummary: p?.querySelector('.trace-model-summary')?.textContent?.slice(0,220) ?? null,
      modelCapability: p?.querySelector('.trace-model-capability')?.textContent?.slice(0,220) ?? null,
      decision: p?.querySelector('.trace-summary-copy')?.textContent?.slice(0,260) ?? null,
    });})()`);
  console.log('TRACE_STATE=' + traceState);
  await shoot(cdp, '04-metacognition-trace-expanded');
  // A second framing: the whole page, so the panel is never off-frame.
  const full = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(outDir, '05-full-page.png'), Buffer.from(full.data, 'base64'));
  console.log('SHOT 05-full-page -> ' + path.join(outDir, '05-full-page.png'));

  console.log('CAPTURE_COMPLETE');
} finally {
  try { edge.kill(); } catch { /* already gone */ }
}
