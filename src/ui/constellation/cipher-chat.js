/* Cipher Constellation — authenticated, actual local backend.
 * Untrusted model/user data only enters via textContent. No model simulation,
 * synthetic progress, credential exposure, or tool authority granted by UI.
 * Thinking is a published execution trace or user-facing summary ONLY.
 */
import { jget, jpost, authenticatedFetch, openEventStream } from './http-client.js';
import { initModelPicker, setModelPickerCsrf } from './cipher-models.js';

const $=selector=>document.querySelector(selector);
const thread=$('#thread'),viewport=$('#thread-viewport'),input=$('#composer-input');
const sendBtn=$('#send-btn'),stopBtn=$('#stop-btn'),attachBtn=$('#attach-btn');
const composerBox=$('#composer'),scrollChip=$('#scroll-chip');
const indicator=$('#cipher-live-indicator'),authStatus=$('#cipher-auth-state'),modelName=$('#cipher-model-name');
const thinkButton=$('#thinking-toggle'),thinkStatus=$('#thinking-status');
const DRAFT_PREFIX='cipher-constellation-draft-v2-';
let activeDraftKey=DRAFT_PREFIX+(document.body.dataset.mode||'chat');
let busy=false,authorized=false,csrf='',controller=null,pinned=true,stream=null,tickTimer=null;
let pending=null,ownTraceId=null,startedAt=0,observedDeltas=0,observedEvents=0,streamLost=false;

function el(tag,cls,text) {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=String(text);
  return node;
}
const log=(msg,attention=false)=>window.__cipherShell?.log?.(msg,attention);
const now=()=>new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
const safeTime=raw=>typeof raw==='string'&&!Number.isNaN(Date.parse(raw))
  ?new Date(raw).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):now();
const nearBottom=()=>viewport.scrollHeight-viewport.scrollTop-viewport.clientHeight<110;
function scrollBottom(force=false){if(force||pinned)viewport.scrollTop=viewport.scrollHeight;scrollChip.hidden=pinned||nearBottom();}
viewport.addEventListener('scroll',()=>{pinned=nearBottom();scrollChip.hidden=pinned;});
scrollChip.addEventListener('click',()=>{pinned=true;scrollBottom(true);});

