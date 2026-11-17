// Real authenticated UI acceptance using an isolated Edge profile. The native
// bearer stays in this process; the browser receives only a supported session.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {readHttpToken} from '../src/http-credential.mjs';

const base='http://127.0.0.1:8741';
const evidence=path.resolve('artifacts','live-thinking-ui-'+new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(evidence);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cipher-live-ui-'));
const headers={Authorization:'Bearer '+readHttpToken('E:/CipherHome'),'Content-Type':'application/json'};
const boot=await fetch(base+'/api/session/start',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(6000)});
if(boot.status!==200)throw Error('SUPPORTED_SESSION_BOOTSTRAP_FAILED');
const cookie=boot.headers.get('set-cookie')?.split(';')[0];
if(!cookie?.startsWith('cipher_session='))throw Error('SUPPORTED_SESSION_COOKIE_MISSING');
const log=fs.openSync(path.join(evidence,'browser.log'),'w');
const browser=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore',log,log]});
let socket;let nextId=0;const pending=new Map();const errors=[];
const receipt={kind:'ACTUAL_AUTHENTICATED_UI',started:new Date().toISOString(),checks:[],status:'RUNNING'};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const call=(method,params={})=>new Promise((resolve,reject)=>{
 const id=++nextId;
 const timer=setTimeout(()=>{pending.delete(id);reject(Error('BROWSER_COMMAND_TIMEOUT: '+method));},45000);
 pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
});
const evaluate=async expression=>{
 const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
 if(r.exceptionDetails)throw Error('BROWSER_EVALUATION_FAILED');return r.result?.value;
};
const waitFor=condition=>evaluate(`(async()=>{const start=Date.now();while(Date.now()-start<30000){if(${condition})return true;await new Promise(r=>setTimeout(r,100));}return false;})()`);
const check=(ok,name)=>{if(!ok)throw Error(name);receipt.checks.push(name)};
const clickVisible=async selector=>{
 const point=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return document.elementFromPoint(x,y)?.closest(${JSON.stringify(selector)})===e?{x,y}:null})()`);
 if(!point)throw Error('CONTROL_NOT_VISIBLY_REACHABLE');
 await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
 await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
};
try{
 const started=Date.now();const active=path.join(profile,'DevToolsActivePort');
 while(!fs.existsSync(active)){if(Date.now()-started>20000)throw Error('BROWSER_STARTUP_TIMEOUT');await pause(100)}
 const port=Number(fs.readFileSync(active,'utf8').split('\n')[0]);
 const pages=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 const page=pages.find(p=>p.type==='page');if(!page)throw Error('BROWSER_PAGE_MISSING');
 socket=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);if(p){clearTimeout(p.timer);pending.delete(msg.id);msg.error?p.reject(Error('BROWSER_PROTOCOL_ERROR')):p.resolve(msg.result)}}else if(msg.method==='Runtime.exceptionThrown')errors.push('runtime-exception');});
 await call('Runtime.enable');await call('Network.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await call('Network.setCookie',{name:'cipher_session',value:cookie.slice('cipher_session='.length),url:base,httpOnly:true,sameSite:'Strict'});
 await call('Page.navigate',{url:base+'/'});
 check(await waitFor("document.querySelector('#input') && !document.querySelector('#input').disabled"),'authenticated input available');
  check(await waitFor("performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname==='/api/commission')"),'first-run status finished loading');
  const commissionOpen=await evaluate("!document.querySelector('#commission').hidden");
  if(commissionOpen){
    const completed=await evaluate("!document.querySelector('#commission-briefing').hidden");
    await clickVisible(completed?'[data-commission="close"]':'#commission-later');
  }
  check(await evaluate("document.querySelector('#commission').hidden"),'onboarding dismissed through visible control');
 const before=await evaluate("document.querySelectorAll('.execution-trace').length");
 await evaluate("(()=>{document.querySelector('#input').value=\"MiniMax Code won't launch. Will you figure out why?\";document.querySelector('#input').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#send').click();return true})()");
 check(await waitFor(`document.querySelectorAll('.execution-trace').length>${before} && [...document.querySelectorAll('.execution-trace')].at(-1).dataset.status==='completed'`),'actual diagnostic turn completed in UI');
 receipt.traceId=await evaluate("[...document.querySelectorAll('.execution-trace')].at(-1).dataset.traceId");
 check(await evaluate("(()=>{const p=[...document.querySelectorAll('.execution-trace')].at(-1);p.open=true;return p.querySelector('.trace-summary-copy').textContent.includes('Evidence-based explanation')})()"),'candidate backend explanation visible');
  await evaluate("[...document.querySelectorAll('.execution-trace')].at(-1).scrollIntoView({block:'start'})");
  const summaryShot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evidence,'summary-desktop.png'),Buffer.from(summaryShot.data,'base64'));
 check(await evaluate("(()=>{const p=[...document.querySelectorAll('.execution-trace')].at(-1);const d=p.querySelector('.trace-activity');d.querySelector('summary').click();const t=[...d.querySelectorAll('.trace-event')].find(x=>x.textContent.includes('application_inspect')&&x.textContent.includes('installations'));if(!t)return false;t.open=true;return t.textContent.includes('3.1.10')&&!t.textContent.includes('[depth limited]')})()"),'real tool arguments and nested installation result available');
  check(await evaluate("document.querySelector('#commission').hidden"),'thinking panel not covered by onboarding');
 await evaluate("[...document.querySelectorAll('.execution-trace')].at(-1).scrollIntoView({block:'center'})");
 const shot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evidence,'desktop.png'),Buffer.from(shot.data,'base64'));
 await call('Page.reload');
 check(await waitFor(`document.querySelector('[data-trace-id="${receipt.traceId}"]')`),'trace restored after actual page reload');
 check(await evaluate(`(()=>{const p=document.querySelector('[data-trace-id="${receipt.traceId}"]');p.open=true;return p.textContent.includes('3.1.10')&&p.querySelector('.trace-summary-copy').textContent.includes('Evidence-based explanation')})()`),'saved explanation and nested result preserved');
 check(errors.length===0,'no uncaught browser runtime exceptions');
 receipt.status='PASSED';
}catch(error){receipt.status='FAILED';receipt.error=error.message;process.exitCode=1;}
finally{
 receipt.finished=new Date().toISOString();receipt.browserErrors=errors;
 fs.writeFileSync(path.join(evidence,'receipt.json'),JSON.stringify(receipt,null,2));
 try{await evaluate("fetch('/api/session').then(r=>r.json()).then(s=>fetch('/api/session/logout',{method:'POST',headers:{'x-cipher-csrf':s.csrf}})).then(()=>true)")}catch{}
 try{await call('Browser.close')}catch{}
 socket?.close();for(const p of pending.values())clearTimeout(p.timer);
 await Promise.race([new Promise(r=>browser.once('exit',r)),pause(5000)]);
 if(browser.exitCode===null)browser.kill();
 fs.closeSync(log);
 if(browser.exitCode!==null)fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
 console.log(JSON.stringify({evidence,status:receipt.status,passed:receipt.checks.length,error:receipt.error}));
}
