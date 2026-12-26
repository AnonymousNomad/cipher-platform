import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const baseUrl = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:\\cipher-platform\\audit-20261223\\ui\\shots';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9364;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Cdp { constructor(ws){ this.ws=ws; this.id=0; this.pending=new Map(); this.listeners=new Map();
  ws.addEventListener('message',(ev)=>{ const m=JSON.parse(ev.data); if(m.id&&this.pending.has(m.id)){ const p=this.pending.get(m.id); this.pending.delete(m.id); if(m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);} else if(m.method){ for(const f of this.listeners.get(m.method)||[]) f(m.params);} }); }
  send(method,params={}){ const id=++this.id; return new Promise((resolve,reject)=>{ this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); setTimeout(()=>{ if(this.pending.has(id)){ this.pending.delete(id); reject(new Error('CDP_TIMEOUT '+method)); } },45000); }); }
  once(method){ return new Promise((resolve)=>{ const fn=(p)=>{ this.listeners.set(method,(this.listeners.get(method)||[]).filter((f)=>f!==fn)); resolve(p); }; this.listeners.set(method,[...(this.listeners.get(method)||[]),fn]); }); } }
async function connect(){ const list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json(); const page=list.find((t)=>t.type==='page'); const ws=new WebSocket(page.webSocketDebuggerUrl); await new Promise((res,rej)=>{ ws.addEventListener('open',res); ws.addEventListener('error',rej); }); return new Cdp(ws); }
async function evalJs(cdp, expression){ const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); if(r&&r.exceptionDetails) return {__error: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'exception'}; return r&&r.result?r.result.value:undefined; }
async function shoot(cdp,name){ const {data}=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); fs.writeFileSync(path.join(outDir,name+'.png'),Buffer.from(data,'base64')); console.log('SHOT '+name); }
const userDataDir = path.join(process.env.TEMP || 'C:\\Temp', 'cipher-edge-uiprobe3-' + Date.now());
const edge = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port='+PORT,'--user-data-dir='+userDataDir,'--window-size=1280,720','--hide-scrollbars','about:blank'], { stdio:'ignore', windowsHide:true });
const out = {};
let cdp = null;
try {
  for (let i=0;i<60;i++){ try { await fetch('http://127.0.0.1:'+PORT+'/json/version'); break; } catch { await sleep(500); } }
  cdp = await connect(); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width:1280, height:720, deviceScaleFactor:1, mobile:false });
  let loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: baseUrl + '/desktop/index.html' }); await loaded; await sleep(6000);
  out.inject = await evalJs(cdp, `(() => { try {
    const d = document.getElementById('think-block');
    const t = document.getElementById('think-text');
    const log = document.getElementById('chat-log');
    if (!d || !t || !log) return { missing: { d: !!d, t: !!t, log: !!log } };
    const lines = [
      'Let me work through this carefully. The operator wants parseAmount implemented so the failing test passes without touching the test file itself.',
      '',
      '1. Read test/parse.test.js to learn the expected signature and edge cases.',
      '2. Read src/parse.js to see what exists today.',
      '3. The test expects parseAmount("12.50") to return 1250 integer cents and to reject negative values with a RangeError.',
      '4. I should check how the other functions in src/parse.js handle whitespace and currency symbols before deciding whether parseAmount should trim its input.',
      '5. Consider locale separators: "1,234.56" should parse to 123456 cents; "1.234,56" is ambiguous and the test does not cover it, so I will handle only the formats the test requires and note the limitation in a comment.',
      '6. After implementing, run the suite to confirm the failing test now passes and no other test regresses.',
      '7. Then summarise the change for the operator with the file path and the behaviour.'
    ];
    const sample = lines.join(String.fromCharCode(10));
    t.textContent = sample;
    d.hidden = false; d.open = true;
    log.appendChild(d);
    document.getElementById('think-state').textContent = 'complete';
    log.scrollTop = log.scrollHeight;
    const r = t.getBoundingClientRect(); const cs = getComputedStyle(t);
    return { sampleLen: sample.length, rect: { w: Math.round(r.width), h: Math.round(r.height) }, scrollH: t.scrollHeight, clientH: t.clientHeight, overflowY: cs.overflowY, maxH: cs.maxHeight, fontSize: cs.fontSize, lineHeight: cs.lineHeight, color: cs.color, bg: cs.backgroundColor, summaryH: Math.round(d.querySelector('summary').getBoundingClientRect().height), blockW: Math.round(d.getBoundingClientRect().width), blockH: Math.round(d.getBoundingClientRect().height) };
  } catch (e) { return { err: String(e && (e.stack || e.message || e)) }; } })()`);
  await sleep(300);
  await shoot(cdp, '1280x720-think-expanded');
  out.folded = await evalJs(cdp, `(() => { const d = document.getElementById('think-block'); d.open = false; const s = d.querySelector('summary'); const r = d.getBoundingClientRect(); return { foldedH: Math.round(r.height), summaryText: (s.innerText||'').replace(/\s+/g,' ').trim(), meta: (document.getElementById('think-state')||{}).textContent }; })()`);
  await sleep(200); await shoot(cdp, '1280x720-think-folded');
  out.verdict = 'OK';
} catch (err) { out.verdict = 'ERROR'; out.error = String(err && err.message || err); console.log('ERROR ' + out.error); }
finally { try { cdp && cdp.ws.close(); } catch {} try { edge.kill(); } catch {} }
fs.writeFileSync(path.join(outDir, 'ui-probe3.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out));
