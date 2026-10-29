import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOST, PORT, CIPHER_HOME, VERSION } from './config.mjs';
import { bus } from './events.mjs';
import { handleMessage } from './router.mjs';
import { listCapabilities, invoke } from './workstation/index.mjs';
import { gamesCatalog, gamesAdapter } from './games/catalog.mjs';
import { loadIdentity, updateIdentity } from './identity.mjs';
import * as memory from './memory.mjs';
import * as journal from './journal.mjs';
import * as tasks from './tasks.mjs';
import {
  providerHealth,
  providerSupervisorState,
  providerName,
  startProviderSupervisor,
  stopProviderSupervisor,
} from './engine/provider.mjs';
import { recentChatTurns } from './session.mjs';
import * as commission from './discovery/commission.mjs';
import * as assessment from './assessment/assessment.mjs';
import * as editionLetter from './edition/letter.mjs';
import * as modelProfile from './models/profile.mjs';
import * as cyberSop from './integrations/cyber-sop.mjs';
import * as delegation from './delegation/broker.mjs';
import * as authority from './authority.mjs';
import { buildRegistry, registrySummary } from './workshop/registry.mjs';
import { resolveTools, resolveManuals } from './workshop/resolver.mjs';
import { recipeSummary } from './workshop/recipes.mjs';
import { readSignals, topProcesses } from './workshop/telemetry.mjs';
import { refreshDroidState, recordDroidAction, setDroidPresence } from './droid/bridge.mjs';
import { droidSupervisorState, startDroid, stopDroid } from './droid/supervisor.mjs';
import { recentEvidence, record } from './evidence.mjs';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');

function writeShutdownState(step, detail = {}) {
  try {
    const stateDir = path.join(CIPHER_HOME, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'shutdown.json'), JSON.stringify({ ts: new Date().toISOString(), step, pid: process.pid, ...detail }, null, 2), 'utf8');
  } catch { /* shutdown evidence is best-effort; exit still proceeds */ }
}

async function shutdownCipher() {
  writeShutdownState('requested');
  let children = null;
  try { children = await delegation.cancelAll('cipher_shutdown'); } catch (e) { children = { ok: false, error: String(e?.message || e) }; }
  writeShutdownState('children_cancelled', { children });
  let stop = null;
  try { stop = stopProviderSupervisor(); } catch (e) { stop = { error: String(e?.message || e) }; }
  writeShutdownState('supervisor_stopped', { stop });
  try { record('shutdown', { via: 'api/shutdown', graceful: true, children, stop }); } catch { /* best-effort */ }
  try { journal.writeJournal('Going quiet (operator-requested shutdown).', { event: 'shutdown', children, stop }); } catch { /* best-effort */ }
  try { fs.unlinkSync(path.join(CIPHER_HOME, 'state', 'cipher.pid')); } catch { /* already gone */ }
  writeShutdownState('exit', { children, stop });
  process.exit(0);
}
const started = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

