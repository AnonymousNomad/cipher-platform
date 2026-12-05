/* CIPHER SHELL — cognitive shell for the isolated GLM design lab.
 * Mode + view routing, heartbeat/orb presence, capability routes into the
 * processor chip, work simulation, memory constellation lens, command palette,
 * keyboard shortcuts. Everything is a local fixture; nothing touches production.
 */
import { createOrb } from './orb-lab.js';
import { jget } from './http-client.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const SVG_NS = 'http://www.w3.org/2000/svg';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

/* ---------- system registry (fixture data, honest availability) ---------- */
const SYSTEMS = {
  chat: {
    index: '01', label: 'Chat channel', rail: 'Chat', eyebrow: 'CONVERSATION / LIVE LOCAL SERVICE',
    title: 'Cipher <em>conversation</em>',
    routes: ['Conversation', 'Context', 'Memory read', 'Identity', 'Reasoning', 'Voice', 'Activity'],
    unavailable: { 5: 'not integrated in this lab' },
    details: [
      'Authenticated live chat calls the installed Cipher backend. Capability availability is separately probed.',
      'Current conversation and topic, subject to context permissions when integrated.',
      'Remembered information arrives by an authorized read, never by animation.',
      'Cipher keeps a persistent identity across conversations.',
      'Model-provided summaries and verified execution traces stay separately sourced.',
      'Voice is a separate audio capability; the lab draws it faint rather than pretending it is live.',
      'Heartline tempo is bound to simulated reply events in this design lab.',
    ],
  },
  work: {
    index: '02', label: 'Workstation', rail: 'Work', eyebrow: 'WORKSTATION / EXECUTION',
    title: 'Refactor memory indexer <em>— TASK 042</em>',
    routes: ['Project scan', 'File tools', 'Git source', 'Build & test', 'Debugging', 'Sub-agents', 'Evidence'],
    unavailable: { 2: 'write path needs operator approval' },
    details: [
      'Discovers the active project from verified source paths.',
      'File mutations require strict approval, source scope and readback receipts.',
      'Repository actions stay constrained to the selected project and revision; commit is not integrated here.',
      'Builds and tests return process exit codes and source-bound evidence.',
      'Debugging turns the orbital core turbulent and warm — intensity, not automatically an error.',
      'Specialists would run under narrower grants and verified isolation.',
      'Every declared success needs independently inspectable evidence.',
    ],
  },
  memory: {
    index: '03', label: 'Memory Constellation', rail: 'Memory', eyebrow: 'COGNITIVE GRAPH / MEMORY',
    title: 'A <em>constellation</em> of connections',
    routes: ['Projects', 'Conversations', 'Decisions', 'Concepts', 'Learnings', 'People', 'Goals'],
    unavailable: {},
    details: [
      'Projects anchor source and working context.',
      'Conversations are indexed with explicit privacy and provenance.',
      'Decisions connect user intent with engineering history.',
      'Concept nodes represent related topics and knowledge.',
      'Lessons require provenance and measured outcomes.',
      'People data stays permission-scoped and private.',
      'Goals link outstanding work to memory and actual state.',
    ],
  },
  agents: {
    index: '04', label: 'Sub-agents', rail: 'Sub-agents', eyebrow: 'DELEGATION / SUB-AGENTS',
    title: 'Specialists <em>in formation</em>',
    routes: ['Planner', 'Coder', 'Reviewer', 'Debugger', 'Verifier', 'Resource gate', 'Task ledger'],
    unavailable: {},
    details: [
      'Planner creates bounded steps and constraints.',
      'Coder operates only on authorized project source.',
      'Reviewer inspects changed code and evidence.',
      'Debugger studies actual failures and proposes repairs.',
      'Verifier independently checks artifacts and acceptance criteria.',
      'Every child is constrained by project, resource and effect-specific grants.',
      'The task ledger records assignment, progress, cancellation and recovery.',
    ],
  },
  tools: {
    index: '05', label: 'Tools & plugins', rail: 'Tools', eyebrow: 'CAPABILITIES / TOOL BUS',
    title: 'Abilities, <em>connected</em>',
    routes: ['Filesystem', 'Terminal', 'Git', 'Browser', 'Documents', 'Plugins', 'Cyber SOP'],
    unavailable: { 6: 'requires an authorized mission' },
    details: [
      'Source-safe reads, writes, hashes and rollback must be verified.',
      'Commands require tool schema, scope and active resource admission.',
      'Git diff, status, commit and restore carry separate approval needs.',
      'Browser access must show allowed origin and page context.',
      'Documents require local parsing, safe indexing and permission checks.',
      'Plugins must pass provenance, licensing and dependency verification.',
      'Cyber SOP needs a real authorized workflow; the lab keeps it inspection-only.',
    ],
  },
  models: {
    index: '06', label: 'Model Scope', rail: 'Models', eyebrow: 'INFERENCE / MODEL SCOPE',
    title: 'Intelligence, <em>measured</em>',
    routes: ['Loaded model', 'Context', 'Sampling', 'Reasoning', 'Speed', 'Memory', 'Fallback'],
    unavailable: {},
    details: [
      'The runtime must prove exact model SHA and backend identity.',
      'Advertised context is not the same as tested context.',
      'Sampler settings and retries are versioned and reproducible.',
      'Ultra mode spends bounded resources on genuinely independent verification.',
      'First token, throughput and p95 latency are measured on real user tasks.',
      'Peak CPU RAM and GPU VRAM constrain candidate size.',
      'Fallback cannot silently widen permissions or switch models without approval.',
    ],
  },
  flows: {
    index: '07', label: 'Workflows', rail: 'Workflows', eyebrow: 'AUTOMATION / WORKFLOWS',
    title: 'From intention <em>to result</em>',
    routes: ['Goal', 'Plan', 'Approval', 'Execute', 'Test', 'Checkpoint', 'Resume'],
    unavailable: {},
    details: [
      'Goal contains exact success criteria and an owner.',
      'Plan identifies dependencies and feasible resources.',
      'Approval must come from the real operator where required.',
      'Execution uses canonical typed tools and durable receipts.',
      'Tests assess outcomes, not just return codes.',
      'Checkpoint persists exact source state and artifact hashes.',
      'Resumption must not repeat already completed effects.',
    ],
  },
  security: {
    index: '08', label: 'Authority', rail: 'Authority', eyebrow: 'AUTHORITY / PROTECTION',
    title: 'Power <em>within boundaries</em>',
    routes: ['Identity', 'Project owner', 'Tool grant', 'Resource lease', 'Secrets', 'Egress', 'Audit'],
    unavailable: {},
    details: [
      'Identity establishes who requests the action.',
      'Only the assigned owner may mutate a project.',
      'Grants are scoped to the exact effect and lifetime.',
      'Resource admission prevents harmful CPU/GPU/disk pressure.',
      'Secrets never enter UI logs or model prompts without approved scope.',
      'External network destinations require explicit authorization.',
      'Audit receipts show actual effects and denial reasons.',
    ],
  },
};
const RAIL_ORDER = ['chat', 'work', 'memory', 'agents', 'tools', 'models', 'flows', 'security'];

