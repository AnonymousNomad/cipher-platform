import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\cipher-platform\\audit-20261223\\ui\\shots';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9362;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Cdp { constructor(ws){ this.ws=ws; this.id=0; this.pending=new Map(); this.listeners=new Map();
  ws.addEventListener('message',(ev)=>{ const m=JSON.parse(ev.data); if(m.id&&this.pending.has(m.id)){ const p=this.pending.get(m.id); this.pending.delete(m.id); if(m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);} else if(m.method){ for(const f of this.listeners.get(m.method)||[]) f(m.params);} }); }
  send(method,params={}){ const id=++this.id; return new Promise((resolve,reject)=>{ this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); setTimeout(()=>{ if(this.pending.has(id)){ this.pending.delete(id); reject(new Error('CDP_TIMEOUT '+method)); } },45000); }); }
  once(method){ return new Promise((resolve)=>{ const fn=(p)=>{ this.listeners.set(method,(this.listeners.get(method)||[]).filter((f)=>f!==fn)); resolve(p); }; this.listeners.set(method,[...(this.listeners.get(method)||[]),fn]); }); } }
async function connect(){ const list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json(); const page=list.find((t)=>t.type==='page'); const ws=new WebSocket(page.webSocketDebuggerUrl); await new Promise((res,rej)=>{ ws.addEventListener('open',res); ws.addEventListener('error',rej); }); return new Cdp(ws); }
async function evalJs(cdp, expression){ const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); if(r&&r.exceptionDetails) return {__error: r.exceptionDetails.text||'exception', d: r.exceptionDetails.exception && r.exceptionDetails.exception.description}; return r&&r.result?r.result.value:undefined; }
async function shoot(cdp,name){ const {data}=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); fs.writeFileSync(path.join(outDir,name+'.png'),Buffer.from(data,'base64')); console.log('SHOT '+name); }
const userDataDir = path.join(process.env.TEMP || 'C:\\Temp', 'cipher-edge-uiprobe-' + Date.now());
const edge = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port='+PORT,'--user-data-dir='+userDataDir,'--window-size=1280,720','--hide-scrollbars','about:blank'], { stdio:'ignore', windowsHide:true });
const out = { at: new Date().toISOString() };
let cdp = null;
try {
  for (let i=0;i<60;i++){ try { await fetch('http://127.0.0.1:'+PORT+'/json/version'); break; } catch { await sleep(500); } }
  cdp = await connect(); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width:1280, height:720, deviceScaleFactor:1, mobile:false });
  let loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/index.html' }); await loaded; await sleep(6000);

  out.routes = await evalJs(cdp, `(async () => {
    const j = async (p) => { try { const r = await fetch(p); const t = await r.text(); let b=null; try { b=JSON.parse(t); } catch {} return { status: r.status, body: b }; } catch (e) { return { status: 0, errored: String(e) }; } };
    const hist = await j('/api/chat/history');
    const turns = hist.body && Array.isArray(hist.body.turns) ? hist.body.turns : [];
    const turnKeys = turns[0] ? Object.keys(turns[0]) : [];
    const reasoningMentions = JSON.stringify(hist.body || {}).match(/reason|think|trace/gi);
    const turn = await j('/api/turn');
    const thinking = await j('/api/thinking');
    const goals = await j('/api/goals');
    const plan = await j('/api/plan/current');
    const models = await j('/api/models');
    const pending = await j('/api/pending');
    return {
      history: { status: hist.status, turnCount: turns.length, turnKeys, perTurnModel: turns.slice(0,6).map(t => ({ model: t.model ?? null, hasReply: !!(t.reply||t.assistant||t.text), replyLen: String(t.reply||t.assistant||t.text||'').length, keyCount: Object.keys(t).length })), reasoningMentions: reasoningMentions ? [...new Set(reasoningMentions)] : [] },
      turn: { status: turn.status, bodyKeys: turn.body ? Object.keys(turn.body) : null, live: turn.body && turn.body.live, phase: turn.body && turn.body.phase, outcome: turn.body && turn.body.outcome },
      thinking: { status: thinking.status, enabled: thinking.body && thinking.body.enabled, available: thinking.body && thinking.body.available },
      goals: { status: goals.status, keys: goals.body ? Object.keys(goals.body) : null, count: goals.body && Array.isArray(goals.body.goals) ? goals.body.goals.length : null, objectives: goals.body && Array.isArray(goals.body.goals) ? goals.body.goals.slice(0,6).map(g => ({ id: g.id, status: g.status || g.state, objective: String(g.objective||g.title||'').slice(0,50) })) : null },
      plan: { status: plan.status, keys: plan.body ? Object.keys(plan.body) : null, planKeys: plan.body && plan.body.plan ? Object.keys(plan.body.plan) : null },
      models: { status: models.status, keys: models.body ? Object.keys(models.body) : null, tierCount: models.body && Array.isArray(models.body.tiers) ? models.body.tiers.length : null, considered: models.body && Array.isArray(models.body.considered) ? models.body.considered.length : null },
      pending: { status: pending.status, count: pending.body && Array.isArray(pending.body.pending) ? pending.body.pending.length : null },
      pageSize: { w: innerWidth, h: innerHeight }
    };
  })()`);

  out.focus = await evalJs(cdp, `(() => {
    const res = [];
    const sel = ['#chat-input','#chat-send','#mode-talk','#mode-plan','#mode-build','#thinking-toggle','#cc-model-btn','#cc-pause','#cc-stop','#cc-approve','#cc-deny','#live-toggle','#cc-model-menu'];
    for (const s of sel) {
      const el = document.querySelector(s); if (!el) { res.push({ s, missing: true }); continue; }
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      res.push({ s, tag: el.tagName, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top + scrollY), left: Math.round(r.left), disabled: !!el.disabled, font: cs.fontSize, color: cs.color, bg: cs.backgroundColor, tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role'), cursor: cs.cursor });
    }
    // TAB ORDER: all focusable elements in DOM order
    const focusables = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
    const order = focusables.map((el, i) => ({ i, id: el.id || el.className || el.tagName, text: (el.innerText || el.value || '').trim().slice(0, 24), x: Math.round(el.getBoundingClientRect().left), y: Math.round(el.getBoundingClientRect().top + scrollY) }));
    // focus ring test: focus programmatically and read computed outline/box-shadow/border
    const ring = (s) => { const el = document.querySelector(s); if (!el) return null; el.focus(); const cs = getComputedStyle(el); return { s, outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor, boxShadow: cs.boxShadow.slice(0, 80), borderColor: cs.borderColor, active: document.activeElement === el }; };
    const rings = ['#chat-input','#chat-send','#mode-plan','#cc-model-btn','#cc-pause','#cc-approve'].map(ring);
    // scrollable regions not keyboard focusable
    const scrollables = [...document.querySelectorAll('body *')].filter(el => { const cs = getComputedStyle(el); return /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2; }).map(el => ({ id: el.id || el.className || el.tagName, tabindex: el.getAttribute('tabindex'), scrollH: el.scrollHeight, clientH: el.clientHeight }));
    return { controls: res, focusOrder: order, rings, scrollables };
  })()`);

  // what the operator sees in the transcript: assistant labels now
  out.transcript = await evalJs(cdp, `(() => { const w = [...document.querySelectorAll('#chat-log .tl.model .who')].map(e => e.textContent); const op = document.querySelectorAll('#chat-log .tl.op').length; return { modelLabels: w, distinct: [...new Set(w)], opLines: op }; })()`);

  // CLICK the dead controls and see whether anything responds (no navigation, no state)
  out.deadClick = await evalJs(cdp, `(async () => { const before = { turnText: document.getElementById('cc-step') && document.getElementById('cc-step').textContent, note: document.getElementById('cc-approval-note') && document.getElementById('cc-approval-note').textContent }; document.getElementById('cc-pause').click(); document.getElementById('cc-stop').click(); document.getElementById('cc-approve').click(); document.getElementById('cc-deny').click(); await new Promise(r => setTimeout(r, 500)); const after = { note: document.getElementById('cc-approval-note') && document.getElementById('cc-approval-note').textContent, title: document.getElementById('cc-approval-title') && document.getElementById('cc-approval-title').textContent }; return { before, after, approveDisabled: document.getElementById('cc-approve').disabled, denyDisabled: document.getElementById('cc-deny').disabled, approveCursor: getComputedStyle(document.getElementById('cc-approve')).cursor }; })()`);

  // CLOUD page: is the rest of the page reachable?
  loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/cloud.html' }); await loaded; await sleep(3500);
  out.cloud = await evalJs(cdp, `(() => {
    const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), h: Math.round(r.height), inViewportAtTop: r.bottom <= innerHeight && r.top >= 0 }; };
    const bodyCs = getComputedStyle(document.body); const appCs = getComputedStyle(document.querySelector('.app'));
    const before = scrollY; window.scrollTo(0, 500); const after = scrollY;
    const elAtBottom = document.elementFromPoint(640, 715);
    return {
      innerH: innerHeight, docScrollH: document.documentElement.scrollHeight, bodyScrollH: document.body.scrollHeight,
      bodyOverflow: bodyCs.overflow, bodyHeight: bodyCs.height, appMinHeight: appCs.minHeight, appScrollH: document.querySelector('.app').scrollHeight,
      scrollTry: { before, after },
      rects: { missionRun: rect('#mission-run'), missionResult: rect('#mission-result'), receipts: rect('#card-receipts'), discovery: rect('#card-discovery'), limits: rect('#card-limits') },
      elementAtBottomCenter: elAtBottom ? (elAtBottom.id || elAtBottom.className || elAtBottom.tagName) : null,
      cards: [...document.querySelectorAll('.card')].map(c => ({ id: c.id, top: Math.round(c.getBoundingClientRect().top + scrollY), h: Math.round(c.getBoundingClientRect().height) }))
    };
  })()`);
  await shoot(cdp, '1280x720-cloud-after-scroll-try');

  // WORK route
  loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/work.html' }); await loaded; await sleep(1500);
  out.work = await evalJs(cdp, `(() => ({ url: location.href, title: document.title, textLen: (document.body.innerText||'').length, text: (document.body.innerText||'').slice(0,200), h1: document.querySelector('h1') ? document.querySelector('h1').textContent : null }))()`);
  await shoot(cdp, '1280x720-work-route');
  out.verdict = 'OK';
} catch (err) { out.verdict = 'ERROR'; out.error = String(err && err.message || err); console.log('ERROR ' + out.error); }
finally { try { cdp && cdp.ws.close(); } catch {} try { edge.kill(); } catch {} }
fs.writeFileSync(path.join(outDir, 'ui-probe.json'), JSON.stringify(out, null, 2));
console.log('DONE ' + out.verdict);