// Operator-originated HTTP calls ARE the approval: a human clicked the control.
// Model-originated intents (router.mjs) deliberately do NOT pass this and must
// clear Authority on their own. This keeps memory != authorization honest.
async function opBody(req, extra = {}) {
  const body = await readBody(req);
  return { ...body, ...extra, approval: true };
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > limit) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function serveStatic(res, file) {
  const full = path.join(UI, file);
  if (!full.startsWith(UI) || !fs.existsSync(full)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  const type = MIME[path.extname(full)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(full));
}

// The registry runs real health probes, so it is never rebuilt inside a
// request. The server serves the LAST known snapshot immediately and refreshes
// in the background. A stale snapshot is marked stale — the UI can say so
// rather than showing a fresh-looking lie.
let registryCache = null;
let registryAt = 0;
let registryRefreshing = false;
const REGISTRY_TTL_MS = 120000;

// The shape returned when the first build has not finished yet. It is empty
// and honest; it is never a fake "everything is fine".
function emptyRegistry() {
  return {
    schema: 'cipher-workshop-capability-registry/1',
    generated_at: null,
    counts: {},
    categories: [],
    entries: [],
    building: true,
    note: 'The capability registry is still being measured. No capability is claimed ready until its probe returns.',
  };
}

async function refreshRegistry() {
  if (registryRefreshing) return registryCache;
  registryRefreshing = true;
  try {
    registryCache = await buildRegistry();
    registryAt = Date.now();
  } catch {
    /* keep the previous snapshot; a failed probe is not a reason to lie */
  } finally {
    registryRefreshing = false;
  }
  return registryCache;
}

async function workshopRegistry() {
  const now = Date.now();
  if (!registryCache) {
    // First call: kick off the build. Do not block the UI on 40 real probes —
    // the deck renders an honest "still being measured" until it lands.
    refreshRegistry();
    return emptyRegistry();
  }
  if (now - registryAt > REGISTRY_TTL_MS) {
    refreshRegistry();
    return { ...registryCache, stale: true, stale_age_ms: now - registryAt };
  }
  return registryCache;
}

async function api(req, res, url) {
  const p = url.pathname;
  const q = url.searchParams;

  if (req.method === 'GET' && p === '/api/status') {
    const id = loadIdentity();
    const { actorWorker } = await import('./workstation/v0/assignment.mjs');
    return sendJson(res, 200, {
      name: id.name,
      version: VERSION,
      uptime_s: Math.round((Date.now() - started) / 1000),
      home: CIPHER_HOME,
      identity: { id: id.id, born: id.born, quirks: id.quirks, traits: id.traits },
      actor: { identity: actorWorker(), production: process.env.CIPHER_PRODUCTION === '1' },
      memory: memory.memorySummary(),
      open_tasks: tasks.openTasks().length,
    });
  }

  // ------------------------------------------------------- commissioning
  // First-run discovery is a local, read-only process. Starting it requires an
  // explicit consent flag; it never mutates a project and never publishes
  // source or credentials. The UI polls this status while Stage A/B run.
  if (p === '/api/commission' && req.method === 'GET') {
    return sendJson(res, 200, commission.commissionStatus());
  }
  if (p === '/api/commission/start' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, commission.startCommission({
        roots: body.roots || [],
        consent: body.consent === true,
        reason: body.reason || 'first-run',
      }));
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'COMMISSION_START_FAILED', detail: String(e.message || e) });
    }
  }
  if (p === '/api/commission/refresh' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, commission.refreshCommission({ roots: body.roots || null }));
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'COMMISSION_REFRESH_FAILED', detail: String(e.message || e) });
    }
  }
  if (p === '/api/commission/briefing' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, briefing: commission.getBriefing() });
  }
  if (p === '/api/projects' && req.method === 'GET') {
    return sendJson(res, 200, commission.getProjects({ q: q.get('q') }));
  }
  if (p === '/api/projects/detail' && req.method === 'GET') {
    return sendJson(res, 200, commission.getProjectDetail(q.get('q')));
  }
  if (p === '/api/initiative' && req.method === 'GET') {
    return sendJson(res, 200, commission.getInitiative());
  }

  // --------------------------------------------------- collaborator assessment
  // Work-evidence only. This endpoint never grants Authority or mutates a
  // project; corrections are the collaborator's local decisions.
  if (p === '/api/delegation' && req.method === 'GET') {
    return sendJson(res, 200, await delegation.summary());
  }
  if (p === '/api/delegation/list' && req.method === 'GET') {
    return sendJson(res, 200, await delegation.list());
  }
  if (p.startsWith('/api/delegation/') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/delegation/'.length));
    return sendJson(res, 200, await delegation.status(id));
  }
  if (p === '/api/delegation' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('delegate_create', body));
  }
  if (p === '/api/delegation/cancel' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('delegate_cancel', body));
  }
  if (p === '/api/assessment' && req.method === 'GET') {
    return sendJson(res, 200, assessment.assessmentStatus());
  }
  if (p === '/api/assessment/briefing' && req.method === 'GET') {
    return sendJson(res, 200, assessment.assessmentBriefing(assessment.assessmentStatus()));
  }
  if (p === '/api/assessment/refresh' && req.method === 'POST') {
    await opBody(req);
    const refreshed = commission.refreshAssessmentFromRegistry({ evidence: recentEvidence(250) });
    return sendJson(res, 200, { ok: true, assessment: refreshed || { status: 'NOT_READY', reason: 'NO_COMMISSIONED_REGISTRY' } });
  }
  if (p === '/api/assessment/action' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const out = assessment.applyAssessmentAction({
        id: body.id,
        action: body.action,
        note: body.note ?? null,
        corrected_finding: body.corrected_finding ?? null,
        actor: 'collaborator',
      });
      return sendJson(res, 200, { ok: true, assessment: out.assessment, item: out.item, correction: out.correction });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'ASSESSMENT_ACTION_FAILED', detail: String(e.message || e) });
    }
  }

  // -------------------------------------------------------- model onboarding
  // Presence is not access and selection is not installation. These routes
  // expose detected local assets, license/resource evidence and an explicit
  // collaborator selection; no download, credential read or network probe.
  if (p === '/api/model/profile' && req.method === 'GET') {
    return sendJson(res, 200, modelProfile.modelProfileStatus());
  }
  if (p === '/api/model/briefing' && req.method === 'GET') {
    return sendJson(res, 200, modelProfile.modelProfileBriefing());
  }
  if (p === '/api/model/refresh' && req.method === 'POST') {
    await opBody(req);
    try {
      const profile = await modelProfile.refreshModelProfile();
      return sendJson(res, 200, { ok: true, profile: modelProfile.modelProfileStatus(), recommendation: profile.recommendation });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: e.code || 'MODEL_PROFILE_REFRESH_FAILED', detail: String(e.message || e) });
    }
  }
  if (p === '/api/model/select' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const profile = modelProfile.selectModelRoute({
        route_id: body.route_id,
        confirm: body.confirm === true,
        acknowledge_license: body.acknowledge_license === true,
        actor: 'collaborator',
      });
      return sendJson(res, 200, { ok: true, profile });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'MODEL_SELECTION_FAILED', detail: String(e.message || e), status: e.status || null });
    }
  }
  if (p === '/api/model/verify' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const profile = await modelProfile.verifyModelRoute({ route_id: body.route_id, confirm: body.confirm === true });
      return sendJson(res, 200, { ok: true, profile });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'MODEL_VERIFICATION_FAILED', detail: String(e.message || e) });
    }
  }

  // ------------------------------------------------------ Cyber SOP Harness
  // Inspection only. No SOP/tool execution, no target contact, no harness
  // secret/data import. The execute route exists solely to refuse truthfully.
  if (p === '/api/cyber-sop' && req.method === 'GET') {
    return sendJson(res, 200, await cyberSop.status({ fresh: q.get('fresh') === '1' }));
  }
  if (p === '/api/cyber-sop/status' && req.method === 'GET') {
    return sendJson(res, 200, await cyberSop.status({ fresh: q.get('fresh') === '1' }));
  }
  if (p === '/api/cyber-sop/execute' && req.method === 'POST') {
    await readBody(req);
    return sendJson(res, 403, cyberSop.execute());
  }

  // Private Barry letter gate. Status is safe to expose; the body is returned
  // only through an explicit read after a completed Barry workspace
  // assessment. Never log or cache the private text.
  if (p === '/api/edition/letter' && req.method === 'GET') {
    return sendJson(res, 200, editionLetter.letterStatus());
  }
  if (p === '/api/edition/letter/read' && req.method === 'POST') {
    await opBody(req);
    try {
      const letter = editionLetter.readLetter();
      res.setHeader('Cache-Control', 'no-store');
      return sendJson(res, 200, { ok: true, ...letter });
    } catch (e) {
      return sendJson(res, e.code === 'LETTER_NOT_ELIGIBLE' || e.status ? 403 : 409, {
        ok: false,
        error: e.code || 'LETTER_GATED',
        status: e.status || editionLetter.letterStatus(),
      });
    }
  }

  if (p === '/api/identity') {
    if (req.method === 'GET') return sendJson(res, 200, loadIdentity());
    return sendJson(res, 200, updateIdentity(await readBody(req)));
  }

  if (p === '/api/memory') {
    if (req.method === 'GET') {
      const form = q.get('form') || undefined;
      const query = q.get('q');
      const recs = query ? memory.retrieve(query, 20) : memory.allMemories(form, 200);
      return sendJson(res, 200, { count: recs.length, records: recs });
    }
    return sendJson(res, 200, memory.addMemory(await readBody(req)));
  }
  if (p === '/api/memory/helix' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('helix_status'));
  }
  if (p === '/api/memory/helix/recall' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('helix_recall', { query: q.get('q') || '', k: Number(q.get('k')) || 6, budget_tokens: Number(q.get('budget_tokens')) || 600 }));
  }
  if (p === '/api/memory/helix/sync' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('helix_sync', { ...body, approval: true }));
  }

  if (p === '/api/journal' && req.method === 'GET') {
    return sendJson(res, 200, { entries: journal.recentJournal(14, 200) });
  }

  if (p === '/api/scratchpad' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('scratchpad_list'));
  }
  if (p === '/api/scratchpad/read' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('scratchpad_read', {
      name: q.get('name') || undefined,
      maxChars: q.get('maxChars') || undefined,
    }));
  }
  if (p === '/api/scratchpad/write' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('scratchpad_write', await opBody(req)));
  }
  if (p === '/api/scratchpad/append' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('scratchpad_append', await opBody(req)));
  }
  if (p === '/api/scratchpad/clear' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('scratchpad_clear', await opBody(req)));
  }

  if (p === '/api/tasks') {
    if (req.method === 'GET') return sendJson(res, 200, { tasks: tasks.loadTasks() });
    return sendJson(res, 200, tasks.addTask(await readBody(req)));
  }

  if (p === '/api/device' && req.method === 'GET') {
    return sendJson(res, 200, (await invoke('device_state', { fresh: q.get('fresh') === '1' })).result);
  }

  if (p === '/api/capabilities' && req.method === 'GET') {
    return sendJson(res, 200, { capabilities: listCapabilities() });
  }

  if (p === '/api/engine' && req.method === 'GET') {
    return sendJson(res, 200, {
      provider: providerName(),
      ...(await providerHealth()),
      supervisor: providerSupervisorState(),
    });
  }
  if (p === '/api/engine/restart' && req.method === 'POST') {
    await opBody(req);
    stopProviderSupervisor();
    startProviderSupervisor();
    return sendJson(res, 200, {
      ok: true,
      provider: providerName(),
      supervisor: providerSupervisorState(),
    });
  }

  // --------------------------------------------------------------- droid
  // The droid overlay is a VIEW of daemon state and a TRANSPORT for input.
  // It has no authority of its own.
  if (p === '/api/droid/state' && req.method === 'GET') {
    return sendJson(res, 200, await refreshDroidState());
  }

  if (p === '/api/droid/action' && req.method === 'POST') {
    const action = q.get('action') || 'unknown';
    const entry = recordDroidAction(action);
    // The overlay asked for something. Honouring it is the daemon's job.
    if (action === 'deck') {
      bus.publish({ type: 'droid_deck', open: true });
    } else if (action === 'bubble') {
      bus.publish({ type: 'droid_bubble', open: true });
    }
    return sendJson(res, 200, { ok: true, action: entry.action, at: entry.at });
  }

  if (p === '/api/droid/supervisor' && req.method === 'GET') {
    return sendJson(res, 200, droidSupervisorState());
  }

  if (p === '/api/droid/supervisor' && req.method === 'POST') {
    const body = await readBody(req);
    const action = body.action || q.get('action');
    if (action === 'start') return sendJson(res, 200, startDroid({ api: `http://${HOST}:${PORT}` }));
    if (action === 'stop') return sendJson(res, 200, stopDroid());
    return sendJson(res, 200, { ok: false, error: 'UNKNOWN_ACTION', action: action ?? null });
  }

  // ---------------------------------------------------------- workshop
  // The capability registry is the source of truth for what Cipher can do.
  // It is rebuilt on demand and cached briefly — health probes are real
  // commands and must not run on every request.
  if (p === '/api/workshop/registry' && req.method === 'GET') {
    const reg = await workshopRegistry();
    return sendJson(res, 200, registrySummary(reg));
  }

  if (p === '/api/workshop/telemetry' && req.method === 'GET') {
    return sendJson(res, 200, await readSignals());
  }

  if (p === '/api/workshop/processes' && req.method === 'GET') {
    return sendJson(res, 200, await topProcesses(Number(q.get('limit') || 6)));
  }

  if (p === '/api/workshop/resolve' && req.method === 'POST') {
    const body = await readBody(req);
    const reg = await workshopRegistry();
    const plan = resolveTools(body.task || '', { registry: reg, repo: body.repo || null });
    return sendJson(res, 200, plan);
  }

  if (p === '/api/workshop/recipes' && req.method === 'GET') {
    return sendJson(res, 200, { recipes: recipeSummary() });
  }

  if (p === '/api/workshop/manuals' && req.method === 'GET') {
    const reg = await workshopRegistry();
    return sendJson(res, 200, resolveManuals(q.get('task') || '', { registry: reg }));
  }

  if (p === '/api/senses' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('senses'));
  }

  // ------------------------------------------------- workstation contract
  // The structured Workstation Awareness Contract — the deterministic truth
  // behind every "what do you have / what can you reach" answer.
  if (p === '/api/workstation/contract' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('workstation_contract', { fresh: q.get('fresh') === '1' }));
  }
  if (p === '/api/workstation/toolchain' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('workstation_toolchain', { fresh: q.get('fresh') === '1' }));
  }
  if (p === '/api/workstation/toolbus' && req.method === 'GET') {
    const inv = await invoke('workstation_toolchain', { fresh: false });
    return sendJson(res, 200, await invoke('workstation_toolbus_reconcile', { inventory: inv.ok ? inv.result : null }));
  }

  // ------------------------------------------------------------ worker mesh
  // Read-only mesh awareness, plus Cipher's own bounded status report. Report
  // is class-1: an operator-originated call here carries approval, and the
  // capability can never assign, grant, or reassign anything.
  if (p === '/api/mesh/state' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('worker_mesh_state'));
  }
  if (p === '/api/mesh/report' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('worker_mesh_report', await opBody(req)));
  }

  // Graceful shutdown, operator-originated only (loopback server + approval).
  // Lets the service prove a clean-stop path instead of only forceful kills.
  if (p === '/api/shutdown' && req.method === 'POST') {
    await opBody(req);
    sendJson(res, 200, { ok: true, note: 'Cipher recording state and going quiet.' });
    const hard = setTimeout(() => { writeShutdownState('forced_exit'); process.exit(0); }, 25000);
    setTimeout(() => { void shutdownCipher(); }, 250);
    if (hard.unref) hard.unref();
    return undefined;
  }

  if (p === '/api/vision/mode') {
    // GET returns the plain mode string; POST returns the full capability envelope.
    if (req.method === 'GET') {
      const r = await invoke('vision_mode', { approval: true });
      return sendJson(res, 200, { mode: r?.result?.mode ?? r?.result ?? r ?? 'OFF' });
    }
    const { mode } = await readBody(req);
    return sendJson(res, 200, await invoke('vision_mode', { mode, approval: true }));
  }
  if (p === '/api/vision/capture' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke(body.window ? 'vision_capture_window' : 'vision_capture_screen', { approval: true }));
  }
  if (p === '/api/vision/inspect' && req.method === 'POST') {
    const body = await readBody(req);
    const cap = body.path ? { path: body.path } : {};
    return sendJson(res, 200, await invoke(body.path ? 'vision_inspect_image' : 'vision_inspect_screen', { ...cap, question: body.question }));
  }

  // Desktop (structured UIA). Reads are GET/POST without approval;
  // invoke/setValue/capture require explicit approval:true from the caller
  // and then still cross Authority (class 1) inside invoke().
  // Games — registry-driven adapter catalog (read-only projections).
  if (p === '/api/games/catalog') {
    return sendJson(res, 200, await gamesCatalog({ android: q.get('android') === '1' }));
  }
  if (p.startsWith('/api/games/adapter/') ) {
    return sendJson(res, 200, await gamesAdapter(p.slice('/api/games/adapter/'.length)));
  }

  if (p === '/api/desktop/status') return sendJson(res, 200, await invoke('desktop_status'));
  if (p === '/api/desktop/apps') return sendJson(res, 200, await invoke('desktop_apps'));
  if (p === '/api/desktop/inspect' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_inspect', await opBody(req)));
  if (p === '/api/desktop/find' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_find', await opBody(req)));
  if (p === '/api/desktop/read' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_read', await opBody(req)));
  if (p === '/api/desktop/wait' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_wait', await opBody(req)));
  if (p === '/api/desktop/invoke' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_invoke', await readBody(req)));
  if (p === '/api/desktop/setValue' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_set_value', await readBody(req)));
  if (p === '/api/desktop/capture' && req.method === 'POST') return sendJson(res, 200, await invoke('desktop_capture', await readBody(req)));

  if (p === '/api/voice/profile') {
    if (req.method === 'GET') return sendJson(res, 200, await invoke('voice_profile', { approval: true }));
    return sendJson(res, 200, await invoke('voice_profile', { ...(await readBody(req)), approval: true }));
  }
  if (p === '/api/voice/speak' && req.method === 'POST') {
    const { text } = await readBody(req);
    return sendJson(res, 200, await invoke('voice_speak', { text, approval: true }));
  }
  if (p === '/api/voice/stop' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('voice_stop'));
  }

  if (p === '/api/audio/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('audio_status'));
  }
  if (p === '/api/audio/mode' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('audio_mode', { ...body, approval: true }));
  }
  if (p === '/api/audio/devices' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('audio_devices'));
  }
  if (p === '/api/audio/device' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('audio_set_device', { ...body, approval: true }));
  }
  if (p === '/api/audio/listen' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('audio_listen_once', { ...body, approval: true }));
  }
  if (p === '/api/audio/cancel' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('audio_cancel'));
  }

  if (p === '/api/camera/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('camera_status'));
  }
  if (p === '/api/camera/enable' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('camera_enable', { approval: true }));
  }
  if (p === '/api/camera/disable' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('camera_disable'));
  }

  if (p === '/api/adb/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('adb_status'));
  }
  if (p === '/api/adb/devices' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('adb_devices'));
  }
  if (p === '/api/adb/logcat' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_logcat', await opBody(req)));
  }
  if (p === '/api/adb/screenshot' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_screenshot', await opBody(req)));
  }
  if (p === '/api/adb/install' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_install_apk', await opBody(req)));
  }
  if (p === '/api/adb/uninstall' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_uninstall', await opBody(req)));
  }
  if (p === '/api/adb/package' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_package_info', await readBody(req)));
  }
  if (p === '/api/adb/shell' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_shell', await opBody(req)));
  }
  if (p === '/api/adb/pull' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_pull', await opBody(req)));
  }
  if (p === '/api/adb/push' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_push', await opBody(req)));
  }
  if (p === '/api/adb/storage' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('adb_storage'));
  }
  if (p === '/api/adb/open' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_open_activity', await opBody(req)));
  }
  if (p === '/api/adb/reboot' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_reboot', await opBody(req)));
  }

  if (p === '/api/browser/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('browser_status'));
  }
  if (p === '/api/browser/open' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('browser_open', await opBody(req)));
  }
  if (p === '/api/browser/search' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('browser_search', await opBody(req)));
  }
  if (p === '/api/browser/fetch' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('browser_fetch', await readBody(req)));
  }
  if (p === '/api/browser/links' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('browser_links', await readBody(req)));
  }

  if (p === '/api/doc/find' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, await invoke('doc_find', body));
  }
  if (p === '/api/doc/read' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('doc_read', await readBody(req)));
  }
  if (p === '/api/doc/create' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('doc_create', await opBody(req)));
  }

  if (p === '/api/authority') {
    if (req.method === 'GET') {
      return sendJson(res, 200, { grants: authority.grants(), recent: authority.recentDecisions(50) });
    }
    return sendJson(res, 200, { error: 'METHOD' });
  }

  // Mission receipts, for the MISSIONS surface. Only summary fields are
  // exposed; the ledger itself stays on disk.
  if (p === '/api/evidence' && req.method === 'GET') {
    const limit = Math.min(200, Number(q.get('limit') || 60));
    const receipts = recentEvidence(400)
      .filter((e) => e.kind === 'mission_receipt' || e.kind === 'action_receipt')
      .slice(-limit)
      .reverse()
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        mission: e.mission ?? e.capability ?? null,
        at: e.ts,
        verdict: e.verification?.verdict ?? (e.ok === true ? 'OK' : e.ok === false ? 'FAILED' : null),
        capability: e.capability ?? null,
        class: e.class ?? null,
        receipt_id: e.receipt_id ?? e.id,
      }));
    return sendJson(res, 200, { receipts });
  }
  if (p === '/api/authority/grant' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, authority.grant(body.name, { scope: body.scope, by: 'operator', note: body.note }));
  }
  if (p === '/api/authority/revoke' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, authority.revoke(body.name, body.scope));
  }

  if (p === '/api/chat/history' && req.method === 'GET') {
    return sendJson(res, 200, { turns: recentChatTurns(Number(q.get('limit') || 20)) });
  }

  if (p === '/api/chat' && req.method === 'POST') {
    const { message } = await readBody(req);
    bus.state('thinking');
    setDroidPresence('thinking', 'working on it');
    const out = await handleMessage(message);
    bus.state(out.state || 'idle');
    setDroidPresence(out.state || 'idle', out.state === 'concerned' ? 'blocked' : null);
    return sendJson(res, 200, out);
  }

  if (p === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify({ type: 'hello', ts: new Date().toISOString() })}\n\n`);
    const onEvent = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    bus.on('event', onEvent);
    const ka = setInterval(() => res.write(': keepalive\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ka);
      bus.off('event', onEvent);
    });
    return undefined;
  }

  return sendJson(res, 404, { error: 'NOT_FOUND', path: p });
}

export function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      api(req, res, url).catch((err) => {
        // A silent 500 is a lie by omission. The error is logged so it can be
        // found, and the client still gets a clear envelope.
        console.error(`[cipher] ${req.method} ${url.pathname} -> ${String(err?.message || err)}`);
        if (!res.headersSent) sendJson(res, 500, { error: String(err?.message || err) });
      });
      return;
    }
    serveStatic(res, url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, ''));
  });
}

export function startServer() {
  const server = createServer();
  return new Promise((resolve, reject) => {
    // Without an error handler, a bind failure (EADDRINUSE) leaves the
    // promise unsettled and the daemon alive but not listening — a silent
    // failure that looks like a hang.
    server.once('error', (err) => reject(err));
    server.listen(PORT, HOST, () => resolve({ server, url: `http://${HOST}:${PORT}/` }));
  });
}