function addMessage(kind,text,time=now()){
  const li=el('li','msg '+kind),head=el('div','who'),bubble=el('div','bubble',text);
  head.append(kind==='user'?el('time',null,time):el('b',null,'CIPHER'),
    kind==='user'?el('b',null,'YOU'):el('time',null,time));
  if(kind==='user'){
    bubble.title='Double-click to copy this message to the draft';
    bubble.addEventListener('dblclick',()=>{
      if(busy||!authorized)return;
      input.value=text;input.focus();autosize();updateControls();saveDraft();
    });
  }
  li.append(head,bubble);thread.append(li);scrollBottom();return li;
}
const addUserRow=(text,time)=>addMessage('user',text,time);
const addCipherRow=(text,time)=>addMessage('cipher',text,time);
function addSystemRow(text){
  const li=el('li','msg system');li.append(el('div','bubble',text));
  thread.append(li);scrollBottom();return li;
}
function kvRow(title,value){
  const row=el('div','evidence-line');
  row.append(el('b',null,title),el('span',null,value));
  return row;
}
function addReceipt(out,{saved=false}={}){
  const trace=out?.execution_trace;
  const mark=out?.mark;
  const gate=out?.engine_gate;
  if(!trace&&!mark&&!gate)return;
  const li=el('li','receipt'),details=el('details','execution-receipt');
  const events=Array.isArray(trace?.events)?trace.events:[];
  const summary=el('summary',null, 'THINKING & EXECUTION  ·  '+events.length+' observed events'+(saved?'  ·  restored':''));
  const body=el('div','evidence-body');
  if(trace?.decisionSummary)body.append(el('p','decision-summary',trace.decisionSummary));
  const complete=events.filter(e=>e?.kind==='model.reasoning_summary.completed'&&typeof e?.data?.text==='string');
  const modelText=complete.length?complete[complete.length-1].data.text:null;
  if(modelText){
    body.append(el('h4',null,'MODEL-PROVIDED REASONING SUMMARY'));
    body.append(el('p','model-summary',modelText));
  }else if(trace?.reasoning?.privateReasoningObserved){
    body.append(el('p','reasoning-notice','Private model reasoning was observed by the engine, but this backend does not expose its contents. The verified activity and decision summary are shown below.'));
  }else{
    body.append(el('p','reasoning-notice','No user-facing model reasoning summary was returned for this turn. Execution records are available below.'));
  }
  if(trace?.model?.name || trace?.model?.provider)
    body.append(kvRow('MODEL',String(trace.model.name||trace.model.provider).slice(0,160)));
  if(trace?.status)body.append(kvRow('RESULT',String(trace.status)));
  if(mark?.summary)body.append(kvRow('MEASURED',String(mark.summary)));
  if(gate&&gate.certified===false)body.append(kvRow('ENGINE CERTIFICATION','NOT CERTIFIED'));
  const timeline=el('details','event-timeline');
  const label=el('summary',null,'View observed execution timeline ('+events.length+')');
  const list=el('ol','trace-events');
  for(const event of events.slice(-100)){
    if(event?.kind==='model.reasoning_summary.delta')continue; // don't print fragments twice
    const row=el('li','trace-item');
    const data=event.data&&typeof event.data==='object'?event.data:{};
    const message=data.message||data.text||data.reason||data.stage||data.status||'';
    row.append(el('time',null,safeTime(event.at)),el('b',null,String(event.kind||'activity')));
    if(message)row.append(el('span',null,String(message).slice(0,800)));
    list.append(row);
  }
  timeline.append(label,list);body.append(timeline);
  if(trace?.droppedEventCount)body.append(el('p','reasoning-notice',trace.droppedEventCount+' earlier events were omitted by the trace retention bound.'));
  details.append(summary,body);li.append(details);thread.append(li);
  scrollBottom();return li;
}
function autosize(){input.style.height='auto';input.style.height=Math.min(190,Math.max(58,input.scrollHeight))+'px';}
function updateControls(){sendBtn.disabled=!authorized||busy||!input.value.trim();stopBtn.disabled=!busy;input.disabled=!authorized;}
function saveDraft(){try{localStorage.setItem(activeDraftKey,input.value);}catch{}}
function restoreDraft(){try{
    const legacy=DRAFT_PREFIX.replace('draft-v2-','local-draft-v1-')+activeDraftKey.slice(DRAFT_PREFIX.length);
    input.value=localStorage.getItem(activeDraftKey)||localStorage.getItem(legacy)||'';
  }catch{input.value='';}autosize();updateControls();}
