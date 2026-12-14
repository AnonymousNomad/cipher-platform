// 01 LOCAL - the instrument panels. Every panel is bound to a reading; a route
// that could not be read is NAMED, never shown as empty and never as a zero.

const $ = (id) => document.getElementById(id);
const seam = (globalThis.window.__cipherFace = globalThis.window.__cipherFace || {});
const state = { engine: null, turn: null, pending: null, csrf: null };
// THE PULSE LINE IS BOUND TO THE VERDICT. A heartbeat drawn for an engine that
// is not answering is a decoration pretending to be an instrument, so the line
// is flat unless the engine is answering.
const ECG_BEAT = '0,34 60,34 72,34 80,12 88,48 96,34 150,34 162,34 170,10 178,50 186,34 240,34 252,34 260,14 268,46 276,34 300,34';
const ECG_FLAT = '0,34 300,34';

async function readJson(path) {
  try {
    const res = await fetch(path);
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, body: null };
    try { return { ok: true, status: res.status, body: JSON.parse(text) }; } catch { return { ok: false, status: res.status, body: null }; }
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

function text(id, value) { const node = $(id); if (node) node.textContent = String(value); }
function cls(id, value) { const node = $(id); if (node) node.className = String(value); }

export function engineVerdict(b, turn) {
  const live = Boolean(turn && turn.live);
  if (b && b.busy === true) {
    return {
      chip: 'BUSY', pulse: 'BUSY', lamp: live ? 'REPLYING' : 'BUSY', tone: 'warn',
      line: live ? 'The engine is answering a turn.' : 'The engine is busy answering a turn.',
    };
  }
  if (!b || b.reachable !== true) {
    return { chip: 'UNREACHABLE', pulse: 'UNREACHABLE', lamp: 'FAULT', tone: 'bad', line: 'The engine is not answering.' };
  }
  if (b.ready === true) {
    return { chip: 'READY', pulse: 'READY', lamp: live ? 'REPLYING' : 'IDLE', tone: 'ok', line: live ? 'The engine is answering a turn.' : 'The engine is ready.' };
  }
  return {
    chip: 'NOT READY', pulse: 'NOT READY', lamp: live ? 'REPLYING' : 'WAITING', tone: 'warn',
    line: 'The engine answered and is not ready: ' + (b.reason || 'reason not reported') + '.',
  };
}

function paintEngine() {
  const v = engineVerdict(state.engine, state.turn);
  cls('eng', 'chip ' + (v.tone === 'ok' ? 'ok' : (v.tone === 'warn' ? 'warn' : 'err')));
  text('eng-text', v.chip);
  text('cc-pulse-big', v.pulse);
  text('cc-pulse-label', 'ENGINE VERDICT');
  text('cc-act-word', v.lamp);
  text('cc-status-line', v.line);
  const engine = state.engine && state.engine.system && state.engine.system.engine ? state.engine.system.engine : null;
  text('cc-model-name', engine && engine.model ? String(engine.model) : 'engine not answered');
  const turn = state.turn || {};
  // /api/turn publishes tps/tps_source; engine_tps is internal turn-state only.
  const tps = typeof turn.tps === 'number' && Number.isFinite(turn.tps) ? turn.tps.toFixed(1) : null;
  const ttft = typeof turn.ttft_ms === 'number' && Number.isFinite(turn.ttft_ms) ? Math.round(turn.ttft_ms) + ' ms' : null;
  text('cc-tps', tps === null ? 'NOT MEASURED' : tps);
  text('cc-ttft', ttft === null ? 'NOT MEASURED' : ttft);
  const ecg = $('cc-ecg');
  if (ecg && typeof ecg.setAttribute === 'function') ecg.setAttribute('points', v.chip === 'UNREACHABLE' || v.chip === 'NOT READY' ? ECG_FLAT : ECG_BEAT);
  text('cc-foot-engine', 'ENGINE ' + v.chip);
  text('cc-foot-model', 'MODEL ' + (engine && engine.model ? String(engine.model) : 'NOT READ'));
  seam.engineBody = state.engine;
}

function paintGoals(answer) {
  const list = $('cc-goals');
  if (!list) return;
  list.replaceChildren();
  if (!answer.ok) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'route not served'; list.appendChild(li);
    text('cc-goals-note', 'The goals route could not be read, so this panel shows nothing it cannot prove.');
    return;
  }
  const goals = answer.body && Array.isArray(answer.body.goals) ? answer.body.goals : [];
  if (!goals.length) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'NONE RECORDED'; list.appendChild(li);
    text('cc-goals-note', 'No goal is on record on this machine.');
    return;
  }
  for (const goal of goals.slice(0, 4)) {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = String(goal.objective || goal.title || goal.id || 'goal'); li.appendChild(b);
    const s = document.createElement('span'); s.textContent = [goal.id, goal.status || goal.state || 'state not reported'].filter(Boolean).join(' - '); li.appendChild(s);
    list.appendChild(li);
  }
  text('cc-goals-note', goals.length + ' goal(s) on record.');
  const first = goals[0];
  text('cc-objective-kicker', 'OBJECTIVE - ' + String(first.id || 'id not reported') + ' - ' + String(first.status || first.state || 'state not reported').toUpperCase());
  text('cc-objective-title', String(first.objective || first.title || 'objective not reported'));
  text('cc-objective-meta', 'PROJECT ' + String(first.workspace || 'not reported') + ' - EGRESS NOT MEASURED');
  text('cc-foot-goal', 'GOAL ' + String(first.id || 'NOT READ'));
}