const WORK_STATES = {
  idle: { label: 'IDLE', heading: 'Conversational presence', detail: 'The heartline accelerates while a reply streams, then settles.', cadence: 0, orb: 'idle' },
  analyzing: { label: 'ANALYZING', heading: 'Mapping the project', detail: 'Calm cyan currents represent source and context analysis.', cadence: .35, orb: 'working' },
  coding: { label: 'WRITING CODE', heading: 'Active development', detail: 'Blue currents indicate work on source artifacts.', cadence: .55, orb: 'working' },
  reasoning: { label: 'DEEP / ULTRA', heading: 'Multiple reasoning paths', detail: 'Violet streams indicate a resource-bounded verification strategy.', cadence: .7, orb: 'thinking' },
  debugging: { label: 'DEBUGGING', heading: 'Investigating failures', detail: 'Warm turbulent motion indicates intensive fault analysis.', cadence: .93, orb: 'concerned' },
  testing: { label: 'TESTING', heading: 'Evaluating evidence', detail: 'Rhythmic green activity marks verification stages.', cadence: .45, orb: 'observant' },
  blocked: { label: 'AWAITING APPROVAL', heading: 'Paused for operator', detail: 'Movement slows; no computation is implied while blocked.', cadence: 0, orb: 'sleeping' },
};

/* ---------- state ---------- */
let mode = 'chat';
let view = 'chat';
let selectedRoute = 0;
let activity = 'idle';
let lensOpen = false;
let workflowTimers = [];
let workflowRunning = false;

const display = (id, value) => { const n = document.getElementById(id); if (n) n.textContent = String(value); };
const cleanTimers = () => { for (const t of workflowTimers) clearTimeout(t); workflowTimers = []; };

function log(message, alert = false) {
  const list = $('#event-list');
  if (!list) return;
  const row = document.createElement('li');
  if (alert) row.className = 'is-alert';
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const span = document.createElement('span');
  span.className = 'event-action';
  span.textContent = String(message).replace(/[\r\n\t]+/g, ' ').slice(0, 170);
  row.append(time, span);
  list.prepend(row);
  while (list.children.length > 8) list.lastChild.remove();
}

