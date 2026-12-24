// Bounded operator-authorized maintenance. Uses existing authenticated shutdown
// and scheduled recovery tasks; never kills a process or changes runtime/model
// pins. Paths and pins are derived from src/config.mjs and the written
// certification pins, not from hard-coded machine paths.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {readHttpToken} from '../src/http-credential.mjs';
import {CIPHER_HOME, PORT, ENGINE_PORT, BUILD} from '../src/config.mjs';
import {CERTIFIED_ARTIFACT, CERTIFIED_BINARY_SHA256} from '../src/engine/certified-identity.mjs';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.join(process.env.LOCALAPPDATA||path.join(repo,'.reload-tmp'),'NomadicLabs','CipherRuntimeReload-'+new Date().toISOString().replace(/[:.]/g,'-'));
const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const run=command=>{const r=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8'});if(r.status!==0)throw Error('TASK_CONTROL_FAILED: '+String(r.stderr||r.stdout||'').trim());return r.stdout.trim();};
const token=readHttpToken(CIPHER_HOME);
if(!token)throw Error('SUPPORTED_LOCAL_AUTH_UNAVAILABLE');
const base='http://127.0.0.1:'+PORT;
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
const get=async route=>{const r=await fetch(base+route,{headers,redirect:'error',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('HTTP_'+r.status);return r.json()};
const engine=await get('/api/engine');
const delegation=await get('/api/delegation');
if(!engine.ready||!engine.certified||engine.supervisor?.ownership!=='owned'||engine.supervisor?.busy)throw Error('ENGINE_NOT_OWNED_IDLE_CERTIFIED');
if(delegation.active_sessions!==0)throw Error('ACTIVE_DELEGATION');
const controlPlaneDb=process.env.CIPHER_CONTROL_PLANE_DB||'C:/NomadicLabs/control-plane/nomadic.db';
if(!fs.existsSync(controlPlaneDb))throw Error('CONTROL_PLANE_DB_UNAVAILABLE: '+controlPlaneDb);
const checkLeases=()=>{const db=new DatabaseSync(controlPlaneDb,{readOnly:true});try{if(db.prepare("SELECT count(*) AS n FROM resource_leases WHERE status='ACTIVE' AND expires_at > ?").get(new Date().toISOString()).n!==0)throw Error('ACTIVE_RESOURCE_LEASE');}finally{db.close()}};
checkLeases();
const binary=CERTIFIED_ARTIFACT;
const binaryHash=hash(binary);
if(binaryHash!==CERTIFIED_BINARY_SHA256)throw Error('CERTIFIED_BINARY_CHANGED');
fs.mkdirSync(root,{recursive:true});
const protect=spawnSync(ps,['-NoProfile','-NonInteractive','-File',path.join(repo,'src/ps/protect-http-auth.ps1'),'-Directory',root],{windowsHide:true,stdio:'ignore'});
if(protect.status!==0)throw Error('CHECKPOINT_ACL_FAILED');
fs.cpSync(path.join(repo,'src'),path.join(root,'source','src'),{recursive:true,errorOnExist:true,force:false});
fs.mkdirSync(path.join(root,'source','scripts'),{recursive:true});
fs.copyFileSync(path.join(repo,'scripts/cipher-service.cmd'),path.join(root,'source/scripts/cipher-service.cmd'));
fs.copyFileSync(path.join(repo,'package.json'),path.join(root,'source/package.json'));
const profile=['identity/identity.json','identity/personality.json','state/authority.json'].map(file=>({file,sha256:fs.existsSync(path.join(CIPHER_HOME,file))?hash(path.join(CIPHER_HOME,file)):null}));
// Recovery tasks are reported honestly: either task may be absent, and the
// watchdog is disabled until the owner runs scripts/register-tasks.ps1. At
// least ONE registered automatic-recovery task is required; both are not.
const tasksRaw=run("ConvertTo-Json -Compress -InputObject @(Get-ScheduledTask -TaskName 'Cipher','Cipher-Watchdog' -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{TaskName=$_.TaskName;TaskPath=$_.TaskPath;Enabled=$_.Settings.Enabled} })")||'[]';
const parsedTasks=JSON.parse(tasksRaw);
const tasks=(Array.isArray(parsedTasks)?parsedTasks:parsedTasks?[parsedTasks]:[]).map(t=>({...t,TaskPath:t.TaskPath||'\\'}));
if(tasks.length<1)throw Error('NO_RECOVERY_TASK_REGISTERED: run scripts/register-tasks.ps1 with the owner\'s go');
if(tasks.some(t=>t.TaskPath!=='\\'))throw Error('UNEXPECTED_RECOVERY_TASKS');
const enabledTasks=tasks.filter(t=>t.Enabled);
if(enabledTasks.length<1)throw Error('NO_ENABLED_AUTOMATIC_RECOVERY_TASK: enable Cipher or Cipher-Watchdog via scripts/register-tasks.ps1');
const receipt={started:new Date().toISOString(),sourceHead:BUILD,sourceState:'TESTED_DIRTY_CHECKPOINT',binaryHash,oldEnginePid:engine.supervisor.pid,tasks,profile,status:'PREPARED'};
const save=()=>fs.writeFileSync(path.join(root,'receipt.json'),JSON.stringify(receipt,null,2));
save();console.log(JSON.stringify({checkpoint:root,status:receipt.status}));
let disabled=false;
try{
 checkLeases();
 for(const t of enabledTasks)run("Disable-ScheduledTask -TaskName '"+t.TaskName+"' | Out-Null");disabled=true;
 const response=await fetch(base+'/api/shutdown',{method:'POST',headers,redirect:'error',body:'{}',signal:AbortSignal.timeout(6000)});
 if(response.status!==200)throw Error('GRACEFUL_SHUTDOWN_REFUSED');
 const open=port=>new Promise(resolve=>{const s=net.connect({host:'127.0.0.1',port});let done=false;const finish=v=>{if(!done){done=true;s.destroy();resolve(v)}};s.once('connect',()=>finish(true));s.once('error',()=>finish(false));s.setTimeout(1000,()=>finish(false))});
 const stopAt=Date.now();
 while(await open(PORT)||await open(ENGINE_PORT)){if(Date.now()-stopAt>35000)throw Error('GRACEFUL_SHUTDOWN_INCOMPLETE');await new Promise(r=>setTimeout(r,200))}
 receipt.stoppedAt=new Date().toISOString();receipt.stopMs=Date.now()-stopAt;receipt.status='STOPPED';save();
}catch(error){receipt.status='FAILED';receipt.error=error.message;save();throw error;}
finally{
 if(disabled){
  for(const t of enabledTasks)run("Enable-ScheduledTask -TaskName '"+t.TaskName+"' | Out-Null");
  run("Start-ScheduledTask -TaskName '"+enabledTasks[0].TaskName+"'");
 }
}
const start=Date.now();let ready=false;
while(Date.now()-start<120000){
 try{const h=await get('/api/engine');receipt.lastStartup={at:new Date().toISOString(),ready:h.ready,certified:h.certified,ownership:h.supervisor?.ownership,busy:h.supervisor?.busy,pid:h.supervisor?.pid};save();if(h.ready&&h.certified&&h.supervisor?.ownership==='owned'&&!h.supervisor?.busy){ready=true;break;}}catch{}
 await new Promise(r=>setTimeout(r,2000));
}
receipt.recoveryMs=Date.now()-start;
receipt.binaryUnchanged=hash(binary)===binaryHash;
receipt.profileUnchanged=profile.every(p=>p.sha256===null?!fs.existsSync(path.join(CIPHER_HOME,p.file)):hash(path.join(CIPHER_HOME,p.file))===p.sha256);
receipt.status=ready&&receipt.binaryUnchanged&&receipt.profileUnchanged?'RELOADED_PENDING_UI_ACCEPTANCE':'RECOVERY_NOT_QUALIFIED';
save();console.log(JSON.stringify({checkpoint:root,status:receipt.status,recoveryMs:receipt.recoveryMs,pid:receipt.lastStartup?.pid,binaryUnchanged:receipt.binaryUnchanged,profileUnchanged:receipt.profileUnchanged}));
if(receipt.status!=='RELOADED_PENDING_UI_ACCEPTANCE')process.exitCode=1;
