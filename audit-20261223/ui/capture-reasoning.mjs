// stage1-reasoning capture: derived from audit-20261223/ui/capture-ui.mjs.
// Captures the desktop face at 1280x720 and 1920x1080 and reads the THINKING
// PROCESS cards out of the transcript. Writes its own observations file and
// prefixed shots; it never touches the audit's ui-observations.json.
// usage: node capture-reasoning.mjs <baseUrl> <outDir> <before|after>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\cipher-platform\\audit-20261223\\ui\\shots';
const tag = process.argv[4] || 'before';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9371;
const PREFIX = 'stage1-reasoning-' + tag + '-';
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (ev) => { const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      } else if (msg.method) { for (const fn of this.listeners.get(msg.method) || []) fn(msg.params); } }); }
  send(method, params = {}) { const id = ++this.id;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP_TIMEOUT ' + method)); } }, 45000); }); }
  once(method) { return new Promise((resolve) => { const fn = (p) => { this.listeners.set(method, (this.listeners.get(method) || []).filter((f) => f !== fn)); resolve(p); };
    this.listeners.set(method, [...(this.listeners.get(method) || []), fn]); }); }
}
async function connect() { const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = list.find((t) => t.type === 'page'); if (!page) throw new Error('NO_PAGE_TARGET');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  return new Cdp(ws); }
async function shoot(cdp, name) { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(outDir, PREFIX + name + '.png'); fs.writeFileSync(file, Buffer.from(data, 'base64')); console.log('SHOT ' + file); }
async function evalJs(cdp, expression) { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r && r.exceptionDetails) return { __error: r.exceptionDetails.text || 'exception' }; return r && r.result ? r.result.value : undefined; }

const PROBE = "( () => {"
  + " const log = document.getElementById('chat-log'); const lr = log ? log.getBoundingClientRect() : null;"
  + " const cards = [...document.querySelectorAll('#chat-log .think')].map((d, i) => { const r = d.getBoundingClientRect(); const t = d.querySelector('.think-text'); const cs = t ? getComputedStyle(t) : null;"
  + "   const summary = d.querySelector('summary'); const meta = d.querySelector('.think-meta'); const info = d.querySelector('.think-info'); const flow = d.querySelector('.think-flow'); const actions = d.querySelector('.think-actions');"
  + "   const btns = [...d.querySelectorAll('button')].map((b) => ({ text: b.textContent, disabled: b.disabled, pressed: b.getAttribute('aria-pressed') }));"
  + "   return { i, hidden: d.hidden, open: d.open, expanded: d.classList.contains('expanded'), live: d.classList.contains('live'),"
  + "     meta: meta ? meta.textContent : '', info: info ? info.textContent : '', flow: flow ? flow.textContent : '',"
  + "     textLen: t ? (t.textContent || '').length : null, textHead: t ? (t.textContent || '').slice(0, 110) : '',"
  + "     textRectH: t ? Math.round(t.getBoundingClientRect().height) : null, textScrollH: t ? t.scrollHeight : null, maxH: cs ? cs.maxHeight : null, overflowY: cs ? cs.overflowY : null, color: cs ? cs.color : null,"
  + "     hasActions: !!actions, btns, rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } }; });"
  + " return { innerW: innerWidth, innerH: innerHeight, cardCount: cards.length, cards: cards.map((c) => ({ i: c.i, hidden: c.hidden, open: c.open, expanded: c.expanded, meta: c.meta, info: c.info, flow: c.flow, textLen: c.textLen, textHead: c.textHead, textRectH: c.textRectH, textScrollH: c.textScrollH, maxH: c.maxH, overflowY: c.overflowY, color: c.color, hasActions: c.hasActions, btns: c.btns, rect: c.rect })),"
  + "   log: lr ? { x: Math.round(lr.left), y: Math.round(lr.top), w: Math.round(lr.width), h: Math.round(lr.height), scrollH: log.scrollHeight, scrollTop: Math.round(log.scrollTop), clientH: log.clientHeight } : null };"
  + " })()";

const CARD_PROBE = "( () => { const cards = [...document.querySelectorAll('#chat-log .think')]; const d = cards.find((x) => x.open) || cards[cards.length - 1]; if (!d) return null;"
  + " const t = d.querySelector('.think-text'); const cs = t ? getComputedStyle(t) : null; const r = d.getBoundingClientRect();"
  + " const btns = [...d.querySelectorAll('button')].map((b) => ({ text: b.textContent, disabled: b.disabled, pressed: b.getAttribute('aria-pressed') }));"
  + " return { open: d.open, expanded: d.classList.contains('expanded'), meta: (d.querySelector('.think-meta') || {}).textContent, info: (d.querySelector('.think-info') || {}).textContent, textLen: t ? (t.textContent || '').length : null, textRectH: t ? Math.round(t.getBoundingClientRect().height) : null, textScrollH: t ? t.scrollHeight : null, maxH: cs ? cs.maxHeight : null, overflowY: cs ? cs.overflowY : null, whiteSpace: cs ? cs.whiteSpace : null, btns, rect: { w: Math.round(r.width), h: Math.round(r.height) } }; })()";

