// ui-audit capture: exact viewport sizes, segments, and DOM geometry evidence.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\cipher-platform\\audit-20261223\\ui\\shots';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9361;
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
  const file = path.join(outDir, name + '.png'); fs.writeFileSync(file, Buffer.from(data, 'base64')); console.log('SHOT ' + file); }
async function evalJs(cdp, expression) { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r && r.exceptionDetails) return { __error: r.exceptionDetails.text || 'exception' }; return r && r.result ? r.result.value : undefined; }

const GEOM = `(() => {
  const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const overflow = [];
  const vw = window.innerWidth;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed') continue;
      overflow.push({ tag: el.tagName, id: el.id || '', cls: String(el.className || '').slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
    }
  }
  const tinyFonts = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length) continue;
    const t = (el.innerText || '').trim(); if (!t) continue;
    const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize);
    if (fs > 0 && fs < 11 && !seen.has(fs + cs.color)) { seen.add(fs + cs.color); tinyFonts.push({ fs, color: cs.color, sample: t.slice(0, 40), cls: String(el.className || '').slice(0,40) }); }
  }
  // contrast for key text
  const probe = (sel) => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el);
    return { color: cs.color, bg: cs.backgroundColor, fs: cs.fontSize, ff: cs.fontFamily.slice(0, 60), lh: cs.lineHeight, w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }; };
  return {
    innerW: window.innerWidth, innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth,
    overflowCount: overflow.length, overflow: overflow.slice(0, 25), tinyFonts: tinyFonts.slice(0, 25),
    rects: { top: rect('header.top'), sub: rect('.sub'), left: rect('.col.left'), centre: rect('.col.centre'), right: rect('.col.right'),
      transcript: rect('#chat'), composer: rect('#chat-form'), input: rect('#chat-input'), send: rect('#chat-send'),
      log: rect('#chat-log'), think: rect('#think-block'), thinkText: rect('#think-text'),
      approval: rect('#cc-approval'), pulse: rect('.pulse'), footer: rect('footer.foot'), modeTalk: rect('#mode-talk'), modelBtn: rect('#cc-model-btn'), thinkToggle: rect('#thinking-toggle') },
    styles: { input: probe('#chat-input'), thinkText: probe('#think-text'), note: probe('.note'), footer: probe('footer.foot'), log: probe('#chat-log'), badge: probe('.chip-k'), step: probe('#cc-pulse-big') },
    bodyScrollW: document.body.scrollWidth,
    liveTexts: { thinkState: (document.getElementById('think-state') || {}).textContent, thinkText: ((document.getElementById('think-text') || {}).textContent || '').slice(0, 300),
      log: ((document.getElementById('chat-log') || {}).innerText || '').slice(0, 600), thinkHidden: (document.getElementById('think-block') || {}).hidden,
      thinkOpen: (document.getElementById('think-block') || {}).open, railClasses: [...document.querySelectorAll('.rail .lx')].map(e => e.id + ':' + e.className) }
  };
})()`;