function switchModeDraft(mode){saveDraft();activeDraftKey=DRAFT_PREFIX+mode;restoreDraft();}
function setBusy(value){
  busy=value;document.body.dataset.streaming=String(value);
  document.dispatchEvent(new CustomEvent(value?'cipher:stream-start':'cipher:stream-end',
    {detail:{kind:'real-model-request',completed:!value}}));
  updateControls();
}
function setConnection(message,connected){
  indicator.dataset.live=connected?'yes':'no';
  indicator.lastChild.textContent=message;
  authStatus.textContent=connected?'AUTHORIZED':'LOCKED';
  const footer=$('#footer-connection');if(footer)footer.textContent=connected?'OPERATOR SESSION ACTIVE':'SESSION LOCKED';
  indicator.title=connected?'Authenticated local Cipher operator session':'Operator session required';
}
function formatHistoryTurn(turn){
  if(!turn||typeof turn!=='object')return;
  const time=safeTime(turn.ts||turn.timestamp||turn.created_at);
  const user=turn.operator||turn.message||(turn.role==='user'?turn.content:null);
  const assistant=turn.reply||(turn.role==='assistant'?turn.content:null);
  if(typeof user==='string'&&user)addUserRow(user,time);
  if(typeof assistant==='string'&&assistant)addCipherRow(assistant,time);
  if(turn.execution_trace||turn.mark)addReceipt(turn,{saved:true});
}
async function loadHistory(){
  try{
    const result=await jget('/api/chat/history?limit=30');
    const turns=Array.isArray(result?.turns)?result.turns:[];
    thread.replaceChildren();
    if(!turns.length)addSystemRow('Authenticated local session connected. No recent conversation turns.');
    for(const turn of turns)formatHistoryTurn(turn);
    pinned=true;scrollBottom(true);
    log('Restored '+turns.length+' actual recorded Cipher turns');
  }catch(error){addSystemRow('/api/chat/history could not be read: '+String(error?.message||'UNKNOWN'));}
}
function extractModel(engine){
  const obj=engine||{};
  const model=obj.models?.loaded?.name||obj.models?.loaded?.model_path||obj.model?.name||obj.model?.model||
    obj.system?.engine?.model||obj.supervisor?.model||obj.loaded_model||obj.provider?.model||null;
  return model?String(model).split(/[\\/]/).pop().slice(0,42):'unverified';
}
async function loadState(){
  try{
    const status=await jget('/api/status');
    if(status?.name)document.title=String(status.name)+' · Cipher';
    const health=$('#cipher-health-runtime');
    if(health)health.textContent='LOCAL SERVICE  ·  '+Math.floor((status.uptime_s||0)/60)+' MIN';
    document.dispatchEvent(new CustomEvent('cipher:status',{detail:{status}}));
  }catch(error){log('/api/status could not be read - live status unavailable: '+String(error?.message),true);}
  try{
    const engine=await jget('/api/engine');
    modelName.textContent=extractModel(engine);
    document.dispatchEvent(new CustomEvent('cipher:engine',{detail:{engine}}));
  }catch(error){
    // AN UNREADABLE ENGINE ROUTE IS NOT AN UNVERIFIED MODEL. The pill names the
    // route it could not read instead of wearing a word that means something else.
    modelName.textContent='UNREADABLE - /api/engine';
    log('/api/engine could not be read - no model name is shown: '+String(error?.message||'UNKNOWN'),true);
  }
}
async function refreshThinking(){
  if(!thinkButton)return;
  try{
    const s=await jget('/api/thinking');
    const enabled=s.enabled===true,available=s.available===true;
    thinkButton.disabled=!authorized||(!enabled&&!available)||busy;
    thinkButton.setAttribute('aria-pressed',String(enabled));
    thinkButton.textContent='THINKING '+(enabled?'ON':'OFF');
    thinkButton.title=available?'Toggle the real backend thinking preference':'Model does not currently advertise thinking availability';
    thinkStatus.textContent=available?'MODEL THINKING AVAILABLE':'SUMMARY / TRACE ONLY';
    thinkStatus.title=available?'Reasoning summaries appear only if emitted by the model':'Raw private chain-of-thought is not available';
  }catch{
    thinkButton.disabled=true;thinkButton.textContent='THINKING UNAVAILABLE - /api/thinking';
    thinkStatus.textContent='COULD NOT READ /api/thinking';
  }
}
if(thinkButton)thinkButton.addEventListener('click',async()=>{
  if(!authorized||busy)return;
  thinkButton.disabled=true;
  const target=thinkButton.getAttribute('aria-pressed')!=='true';
  try{
    await jpost('/api/thinking',{enabled:target},10000);
    log('Real backend thinking preference: '+(target?'ON':'OFF'));
  }catch(error){
    addSystemRow('Thinking preference could not be changed: '+String(error?.message||'UNKNOWN'));
  }finally{await refreshThinking();}
});
function showProgress(message){
  if(!pending)return;
  const time=Math.max(0,Math.floor((performance.now()-startedAt)/1000));
  pending.querySelector('.bubble').textContent='Cipher is working  ·  '+time+'s  ·  '+String(message).slice(0,145);
}
function connectActivityStream(){
  if(stream){stream.close();stream=null;}
  stream=openEventStream('/api/events',{
    onOpen:()=>{streamLost=false;log('Live execution-event stream connected');},
    onMessage:({data})=>{
      if(!busy||!pending)return;
      let event;try{event=JSON.parse(data);}catch{return;}
      if(event.type==='execution.trace'&&event.event){
        // The stream is shared across clients; only display aggregate progress.
        // Never render arbitrary unrelated event content as this turn's reasoning.
        observedEvents++;
        if(event.event.kind==='progress.update' && event.event.data?.stage)
          showProgress(String(event.event.data.stage).replaceAll('-',' '));
      }
      if(event.type==='model.delta'&&typeof event.text==='string'){
        observedDeltas++;
        showProgress('Local model event stream is emitting output ('+observedDeltas+')');
      }
    },
    onError:()=>{
      // A DEAD STREAM IS NOT A BACKEND THAT IS STILL ANSWERING. Saying
      // "awaiting backend response" here claimed the backend was working
      // while the feed that carries its progress was gone, and nothing
      // ever re-opened it.
      const first=!streamLost;
      streamLost=true;
      log('Event stream lost - /api/events did not answer',true);
      if(busy)showProgress('EVENT STREAM LOST - /api/events - last known progress held, re-opening');
      else if(first)addSystemRow('EVENT STREAM LOST - /api/events did not answer. Nothing shown here is live until the stream returns; it is being re-opened.');
      setTimeout(connectActivityStream,4000);
    }
  });
}
async function connectSession(){
  authorized=false;setConnection('VERIFYING SESSION',false);updateControls();
  try{
    const session=await jget('/api/session');
    if(!session?.authenticated||session?.role!=='operator'||!session?.csrf)throw new Error('OPERATOR_SESSION_REQUIRED');
    csrf=session.csrf;authorized=true;setConnection('LIVE · LOCAL CIPHER',true);
    // The model roster picker is part of the conversation surface: it needs
    // the operator's CSRF before it may ask the daemon to change the brain.
    setModelPickerCsrf(session.csrf);
    await loadHistory();
    await loadState();
    await refreshThinking();
    connectActivityStream();
    log('Authenticated Cipher session and real API connected');
  }catch{
    authorized=false;setConnection('ACCESS REQUIRED - /api/session',false);
    addSystemRow('/api/session did not grant an operator session. Open Cipher from its authenticated desktop application. A plain browser has no operator session. No request has been sent.');
    log('/api/session could not be read - operator session missing',true);
  }
  updateControls();
}
async function sendMessage(){
  const message=input.value.trim();if(!message||busy||!authorized)return;
  const ctrl=new AbortController();controller=ctrl;ownTraceId=null;observedDeltas=0;observedEvents=0;
  addUserRow(message);input.value='';saveDraft();autosize();pinned=true;scrollBottom(true);
  pending=addSystemRow('Cipher is processing the request.');
  startedAt=performance.now();setBusy(true);
  showProgress('Starting local model request');
  tickTimer=setInterval(()=>showProgress(observedDeltas?'Local model stream active ('+observedDeltas+' fragments observed)':'Awaiting backend'),1000);
  try{
    const response=await authenticatedFetch('/api/chat',{
      method:'POST',headers:{'Content-Type':'application/json','X-Cipher-CSRF':csrf},
      credentials:'same-origin',body:JSON.stringify({message}),signal:ctrl.signal
    });
    let out;try{out=await response.json();}catch{out={error:'INVALID_BACKEND_RESPONSE'};}
    if(!response.ok)throw new Error(out?.error||'HTTP_'+response.status);
    pending?.remove();pending=null;
    if(typeof out?.reply==='string'&&out.reply)addCipherRow(out.reply);
    else addSystemRow('The backend returned no text reply; nothing was invented.');
    addReceipt(out);
    if(out?.engine_gate?.certified===false)addSystemRow('The model certification gate returned NOT CERTIFIED. Do not treat this answer as a certified model output.');
    log('Real Cipher request completed in '+((performance.now()-startedAt)/1000).toFixed(1)+'s');
  }catch(error){
    pending?.remove();pending=null;
    if(ctrl.signal.aborted)addSystemRow('Request stopped in the UI. Cancellation was sent, but backend work may take time to settle.');
    else{
      const reason=String(error?.message||'UNKNOWN');
      addSystemRow('Request failed: '+reason+'. No reply was fabricated.');
      if(['ACCESS_REQUIRED','SESSION_EXPIRED','CSRF_REQUIRED'].includes(reason)){
        authorized=false;csrf='';setConnection('SESSION EXPIRED',false);
      }
    }
  }finally{
    if(tickTimer){clearInterval(tickTimer);tickTimer=null;}
    controller=null;setBusy(false);pinned=true;scrollBottom(true);
    await refreshThinking();
  }
}
function stopStreaming(){if(!busy||!controller)return;controller.abort();log('Operator aborted the request',true);}
input.addEventListener('input',()=>{autosize();updateControls();saveDraft();});
input.addEventListener('focus',()=>composerBox.classList.add('focused'));
input.addEventListener('blur',()=>composerBox.classList.remove('focused'));
input.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void sendMessage();}
});
sendBtn.addEventListener('click',()=>void sendMessage());
stopBtn.addEventListener('click',stopStreaming);
/* User-approved local text attachment. Never auto-send or read arbitrary paths. */
const attachmentPicker=document.createElement('input');
attachmentPicker.type='file';
attachmentPicker.accept='.txt,.md,.json,.csv,.log,.js,.ts,.tsx,.jsx,.py,.yaml,.yml,.html,.css,.xml,.toml';
attachmentPicker.hidden=true;
attachmentPicker.setAttribute('aria-label','Select local text file');
document.body.append(attachmentPicker);
const fileReview=document.createElement('section');
fileReview.className='attachment-review';
fileReview.hidden=true;
fileReview.setAttribute('role','dialog');
fileReview.setAttribute('aria-label','Review attached text before adding to chat');
const attachmentHeading=el('h3',null,'REVIEW LOCAL TEXT');
const attachmentDescription=el('p',null,'The selected text stays in the draft until you press Send. It is not uploaded or executed by selecting a file.');
const attachmentPreview=el('pre','attachment-preview');
const attachmentActions=el('div','attachment-actions');
const attachmentConfirm=el('button',null,'ADD TO DRAFT');
const attachmentCancel=el('button',null,'CANCEL');
attachmentActions.append(attachmentCancel,attachmentConfirm);
fileReview.append(attachmentHeading,attachmentDescription,attachmentPreview,attachmentActions);
composerBox.parentElement?.append(fileReview);
let selectedAttachment=null;
function clearAttachmentReview(){
  selectedAttachment=null;attachmentPicker.value='';fileReview.hidden=true;
  input.focus();updateControls();
}
attachmentCancel.addEventListener('click',clearAttachmentReview);
attachmentConfirm.addEventListener('click',()=>{
  if(!selectedAttachment||busy||!authorized)return;
  const {name,text}=selectedAttachment;
  const prefix='[Local text attachment: '+name+']\n';
  const suffix='\n[End attachment: '+name+']';
  input.value+=(input.value.trim()?'\n\n':'')+prefix+text+suffix;
  saveDraft();autosize();clearAttachmentReview();
  log('User approved adding local file '+name+' to the message draft');
});
attachBtn.title='Attach an approved local text file to the draft (not sent automatically)';
attachBtn.setAttribute('aria-label','Attach local text file to draft');
attachBtn.addEventListener('click',()=>{
  if(!authorized||busy)return;
  attachmentPicker.click();
});
attachmentPicker.addEventListener('change',async()=>{
  const file=attachmentPicker.files?.[0];
  if(!file)return;
  if(!authorized||busy){clearAttachmentReview();return;}
  const safeName=String(file.name).replace(/[^a-zA-Z0-9_. ()-]/g,'_').slice(0,140);
  const approved=/\.(txt|md|json|csv|log|js|ts|tsx|jsx|py|yaml|yml|html|css|xml|toml)$/i.test(safeName);
  if(!approved||file.size>128*1024){
    clearAttachmentReview();
    addSystemRow('Attachment rejected: select a supported text file of 128 KB or less. Nothing was sent.');
    return;
  }
  try{
    const text=await file.text();
    if(text.includes('\0'))throw new Error('BINARY_FILE_REJECTED');
    selectedAttachment={name:safeName,text};
    attachmentHeading.textContent=safeName+' ? '+file.size+' bytes';
    attachmentPreview.textContent=text.slice(0,4000)+(text.length>4000?'\n... preview truncated; full text will be added if approved':'');
    fileReview.hidden=false;
    attachmentConfirm.focus();
  }catch(error){
    clearAttachmentReview();
    addSystemRow('Text file could not be read: '+String(error?.message||'UNKNOWN'));
  }
});
window.__cipherChat={
  sendMessage,stopStreaming,isStreaming:()=>busy,switchModeDraft,addSystemRow,
  simulateError:()=>addSystemRow('Connection details are shown in the status indicator. No error simulation is enabled.'),
  transcriptCount:()=>thread.children.length,draft:()=>input.value,
  setDraft:value=>{input.value=String(value);autosize();updateControls();saveDraft();}
};
restoreDraft();updateControls();
initModelPicker({ csrfToken: csrf });
void connectSession();
