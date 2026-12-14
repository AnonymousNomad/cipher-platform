// Bounded operator-authorized maintenance. Uses existing authenticated shutdown
// and scheduled recovery; never kills a process or changes runtime/model pins.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {readHttpToken} from '../src/http-credential.mjs';

const repo=process.cwd();
const root=path.join(process.env.LOCALAPPDATA,'NomadicLabs','CipherRuntimeReload-'+new Date().toISOString().replace(/[:.]/g,'-'));
const ps='C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const run=command=>{const r=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8'});if(r.status!==0)throw Error('TASK_CONTROL_FAILED');return r.stdout.trim();};
const token=readHttpToken('E:/CipherHome');
if(!token)throw Error('SUPPORTED_LOCAL_AUTH_UNAVAILABLE');
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
const get=async route=>{const r=await fetch('http://127.0.0.1:8741'+route,{headers,redirect:'error',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('HTTP_'+r.status);return r.json()};
const engine=await get('/api/engine');
const delegation=await get('/api/delegation');
if(!engine.ready||!engine.certified||engine.supervisor?.ownership!=='owned'||engine.supervisor?.busy)throw Error('ENGINE_NOT_OWNED_IDLE_CERTIFIED');
if(delegation.active_sessions!==0)throw Error('ACTIVE_DELEGATION');
const checkLeases=()=>{const db=new DatabaseSync('C:/NomadicLabs/control-plane/nomadic.db',{readOnly:true});try{if(db.prepare("SELECT count(*) AS n FROM resource_leases WHERE status='ACTIVE' AND expires_at > ?").get(new Date().toISOString()).n!==0)throw Error('ACTIVE_RESOURCE_LEASE');}finally{db.close()}};
checkLeases();
const manifest=JSON.parse(fs.readFileSync('artifacts/thinking-checkpoint-20261104.json','utf8'));
for(const f of manifest.files)if(hash(f.path)!==f.sha256)throw Error('CHECKPOINT_FILE_CHANGED: '+f.path);
const binary='E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe';
const binaryHash=hash(binary);
if(binaryHash!=='6d091720c8061b197dd3ff7a7d63f8db45f55a735fa81c567f636fbc3de2af00')throw Error('CERTIFIED_BINARY_CHANGED');
fs.mkdirSync(root,{recursive:true});
const protect=spawnSync(ps,['-NoProfile','-NonInteractive','-File',path.join(repo,'src/ps/protect-http-auth.ps1'),'-Directory',root],{windowsHide:true,stdio:'ignore'});
if(protect.status!==0)throw Error('CHECKPOINT_ACL_FAILED');
fs.cpSync(path.join(repo,'src'),path.join(root,'source','src'),{recursive:true,errorOnExist:true,force:false});
fs.mkdirSync(path.join(root,'source','scripts'),{recursive:true});
fs.copyFileSync(path.join(repo,'scripts/cipher-service.cmd'),path.join(root,'source/scripts/cipher-service.cmd'));
fs.copyFileSync(path.join(repo,'package.json'),path.join(root,'source/package.json'));
const profile=['identity/identity.json','identity/personality.json','state/authority.json'].map(file=>({file,sha256:fs.existsSync(path.join('E:/CipherHome',file))?hash(path.join('E:/CipherHome',file)):null}));
const tasks=JSON.parse(run("@(Get-ScheduledTask -TaskName 'Cipher','Cipher-Watchdog' | ForEach-Object { [pscustomobject]@{TaskName=$_.TaskName;TaskPath=$_.TaskPath;Enabled=$_.Settings.Enabled} }) | ConvertTo-Json -Compress"));
if(tasks.length!==2||tasks.some(t=>!['Cipher','Cipher-Watchdog'].includes(t.TaskName)||t.TaskPath!=='\\'))throw Error('UNEXPECTED_RECOVERY_TASKS');
const receipt={started:new Date().toISOString(),sourceHead:manifest.sourceHead,sourceState:'TESTED_DIRTY_CHECKPOINT',binaryHash,oldEnginePid:engine.supervisor.pid,tasks,profile,status:'PREPARED'};
const save=()=>fs.writeFileSync(path.join(root,'receipt.json'),JSON.stringify(receipt,null,2));
save();console.log(JSON.stringify({checkpoint:root,status:receipt.status}));
let disabled=false;
try{
 checkLeases();
 run("Disable-ScheduledTask -TaskName 'Cipher' | Out-Null; Disable-ScheduledTask -TaskName 'Cipher-Watchdog' | Out-Null");disabled=true;
 const response=await fetch('http://127.0.0.1:8741/api/shutdown',{method:'POST',headers,redirect:'error',body:'{}',signal:AbortSignal.timeout(6000)});
 if(response.status!==200)throw Error('GRACEFUL_SHUTDOWN_REFUSED');
 const open=port=>new Promise(resolve=>{const s=net.connect({host:'127.0.0.1',port});let done=false;const finish=v=>{if(!done){done=true;s.destroy();resolve(v)}};s.once('connect',()=>finish(true));s.once('error',()=>finish(false));s.setTimeout(1000,()=>finish(false))});
 const stopAt=Date.now();
 while(await open(8741)||await open(8788)){if(Date.now()-stopAt>35000)throw Error('GRACEFUL_SHUTDOWN_INCOMPLETE');await new Promise(r=>setTimeout(r,200))}
 receipt.stoppedAt=new Date().toISOString();receipt.stopMs=Date.now()-stopAt;receipt.status='STOPPED';save();
}catch(error){receipt.status='FAILED';receipt.error=error.message;save();throw error;}
finally{
 if(disabled){
  for(const t of tasks)run(`${t.Enabled?'Enable':'Disable'}-ScheduledTask -TaskName '${t.TaskName}' | Out-Null`);
  if(tasks.some(t=>t.TaskName==='Cipher-Watchdog'&&t.Enabled))run("Start-ScheduledTask -TaskName 'Cipher-Watchdog'");
  else if(tasks.some(t=>t.TaskName==='Cipher'&&t.Enabled))run("Start-ScheduledTask -TaskName 'Cipher'");
  else throw Error('NO_ENABLED_AUTOMATIC_RECOVERY_TASK');
 }
}
const start=Date.now();let ready=false;
while(Date.now()-start<120000){
 try{const h=await get('/api/engine');receipt.lastStartup={at:new Date().toISOString(),ready:h.ready,certified:h.certified,ownership:h.supervisor?.ownership,busy:h.supervisor?.busy,pid:h.supervisor?.pid};save();if(h.ready&&h.certified&&h.supervisor?.ownership==='owned'&&!h.supervisor?.busy){ready=true;break;}}catch{}
 await new Promise(r=>setTimeout(r,2000));
}
receipt.recoveryMs=Date.now()-start;
receipt.binaryUnchanged=hash(binary)===binaryHash;
receipt.profileUnchanged=profile.every(p=>p.sha256===null?!fs.existsSync(path.join('E:/CipherHome',p.file)):hash(path.join('E:/CipherHome',p.file))===p.sha256);
receipt.status=ready&&receipt.binaryUnchanged&&receipt.profileUnchanged?'RELOADED_PENDING_UI_ACCEPTANCE':'RECOVERY_NOT_QUALIFIED';
save();console.log(JSON.stringify({checkpoint:root,status:receipt.status,recoveryMs:receipt.recoveryMs,pid:receipt.lastStartup?.pid,binaryUnchanged:receipt.binaryUnchanged,profileUnchanged:receipt.profileUnchanged}));
if(receipt.status!=='RELOADED_PENDING_UI_ACCEPTANCE')process.exitCode=1;