const userDataDir = path.join(process.env.TEMP || 'C:\\Users\\Grey_\\AppData\\Local\\Temp', 'cipher-edge-uiaudit-' + Date.now());
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDataDir, '--window-size=1920,1080', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
const observations = { at: new Date().toISOString(), baseUrl, viewports: [], consoleErrors: [], pageErrors: [] };
let cdp = null;
try {
  for (let i = 0; i < 60; i++) { try { await fetch('http://127.0.0.1:' + PORT + '/json/version'); break; } catch { await sleep(500); } }
  cdp = await connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  cdp.listeners.set('Runtime.consoleAPICalled', [(p) => { if (p.type === 'error') observations.consoleErrors.push(String(p.args && p.args[0] && (p.args[0].value || p.args[0].description) || '').slice(0, 300)); }]);
  cdp.listeners.set('Runtime.exceptionThrown', [(p) => { observations.pageErrors.push(String(p.exceptionDetails && p.exceptionDetails.text || '').slice(0, 300)); }]);

  const sizes = [[1280, 720, '1280x720'], [1920, 1080, '1920x1080'], [900, 700, '900x700']];
  for (const [w, h, label] of sizes) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const loaded = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: baseUrl + '/desktop/index.html' });
    await loaded; await sleep(6500);
    const geom = await evalJs(cdp, GEOM);
    console.log('GEOM ' + label + ' ' + JSON.stringify({ innerW: geom.innerW, innerH: geom.innerH, scrollH: geom.scrollH, scrollW: geom.scrollW, overflowCount: geom.overflowCount }));
    await shoot(cdp, label + '-top');
    const scrollH = geom.scrollH || h;
    const step = Math.floor(h * 0.9);
    const names = [];
    for (let i = 1; i * step < scrollH - 100; i++) {
      await evalJs(cdp, 'window.scrollTo(0,' + (i * step) + '); true'); await sleep(700);
      const nm = label + '-seg' + (i + 1); await shoot(cdp, nm); names.push(nm);
    }
    await evalJs(cdp, 'window.scrollTo(0,0); true'); await sleep(300);

    // open model menu
    let menuInfo = null;
    if (label !== '900x700') {
      await evalJs(cdp, "(() => { const b=document.getElementById('cc-model-btn'); if(b) b.click(); return !!b; })()"); await sleep(900);
      menuInfo = await evalJs(cdp, `(() => { const m=document.getElementById('cc-model-menu'); if(!m) return null; const r=m.getBoundingClientRect(); const cs=getComputedStyle(m);
        return { hidden: m.hidden, display: cs.display, rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, text: (m.innerText||'').slice(0, 1200) }; })()`);
      await shoot(cdp, label + '-model-menu');
      await evalJs(cdp, "document.body.click(); true"); await sleep(400);
    }
    // hover/focus composer
    await evalJs(cdp, "(() => { const i=document.getElementById('chat-input'); if (i) { i.focus(); } return document.activeElement && document.activeElement.id; })()"); await sleep(500);
    const focusInfo = await evalJs(cdp, "(() => { const a=document.activeElement; if(!a) return null; const cs=getComputedStyle(a); return { id:a.id, tag:a.tagName, outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor, boxShadow: cs.boxShadow.slice(0,120) }; })()");
    await shoot(cdp, label + '-input-focus');
    // expand thinking card
    let thinkInfo = null;
    await evalJs(cdp, "(() => { const d=document.getElementById('think-block'); if (d && !d.hidden) { d.open = true; const s=d.querySelector('summary'); if(s) s.click(); } return d ? {hidden:d.hidden, open:d.open} : null; })()"); await sleep(700);
    thinkInfo = await evalJs(cdp, `(() => { const d=document.getElementById('think-block'); const t=document.getElementById('think-text'); if(!d) return null; const cs=t?getComputedStyle(t):null; const r=t?t.getBoundingClientRect():null;
      return { hidden:d.hidden, open:d.open, textLen: t ? (t.innerText||'').length : null, scrollH: t ? t.scrollHeight : null, clientH: t ? t.clientHeight : null, overflowY: cs ? cs.overflowY : null, maxH: cs ? cs.maxHeight : null, whiteSpace: cs ? cs.whiteSpace : null, rect: r ? {w:Math.round(r.width), h:Math.round(r.height)} : null }; })()`);
    await shoot(cdp, label + '-think-open');
    observations.viewports.push({ label, w, h, geom, menuInfo, focusInfo, thinkInfo, shots: names });
  }

  // cloud tab
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  const loaded2 = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/cloud.html' }); await loaded2; await sleep(4000);
  const cloudGeom = await evalJs(cdp, `(() => ({ innerW: innerWidth, innerH: innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, title: document.title, text: (document.body.innerText||'').slice(0, 900) }))()`);
  await shoot(cdp, '1280x720-cloud-top');
  const cstep = 640; for (let i = 1; i * cstep < (cloudGeom.scrollH || 720) - 100; i++) { await evalJs(cdp, 'window.scrollTo(0,' + (i * cstep) + '); true'); await sleep(600); await shoot(cdp, '1280x720-cloud-seg' + (i + 1)); }
  observations.cloud = cloudGeom;
  observations.verdict = 'CAPTURED';
} catch (err) { observations.verdict = 'ERROR'; observations.error = String(err && err.message || err); console.log('ERROR ' + observations.error); }
finally { try { cdp && cdp.ws.close(); } catch {} try { edge.kill(); } catch {} }
fs.writeFileSync(path.join(outDir, 'ui-observations.json'), JSON.stringify(observations, null, 2));
console.log('DONE ' + observations.verdict + ' -> ' + path.join(outDir, 'ui-observations.json'));