/* ---------- presence: heartbeat ---------- */
const heartbeatCanvas = $('#heartbeat-canvas');
const hctx = heartbeatCanvas.getContext('2d', { alpha: true });
let hw = 1, hh = 1, hlast = 0;
let replyUntil = 0;            // ms timestamp until which reply cadence applies
let settleFrom = 0;            // ms timestamp when decay began
function resizeWave() {
  const rect = heartbeatCanvas.getBoundingClientRect();
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  hw = Math.max(1, rect.width); hh = Math.max(1, rect.height);
  heartbeatCanvas.width = Math.round(hw * dpr); heartbeatCanvas.height = Math.round(hh * dpr);
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
new ResizeObserver(resizeWave).observe(heartbeatCanvas);
resizeWave();

function pulseShape(p) {
  if (p < .34) return Math.sin(p * 15) * .014;
  if (p < .40) return -.10 * (p - .34) / .06;
  if (p < .445) return -.10 + 1.05 * (p - .40) / .045;
  if (p < .485) return .95 - 1.32 * (p - .445) / .04;
  if (p < .53) return -.37 + .37 * (p - .485) / .045;
  if (p < .70) return .11 * Math.sin(Math.PI * (p - .53) / .17);
  return .014 * Math.sin(p * 18);
}
function drawWave(t) {
  if (document.hidden) return;
  const IDLE = { period: 235, scale: .74, color: '#67e5f2', glow: '#37d4e8', width: 1.8, blur: 12 };
  const REPLY = { period: 130, scale: 1.13, color: '#bdffff', glow: '#8dffff', width: 2.2, blur: 17 };
  let s;
  let active = true;
  if (t < replyUntil) {
    s = { ...REPLY };
  } else {
    const since = t - settleFrom;
    if (since < 800) s = { ...REPLY, scale: REPLY.scale * (1 - .28 * (since / 800)) };
    else if (since < 3200) {
      const k = (since - 800) / 2400;
      s = {
        period: REPLY.period + (IDLE.period - REPLY.period) * k,
        scale: REPLY.scale + (IDLE.scale - REPLY.scale) * k,
        color: '#8ff0ff', glow: '#5ce4f0', width: 2, blur: 14,
      };
    } else { s = { ...IDLE }; active = false; }
  }
  const middle = hh * .52;
  // IDLE MEANS IDLE. When nothing is computing there is no signal, so the
  // line is FLAT and does not move. A scrolling waveform while the model is
  // not being used would be a lie about activity.
  if (!active) {
    hctx.clearRect(0, 0, hw, hh);
    hctx.beginPath(); hctx.moveTo(0, middle); hctx.lineTo(hw, middle);
    hctx.shadowBlur = 0; hctx.lineWidth = 1.2; hctx.strokeStyle = 'rgba(90,195,223,.30)';
    hctx.stroke();
    hctx.lineWidth = .45; hctx.strokeStyle = 'rgba(90,195,223,.07)';
    hctx.beginPath(); hctx.moveTo(0, middle + 20); hctx.lineTo(hw, middle + 20); hctx.stroke();
    return;
  }
  const frequency = s.period < 180 ? 2.05 : .95;
  const scale = Math.min(44, hh * .34) * s.scale;
  const offset = reducedMotion ? 0 : (t * .053 * frequency);
  hctx.clearRect(0, 0, hw, hh);
  hctx.beginPath();
  for (let x = 0; x <= hw; x += 2) {
    const p = ((x + offset) % s.period) / s.period;
    const y = middle - pulseShape(p) * scale;
    if (x === 0) hctx.moveTo(x, y); else hctx.lineTo(x, y);
  }
  hctx.shadowBlur = s.blur; hctx.shadowColor = s.glow;
  hctx.lineWidth = s.width; hctx.strokeStyle = s.color; hctx.stroke();
  hctx.shadowBlur = 0; hctx.lineWidth = .45; hctx.strokeStyle = 'rgba(90,195,223,.09)';
  hctx.beginPath(); hctx.moveTo(0, middle); hctx.lineTo(hw, middle); hctx.stroke();
}
function animate(t) {
  if (!document.hidden && (t - hlast > 40 || reducedMotion)) { hlast = t; drawWave(t); }
  if (!reducedMotion) requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
document.addEventListener('visibilitychange', () => { if (!document.hidden) drawWave(performance.now()); });

document.addEventListener('cipher:stream-start', () => {
  const now = performance.now();
  settleFrom = now;
  replyUntil = now + 400000; // held while streaming
  if (mode === 'chat') {
    display('presence-status', 'REPLYING · STREAMING');
    display('presence-detail', 'The wave accelerates while illustrative reply tokens arrive.');
  }
});
document.addEventListener('cipher:stream-end', () => {
  const now = performance.now();
  replyUntil = now;            // reply cadence ends immediately
  settleFrom = now;            // two-step decay: 800 ms fast settle, 2.4 s glide
  if (mode === 'chat') {
    display('presence-status', 'SETTLING');
    setTimeout(() => { if (mode === 'chat' && !window.__cipherChat?.isStreaming()) {
      display('presence-status', WORK_STATES[activity].label);
      display('presence-detail', WORK_STATES[activity].detail);
    } }, 3300);
  }
});

/* ---------- presence: orbital core ---------- */
const orb = createOrb($('#cipher-orb'));
function setActivity(name) {
  if (name !== 'idle' && !WORK_STATES[name]) return;
  activity = name;
  document.body.dataset.activity = name;
  const s = WORK_STATES[name];
  if (mode !== 'chat' || !window.__cipherChat?.isStreaming()) {
    display('presence-status', s.label);
    display('presence-detail', s.detail);
  }
  display('presence-heading', s.heading);
  display('footer-mode', mode.toUpperCase() + ' / ' + s.label);
  orb.setState(s.orb); orb.setCadence(s.cadence); orb.pulse(s.cadence);
  // The orb is glass at rest and takes the colour of the work while it runs.
  const ALPHA = { idle: 0.34, sleeping: 0.26, working: 0.86, thinking: 0.9, observant: 0.78, concerned: 0.74 };
  const el = document.querySelector('.orb-visual');
  if (el) el.style.setProperty('--orb-alpha', String(ALPHA[s.orb] ?? 0.6));
  const sel = $('#activity-select');
  if (sel && [...sel.options].some((o) => o.value === name)) sel.value = name;
  if (mode === 'work') updateGrants(name);
}

/* ---------- capability map: only what is IN USE is illuminated ---------- */
let activeRouteIdx = new Set();
const ROUTE_HINT = [
  /conversation|chat|turn|reply/i,
  /context|project|workspace|assessment|search|find/i,
  /memory|helix|recall|journal|note/i,
  /identity|authority|permission|grant|session|whoami/i,
  /reason|think|model|delegate|inference|prompt/i,
  /voice|audio|speech|tts|stt|mic|camera|image|vision/i,
  /activit|process|device|system|task|status|shell|exec/i,
  /source|git|branch|commit|diff|patch|repo/i,
];
function applyRouteActivity() {
  document.querySelectorAll('.route-node').forEach((n, i) => n.classList.toggle('active', activeRouteIdx.has(i)));
  document.querySelectorAll('.routes-svg .path-active').forEach((p, i) => p.classList.toggle('is-live', activeRouteIdx.has(i)));
}
async function refreshActiveRoutes() {
  try {
    const res = await fetch('/api/chat/history', { credentials: 'same-origin' });
    if (!res.ok) return;
    const h = await res.json();
    const turns = Array.isArray(h && h.turns) ? h.turns : [];
    let tools = [];
    for (let i = turns.length - 1; i >= 0; i--) {
      const tr = turns[i] && turns[i].execution_trace;
      if (!tr) continue;
      tools = (tr.events || [])
        .filter((e) => e.kind === 'tool.execution.started' || e.kind === 'tool.execution.completed')
        .map((e) => e.data && e.data.tool).filter(Boolean);
      if (tools.length) break;
    }
    const labels = (SYSTEMS[view] && SYSTEMS[view].routes) || [];
    const next = new Set();
    labels.forEach((label, i) => {
      const hit = tools.some((t) => ROUTE_HINT.some((re) => re.test(label) || re.test(String(t))));
      if (hit) next.add(i);
    });
    activeRouteIdx = next;
    applyRouteActivity();
  } catch { /* the map simply stays unlit */ }
}
setInterval(refreshActiveRoutes, 4000);
refreshActiveRoutes();

/* ---------- capability routes into the chip ---------- */
function renderRoutes() {
  const sys = SYSTEMS[view];
  const root = $('#routes-svg');
  const nodes = $('#routes-nodes');
  root.replaceChildren();
  nodes.replaceChildren();
  const count = sys.routes.length;
  const stageH = 120;
  const chipX = 232, chipY = 60;
  for (let i = 0; i < count; i++) {
    const y = 12 + i * ((stageH - 24) / Math.max(count - 1, 1));
    const bend = Math.sin((i + view.length) * .72) * 22;
    const route = `M 118 ${y.toFixed(1)} C 168 ${(y + bend).toFixed(1)}, 196 ${(chipY - bend * .35).toFixed(1)}, ${chipX - 3} ${chipY}`;
    root.append(svg('path', { d: route, class: 'path-base' }));
    const unavailable = Boolean(sys.unavailable[i]);
    const live = svg('path', {
      d: route,
      class: 'path-active' + (unavailable ? ' faint' : '') + (i === selectedRoute ? ' path-selected' : ''),
    });
    live.style.animationDelay = String(-i * .35) + 's';
    root.append(live);
  }
  nodes.replaceChildren();
  for (let i = 0; i < count; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const unavailable = Boolean(sys.unavailable[i]);
    btn.className = 'route-node' + (i === selectedRoute ? ' selected' : '') + (unavailable ? ' unavailable' : '');
    btn.setAttribute('aria-pressed', String(i === selectedRoute));
    btn.title = unavailable ? sys.routes[i] + ' — ' + sys.unavailable[i] : 'Inspect ' + sys.routes[i];
    const idx = el('span', 'idx', String(i + 1).padStart(2, '0'));
    const nm = el('span', 'nm', sys.routes[i] + (unavailable ? ' ·' : ''));
    const dot = el('i');
    btn.append(idx, nm, dot);
    btn.addEventListener('click', () => pickRoute(i));
    nodes.append(btn);
  }
  display('routes-count', String(count).padStart(2, '0') + ' ROUTES');
  display('routes-view-name', sys.rail.toUpperCase());
  const d = sys.details[selectedRoute] || 'No additional data.';
  const un = sys.unavailable[selectedRoute];
  display('route-detail', d + (un ? ' (STATUS: ' + un.toUpperCase() + ' — drawn faint, never glowing as live.)' : ''));
}
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
function pickRoute(i) {
  selectedRoute = i;
  renderRoutes();
  log('Capability inspected: ' + SYSTEMS[view].routes[i]);
  void refreshRouteStatus();
}

/* ---------- source-grounded live system inspection ---------- */
const VIEW_READS={
  chat:'/api/status',
  work:'/api/tasks',
  memory:'/api/memory',
  agents:'/api/delegation/list',
  tools:'/api/capabilities',
  models:'/api/engine',
  flows:'/api/tasks',
  security:'/api/mesh/state'
};
let routeRequest=0;
async function refreshRouteStatus(){
  const request=++routeRequest;
  const route=VIEW_READS[view];
  if(!route)return;
  const currentView=view, sys=SYSTEMS[view];
  const help=sys.details[selectedRoute]||'Inspect this capability.';
  display('route-detail','CHECKING LOCAL API · '+help);
  try{
    const data=await jget(route);
    if(request!==routeRequest||view!==currentView)return;
    const entries=Array.isArray(data?.records)?data.records.length:
      Array.isArray(data?.tasks)?data.tasks.length:
      Array.isArray(data?.entries)?data.entries.length:
      Array.isArray(data?.delegations)?data.delegations.length:
      Array.isArray(data?.capabilities)?data.capabilities.length:null;
    const count=entries===null?'API RESPONDED':(entries+' ENTRIES');
    display('route-detail',sys.routes[selectedRoute]+': '+help+'  ·  LIVE '+count+' FROM '+route+'  ·  Navigation does not grant tool permission.');
  }catch(error){
    if(request!==routeRequest||view!==currentView)return;
    display('route-detail',sys.routes[selectedRoute]+' · '+help+'  ·  API UNAVAILABLE: '+String(error?.message||'NOT_AUTHORIZED'));
  }
}
/* ---------- mode + view switching ---------- */
function updateRailSelection() {
  $$('.rail-button').forEach((b) => {
    const on = b.dataset.viewTarget === view;
    b.classList.toggle('selected', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}
function updateHead() {
  const sys = SYSTEMS[view];
  display('chat-eyebrow', sys.eyebrow);
  $('#chat-title').innerHTML = sys.title; // trusted static fixture strings from SYSTEMS registry only
  display('panel-index', sys.index);
}
function setView(name, { keepLens = false } = {}) {
  if (!SYSTEMS[name]) return;
  view = name;
  selectedRoute = 0;
  document.body.dataset.view = name;
  updateRailSelection();
  updateHead();
  renderRoutes();
  if (name === 'memory' && !keepLens) openLens(false);
  void refreshRouteStatus();
  log('Circuit remapped to ' + SYSTEMS[name].label.toLowerCase());
}
function setMode(target) {
  if (target !== 'chat' && target !== 'work') return;
  mode = target;
  document.body.dataset.mode = target;
  $$('[data-set-mode]').forEach((b) => {
    const on = b.dataset.setMode === target;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('#work-block').hidden = target !== 'work';
  display('presence-caption', target === 'chat' ? 'CONVERSATION SIGNAL' : 'COGNITIVE ACTIVITY CORE');
  window.__cipherChat?.switchModeDraft(target);
  setActivity('idle');
  if (target === 'work') void renderTask();
  setView(target, { keepLens: lensOpen });
  log('Transition complete: ' + target.toUpperCase() + ' mode');
}

/* ---------- read-only work activity from actual local API ---------- */
async function renderTask() {
  const ol = $('#task-steps');
  if (!ol) return;
  ol.replaceChildren(el('li', '', 'Reading the authenticated task ledger…'));
  try {
    const result=await jget('/api/tasks');
    const records=Array.isArray(result?.tasks)?result.tasks:[];
    const open=records.filter(t=>!['done','completed','closed','cancelled'].includes(String(t.status||'').toLowerCase())).slice(0,12);
    ol.replaceChildren();
    if(!open.length)ol.append(el('li','','No open tasks returned by Cipher.'));
    for(const t of open){
      const li=el('li','',String(t.text||t.title||t.summary||'Untitled task').slice(0,170));
      li.title='Recorded status: '+String(t.status||'unknown');
      ol.append(li);
    }
    display('task-progress-label',open.length+' OPEN TASKS · READ-ONLY LOCAL LEDGER');
    display('live-work-grant','NO EXECUTION PERMISSION IMPLIED');
  } catch(error) {
    ol.replaceChildren(el('li','', 'Task ledger unavailable - /api/tasks could not be read: '+String(error?.message||'unknown error')));
    display('task-progress-label','UNAVAILABLE - /api/tasks NOT READ');
  }
}
function updateGrants(){ /* Only the backend controls real grants, never the view. */ }
function runWorkflow(){void renderTask();}
$('#run-workflow').addEventListener('click',runWorkflow);
/* ---------- operator-private local memory, no inferred relationships ---------- */
const SVG_RECORD_NS='http://www.w3.org/2000/svg';
let memoryItems=[], memoryLoaded=false, lensZoom=1, selectedLensNode='root';
let memoryRequest=0, memoryFilter='all';
function normMemory(raw){
  const records=Array.isArray(raw?.records)?raw.records:[];
  return records.slice(-18).reverse().map((r,i)=>({
    id:'record-'+i,
    label:String(r.form||'MEMORY').toUpperCase().slice(0,16),
    kind:String(r.form||'MEMORY'),
    detail:String(r.text||'No text supplied').slice(0,5000),
    date:String(r.ts||r.created_at||''),
    source:String(r.source||r.provenance||'Cipher local memory API')
  }));
}
async function refreshMemory(){
  const request=++memoryRequest;
  try {
    const result=await jget('/api/memory');
    if(request!==memoryRequest)return;
    memoryItems=normMemory(result);memoryLoaded=true;
    const host=$('#memory-mini');
    host.replaceChildren();
    const count=Array.isArray(result?.records)?result.records.length:0;
    const status=$('#memory-status');
    if(status)status.textContent=count+' RECORDS';
    const title=el('p','',count+' authenticated records in the local store.');
    title.style.cssText='font-size:12px;color:#a9d7e5;margin:12px 0 8px';
    host.append(title);
    const byForm=new Map();
    for(const item of memoryItems)byForm.set(item.kind,(byForm.get(item.kind)||0)+1);
    if(!memoryItems.length)host.append(el('p','', 'No memory records returned.'));
    for(const [kind,number] of [...byForm].slice(0,5)){
      const row=el('div','grant-row');
      row.append(el('span','g-tool',kind.slice(0,28)),el('span','g-scope',number+' recent'));
      host.append(row);
    }
    if(lensOpen)buildLens();
  }catch(error){
    if(request!==memoryRequest)return;
    memoryLoaded=false;memoryItems=[];
    const host=$('#memory-mini');
    host.replaceChildren(el('p','', 'Local memory unavailable - /api/memory could not be read: '+String(error?.message||'ACCESS_REQUIRED')));
    display('memory-status','UNAVAILABLE - /api/memory');
    if(lensOpen)buildLens();
  }
}
function buildMiniPreview(){void refreshMemory();}
function lensPosition(index,length){
  const angle=((Math.PI*2)/Math.max(1,length))*index-Math.PI/2;
  return {x:320+Math.cos(angle)*225,y:252+Math.sin(angle)*185};
}
function selectLensNode(id,announce=true){
  selectedLensNode=id;
  const item=id==='root'?null:memoryItems.find(m=>m.id===id);
  $$('#constellation-nodes .memory-node').forEach(n=>n.classList.toggle('selected',n.dataset.id===id));
  $$('#constellation-links .memory-link').forEach(n=>n.classList.toggle('hot',n.dataset.id===id));
  const name=$('#lens-node-name');
  name.textContent=item?item.label:'CIPHER LOCAL MEMORY';
  display('lens-node-kind',item?item.kind:'ROOT / ACTUAL RECORDS');
  display('lens-node-detail',item?item.detail:'These edges mean the records exist in Cipher local memory. No semantic relationship is inferred.');
  display('lens-node-links',item?'Stored by Cipher':memoryItems.length+' recorded entries');
  display('lens-node-source',item?(item.source+(item.date?' · '+item.date:'')):'Authenticated GET /api/memory');
  display('lens-node-access','READ-ONLY OPERATOR');
  if(announce)log('Local memory inspected: '+(item?item.kind:'root'));
}
function buildLens(){
  const links=$('#constellation-links'),nodes=$('#constellation-nodes');
  links.replaceChildren();nodes.replaceChildren();
  if(!memoryLoaded){
    display('lens-meta','MEMORY NOT AVAILABLE');
    selectLensNode('root',false);
    return;
  }
  const visible=memoryItems.filter(m=>memoryFilter==='all'||m.kind.toLowerCase().includes('project'));
  const add=(id,x,y,label,primary=false)=>{
    const g=svg('g',{class:'memory-node'+(primary?' primary':''),transform:'translate('+x+' '+y+')',tabindex:'0',role:'button','aria-label':'Inspect '+label,'data-id':id});
    const radius=primary?23:12;
    g.append(svg('circle',{r:radius+7,class:'halo'}),svg('circle',{r:radius,class:'core'}));
    const name=svg('text',{x:0,y:radius+17});name.textContent=label;
    g.append(name);
    const select=()=>selectLensNode(id);
    g.addEventListener('click',select);
    g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select();}});
    nodes.append(g);
  };
  add('root',320,250,'CIPHER',true);
  visible.forEach((item,i)=>{
    const pos=lensPosition(i,visible.length);
    links.append(svg('path',{d:'M 320 250 L '+pos.x.toFixed(1)+' '+pos.y.toFixed(1),class:'memory-link','data-id':item.id}));
    add(item.id,pos.x,pos.y,item.label);
  });
  display('lens-meta',visible.length+' STORED RECORDS / '+visible.length+' ROOT LINKS');
  if(selectedLensNode!=='root'&&!visible.some(item=>item.id===selectedLensNode))selectedLensNode='root';
  selectLensNode(selectedLensNode,false);
}
function applyLensFilter(which){
  memoryFilter=which==='project'?'project':'all';selectedLensNode='root';
  buildLens();
  log('Memory filter: '+(memoryFilter==='all'?'all records':'record forms containing project'));
}
function setLensZoom(z){
  lensZoom=Math.min(1.65,Math.max(.65,z));
  $('#memory-constellation').style.transform='scale('+lensZoom+')';
}
function openLens(announce=true){
  if(lensOpen)return;
  lensOpen=true;document.body.dataset.lens='open';
  $('#memory-lens').hidden=false;
  setView('memory',{keepLens:true});
  display('lens-state-label','MEMORY / AUTHENTICATED');
  buildLens();setLensZoom(1);void refreshMemory();
  if(announce)log('Opening actual private local memory records');
  $('#close-lens').focus({preventScroll:true});
}
function closeLens(){
  if(!lensOpen)return;
  lensOpen=false;document.body.dataset.lens='closed';
  $('#memory-lens').hidden=true;display('lens-state-label','MEMORY CLOSED');
  setView(mode);
  $('#open-lens').focus({preventScroll:true});
}
$('#open-lens').addEventListener('click',()=>openLens());
$('#close-lens').addEventListener('click',closeLens);
$$('.lens-hud button').forEach(btn=>btn.addEventListener('click',()=>applyLensFilter(btn.dataset.lensFilter)));
$('#lens-zoom-in').addEventListener('click',()=>setLensZoom(lensZoom*1.2));
$('#lens-zoom-out').addEventListener('click',()=>setLensZoom(lensZoom/1.2));
$('#lens-zoom-reset').addEventListener('click',()=>setLensZoom(1));
document.addEventListener('cipher:status',()=>void refreshMemory());
/* ---------- rail + mode wiring ---------- */
for (const button of $$('.rail-button')) {
  button.addEventListener('click', () => {
    const name = button.dataset.viewTarget;
    if (name === 'chat' || name === 'work') setMode(name);
    else if (name === 'memory') {
      display('lens-state-label', 'LENS OPEN · CHAT LIVE');
      openLens();
    } else setView(name);
  });
}
for (const button of $$('[data-set-mode]')) button.addEventListener('click', () => setMode(button.dataset.setMode));

/* ---------- command palette ---------- */
const ACTIONS = [
  ...RAIL_ORDER.map((id) => [SYSTEMS[id].rail, SYSTEMS[id].label, id]),
  ['Focus composer', 'Compose a message; never autosend a preset prompt', 'reply'],
  ['Connection status', 'Inspect live state without injecting an error', 'error'],
  ['Refresh registered tasks', 'Read the actual local task ledger', 'workflow'],
  ['Memory lens', 'Open or close the constellation overlay', 'lens'],
];
let paletteOpen = false, paletteReturnFocus = null;
const backdrop = document.createElement('div');
backdrop.className = 'command-backdrop';
backdrop.hidden = true;
backdrop.setAttribute('role', 'presentation');
const modal = document.createElement('div');
modal.className = 'command-modal';
modal.setAttribute('role', 'dialog');
modal.setAttribute('aria-modal', 'true');
modal.setAttribute('aria-label', 'System navigation');
const mhead = el('div', 'module-heading');
mhead.append(el('span', null, 'CIPHER / SYSTEM JUMP'), el('span', null, 'TYPE TO FILTER'));
const msearch = document.createElement('input');
msearch.type = 'search';
msearch.placeholder = 'Search systems and actions…';
msearch.setAttribute('aria-label', 'Search system commands');
const mresults = el('div', 'command-results');
const mhelp = el('p', 'command-help', 'ENTER to choose / ESC to close / Actual local API state');
modal.append(mhead, msearch, mresults, mhelp);
backdrop.append(modal);
document.body.append(backdrop);

function runAction(name) {
  const chat = window.__cipherChat;
  if (name === 'reply') {
    if (mode !== 'chat') setMode('chat');
    document.querySelector('#composer-input')?.focus();
  } else if (name === 'error') void refreshRouteStatus();
  else if (name === 'workflow') { if (mode !== 'work') setMode('work'); void renderTask(); }
  else if (name === 'lens') { lensOpen ? closeLens() : openLens(); }
  else if (name === 'chat' || name === 'work') setMode(name);
  else setView(name);
  closePalette();
}
function refreshResults() {
  const text = msearch.value.trim().toLowerCase();
  mresults.replaceChildren();
  const matches = ACTIONS.filter(([a, b]) => !text || a.toLowerCase().includes(text) || b.toLowerCase().includes(text));
  for (const [label, desc, name] of matches) {
    const button = document.createElement('button');
    button.type = 'button';
    const l = el('span', null, label), r = el('small', null, desc);
    button.append(l, r);
    button.addEventListener('click', () => runAction(name));
    mresults.append(button);
  }
  if (!matches.length) mresults.append(el('p', 'command-help', 'No matching system. Try tools, agents, memory, work or models.'));
}
function openPalette() {
  paletteReturnFocus = document.activeElement;
  paletteOpen = true;
  backdrop.hidden = false;
  refreshResults();
  msearch.focus();
}
function closePalette() {
  backdrop.hidden = true;
  paletteOpen = false;
  msearch.value = '';
  paletteReturnFocus?.focus?.();
  paletteReturnFocus = null;
}
$('#palette-trigger').addEventListener('click', openPalette);
msearch.addEventListener('input', refreshResults);
msearch.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); mresults.querySelector('button')?.click(); }
});
backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closePalette(); });

