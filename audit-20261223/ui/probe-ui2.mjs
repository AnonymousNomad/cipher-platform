import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\cipher-platform\\audit-20261223\\ui\\shots';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9363;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Cdp { constructor(ws){ this.ws=ws; this.id=0; this.pending=new Map(); this.listeners=new Map();
  ws.addEventListener('message',(ev)=>{ const m=JSON.parse(ev.data); if(m.id&&this.pending.has(m.id)){ const p=this.pending.get(m.id); this.pending.delete(m.id); if(m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);} else if(m.method){ for(const f of this.listeners.get(m.method)||[]) f(m.params);} }); }
  send(method,params={}){ const id=++this.id; return new Promise((resolve,reject)=>{ this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); setTimeout(()=>{ if(this.pending.has(id)){ this.pending.delete(id); reject(new Error('CDP_TIMEOUT '+method)); } },45000); }); }
  once(method){ return new Promise((resolve)=>{ const fn=(p)=>{ this.listeners.set(method,(this.listeners.get(method)||[]).filter((f)=>f!==fn)); resolve(p); }; this.listeners.set(method,[...(this.listeners.get(method)||[]),fn]); }); } }
async function connect(){ const list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json(); const page=list.find((t)=>t.type==='page'); const ws=new WebSocket(page.webSocketDebuggerUrl); await new Promise((res,rej)=>{ ws.addEventListener('open',res); ws.addEventListener('error',rej); }); return new Cdp(ws); }
async function evalJs(cdp, expression){ const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); if(r&&r.exceptionDetails) return {__error: r.exceptionDetails.text||'exception'}; return r&&r.result?r.result.value:undefined; }
async function shoot(cdp,name){ const {data}=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); fs.writeFileSync(path.join(outDir,name+'.png'),Buffer.from(data,'base64')); console.log('SHOT '+name); }
const userDataDir = path.join(process.env.TEMP || 'C:\\Temp', 'cipher-edge-uiprobe2-' + Date.now());
const edge = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port='+PORT,'--user-data-dir='+userDataDir,'--window-size=1280,720','--hide-scrollbars','about:blank'], { stdio:'ignore', windowsHide:true });
const out = {};
let cdp = null;
try {
  for (let i=0;i<60;i++){ try { await fetch('http://127.0.0.1:'+PORT+'/json/version'); break; } catch { await sleep(500); } }
  cdp = await connect(); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width:1280, height:720, deviceScaleFactor:1, mobile:false });
  let loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/index.html' }); await loaded; await sleep(6000);

  out.trace = await evalJs(cdp, `(async () => {
    const r = await fetch('/api/chat/history'); const b = await r.json(); const turns = Array.isArray(b.turns) ? b.turns : [];
    const summary = [];
    for (const t of turns) {
      const tr = t.execution_trace;
      const kinds = {};
      let reasoningText = 0; let reasoningItems = 0;
      const walk = (x) => { if (!x) return; if (Array.isArray(x)) { x.forEach(walk); return; } if (typeof x !== 'object') return;
        const k = String(x.kind || x.type || '');
        if (k) { kinds[k] = (kinds[k] || 0) + 1; if (/reason/i.test(k)) { reasoningItems += 1; const d = x.data || x; if (typeof d.text === 'string') reasoningText += d.text.length; } }
        for (const key of Object.keys(x)) { const v = x[key]; if (v && typeof v === 'object') walk(v); } };
      walk(tr);
      summary.push({ id: String(t.id||'').slice(0,10), state: t.state ?? null, markKeys: t.mark ? Object.keys(t.mark) : null, markModel: t.mark && t.mark.model ? String(t.mark.model).slice(0,40) : null, traceType: Array.isArray(tr) ? 'array:'+tr.length : typeof tr, kinds, reasoningItems, reasoningText, traceSample: tr && typeof tr === 'object' ? Object.keys(tr).slice(0,6) + (Array.isArray(tr) && tr[0] ? ' first:' + Object.keys(tr[0]).join(',') : '') : null });
    }
    return { turnCount: turns.length, last: summary.slice(-4), anyReasoningInTrace: summary.some(s => s.reasoningItems > 0 || s.reasoningText > 0), allKinds: [...new Set(summary.flatMap(s => Object.keys(s.kinds)))] };
  })()`);

  // Keyboard Tab: real key events, record active element and focus ring each stop
  out.tab = [];
  for (let i = 0; i < 8; i++) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await sleep(150);
    const info = await evalJs(cdp, "(() => { const a=document.activeElement; if(!a) return null; const cs=getComputedStyle(a); return { id: a.id || a.className || a.tagName, outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor, shadow: cs.boxShadow.slice(0,60), border: cs.borderColor, fv: a.matches(':focus-visible') }; })()");
    out.tab.push(info);
  }
  await shoot(cdp, '1280x720-tab-focus');

  // Inject the real THINKING PROCESS card content into the live DOM (memory only, no file/state change)
  out.think = await evalJs(cdp, `(() => {
    const d = document.getElementById('think-block'); const t = document.getElementById('think-text'); const log = document.getElementById('chat-log');
    const sample = 'Let me work through this carefully. The operator wants the parseAmount function implemented so the failing test passes without touching the test file itself.\n\n1. Read test/parse.test.js to learn the expected signature and edge cases.\n2. Read src/parse.js to see what exists today.\n3. The test expects parseAmount("12.50") to return 1250 (integer cents) and to reject negative values with a RangeError.\n4. I should check how the other functions in src/parse.js handle whitespace and currency symbols before deciding whether parseAmount should trim the input.\n5. Consider locale separators: "1,234.56" should parse to 123456 cents; "1.234,56" is ambiguous and the test does not cover it, so I will only handle the formats the test requires and note the limitation in a comment.\n6. After implementing, run the suite to confirm the single failing test now passes and no other test regresses.\n7. Then summarise the change for the operator with the file path and the behaviour.';
    t.textContent = sample;
    d.hidden = false; d.open = true; log.appendChild(d); document.getElementById('think-state').textContent = 'complete'; document.getElementById('think-flow').textContent = '';
    log.scrollTop = log.scrollHeight;
    const r = t.getBoundingClientRect(); const cs = getComputedStyle(t);
    return { sampleLen: sample.length, rect: { w: Math.round(r.width), h: Math.round(r.height) }, scrollH: t.scrollHeight, clientH: t.clientHeight, overflowY: cs.overflowY, maxH: cs.maxHeight, fontSize: cs.fontSize, lineHeight: cs.lineHeight, color: cs.color, bg: cs.backgroundColor, summaryH: Math.round(d.querySelector('summary').getBoundingClientRect().height), blockW: Math.round(d.getBoundingClientRect().width) };
  })()`);
  await shoot(cdp, '1280x720-think-expanded');
  out.thinkFolded = await evalJs(cdp, `(() => { const d = document.getElementById('think-block'); d.open = false; const s = d.querySelector('summary'); const r = d.getBoundingClientRect(); return { foldedH: Math.round(r.height), summaryText: (s.innerText||'').replace(/\s+/g,' ').trim(), summaryColor: getComputedStyle(s).color }; })()`);
  await sleep(200);
  await shoot(cdp, '1280x720-think-folded');
  out.verdict = 'OK';
} catch (err) { out.verdict = 'ERROR'; out.error = String(err && err.message || err); console.log('ERROR ' + out.error); }
finally { try { cdp && cdp.ws.close(); } catch {} try { edge.kill(); } catch {} }
fs.writeFileSync(path.join(outDir, 'ui-probe2.json'), JSON.stringify(out, null, 2));
console.log('DONE ' + out.verdict);