const userDataDir = path.join(process.env.TEMP || 'C:\\Users\\Grey_\\AppData\\Local\\Temp', 'cipher-edge-reasoning-' + tag + '-' + Date.now());
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDataDir, '--window-size=1920,1080', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
const observations = { at: new Date().toISOString(), tag, baseUrl, viewports: [], consoleErrors: [], pageErrors: [] };
let cdp = null;
try {
  for (let i = 0; i < 60; i++) { try { await fetch('http://127.0.0.1:' + PORT + '/json/version'); break; } catch { await sleep(500); } }
  cdp = await connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  cdp.listeners.set('Runtime.consoleAPICalled', [(p) => { if (p.type === 'error') observations.consoleErrors.push(String(p.args && p.args[0] && (p.args[0].value || p.args[0].description) || '').slice(0, 300)); }]);
  cdp.listeners.set('Runtime.exceptionThrown', [(p) => { observations.pageErrors.push(String(p.exceptionDetails && p.exceptionDetails.text || '').slice(0, 300)); }]);
  for (const [w, h, label] of [[1280, 720, '1280x720'], [1920, 1080, '1920x1080']]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const loaded = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: baseUrl + '/desktop/index.html' });
    await loaded; await sleep(7000);
    const before = await evalJs(cdp, PROBE);
    console.log('PROBE ' + label + ' top ' + JSON.stringify({ cardCount: before.cardCount, cards: before.cards.map((c) => ({ i: c.i, hidden: c.hidden, open: c.open, meta: c.meta, info: c.info, textLen: c.textLen, hasActions: c.hasActions, btns: c.btns })), log: before.log }));
    await shoot(cdp, label + '-top');
    // Find the last card that carries reasoning text.
    const idx = await evalJs(cdp, "(() => { const cs=[...document.querySelectorAll('#chat-log .think')]; for (let i=cs.length-1;i>=0;i--){ const m=cs[i].querySelector('.think-meta'); if (m && m.textContent === 'complete') return i; } for (let i=cs.length-1;i>=0;i--){ const t=cs[i].querySelector('.think-text'); if (t && (t.textContent||'').trim().length>50) return i; } return -1; })()");
    let openInfo = null; let expandInfo = null;
    if (typeof idx === 'number' && idx >= 0) {
      await evalJs(cdp, "(async () => { const cs=[...document.querySelectorAll('#chat-log .think')]; const d=cs[" + idx + "]; d.scrollIntoView({ block: 'center' }); const s=d.querySelector('summary'); if (s) s.click(); return true; })()");
      await sleep(700);
      openInfo = await evalJs(cdp, CARD_PROBE);
      console.log('PROBE ' + label + ' open ' + JSON.stringify(openInfo));
      await shoot(cdp, label + '-card-open');
      const hasExpand = await evalJs(cdp, "(() => { const b=document.querySelector('#chat-log .think .think-actions button'); return !!b; })()");
      if (hasExpand) {
        await evalJs(cdp, "(() => { const d=[...document.querySelectorAll('#chat-log .think')][" + idx + "]; const b=d.querySelector('.think-actions button'); if (b) b.click(); return true; })()");
        await sleep(700);
        expandInfo = await evalJs(cdp, CARD_PROBE);
        console.log('PROBE ' + label + ' expanded ' + JSON.stringify(expandInfo));
        await shoot(cdp, label + '-card-expanded');
      }
    }
    observations.viewports.push({ label, w, h, top: before, openInfo, expandInfo });
  }
  observations.verdict = 'CAPTURED';
} catch (err) { observations.verdict = 'ERROR'; observations.error = String(err && err.message || err); console.log('ERROR ' + observations.error); }
finally { try { cdp && cdp.ws.close(); } catch {} try { edge.kill(); } catch {} }
const outFile = path.join(outDir, PREFIX + 'observations.json');
fs.writeFileSync(outFile, JSON.stringify(observations, null, 2));
console.log('DONE ' + observations.verdict + ' -> ' + outFile + ' userDataDir=' + userDataDir);