document.addEventListener('keydown', (e) => {
  const inInput = document.activeElement?.matches('input,textarea,select') || false;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    paletteOpen ? closePalette() : openPalette();
  } else if (e.key === '/' && !inInput && !paletteOpen) {
    e.preventDefault(); openPalette();
  } else if (e.key === 'Escape') {
    if (paletteOpen) closePalette();
    else if (lensOpen) closeLens();
  } else if (!inInput && !paletteOpen && /^[1-8]$/.test(e.key)) {
    const target = RAIL_ORDER[Number(e.key) - 1];
    const btn = document.querySelector(`.rail-button[data-view-target="${target}"]`);
    btn?.click();
  }
});

/* ---------- clock ---------- */
function tick() { display('ui-clock', new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); }
tick();
setInterval(tick, 30000);

/* ---------- boot ---------- */
buildMiniPreview();
renderRoutes();
renderTask();
setActivity('idle');
document.documentElement.dataset.shellReady = 'yes';
window.__cipherShell = {
  log,
  getState: () => ({ mode, view, activity, lensOpen, workflowRunning, streaming: Boolean(window.__cipherChat?.isStreaming()) }),
  setMode, setView, setActivity,
  openLens, closeLens, selectLensNode: (id) => selectLensNode(id), applyLensFilter, setLensZoom,
  runWorkflow,
  isPaletteOpen: () => paletteOpen,
  actionCount: ACTIONS.length,
};
log('Cipher shell ready; authenticated backend state is checked independently');
