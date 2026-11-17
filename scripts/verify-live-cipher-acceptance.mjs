// Owner-authorized acceptance prompts through the existing authenticated
// operator API. Does not start, stop, or reconfigure any runtime.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readHttpToken } from '../src/http-credential.mjs';
import { CIPHER_HOME } from '../src/config.mjs';
import { sanitizeTraceValue } from '../src/execution-trace.mjs';

const token = readHttpToken(CIPHER_HOME);
if (!token) throw Error('SUPPORTED_LOCAL_AUTH_UNAVAILABLE');
const headers = {Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
const base='http://127.0.0.1:8741';
const request = async (route, options={}) => {
  const res=await fetch(base+route,{headers,redirect:'error',signal:AbortSignal.timeout(options.method==='POST'?180000:6000),...options});
  if(!res.ok) throw Error(`HTTP_${res.status}`);
  return res.json();
};
const dir=path.resolve('artifacts',`live-cipher-acceptance-${new Date().toISOString().replace(/[:.]/g,'-')}`);
fs.mkdirSync(dir);
const receipt={kind:'ACTUAL_RUNNING_OPERATOR_API',started:new Date().toISOString(),status:'IN_PROGRESS',turns:[]};
const save=()=>fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(sanitizeTraceValue(receipt,{maxDepth:12,maxCollection:64}),null,2));
const startAt=Number(process.argv[2]||0);
const count=Number(process.argv[3]||4);
if(!Number.isInteger(startAt)||startAt<0||startAt>3||!Number.isInteger(count)||count<1||count>4) throw Error('INVALID_PROMPT_RANGE');
try {
  for(const message of ['Hey, buddy!', "MiniMax Code won't launch. Will you figure out why?",'Did you actually check?','Which model are you running?'].slice(startAt,startAt+count)) {
    const engine=await request('/api/engine');
    const delegation=await request('/api/delegation');
    receipt.admission={checkedAt:new Date().toISOString(),ready:engine.ready,certified:engine.certified,
      ownership:engine.supervisor?.ownership,busy:engine.supervisor?.busy,phase:engine.system?.engine?.session_phase,
      activeDelegations:delegation.active_sessions};
    save();
    if(!engine.ready||!engine.certified||engine.supervisor?.ownership!=='owned'||engine.supervisor?.busy) throw Error('ENGINE_NOT_OWNED_IDLE_CERTIFIED');
    if(delegation.active_sessions!==0) throw Error('DELEGATION_ACTIVE');
    const db=new DatabaseSync('C:/NomadicLabs/control-plane/nomadic.db',{readOnly:true});
    try {
      const active=db.prepare("SELECT count(*) AS n FROM resource_leases WHERE status='ACTIVE' AND expires_at > ?").get(new Date().toISOString());
      if(active.n!==0) throw Error('ACTIVE_RESOURCE_LEASE');
    }finally{db.close()}
    const start=Date.now();
    const out=await request('/api/chat',{method:'POST',body:JSON.stringify({message})});
    receipt.turns.push({message,elapsedMs:Date.now()-start,reply:out.reply,intent:out.intent,failure:out.failure??null,
      engineGate:out.engine_gate?{certified:out.engine_gate.certified,reason:out.engine_gate.reason}:null,
      trace:out.execution_trace??null,timings:out.timings??null});
    save();
    console.log(JSON.stringify({turn:receipt.turns.length,intent:out.intent,elapsedMs:Date.now()-start,failure:out.failure?.kind??null}));
    if(out.failure||out.engine_gate?.certified===false) throw Error('CONVERSATION_ACCEPTANCE_FAILED');
  }
  receipt.status='RESPONSES_RECORDED_REQUIRES_REVIEW';
}catch(error){receipt.status='BLOCKED';receipt.error=String(error.message);process.exitCode=1;}
finally{receipt.finished=new Date().toISOString();save();console.log(JSON.stringify({evidence:dir,status:receipt.status,error:receipt.error}));}