function paintPlan(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-step', 'NOT MEASURED'); text('cc-elapsed', 'NOT MEASURED'); text('cc-stops', 'NOT MEASURED');
    text('cc-current-note', answer.ok ? 'No plan is awaiting approval.' : 'The plan route could not be read.');
    return;
  }
  const plan = answer.body.plan && typeof answer.body.plan === 'object' ? answer.body.plan : answer.body;
  const steps = Array.isArray(plan.steps) ? plan.steps : null;
  text('cc-step', steps ? steps.length + ' steps' : 'NOT MEASURED');
  text('cc-elapsed', 'NOT MEASURED');
  text('cc-stops', 'NOT MEASURED');
  text('cc-current-note', steps ? 'The plan carries ' + steps.length + ' step(s).' : 'The plan route answered without a step list.');
  const row = $('cc-steps');
  if (row) {
    row.replaceChildren();
    if (!steps || !steps.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'no steps read'; row.appendChild(li);
    } else {
      steps.slice(0, 6).forEach((step, index) => {
        const li = document.createElement('li');
        const b = document.createElement('b'); b.textContent = String(index + 1).padStart(2, '0') + ' ' + String(step.tool || step.name || 'STEP').toUpperCase(); li.appendChild(b);
        const s = document.createElement('span'); s.textContent = String(step.status || step.state || 'not reported'); li.appendChild(s);
        row.appendChild(li);
      });
    }
  }
}

function paintEvidence(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-events', 'ROUTE NOT READ'); text('cc-activity-note', 'The evidence route could not be read, so this panel has no edge.');
    return;
  }
  const receipts = Array.isArray(answer.body.receipts) ? answer.body.receipts : [];
  text('cc-events', receipts.length ? receipts.length + ' RECORDED' : 'NONE REPORTED');
  text('cc-activity-note', receipts.length ? 'Receipts are on record for this machine.' : 'This route answered nothing, so this panel has no edge.');
}

function paintPending(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-waiting', 'ROUTE NOT READ'); text('cc-asked', 'NOT MEASURED');
    text('cc-authority-note', 'The pending route could not be read.');
    text('cc-approval-title', 'No decision can be shown.'); text('cc-approval-path', '');
    text('cc-approval-note', 'The route that would name it could not be read.');
    text('cc-foot-approval', 'APPROVAL NOT READ');
    return;
  }
  const pending = Array.isArray(answer.body.pending) ? answer.body.pending : [];
  state.pending = pending[0] || null;
  text('cc-waiting', pending.length + ' decision' + (pending.length === 1 ? '' : 's'));
  text('cc-asked', 'NOT MEASURED');
  text('cc-authority-note', pending.length ? 'Nothing is deleted until you stamp it.' : 'Nothing is waiting for you.');
  text('cc-foot-approval', 'APPROVAL ' + pending.length + ' WAITING');
  if (!pending.length) {
    text('cc-approval-title', 'No decision is waiting.'); text('cc-approval-path', ''); text('cc-approval-note', '');
    return;
  }
  text('cc-approval-title', String(pending[0].summary || pending[0].kind || 'A decision is waiting.'));
  text('cc-approval-path', String(pending[0].id || ''));
  text('cc-approval-note', 'It cannot finish the run without this. Nothing is deleted until you stamp it.');
}

async function decide(decision) {
  if (!state.pending) return;
  const headers = { 'content-type': 'application/json' };
  if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
  try {
    const res = await fetch('/api/pending/decide', { method: 'POST', headers, body: JSON.stringify({ id: state.pending.id, decision, by: 'operator' }) });
    text('cc-approval-note', res.ok ? 'Recorded ' + decision + '. The record is re-read on the next refresh.' : 'The decision was refused: HTTP ' + res.status + '.');
  } catch (error) {
    text('cc-approval-note', 'The decision could not be sent: ' + String(error && error.message ? error.message : error) + '.');
  }
}

function paintMemory(answer) {
  if (!answer.ok || !answer.body) {
    text('cc-memory-count', 'NOT MEASURED'); text('cc-memory-note', 'The memory route could not be read.');
    return;
  }
  const count = typeof answer.body.count === 'number' ? answer.body.count : null;
  text('cc-memory-count', count === null ? 'NOT MEASURED' : count.toLocaleString('en-US'));
  text('cc-memory-note', count === null ? 'The route answered without a count.' : 'It remembers ' + count + ' thing(s) from earlier sessions.');
}

async function refreshEngine() {
  const [engine, turn] = await Promise.all([readJson('/api/engine'), readJson('/api/turn')]);
  state.engine = engine.ok ? engine.body : null;
  state.turn = turn.ok ? turn.body : null;
  paintEngine();
}

async function refreshPanels() {
  const [goals, plan, evidence, pending, memory, status] = await Promise.all([
    readJson('/api/goals'), readJson('/api/plan/current'), readJson('/api/evidence'), readJson('/api/pending'), readJson('/api/memory'), readJson('/api/status'),
  ]);
  paintGoals(goals);
  paintPlan(plan);
  paintEvidence(evidence);
  paintPending(pending);
  paintMemory(memory);
  const now = new Date();
  text('cc-captured', 'CAPTURED ' + now.toTimeString().slice(0, 8));
  text('cc-workspace', status.ok && status.body && status.body.home ? String(status.body.home) : 'workspace not read');
  text('cc-foot-egress', 'EGRESS NOT MEASURED');
}

function bind() {
  const approve = $('cc-approve'); if (approve) approve.addEventListener('click', () => decide('approve'));
  const deny = $('cc-deny'); if (deny) deny.addEventListener('click', () => decide('deny'));
}

async function boot() {
  bind();
  const session = await readJson('/api/session');
  state.csrf = session.ok && session.body && session.body.csrf ? String(session.body.csrf) : null;
  await Promise.all([refreshEngine(), refreshPanels()]);
  setInterval(refreshEngine, 5000);
  setInterval(refreshPanels, 15000);
}

seam.refreshEngine = refreshEngine;
boot();
