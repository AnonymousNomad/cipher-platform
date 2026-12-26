import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { HOST, PORT, CIPHER_HOME, VERSION, BUILD, isProduction } from './config.mjs';
import { bus } from './events.mjs';
import { handleMessage } from './router.mjs';
import * as schedules from './scheduler/schedules.mjs';
import { normalizeChatMode, CHAT_MODES } from './chat-mode.mjs';
import { listCapabilities, invoke, invokeOperatorApproved } from './workstation/index.mjs';
import { gamesCatalog, gamesAdapter } from './games/catalog.mjs';
import { loadIdentity, updateIdentity, personality } from './identity.mjs';
import { projectIdentity } from './harness/identity-chain.mjs';
import * as conversationAffordances from './harness/conversation-affordances.mjs';
import * as memory from './memory.mjs';
import * as pending from './pending.mjs';
import * as goals from './goals.mjs';
import * as modelSwap from './models/swap.mjs';
import { seatProjection } from './models/seats.mjs';
import * as godot from './workstation/caps/godot.mjs';
import { pluginManager, PLUGIN_CAPABILITY_POLICY } from './plugins/manager.mjs';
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
import { scrubSecretText } from './execution-trace.mjs';
import * as commission from './discovery/commission.mjs';
import * as assessment from './assessment/assessment.mjs';
import * as editionLetter from './edition/letter.mjs';
import * as modelProfile from './models/profile.mjs';
import * as cyberSop from './integrations/cyber-sop.mjs';
import * as delegation from './delegation/broker.mjs';
import { isLocalHelper } from './delegation/local-helper.mjs';
import * as dshAdapter from './delegation/dsh-adapter.mjs';
import { projectState as projectDshState } from './delegation/dsh-session.mjs';
import { writeSettings, delegationState, REVIEW_MODES, DEFAULT_SCOPE } from './harness/delegation-settings.mjs';
import { matchCloudRoute, cloudRouteHandlers, cloudService } from './cloud/routes.mjs';
import { matchLocalRoute, localRouteHandlers, localService } from './harness/local-routes.mjs';
import { matchAssets3DRoute, assets3dRouteHandlers } from './assets3d/routes.mjs';
import { matchModelScopeRoute, modelscopeRouteHandlers, modelscopeReplyFor } from './modelscope/routes.mjs';
import { matchHuggingFaceRoute, huggingfaceRouteHandlers, huggingfaceReplyFor } from './huggingface/routes.mjs';
import { routeReplyFor } from './route-refusals.mjs';
import { subagents, spawnSubagent } from './subagents-runtime.mjs';
import { subagentState, writeSettings as writeSubagentSettings } from './harness/subagent-settings.mjs';
import { mcpState, refresh as mcpRefresh, addServer as mcpAddServer, removeServer as mcpRemoveServer, startMcp } from './mcp/runtime.mjs';
import { sopState } from './harness/sops.mjs';
import { readHooks, handlersFor, hooksState } from './hooks/config.mjs';
import { runHooks } from './hooks/runner.mjs';
import { projectExecution, createApprovalExecutionGuard, SEAM_APPROVAL_SURFACE } from './harness/pending-approval.mjs';
import * as skillsMount from './skills/mount.mjs';
import { buildScoreboard } from './harness/scoreboard.mjs';
import * as imageGenerate from './capabilities/image-generate.mjs';
import { createIdempotencyLedger } from './harness/idempotency.mjs';
import * as authority from './authority.mjs';
import { buildRegistry, registrySummary } from './workshop/registry.mjs';
import { resolveTools, resolveManuals } from './workshop/resolver.mjs';
import { recipeSummary } from './workshop/recipes.mjs';
import { readSignals, stopTelemetry, topProcesses } from './workshop/telemetry.mjs';
import { refreshDroidState, recordDroidAction, setDroidPresence } from './droid/bridge.mjs';
import { droidSupervisorState, startDroid, stopDroid } from './droid/supervisor.mjs';
import { recentEvidence, record } from './evidence.mjs';
import { listTerminalRuns } from './workstation/v0/terminal-runs.mjs';
import { openSession, listSessions, readSession, writeSession, resizeSession, signalSession, closeSession } from './terminal/pty-sessions.mjs';
import { HttpAccess, HttpError, requireOperator, readJsonBody, requestPrincipal } from './http-access.mjs';
import { ensureHttpToken } from './http-credential.mjs';
import { operatingProfile, setOperatingProfile } from './operating-profile.mjs';
import { thinkingEnabled, setThinking } from './thinking.mjs';
import { health as thinkingEngineHealth } from './engine/covert-client.mjs';
import { turnState } from './engine/turn-state.mjs';
import { createAuthenticatedServer, validateChatRequest } from './http-server.mjs';
import { describeServingModel, noteServingDigest, lastServingDigest } from './harness/dossier.mjs';
import { createPermissionStore } from './harness/onboarding.mjs';
import { homePath } from './home.mjs';
import { resolveInScope, SCOPES } from './containment.mjs';
import { ExecutionTrace } from './execution-trace.mjs';
import * as planStore from './plan/store.mjs';
import { draftGoalPlan } from './plan/draft.mjs';
import { bindApprovedPlan } from './plan/goal-binding.mjs';
import { createCovertStatusService } from './covert/status.mjs';
import { PairingGrants, PAIRING_REFUSALS, pairingPayload } from './pairing.mjs';
import { createTurnCancelRegistry } from './turn-cancel-registry.mjs';

// THE GENERIC APPROVAL SURFACE USES THE SAME GUARD AS THE HARNESS SEAM. One
// durable claim keyed by the record, checked against the same record result and
// arguments witness; a second execution is refused with 409.
const approvalExecutionGuard = createApprovalExecutionGuard({
  getPending: pending.getPending,
  recordResult: pending.recordResult,
  idempotency: createIdempotencyLedger({ dir: path.join(CIPHER_HOME, 'state', 'idempotency') }),
});
const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');
const SHUTDOWN_FORCE_EXIT_MS = 120000;
let planDraftChat = null;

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
  try { children = await delegation.cancelAll('cipher_shutdown'); } catch (e) { children = { ok: false, error: safeDetail(e) }; }
  writeShutdownState('children_cancelled', { children });
  let stop = null;
  try { stop = stopProviderSupervisor(); } catch (e) { stop = { error: safeDetail(e) }; }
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
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

// Authentication and Origin/CSRF validation precede this operator control.
// Its returned payload contains only request data; approval is an out-of-band
// property of invoking this route after the principal is authenticated.
// SCHEDULED TASKS — one run of a schedule is a normal resident turn in PLAN
// mode by default (read-only); a build-mode schedule still passes the same
// authority gate, so an unattended run can never change the machine without
// the operator's approval.
async function runScheduledTask({ prompt, mode }) {
  const trace = new ExecutionTrace({ publish: (event) => bus.publish(event) });
  trace.add('turn.started', { status: 'accepted', source: 'schedule' });
  return handleMessage(prompt, { executionTrace: trace, chatMode: mode === 'build' ? 'build' : 'plan' });
}

async function opBody(req, extra = {}) {
  requireOperator(req);
  const body = await readBody(req);
  return { ...body, ...extra };
}

const readBody = readJsonBody;

// THE AUTHOR OF AN OPERATOR ACTION IS THE AUTHENTICATED PRINCIPAL, NEVER A
// BODY FIELD. The subject of the principal bound to this request is what the
// ledger records; a caller cannot name itself in the record.
function principalSubject(req) {
  const subject = requestPrincipal(req)?.subject;
  if (typeof subject !== 'string' || !subject) throw new HttpError(403, 'OPERATOR_REQUIRED');
  return subject;
}

// The remembered probe permissions. The onboarding gate refuses to probe
// without one; this file is where the operator's decisions live.
function dossierPermissionStore() {
  return createPermissionStore({ file: homePath('state', 'dossier-permissions.json') });
}

function serveStatic(res, file) {
  // The shared policy decides containment. The old bare prefix test would have
  // served a sibling directory whose name merely extended the UI directory.
  let full;
  try {
    full = resolveInScope(SCOPES.STATIC_UI, file);
  } catch {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  if (!fs.existsSync(full)) {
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

// A downstream message may embed a credential, a path or a host. What reaches
// a response body or a persisted state line is the scrubbed text, never the
// raw error object.
const safeDetail = (e) => scrubSecretText(e && e.message ? String(e.message) : String(e));

function planFailure(res, error) {
  const code = error?.code || 'PLAN_REQUEST_FAILED';
  const status = ['PLAN_NOT_FOUND', 'GOAL_NOT_FOUND'].includes(code) ? 404
    : ['PLAN_VERSION_MISMATCH', 'PLAN_APPROVAL_REQUIRED', 'PLAN_TRANSITION_INVALID', 'PLAN_GOAL_MISMATCH'].includes(code) ? 409
      : code === 'PLAN_DRAFT_UNAVAILABLE' ? 503 : 400;
  return sendJson(res, status, {
    error: code,
    message: safeDetail(error),
    detail: error?.detail ?? null,
  });
}

function planProjection(plan, sourceRoute) {
  return {
    plan: plan ?? null,
    can_approve: plan?.status === 'awaiting_approval',
    source_route: sourceRoute,
  };
}

function rejectPlanOverrides(body) {
  const forbidden = ['operatorApproved', 'approval', 'args', 'provider', 'model', 'endpoint', 'endpoint_url', 'authority'];
  const present = forbidden.find((key) => Object.hasOwn(body || {}, key));
  if (present) throw new HttpError(400, `PLAN_REQUEST_FORBIDDEN_FIELD_${present}`);
}

async function api(req, res, url, dependencies = {}) {
  if (url.pathname === '/api/covert/status') {
    if (req.method !== 'GET') throw new HttpError(405, 'METHOD_NOT_ALLOWED');
    return sendJson(res, 200, await dependencies.covertStatus.getStatus());
  }
  if (url.pathname === '/api/thinking') {
    const health = await thinkingEngineHealth();
    const available = health.reachable === true && health.system?.capabilities?.thinking === true;
    if (req.method === 'GET') return sendJson(res, 200, { enabled: thinkingEnabled(), available });
    if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED');
    const body = await readBody(req);
    if (Object.keys(body).length !== 1 || typeof body.enabled !== 'boolean') throw new HttpError(400, 'INVALID_THINKING_PREFERENCE');
    if (body.enabled && !available) throw new HttpError(409, 'THINKING_RUNTIME_UNAVAILABLE');
    return sendJson(res, 200, { ...setThinking(body.enabled), available });
  }
  if (url.pathname === '/api/operating-profile') {
    if (req.method === 'GET') return sendJson(res, 200, operatingProfile());
    if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED');
    const body = await readBody(req);
    if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'mode')) throw new HttpError(400, 'INVALID_PROFILE_REQUEST');
    try { return sendJson(res, 200, setOperatingProfile(body.mode)); }
    catch (error) {
      if (error.message === 'OPERATING_PROFILE_INVALID') throw new HttpError(400, error.message);
      throw error;
    }
  }
  const p = url.pathname;
  const q = url.searchParams;

  if (req.method === 'GET' && p === '/api/status') {
    const id = loadIdentity();
    const { actorWorker } = await import('./workstation/v0/assignment.mjs');
    return sendJson(res, 200, {
      name: id.name,
      version: VERSION,
      build: BUILD,
      uptime_s: Math.round((Date.now() - started) / 1000),
      home: CIPHER_HOME,
      identity: { id: id.id, born: id.born, quirks: id.quirks, traits: id.traits },
      actor: { identity: actorWorker(), production: isProduction() },
      memory: memory.memorySummary(),
      memory_skipped: memory.memorySkips(),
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
      return sendJson(res, 400, { ok: false, error: e.code || 'COMMISSION_START_FAILED', detail: safeDetail(e) });
    }
  }
  if (p === '/api/commission/refresh' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, commission.refreshCommission({ roots: body.roots || null }));
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'COMMISSION_REFRESH_FAILED', detail: safeDetail(e) });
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
  // PROJECT TREE - one level of a commissioned project's directories for the
  // Settings -> PROJECTS terminal tree. Operator-only; path-contained in
  // listProjectTree (lexical and real path both stay under the project root).
  if (p === '/api/projects/tree' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, commission.getProjectTree(q.get('q'), { relPath: q.get('path') || '' }));
  }
  // SCHEDULED TASKS (H5) — the SCHEDULED slot. Operator-only: list, create,
  // and per-task pause/resume/delete/run-now. Every run leaves a receipt.
  if (p === '/api/schedules' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, { ...schedules.listSchedules(), runner: schedules.schedulerState() });
  }
  if (p === '/api/schedules' && req.method === 'POST') {
    const body = await opBody(req);
    const created = schedules.createSchedule({ title: body.title, prompt: body.prompt, every_minutes: body.every_minutes, mode: body.mode });
    return sendJson(res, created.ok ? 200 : 400, created);
  }
  if (p.startsWith('/api/schedules/') && req.method === 'POST') {
    await opBody(req);
    const rest = p.slice('/api/schedules/'.length).split('/');
    const id = decodeURIComponent(rest[0] || '');
    const action = rest[1] || '';
    if (action === 'pause' || action === 'resume') {
      const r = schedules.setScheduleEnabled(id, action === 'resume');
      return sendJson(res, r.ok ? 200 : 404, r);
    }
    if (action === 'delete') {
      const r = schedules.deleteSchedule(id);
      return sendJson(res, r.ok ? 200 : 404, r);
    }
    if (action === 'run') {
      const r = await schedules.runScheduleNow(id, { execute: runScheduledTask });
      return sendJson(res, r.ok ? 200 : 404, r);
    }
  }
  if (p === '/api/initiative' && req.method === 'GET') {
    return sendJson(res, 200, commission.getInitiative());
  }

  // --------------------------------------------------- collaborator assessment
  // Work-evidence only. This endpoint never grants Authority or mutates a
  // project; corrections are the collaborator's local decisions.
  // THE TEAM, READ-ONLY. Which seats exist, what each may serve, and whether
  // it is addressable right now - with no digest and no token path in the
  // answer. It grants nothing and starts nothing.
  if (p === '/api/seats' && req.method === 'GET') {
    return sendJson(res, 200, seatProjection());
  }

  if (p === '/api/delegation' && req.method === 'GET') {
    return sendJson(res, 200, await delegation.summary());
  }
  if (p === '/api/delegation/list' && req.method === 'GET') {
    return sendJson(res, 200, await delegation.list());
  }
  if (p === '/api/delegation/local' && req.method === 'GET') {
    return sendJson(res, 200, { tasks: await delegation.localHelperList(12) });
  }
  if (p.startsWith('/api/delegation/local/') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/delegation/local/'.length));
    if (!/^child-[a-f0-9-]{36}$/i.test(id)) throw new HttpError(400, 'INVALID_LOCAL_HELPER_ID');
    const task = await delegation.localHelperStatus(id);
    if (!task) throw new HttpError(404, 'LOCAL_HELPER_NOT_FOUND');
    return sendJson(res, 200, { task });
  }
  if (p === '/api/delegation/continuity' && req.method === 'GET') {
    return sendJson(res, 200, delegation.readOnlySnapshot());
  }
  // DELEGATION MODE SETTINGS - the Advisor shape. A setting is a durable choice,
  // not a launch flag. Nothing here reads, stores or returns a credential: a
  // slot is named, a key never is.
  if (p === '/api/delegation/settings' && req.method === 'GET') {
    return sendJson(res, 200, delegationState());
  }
  if (p === '/api/delegation/settings' && req.method === 'POST') {
    const body = await opBody(req);
    const allowed = new Set(['enabled', 'review_mode', 'timeout_ms', 'default_slot', 'default_model', 'scope', 'advisor', 'effort', 'context']);
    if (Object.keys(body).some((key) => !allowed.has(key))) throw new HttpError(400, 'INVALID_DELEGATION_SETTINGS_REQUEST');
    const patch = {};
    const global = {};
    if ('enabled' in body) {
      const raw = body.enabled;
      const text = String(raw).toLowerCase();
      const known = raw === true || raw === false || ['on', 'off', 'true', 'false', '1', '0'].includes(text);
      if (!known) throw new HttpError(400, 'INVALID_DELEGATION_ENABLED');
      global.enabled = raw === true || ['on', 'true', '1'].includes(text);
    }
    if ('default_slot' in body) global.default_slot = body.default_slot === null ? null : String(body.default_slot);
    if ('default_model' in body) global.default_model = body.default_model === null ? null : String(body.default_model);
    if (Object.keys(global).length) patch.global = global;
    if ('review_mode' in body) {
      if (!REVIEW_MODES.includes(String(body.review_mode))) throw new HttpError(400, 'INVALID_DELEGATION_REVIEW_MODE');
      patch.review_mode = String(body.review_mode);
    }
    if ('timeout_ms' in body) {
      const ms = Number(body.timeout_ms);
      if (!Number.isFinite(ms) || ms <= 0) throw new HttpError(400, 'INVALID_DELEGATION_TIMEOUT');
      patch.timeout_ms = ms;
    }
    if ('advisor' in body || 'effort' in body || 'context' in body) {
      const scope = String(body.scope || DEFAULT_SCOPE);
      const conversation = {};
      if ('advisor' in body) conversation.advisor = body.advisor;
      if ('effort' in body) conversation.effort = body.effort;
      if ('context' in body) conversation.context = body.context;
      patch.conversations = { [scope]: conversation };
    }
    writeSettings(patch);
    return sendJson(res, 200, delegationState());
  }

  if (p.startsWith('/api/delegation/') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/delegation/'.length));
    return sendJson(res, 200, await delegation.status(id));
  }
  if (p === '/api/delegation' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('delegate_create', body));
  }
  if (p === '/api/delegation/local' && req.method === 'POST') {
    const request = await opBody(req);
    if (request.approved !== true) throw new HttpError(403, 'OPERATOR_CONFIRMATION_REQUIRED');
    const { approved: _approved, ...body } = request;
    // `seat` and `job` name WHICH local engine may serve this advisory turn.
    // Naming one is not a model swap: the resident keeps serving every other
    // turn, and a named seat that cannot serve is refused, never substituted.
    const allowed = new Set(['role', 'objective', 'context', 'project_root', 'evidence_paths', 'acceptance_criteria', 'constraints', 'seat', 'job']);
    if (Object.keys(body).some((key) => !allowed.has(key))) throw new HttpError(400, 'INVALID_LOCAL_HELPER_REQUEST');
    const result = await invokeOperatorApproved('local_helper_create', body);
    if (result?.ok && result.result?.ok === true) {
      result.result.task = delegation.localHelperTaskView(result.result.task);
    }
    return sendJson(res, 200, result);
  }
  if (p === '/api/delegation/local/cancel' && req.method === 'POST') {
    const body = await opBody(req);
    if (Object.keys(body).some((key) => key !== 'id') ||
        !/^child-[a-f0-9-]{36}$/i.test(String(body.id || ''))) throw new HttpError(400, 'INVALID_LOCAL_HELPER_CANCEL');
    const task = await delegation.localHelperStatus(body.id);
    if (!task) throw new HttpError(404, 'LOCAL_HELPER_NOT_FOUND');
    const result = await invokeOperatorApproved('delegate_cancel', { id: body.id, reason: 'operator_cancelled' });
    if (result?.ok && result.result?.task) result.result.task = delegation.localHelperTaskView(result.result.task);
    return sendJson(res, 200, result);
  }
  if (p === '/api/delegation/cancel' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('delegate_cancel', body));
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
      return sendJson(res, 400, { ok: false, error: e.code || 'ASSESSMENT_ACTION_FAILED', detail: safeDetail(e) });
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
      return sendJson(res, 500, { ok: false, error: e.code || 'MODEL_PROFILE_REFRESH_FAILED', detail: safeDetail(e) });
    }
  }
  if (p === '/api/model/select' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const profile = await modelProfile.selectModelRoute({
        route_id: body.route_id,
        confirm: body.confirm === true,
        acknowledge_license: body.acknowledge_license === true,
        actor: 'collaborator',
      });
      return sendJson(res, 200, { ok: true, profile });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'MODEL_SELECTION_FAILED', detail: safeDetail(e), status: e.status || null });
    }
  }
  if (p === '/api/model/verify' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const profile = await modelProfile.verifyModelRoute({ route_id: body.route_id, confirm: body.confirm === true });
      return sendJson(res, 200, { ok: true, profile });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.code || 'MODEL_VERIFICATION_FAILED', detail: safeDetail(e) });
    }
  }

  // ---------------------------------------------------------- the roster
  // Three models, three jobs, one card. A swap replaces the engine's brain
  // and leaves the daemon, the authority, the memory and the UI running.
  if (p === '/api/models' && req.method === 'GET') {
    return sendJson(res, 200, modelSwap.modelRosterStatus());
  }
  if (p === '/api/models/swap' && req.method === 'POST') {
    const body = await opBody(req);
    const result = await modelSwap.swapToTier(body?.tier_id || body?.id, { actor: principalSubject(req) });
    if (!result.ok) {
      return sendJson(res, 400, { ok: false, error: result.error, detail: result.detail ?? null });
    }
    bus.publish({ type: 'model', phase: 'swapping', tier: result.tier.id, label: result.tier.label });
    return sendJson(res, 202, { ok: true, ...result });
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
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    // CARRIED, NOT CHANGED: this writer updates identity/identity.json in place
    // and writes NO receipt and no version. It is left exactly as it is because
    // an unknown client may call it; closing it is an operator decision. The
    // receipted path is /api/identity/append below.
    return sendJson(res, 200, updateIdentity(await readBody(req)));
  }

  // ONE CONTINUOUS IDENTITY — the operator's hand, receipted. A change is a new
  // version in one linear history; it is never a silent rewrite. The author is
  // the AUTHENTICATED principal, never a field in the body, so no caller can
  // record a change as though a model had made it.
  if (p === '/api/identity/chain' && req.method === 'GET') {
    requireOperator(req);
    const chain = localService.identityChain;
    if (!chain) return sendJson(res, 503, { ok: false, error: 'IDENTITY_CHAIN_UNBOUND' });
    return sendJson(res, 200, { ok: true, identity: projectIdentity(chain), verify: chain.verify() });
  }
  if (p === '/api/identity/append' && req.method === 'POST') {
    const body = await opBody(req);
    const chain = localService.identityChain;
    if (!chain) return sendJson(res, 503, { ok: false, error: 'IDENTITY_CHAIN_UNBOUND' });
    const reason = String(body?.reason || '').trim();
    if (!reason) throw new HttpError(400, 'IDENTITY_REASON_REQUIRED');
    const seed = body?.seed_from_persona === true;
    const supplied = body?.payload !== undefined && body?.payload !== null;
    if (seed === supplied) {
      throw new HttpError(400, 'IDENTITY_PAYLOAD_REQUIRED: send exactly one of payload or seed_from_persona');
    }
    // seeding reads the product's own approved persona contract and records the
    // file it came from, so version 1 says exactly what the product already holds.
    const payload = seed ? { source: 'identity/personality.json', profile: personality() } : body.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new HttpError(400, 'IDENTITY_PAYLOAD_INVALID');
    }
    if (JSON.stringify(payload).length > 4096) throw new HttpError(400, 'IDENTITY_PAYLOAD_TOO_LARGE');
    const result = chain.append({ payload, by: 'operator', reason });
    if (!result.ok) return sendJson(res, 409, { ok: false, error: result.reason, version: result.version ?? null });
    return sendJson(res, 200, { ok: true, entry: result.entry });
  }

  if (p === '/api/pending' && req.method === 'GET') {
    pending.expireStale();
    // The projection withholds the arguments of a blocked action: they are what
    // the approved action runs with, and no browser surface reads them.
    return sendJson(res, 200, {
      pending: pending.listPending({ status: 'open' }).map((rec) => pending.projectPending(rec)),
      count: pending.pendingCount(),
    });
  }
  if (p === '/api/pending/decide' && req.method === 'POST') {
    const body = await opBody(req);
    let rec;
    try {
      rec = pending.decidePending(body?.id, {
        decision: body?.decision, by: principalSubject(req),
        reason: body?.reason ?? null, answer: body?.answer ?? null,
      });
    } catch (error) {
      // decidePending throws TYPED errors. Without this catch the dispatch
      // handler turned a client mistake into 500 INTERNAL_ERROR and threw the
      // typed code away. An unrecognised error is re-thrown: a genuine fault
      // stays a 500 rather than being dressed up as a client error.
      const code = error?.code;
      if (code === 'PENDING_NOT_FOUND') return sendJson(res, 404, { ok: false, error: code });
      if (code === 'PENDING_ALREADY_DECIDED') return sendJson(res, 409, { ok: false, error: code });
      if (code === 'INVALID_DECISION') return sendJson(res, 400, { ok: false, error: code });
      throw error;
    }
    return sendJson(res, 200, { pending: pending.projectPending(rec) });
  }
  if (p === '/api/pending/execute' && req.method === 'POST') {
    const body = await readBody(req);
    // THE CAPABILITY AND ITS ARGUMENTS COME FROM THE PENDING RECORD, NEVER
    // FROM THIS REQUEST. The same guard the harness seam uses checks the
    // record's status, its recorded result, its in-flight slot, the arguments
    // witness and the durable claim before this capability is invoked.
    const out = await approvalExecutionGuard.executeApproved({
      id: body?.id,
      rejectSurface: SEAM_APPROVAL_SURFACE,
      invokeTool: (capability, args) => invokeOperatorApproved(capability, args || {}),
    });
    const status = Number.isInteger(out?.status) ? out.status : 500;
    if (status !== 200) {
      return sendJson(res, status, { ok: false, error: out?.error || 'PENDING_EXECUTE_FAILED' });
    }
    // The RAW result can carry a circular reference, which JSON.stringify
    // refuses - and a failed response after a successful action is a lie
    // about the action. The safe projection is what is returned.
    return sendJson(res, 200, { pending: pending.projectPending(pending.getPending(body?.id)), result: pending.jsonSafe(out.result) });
  }

  // THE SEAM'S OWN APPROVAL EXECUTE PATH. A harness record was opened by the seam
  // when the matrix asked, and it names the tier that asked: it is executed by the
  // seam that OWNS that mission - never by the workstation, whose capabilities do
  // not include a harness tool id, and never by a seam that never ran the mission.
  // Same auth level as /api/pending/execute, which can already write through the
  // workstation: not weaker.
  if (p === '/api/harness/pending/execute' && req.method === 'POST') {
    const body = await readBody(req);
    const id = body?.id;
    const rec = pending.getPending(id);
    if (!rec) return sendJson(res, 404, { ok: false, error: 'PENDING_NOT_FOUND' });
    const context = rec.context && typeof rec.context === 'object' ? rec.context : {};
    const tier = context.tier === 'cloud' ? 'cloud' : 'local';
    const service = tier === 'cloud' ? cloudService : localService;
    const out = await service.executeApproved(id);
    const after = pending.getPending(id);
    const projected = after ? pending.projectPending(after) : null;
    const status = Number.isInteger(out?.status) ? out.status : 500;
    if (status !== 200) {
      return sendJson(res, status, { ok: false, error: out?.error || 'HARNESS_EXECUTE_FAILED', executed_by: tier, pending: projected });
    }
    // THE RECORD'S ARGUMENTS NEVER TRAVEL TO A BROWSER. The projection carries the
    // outcome and the gate verdict, and nothing else from the call.
    const result = pending.jsonSafe(projectExecution(out.result));
    return sendJson(res, 200, {
      ok: out.ok === true,
      executed_by: tier,
      error: out.ok === true ? null : (result?.error || 'HARNESS_EXECUTE_REFUSED'),
      pending: projected,
      result,
      approval: out.approval ? {
        by: out.approval.by, pending_id: out.approval.pending_id,
        tool_id: out.approval.tool_id, args_sha256: out.approval.args_sha256,
      } : null,
      record_error: out.record_error || null,
    });
  }

  // GOAL MODE - set an objective and Cipher keeps working until it is met.
  // The goal is verified against the filesystem and the evidence ledger, not
  // against the model's claim that it is finished.
  if (p === '/api/goals') {
    if (req.method === 'GET') {
      const status = q.get('status') || 'all';
      const list = goals.listGoals({ status, limit: Number(q.get('limit')) || 50 });
      return sendJson(res, 200, { count: list.length, goals: list });
    }
    if (req.method === 'POST') {
      const body = await opBody(req);
      try {
        // The operator's three separate decisions, kept separate:
        //   commands          - which commands this goal may run
        //   verify            - run the project's OWN verification as an
        //                       acceptance criterion (a request about CODE)
        //   storage_approval  - authorise heavy writes against DEGRADED media
        //                       (a decision about STORAGE RISK)
        // Asking to verify code is NOT a storage-risk authorisation, and must
        // never be read as one. Without the explicit storage approval, a
        // verification run on degraded media is refused by the gate and the
        // criterion is reported UNVERIFIED - never as a pass.
        const goal = goals.createGoal({
          objective: body?.objective,
          acceptance: Array.isArray(body?.acceptance) ? body.acceptance : [],
          workspace: body?.workspace || null,
          budget: body?.budget || {},
          title: body?.title || null,
          commands: Array.isArray(body?.commands) ? body.commands : [],
          verify: body?.verify === true,
          storage_approval: body?.storage_approval === true,
          // This route is the AUTHENTICATED operator workflow (opBody calls
          // requireOperator), so the goal carries the proof a development
          // mission needs before anything is dispatched on its behalf.
          operator_requested: true,
        });
        bus.publish({ type: 'goal', goal_id: goal.id, phase: 'created', objective: goal.objective });
        return sendJson(res, 201, { goal });
      } catch (e) {
        return sendJson(res, 400, { error: e.code || 'GOAL_CREATE_FAILED', message: safeDetail(e) });
      }
    }
  }
  // PLAN MODE - a model may draft, but only the authenticated operator may
  // approve the exact immutable revision that a goal is allowed to execute.
  if (p === '/api/plan/current' && req.method === 'GET') {
    const goalId = q.get('goal_id');
    const plan = goalId
      ? planStore.currentForGoal(goalId)
      : planStore.listPlans({}).find((entry) => entry.status === 'awaiting_approval') ?? null;
    return sendJson(res, 200, planProjection(plan, p));
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/plan/draft') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/plan/draft'.length));
    try {
      const body = await opBody(req);
      rejectPlanOverrides(body);
      const goal = goals.getGoal(id);
      if (!goal) throw new HttpError(404, 'GOAL_NOT_FOUND');
      const current = planStore.currentForGoal(id);
      const plan = await draftGoalPlan({
        goal,
        instructions: body.instructions || '',
        capabilities: listCapabilities(),
        revisionOf: current || null,
        ...(planDraftChat ? { chat: planDraftChat } : {}),
      });
      bus.publish({ type: 'plan', phase: 'drafted', goal_id: id, plan_id: plan.id, plan_version: plan.version });
      return sendJson(res, 201, planProjection(plan, p));
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.code });
      return planFailure(res, error);
    }
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/plan') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/plan'.length));
    const goal = goals.getGoal(id);
    if (!goal) return sendJson(res, 404, { error: 'GOAL_NOT_FOUND' });
    return sendJson(res, 200, planProjection(planStore.currentForGoal(id), p));
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/plan/approve') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/plan/approve'.length));
    try {
      const body = await opBody(req);
      rejectPlanOverrides(body);
      const bound = bindApprovedPlan({ goalId: id, id: body.plan_id || planStore.currentForGoal(id)?.id, expectedVersion: body.expected_version, by: 'operator' });
      bus.publish({ type: 'plan', phase: 'approved', goal_id: id, plan_id: bound.plan.id, plan_version: bound.plan.version });
      return sendJson(res, 200, { ...planProjection(bound.plan, p), goal: bound.goal });
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.code });
      return planFailure(res, error);
    }
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/plan/modify') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/plan/modify'.length));
    try {
      const body = await opBody(req);
      rejectPlanOverrides(body);
      const goal = goals.getGoal(id);
      if (!goal) throw new HttpError(404, 'GOAL_NOT_FOUND');
      const current = planStore.currentForGoal(id);
      if (!current) throw new HttpError(404, 'PLAN_NOT_FOUND');
      if (current.version !== Number(body.expected_version)) {
        const error = new Error('the plan revision changed');
        error.code = 'PLAN_VERSION_MISMATCH';
        throw error;
      }
      const plan = planStore.createRevision({
        goal,
        steps: body.steps,
        capabilities: listCapabilities(),
        revisionOf: current,
      });
      bus.publish({ type: 'plan', phase: 'modified', goal_id: id, plan_id: plan.id, plan_version: plan.version });
      return sendJson(res, 201, { ...planProjection(plan, p), goal: goals.getGoal(id) });
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.code });
      return planFailure(res, error);
    }
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/plan/reject') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/plan/reject'.length));
    try {
      const body = await opBody(req);
      rejectPlanOverrides(body);
      const current = planStore.currentForGoal(id);
      if (!current) throw new HttpError(404, 'PLAN_NOT_FOUND');
      const plan = planStore.rejectPlan({ id: current.id, expectedVersion: body.expected_version, reason: body.reason || '', by: 'operator' });
      bus.publish({ type: 'plan', phase: 'rejected', goal_id: id, plan_id: plan.id, plan_version: plan.version });
      return sendJson(res, 200, planProjection(plan, p));
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.code });
      return planFailure(res, error);
    }
  }
  if (p.startsWith('/api/goals/') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length).split('/')[0]);
    const goal = goals.getGoal(id);
    if (!goal) return sendJson(res, 404, { error: 'GOAL_NOT_FOUND' });
    return sendJson(res, 200, { goal });
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/stop') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/stop'.length));
    try {
      const goal = goals.stopGoal(id, { reason: 'stopped by operator' });
      bus.publish({ type: 'goal', goal_id: id, phase: 'stopped' });
      return sendJson(res, 200, { goal });
    } catch (e) {
      return sendJson(res, 404, { error: e.code || 'GOAL_NOT_FOUND' });
    }
  }
  // PAUSE - a running goal ends at the NEXT attempt boundary with status
  // 'paused'; a model call already in flight finishes first. The existing /run
  // route resumes it. Operator-gated like the other goal mutations.
  if (p.startsWith('/api/goals/') && p.endsWith('/pause') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/pause'.length));
    try {
      await opBody(req);
      const goal = goals.pauseGoal(id, { reason: 'paused by operator' });
      bus.publish({ type: 'goal', goal_id: id, phase: 'paused' });
      return sendJson(res, 200, { goal, pause_boundary: 'next attempt' });
    } catch (e) {
      if (e instanceof HttpError) return sendJson(res, e.status, { error: e.code });
      if (e.code === 'GOAL_NOT_FOUND') return sendJson(res, 404, { error: e.code });
      if (e.code === 'GOAL_NOT_RUNNING') return sendJson(res, 409, { error: e.code });
      return sendJson(res, 400, { error: e.code || 'GOAL_PAUSE_FAILED', message: safeDetail(e) });
    }
  }
  if (p.startsWith('/api/goals/') && p.endsWith('/run') && req.method === 'POST') {
    const id = decodeURIComponent(p.slice('/api/goals/'.length, -'/run'.length));
    await opBody(req);
    const goal = goals.getGoal(id);
    if (!goal) return sendJson(res, 404, { error: 'GOAL_NOT_FOUND' });
    try {
      goals.assertPlanApproved(id);
    } catch (error) {
      return sendJson(res, 409, {
        error: error.code || 'PLAN_APPROVAL_REQUIRED',
        goal_id: id,
        detail: error.detail ?? null,
      });
    }
    if (goal.status === 'running') return sendJson(res, 200, { goal, already_running: true });
    // The loop runs in the BACKGROUND: the operator gets an answer now and
    // watches the goal progress instead of holding a request open for 30 min.
    goals.startGoal(id);
    bus.publish({ type: 'goal', goal_id: id, phase: 'started', objective: goal.objective });
    return sendJson(res, 202, { goal: goals.getGoal(id), started: true });
  }

  // ---- PLUGINS --------------------------------------------------------------
  // The free local extension surface. Listing and installing are ordinary
  // operations; TRUSTING a plugin is an operator decision and cannot carry a
  // standing grant, so it is taken through the operator route only.
  if (p === '/api/plugins' && req.method === 'GET') {
    const mgr = pluginManager();
    await mgr.load();
    return sendJson(res, 200, { plugins: mgr.list(), presets: mgr.presets(), policy: PLUGIN_CAPABILITY_POLICY });
  }
  if (p === '/api/plugins/install' && req.method === 'POST') {
    const body = await opBody(req);
    try {
      const mgr = pluginManager();
      await mgr.load();
      const list = await mgr.installBuiltIn(body?.id);
      return sendJson(res, 200, { ok: true, plugins: list });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: safeDetail(e) });
    }
  }
  if (p === '/api/plugins/scaffold' && req.method === 'POST') {
    const body = await opBody(req);
    try {
      const mgr = pluginManager();
      await mgr.load();
      const list = await mgr.scaffold(body?.id);
      return sendJson(res, 200, { ok: true, plugins: list });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: safeDetail(e) });
    }
  }
  if (p === '/api/plugins/trust' && req.method === 'POST') {
    const body = await opBody(req);
    try {
      const mgr = pluginManager();
      await mgr.load();
      const list = await mgr.setTrust(body?.id, body?.trusted === true);
      return sendJson(res, 200, { ok: true, plugins: list });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: safeDetail(e) });
    }
  }
  if (p === '/api/plugins/execute' && req.method === 'POST') {
    const body = await opBody(req);
    try {
      const mgr = pluginManager();
      await mgr.load();
      const result = await mgr.execute(body?.id, body?.payload || {}, { workspace: body?.workspace ?? null });
      return sendJson(res, 200, { ok: true, result });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: safeDetail(e) });
    }
  }

  // ---- GODOT: a shippable build --------------------------------------------
  // The operator route carries the OPERATOR's approval for a heavy build on
  // a degraded volume. That approval is out of band: the model cannot supply
  // it, and the model-facing capability below cannot either.
  if (p === '/api/godot/export' && req.method === 'POST') {
    const body = await opBody(req);
    try {
      const result = await godot.exportBuild({ ...body, approval: true });
      const code = result.ok ? 200 : 400;
      return sendJson(res, code, result);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: 'GODOT_EXPORT_FAILED', detail: safeDetail(e) });
    }
  }
  if (p === '/api/godot/presets' && req.method === 'GET') {
    try {
      return sendJson(res, 200, { presets: godot.listPresets(q.get('project')) });
    } catch (e) {
      return sendJson(res, 403, { ok: false, error: e?.code || 'PATH_REFUSED' });
    }
  }

  if (p === '/api/memory') {
    if (req.method === 'GET') {
      const form = q.get('form') || undefined;
      const query = q.get('q');
      const recs = query ? memory.retrieve(query, 20) : memory.allMemories(form, 200);
      return sendJson(res, 200, { count: recs.length, records: recs, skipped: memory.memorySkips() });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    return sendJson(res, 200, memory.addMemory(await readBody(req)));
  }
  // Withdraw a memory. Append-only: the bytes stay in the file and retrieval
  // drops the record, so no prompt can recall it again.
  if (p === '/api/memory/retract' && req.method === 'POST') {
    const body = await opBody(req);
    const out = memory.retract(body?.memory_id || body?.id, {
      form: body?.form || null,
      reason: body?.reason || null,
      actor: principalSubject(req),
    });
    const code = out.ok ? 200 : (out.error === 'NOT_FOUND' ? 404 : 400);
    return sendJson(res, code, out);
  }
  if (p === '/api/memory/helix' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('helix_status'));
  }
  if (p === '/api/memory/helix/recall' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('helix_recall', { query: q.get('q') || '', k: Number(q.get('k')) || 6, budget_tokens: Number(q.get('budget_tokens')) || 600 }));
  }
  if (p === '/api/memory/helix/sync' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('helix_sync', body));
  }

  if (p === '/api/journal' && req.method === 'GET') {
    return sendJson(res, 200, { entries: journal.recentJournal(14, 200) });
  }

  // THE MODEL'S TERMINAL FEED (slice 2): the recorded terminal_execute runs the
  // TERMINAL panel follows. Operator-only through the API wrapper; read-only.
  if (p === '/api/terminal/runs' && req.method === 'GET') {
    return sendJson(res, 200, listTerminalRuns({ after: Number(q.get('after')) || 0, limit: Number(q.get('limit')) || 50 }));
  }
  // THE TERMINALS (slice 3): the operator's own PTY sessions (the YOURS view).
  // Operator-only through the API wrapper. They live in the pty-sessions
  // registry behind an owner wall: the model's capabilities never enumerate
  // this list, and every id here answers the model SESSION_NOT_FOUND.
  if (p === '/api/terminals' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, { ok: true, sessions: listSessions('operator') });
  }
  if (p === '/api/terminals' && req.method === 'POST') {
    const body = await opBody(req);
    const opened = openSession({ owner: 'operator', shell: body.shell || 'pwsh', cwd: body.cwd, cols: body.cols, rows: body.rows });
    if (opened.ok) {
      try { record('operator-terminal-session', { action: 'open', id: opened.id, shell: opened.shell, cwd: opened.cwd }); } catch { /* ledger best-effort */ }
    }
    return sendJson(res, 200, opened);
  }
  if (p.startsWith('/api/terminals/')) {
    requireOperator(req);
    const rest = p.slice('/api/terminals/'.length);
    const slash = rest.indexOf('/');
    let id = slash < 0 ? rest : rest.slice(0, slash);
    try { id = decodeURIComponent(id); } catch { /* keep the raw segment */ }
    const verb = slash < 0 ? '' : rest.slice(slash + 1);
    if (verb === 'output' && req.method === 'GET') {
      const maxRaw = Number(q.get('maxChars'));
      return sendJson(res, 200, readSession(id, { owner: 'operator', after: Number(q.get('after')) || 0, maxChars: Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : undefined }));
    }
    if (verb === 'input' && req.method === 'POST') {
      const body = await opBody(req);
      return sendJson(res, 200, writeSession(id, { owner: 'operator', data: body.data }));
    }
    if (verb === 'resize' && req.method === 'POST') {
      const body = await opBody(req);
      return sendJson(res, 200, resizeSession(id, { owner: 'operator', cols: body.cols, rows: body.rows }));
    }
    if (verb === 'signal' && req.method === 'POST') {
      const body = await opBody(req);
      return sendJson(res, 200, signalSession(id, { owner: 'operator', name: body.name || 'ctrl-c' }));
    }
    if (verb === 'close' && req.method === 'POST') {
      await opBody(req);
      const closed = await closeSession(id, { owner: 'operator' });
      if (closed.ok) {
        try { record('operator-terminal-session', { action: 'close', id }); } catch { /* ledger best-effort */ }
      }
      return sendJson(res, 200, closed);
    }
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
    return sendJson(res, 200, await invokeOperatorApproved('scratchpad_write', await opBody(req)));
  }
  if (p === '/api/scratchpad/append' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('scratchpad_append', await opBody(req)));
  }
  if (p === '/api/scratchpad/clear' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('scratchpad_clear', await opBody(req)));
  }

  if (p === '/api/tasks') {
    if (req.method === 'GET') return sendJson(res, 200, { tasks: tasks.loadTasks() });
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    return sendJson(res, 200, tasks.addTask(await readBody(req)));
  }

  if (p === '/api/device' && req.method === 'GET') {
    return sendJson(res, 200, (await invoke('device_state', { fresh: q.get('fresh') === '1' })).result);
  }

  if (p === '/api/capabilities' && req.method === 'GET') {
    return sendJson(res, 200, { capabilities: listCapabilities() });
  }

  if (p === '/api/turn' && req.method === 'GET') {
    // The truth layer, read straight: is a turn running, and what phase is it
    // really in. `live` is always present, so nothing here can be read as
    // "the model is busy" when it is not.
    return sendJson(res, 200, turnState.snapshot());
  }

  if (p === '/api/dsh/state' && req.method === 'GET') {
    // The DSH tab's whole content: is the route live, and what is the
    // harness ACTUALLY doing right now - plan, goal, todos, agent team.
    //
    // Every value is read from the DSH store or from the specialist
    // adapter, which already fails closed. Nothing here is invented, and a
    // cell that is absent on disk is reported as ABSENT rather than as an
    // empty success.
    let routeStatus = null;
    try { routeStatus = dshAdapter.status(); } catch { routeStatus = null; }
    const sessionId = dshAdapter.sessionFor('ds-41');
    return sendJson(res, 200, projectDshState({ routeStatus, sessionId }));
  }

  // CIPHER / CLOUD - our own surface on our own harness.
  //
  // The route table is declarative and method-exact: a surface that asks
  // for a method the route does not serve gets NOTHING, never a silent
  // fallback. The legacy route above stays as history - it is the mined
  // integration, and its live consult evidence is still referenced by the
  // acceptance record.
  const cloudRoute = matchCloudRoute(p, req.method);
  if (cloudRoute) {
    const handler = cloudRouteHandlers[cloudRoute.id];
    if (!handler) throw new HttpError(404, 'CLOUD_ROUTE_UNBOUND');
    const payload = req.method === 'GET'
      ? await handler({ req, q })
      : await handler({ req, q, body: await opBody(req) });
    const reply = routeReplyFor(payload);
    return sendJson(res, reply.status, reply.body);
  }

  // CIPHER / LOCAL - the local tier's own entry point, on the same seam and
  // the same evidence. It is a separate table because the tiers are separate:
  // a local mission must never be answered from the cloud table, and the local
  // table carries no operator state at all.
  const localRoute = matchLocalRoute(p, req.method);
  if (localRoute) {
    const handler = localRouteHandlers[localRoute.id];
    if (!handler) throw new HttpError(404, 'LOCAL_ROUTE_UNBOUND');
    const payload = req.method === 'GET'
      ? await handler({ req, q })
      : await handler({ req, q, body: await opBody(req) });
    const reply = routeReplyFor(payload);
    return sendJson(res, reply.status, reply.body);
  }

  // ASSET 3D - the local image-to-3D bridge, on its own table: it is a
  // separate Python/PyTorch runtime, NOT the Covert Engine text engine, and
  // every call records an asset3d.generate receipt in the evidence ledger.
  const assets3dRoute = matchAssets3DRoute(p, req.method);
  if (assets3dRoute) {
    const handler = assets3dRouteHandlers[assets3dRoute.id];
    if (!handler) throw new HttpError(404, 'ASSETS3D_ROUTE_UNBOUND');
    const payload = req.method === 'GET'
      ? await handler({ req, q })
      : await handler({ req, q, body: await opBody(req) });
    const reply = routeReplyFor(payload);
    return sendJson(res, reply.status, reply.body);
  }

  // MODELSCOPE - anonymous public browser and installer. Operator routes on the
  // same session and CSRF rules as the rest of the surface; the installer
  // registers UNCERTIFIED models on E: or L: and never serves anything.
  const modelscopeRoute = matchModelScopeRoute(p, req.method);
  if (modelscopeRoute) {
    const handler = modelscopeRouteHandlers[modelscopeRoute.id];
    if (!handler) throw new HttpError(404, 'MODELSCOPE_ROUTE_UNBOUND');
    const payload = req.method === 'GET'
      ? await handler({ req, q })
      : await handler({ req, q, body: await opBody(req) });
    const reply = modelscopeReplyFor(payload);
    return sendJson(res, reply.status, reply.body);
  }

  // HUGGING FACE - the second catalogue source. Same rules: operator routes,
  // anonymous reads, installs registered UNCERTIFIED and never served.
  const huggingfaceRoute = matchHuggingFaceRoute(p, req.method);
  if (huggingfaceRoute) {
    const handler = huggingfaceRouteHandlers[huggingfaceRoute.id];
    if (!handler) throw new HttpError(404, 'HUGGINGFACE_ROUTE_UNBOUND');
    const payload = req.method === 'GET'
      ? await handler({ req, q })
      : await handler({ req, q, body: await opBody(req) });
    const reply = huggingfaceReplyFor(payload);
    return sendJson(res, reply.status, reply.body);
  }

  // SUBAGENTS - background task agents (R1). Operator-authenticated routes over
  // the same process-wide service the subagent_* capabilities use.
  if (p === '/api/subagents' && req.method === 'GET') {
    requireOperator(req);
    const svc = subagents();
    return sendJson(res, 200, { tasks: svc.list(), concurrency: svc.concurrency, recovered: svc.recovered });
  }
  if (p === '/api/subagents/spawn' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await spawnSubagent(body || {}));
  }
  if (p === '/api/subagents/status' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, { task: subagents().status(q.get('id')) });
  }
  if (p === '/api/subagents/output' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, { output: subagents().output(q.get('id')) });
  }
  if (p === '/api/subagents/wait' && req.method === 'GET') {
    requireOperator(req);
    const r = await subagents().wait(q.get('id'), { timeoutMs: Math.max(1, Math.min(120000, Number(q.get('timeout_ms')) || 30000)) });
    return sendJson(res, 200, { ...r, task: r.task || null });
  }
  if (p === '/api/subagents/stop' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await subagents().stop(body && body.id));
  }
  if (p === '/api/subagents/send' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await subagents().send(body && body.id, { message: body && body.message }));
  }
  // SUBAGENT SETTINGS - the operator's durable control surface. A setting is a
  // choice, not a launch flag; the running service takes a new concurrency at
  // once. Only these keys are accepted; anything else is refused by name.
  if (p === '/api/subagents/settings' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, subagentState());
  }
  if (p === '/api/subagents/settings' && req.method === 'POST') {
    const body = await opBody(req);
    const allowed = new Set(['enabled', 'concurrency', 'default_role', 'allowed_roles', 'max_runtime_ms']);
    if (Object.keys(body).some((key) => !allowed.has(key))) throw new HttpError(400, 'INVALID_SUBAGENT_SETTINGS_REQUEST');
    const next = writeSubagentSettings(body);
    subagents().setConcurrency(next.concurrency);
    return sendJson(res, 200, subagentState());
  }

  // MCP - the operator's own servers. Cipher adds no server on its own: only
  // these operator routes write CIPHER_HOME/mcp.json, and a server that cannot
  // start is reported with its reason.
  if (p === '/api/mcp' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, mcpState());
  }
  if (p === '/api/mcp/reload' && req.method === 'POST') {
    await opBody(req);
    const result = await mcpRefresh();
    return sendJson(res, result.ok ? 200 : 400, result.ok ? { ok: true, ...mcpState() } : { ok: false, error: result.error });
  }
  if (p === '/api/mcp/server' && req.method === 'POST') {
    const body = await opBody(req);
    const name = body && body.name ? String(body.name) : '';
    const written = mcpAddServer(name, body && body.server);
    if (!written.ok) return sendJson(res, 400, { ok: false, error: written.error, detail: written.detail || null });
    await mcpRefresh();
    return sendJson(res, 200, { ok: true, ...mcpState() });
  }
  if (p === '/api/mcp/remove' && req.method === 'POST') {
    const body = await opBody(req);
    const name = body && body.name ? String(body.name) : '';
    const written = mcpRemoveServer(name);
    if (!written.ok) return sendJson(res, 400, { ok: false, error: written.error, detail: written.detail || null });
    await mcpRefresh();
    return sendJson(res, 200, { ok: true, ...mcpState() });
  }

  // STANDARD OPERATING PROCEDURES - read-only: the operator authors them as
  // Markdown files in CIPHER_HOME/sops, and they load by context.
  if (p === '/api/sops' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, sopState());
  }

  // LIFECYCLE HOOKS - read-only: the operator authors them in hooks.json.
  if (p === '/api/hooks' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, hooksState());
  }

  if (p === '/api/engine' && req.method === 'GET') {
    const turn = turnState.snapshot();
    // A probe that aborts while this turn is live is a BUSY engine, not an
    // absent one. The projection cannot know that without being told.
    const health = await providerHealth({ turnLive: turn.live === true });
    // Remember what the engine says it loaded, so a turn can state whether that
    // model has evidence without probing the engine mid-inference.
    noteServingDigest(health?.model_identity?.sha256_observed ?? null);
    return sendJson(res, 200, {
      provider: providerName(),
      ...health,
      // Whether the model that is actually serving is described by measured
      // evidence. Unmeasured is a legal state; it is never a silent one.
      dossier: await describeServingModel({
        observedModelSha256: health?.model_identity?.sha256_observed ?? null,
      }),
      supervisor: providerSupervisorState(),
      // `live` + `phase` only. The face needs to know whether the brain is
      // working and how far in it is; it does not need the token receipt here.
      turns: { live: turn.live, phase: turn.phase },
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
  // HOLD: stop supervising the engine without stopping the daemon. The
  // platform stays up - the UI, the authority, the memory and the operator's
  // session all keep working - and the brain is honestly reported as absent
  // rather than being restarted into a loop that saturates the disk.
  if (p === '/api/engine/hold' && req.method === 'POST') {
    await opBody(req);
    stopProviderSupervisor();
    return sendJson(res, 200, {
      ok: true,
      held: true,
      note: 'the brain is parked. The platform stays up and the engine will not be restarted until it is released.',
      provider: providerName(),
      supervisor: providerSupervisorState(),
    });
  }
  if (p === '/api/engine/release' && req.method === 'POST') {
    await opBody(req);
    startProviderSupervisor();
    return sendJson(res, 200, {
      ok: true,
      held: false,
      note: 'the brain is being brought back.',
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
    const action = q.get('action');
    let entry;
    try {
      entry = recordDroidAction(action);
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: error?.code || 'DROID_ACTION_REFUSED', action: action ?? null });
    }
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
    // A refusal is not a success: jpost() treats a 200 as accepted, so the
    // deck re-rendered as though the action had happened.
    return sendJson(res, 400, { ok: false, error: 'UNKNOWN_ACTION', action: action ?? null });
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

  if (p === '/api/workshop/project-status' && req.method === 'GET') {
    return sendJson(res, 200, commission.getProjectStatusSnapshot());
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
  // is class-1: an authenticated operator-originated call reaches this route, and the
  // capability can never assign, grant, or reassign anything.
  if (p === '/api/mesh/state' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('worker_mesh_state'));
  }
  if (p === '/api/mesh/report' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('worker_mesh_report', await opBody(req)));
  }

  // Graceful shutdown, operator-originated only (loopback server + authentication).
  // Lets the service prove a clean-stop path instead of only forceful kills.
  if (p === '/api/shutdown' && req.method === 'POST') {
    await opBody(req);
    sendJson(res, 200, { ok: true, note: 'Cipher recording state and going quiet.' });
    const hard = setTimeout(() => { writeShutdownState('forced_exit'); process.exit(0); }, SHUTDOWN_FORCE_EXIT_MS);
    setTimeout(() => { void shutdownCipher(); }, 250);
    if (hard.unref) hard.unref();
    return undefined;
  }

  if (p === '/api/vision/mode') {
    // GET returns the plain mode string; POST returns the full capability envelope.
    if (req.method === 'GET') {
      requireOperator(req);
      const r = await invokeOperatorApproved('vision_mode');
      return sendJson(res, 200, { mode: r?.result?.mode ?? r?.result ?? r ?? 'OFF' });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    const { mode } = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('vision_mode', { mode }));
  }
  if (p === '/api/vision/capture' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved(body.window ? 'vision_capture_window' : 'vision_capture_screen'));
  }
  if (p === '/api/vision/inspect' && req.method === 'POST') {
    const body = await readBody(req);
    const cap = body.path ? { path: body.path } : {};
    return sendJson(res, 200, await invoke(body.path ? 'vision_inspect_image' : 'vision_inspect_screen', { ...cap, question: body.question }));
  }

  // Desktop (structured UIA). Read routes remain governed separately;
  // Mutating or capturing desktop actions require an authenticated operator
  // request and then still cross Authority inside invokeOperatorApproved().
  // Games — registry-driven adapter catalog (read-only projections).
  if (p === '/api/games/catalog') {
    return sendJson(res, 200, await gamesCatalog({ android: q.get('android') === '1' }));
  }
  if (p.startsWith('/api/games/adapter/') ) {
    return sendJson(res, 200, await gamesAdapter(p.slice('/api/games/adapter/'.length)));
  }

  if (p === '/api/desktop/status') return sendJson(res, 200, await invoke('desktop_status'));
  if (p === '/api/desktop/apps') return sendJson(res, 200, await invoke('desktop_apps'));
  if (p === '/api/desktop/inspect' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_inspect', await opBody(req)));
  if (p === '/api/desktop/find' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_find', await opBody(req)));
  if (p === '/api/desktop/read' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_read', await opBody(req)));
  if (p === '/api/desktop/wait' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_wait', await opBody(req)));
  if (p === '/api/desktop/invoke' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_invoke', await opBody(req)));
  if (p === '/api/desktop/setValue' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_set_value', await opBody(req)));
  if (p === '/api/desktop/capture' && req.method === 'POST') return sendJson(res, 200, await invokeOperatorApproved('desktop_capture', await opBody(req)));

  if (p === '/api/voice/profile') {
    if (req.method === 'GET') {
      requireOperator(req);
      return sendJson(res, 200, await invokeOperatorApproved('voice_profile'));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    return sendJson(res, 200, await invokeOperatorApproved('voice_profile', await opBody(req)));
  }
  if (p === '/api/voice/speak' && req.method === 'POST') {
    const { text } = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('voice_speak', { text }));
  }
  if (p === '/api/voice/stop' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('voice_stop'));
  }
  if (p === '/api/voice/live') {
    if (req.method === 'GET') {
      requireOperator(req);
      return sendJson(res, 200, await invoke('voice_live_status'));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' }); }
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('voice_live_set', { on: body?.on === true }));
  }
  if (p === '/api/voice/turn' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('voice_spoken_turn', body || {}));
  }

  if (p === '/api/audio/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('audio_status'));
  }
  if (p === '/api/audio/mode' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('audio_mode', body));
  }
  if (p === '/api/audio/devices' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('audio_devices'));
  }
  if (p === '/api/audio/device' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('audio_set_device', body));
  }
  if (p === '/api/audio/listen' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('audio_listen_once', body));
  }
  if (p === '/api/audio/cancel' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('audio_cancel'));
  }

  if (p === '/api/camera/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('camera_status'));
  }
  if (p === '/api/camera/enable' && req.method === 'POST') {
    await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('camera_enable'));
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
    return sendJson(res, 200, await invokeOperatorApproved('adb_logcat', await opBody(req)));
  }
  if (p === '/api/adb/screenshot' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_screenshot', await opBody(req)));
  }
  if (p === '/api/adb/install' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_install_apk', await opBody(req)));
  }
  if (p === '/api/adb/uninstall' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_uninstall', await opBody(req)));
  }
  if (p === '/api/adb/package' && req.method === 'POST') {
    return sendJson(res, 200, await invoke('adb_package_info', await readBody(req)));
  }
  if (p === '/api/adb/shell' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_shell', await opBody(req)));
  }
  if (p === '/api/adb/pull' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_pull', await opBody(req)));
  }
  if (p === '/api/adb/push' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_push', await opBody(req)));
  }
  if (p === '/api/adb/storage' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('adb_storage'));
  }
  if (p === '/api/adb/open' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_open_activity', await opBody(req)));
  }
  if (p === '/api/adb/reboot' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('adb_reboot', await opBody(req)));
  }

  if (p === '/api/browser/status' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('browser_status'));
  }
  if (p === '/api/browser/open' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('browser_open', await opBody(req)));
  }
  if (p === '/api/browser/search' && req.method === 'POST') {
    return sendJson(res, 200, await invokeOperatorApproved('browser_search', await opBody(req)));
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
    return sendJson(res, 200, await invokeOperatorApproved('doc_create', await opBody(req)));
  }

  if (p === '/api/authority') {
    if (req.method === 'GET') {
      return sendJson(res, 200, { grants: authority.grants(), recent: authority.recentDecisions(50) });
    }
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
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
  // PROBE PERMISSION - the operator's hand. A permission is keyed on the
  // artifact, the environment and the battery digest, so it is re-asked when
  // any of them changes and never because a new session started. Nothing here
  // may grant on the model's behalf: every route is operator-authenticated.
  if (p === '/api/dossier/permissions' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, { permissions: dossierPermissionStore().read().entries });
  }
  if (p === '/api/dossier/permission' && req.method === 'POST') {
    const body = await opBody(req);
    const hex64 = /^[a-f0-9]{64}$/;
    if (!hex64.test(String(body.artifact_profile_id || '')) || !hex64.test(String(body.env_key || ''))) {
      throw new HttpError(400, 'PERMISSION_KEY_INVALID: artifact_profile_id and env_key must be 64-hex');
    }
    if (body.battery_digest !== undefined && body.battery_digest !== null && !hex64.test(String(body.battery_digest))) {
      throw new HttpError(400, 'PERMISSION_BATTERY_DIGEST_INVALID');
    }
    const entry = dossierPermissionStore().grant({
      artifactProfileId: body.artifact_profile_id,
      envKey: body.env_key,
      batteryDigest: body.battery_digest ?? null,
      scope: typeof body.scope === 'string' ? body.scope : 'probe',
      ttlMs: Number.isFinite(Number(body.ttl_ms)) && Number(body.ttl_ms) > 0 ? Number(body.ttl_ms) : null,
      authority: 'operator',
    });
    return sendJson(res, 200, { ok: true, entry });
  }
  if (p === '/api/dossier/permission/revoke' && req.method === 'POST') {
    const body = await opBody(req);
    const removed = dossierPermissionStore().revoke(String(body.key || ''));
    return sendJson(res, 200, { ok: removed, key: body.key ?? null });
  }
  // ---- the skill mount ------------------------------------------------------
  // Every skill the mount can see is listed; a body is returned only for bytes
  // the operator reviewed. Recording a review is an operator action.
  // THE RELIABILITY SCOREBOARD (ranked change #10): what the recorded turns can
  // prove about tool calls, failures and recoveries. A field no turn carries is
  // UNKNOWN, never zero.
  if (p === '/api/harness/scoreboard' && req.method === 'GET') {
    requireOperator(req);
    const limit = Math.max(1, Math.min(1000, Number(q.get('limit')) || 200));
    return sendJson(res, 200, { ok: true, ...buildScoreboard(recentChatTurns(limit)) });
  }
  // ---- local image generation ----------------------------------------------
  // Read-only: whether the diffusion runtime and its three components are on
  // disk. The record itself is written by src/capabilities/image-generate.mjs.
  if (p === '/api/image/status' && req.method === 'GET') {
    requireOperator(req);
    return sendJson(res, 200, await imageGenerate.status());
  }
  if (p === '/api/skills' && req.method === 'GET') {
    const skills = skillsMount.listMountedSkills({ query: q.get('q') });
    return sendJson(res, 200, { count: skills.length, roots: skillsMount.configuredRoots(), skills });
  }
  if (p === '/api/skills/review' && req.method === 'POST') {
    const body = await opBody(req);
    const result = skillsMount.reviewMountedSkill({
      name: body?.name ?? null,
      root: body?.root ?? null,
      by: principalSubject(req) || 'operator',
      note: body?.note ?? null,
    });
    return sendJson(res, result.ok ? 200 : 404, result);
  }
  if (p === '/api/authority/grant' && req.method === 'POST') {
    // AN OPERATOR-INTENT ROUTE. Only the authenticated operator may record a
    // standing grant; a guest session must never be able to grant itself power.
    const body = await opBody(req);
    const capability = listCapabilities().find(c => c.name === body.name);
    if (!capability || Object.keys(body).some(k => !['name', 'scope', 'note'].includes(k)) ||
      (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 500))) throw new HttpError(400, 'INVALID_GRANT');
    if ((body.scope ?? 'standing') !== 'standing' || authority.classify(body.name, capability.class) === 2) throw new HttpError(400, 'INVALID_GRANT_SCOPE');
    return sendJson(res, 200, authority.grant(body.name, { scope: 'standing', by: 'operator', note: body.note }));
  }
  if (p === '/api/authority/revoke' && req.method === 'POST') {
    // AN OPERATOR-INTENT ROUTE, like the grant beside it.
    const body = await opBody(req);
    if (typeof body.name !== 'string' || !/^[a-z][a-z0-9_]{1,79}$/.test(body.name) ||
      Object.keys(body).some(k => !['name', 'scope'].includes(k)) ||
      (body.scope !== undefined && body.scope !== 'standing')) throw new HttpError(400, 'INVALID_REVOKE');
    return sendJson(res, 200, authority.revoke(body.name, body.scope));
  }

  if (p === '/api/chat/history' && req.method === 'GET') {
    return sendJson(res, 200, { turns: recentChatTurns(Number(q.get('limit') || 20)) });
  }

  // SCANNING PAIRING - one-scan device pairing, the operator's ask ("I don't
  // want to have to do all this shit"). The PC renders a QR; the tablet's
  // camera scans it and the Cipher app deep-links (cipher-pair://) into a
  // paired state. NOTHING is typed on the tablet.
  //
  // The QR carries a single-use, short-lived GRANT (src/pairing.mjs) - never
  // the operator's standing credential. A QR is a photographable artefact, so a
  // captured picture must be cheap. Delivered screen-to-camera instead of by
  // hand. The
  // transport is loopback-only, and ?usb=1 sets an adb forward so the
  // tablet's traffic rides the USB CABLE (127.0.0.1 on the tablet maps to
  // this daemon) - no tunnel, no LAN surface, still physically local.
  // Operator-only by construction: guests are refused at the transport for
  // everything but chat, and the offer is a CSRF-protected POST, so merely
  // reaching the port mints nothing. Residual exposure is stated honestly:
  // while the forward is active, an app on the TABLET could probe the daemon
  // port on its own 127.0.0.1 - but a grant is worth one session, once, for
  // five minutes, and the standing credential is never drawn into a picture.
  // Minting a credential is never a safe method: a GET cannot carry the CSRF
  // proof, so the offer is POST-only and says so instead of 404-ing.
  if (p === '/api/pairing/offer' && req.method === 'GET') {
    throw new HttpError(405, 'PAIRING_OFFER_REQUIRES_POST');
  }
  if (p === '/api/pairing/offer' && req.method === 'POST') {
    if (!dependencies.pairingGrants) return sendJson(res, 200, { available: false, reason: 'PAIRING_GRANTS_NOT_CONFIGURED' });
    let forwarded = false;
    let forward_reason = null;
    if (q.get('usb') === '1') {
      const adbPath = ['E:/Android/Sdk/platform-tools/adb.exe', 'adb'].find((c) => fs.existsSync(c));
      if (!adbPath) forward_reason = 'ADB_NOT_FOUND on this PC';
      else {
        const r = spawnSync(adbPath, ['forward', `tcp:${PORT}`, `tcp:${PORT}`], { encoding: 'utf8', timeout: 8000, windowsHide: true });
        forwarded = r.status === 0;
        if (!forwarded) forward_reason = String(r.stderr || r.stdout || 'ADB_FORWARD_FAILED - is the tablet plugged in?').trim().slice(0, 140);
      }
    }
    if (!forwarded) {
      return sendJson(res, 200, {
        available: false,
        reason: forward_reason || 'NO_USB_FORWARD - plug the tablet in by USB, then reload this page',
      });
    }
    // The tablet-local loopback address: over the USB cable, no tunnel.
    const address = `http://127.0.0.1:${PORT}`;
    let issued;
    try { issued = dependencies.pairingGrants.issue(); }
    catch (error) {
      if (!Object.values(PAIRING_REFUSALS).includes(error?.code)) throw error;
      return sendJson(res, 200, { available: false, reason: error.code });
    }
    // The wire shape is unchanged for the tablet: only the value in t= is a
    // grant now, and the daemon no longer reads the operator token at all.
    const payload = pairingPayload({ address, grant: issued.grant });
    let qr = null;
    try {
      // The machine already carries a MIT-licensed qrcode package (npm 1.5.4
      // under openclaw's tree); loaded by absolute path, the same law as
      // playwright-core. Missing -> honest UNAVAILABLE, never a fake code.
      const QR = createRequire(import.meta.url)('E:/nodejs/node-v26.4.0-win-x64/node_modules/openclaw/node_modules/qrcode');
      qr = await QR.toDataURL(payload, { margin: 1, width: 512, color: { dark: '#03080e', light: '#e6f6fb' } });
    } catch {
      return sendJson(res, 200, { available: false, reason: 'QR_LIB_UNAVAILABLE - the machine qrcode package was not found' });
    }
    return sendJson(res, 200, { available: true, address, forwarded: true, expires: issued.expires, qr });
  }

  if (p === '/api/chat/cancel' && req.method === 'POST') {
    const body = await opBody(req);
    const token = typeof body?.token === 'string' && body.token.trim()
      ? body.token.trim()
      : (typeof body?.turn_token === 'string' && body.turn_token.trim() ? body.turn_token.trim() : null);
    const result = dependencies.turnCancel.cancel({ token });
    if (!result.ok) {
      return sendJson(res, result.status || 409, {
        error: result.error || 'NO_LIVE_TURN',
        detail: result.detail || null,
        live: result.live ?? dependencies.turnCancel.size(),
      });
    }
    return sendJson(res, 200, {
      ok: true,
      cancelled: true,
      token: result.token,
      remaining: result.remaining,
    });
  }

  if (p === '/api/chat' && req.method === 'POST') {
    const body = await readBody(req);
    // ONE VALIDATOR FOR /api/chat, shared with the transport gate: a new body
    // key is added in validateChatRequest once and both call sites agree.
    const validated = validateChatRequest(body);
    if (!validated.ok) return sendJson(res, validated.status, { error: validated.code, ...validated.extra });
    const { message, delivery, mode: chatMode } = validated;
    // STEER VERSUS QUEUE. While a turn is live, an incoming message must say
    // which it is. The platform does not choose for the operator: a message
    // that reached the wrong place is worse than a message that waited.
    const deliveryResult = conversationAffordances.deliverForTurn({ text: message, mode: delivery || null });
    if (!deliveryResult.ok) {
      return sendJson(res, 409, {
        error: deliveryResult.reason || 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE',
        delivery_modes: [conversationAffordances.DELIVERY.STEER, conversationAffordances.DELIVERY.QUEUED],
        detail: 'A message that arrives while a turn is live must either steer that turn or wait for it.',
      });
    }
    if (deliveryResult.delivery === conversationAffordances.DELIVERY.STEER
      || deliveryResult.delivery === conversationAffordances.DELIVERY.QUEUED) {
      // The message did NOT start a turn. It reached the running turn or it is
      // waiting for it, and it says which.
      return sendJson(res, 202, {
        ok: true,
        delivery: deliveryResult.delivery,
        id: deliveryResult.id ?? null,
        detail: deliveryResult.delivery === conversationAffordances.DELIVERY.STEER
          ? 'The message steers the running turn.'
          : 'The message is queued and will be delivered when the running turn closes.',
      });
    }
    bus.state('thinking');
    setDroidPresence('thinking', 'working on it');
    const trace = new ExecutionTrace({ publish: (event) => bus.publish(event) });
    trace.add('turn.started', { status: 'accepted' });
    trace.progress('Cipher accepted the request and is handing it to the router.', {
      stage: 'request-routing', status: 'running',
    });
    const turnToken = conversationAffordances.beginTurn().token;
    const turnController = new AbortController();
    dependencies.turnCancel.register(turnToken, turnController, { operator: true });
    let out;
    let closed = null;
    try {
      out = await handleMessage(message, {
        executionTrace: trace,
        turnToken,
        chatMode: chatMode || undefined,
        signal: turnController.signal,
      });
    } finally {
      dependencies.turnCancel.finish(turnToken);
      // The turn is over. Anything queued is delivered now - after the turn,
      // never during it - and a steer the model never read is reported.
      closed = conversationAffordances.endTurn({ outcome: out && out.failure ? 'fault' : 'ok', token: turnToken });
      if (out && typeof out === 'object') {
        out.delivery = {
          queued_delivered: closed.delivered.length,
          queued: closed.delivered.map((d) => ({ id: d.id, delivered_after_turn: true })),
          steers_not_seen: closed.steers_not_seen.length,
        };
      }
    }
    // A QUEUED MESSAGE IS DELIVERED, AND THEN IT IS ANSWERED. The queue is not
    // a graveyard: the message waited for the turn to close, and now it runs
    // as its own turn. Each queued turn is announced and closed like any other.
    const queuedTurns = [];
    for (const queued of (closed && closed.delivered ? closed.delivered : [])) {
      const queuedTrace = new ExecutionTrace({ publish: (event) => bus.publish(event) });
      queuedTrace.add('turn.started', { status: 'accepted', delivery: 'queued', id: queued.id });
      const queuedToken = conversationAffordances.beginTurn().token;
      const queuedController = new AbortController();
      dependencies.turnCancel.register(queuedToken, queuedController, { operator: true });
      let queuedOut = null;
      try {
        queuedOut = await handleMessage(queued.text, {
          executionTrace: queuedTrace,
          turnToken: queuedToken,
          chatMode: chatMode || undefined,
          signal: queuedController.signal,
        });
      } finally {
        dependencies.turnCancel.finish(queuedToken);
        conversationAffordances.endTurn({ outcome: queuedOut && queuedOut.failure ? 'fault' : 'ok', token: queuedToken });
      }
      queuedTurns.push({
        id: queued.id,
        message: queued.text,
        reply: queuedOut && typeof queuedOut === 'object' ? (queuedOut.reply ?? null) : null,
        state: queuedOut && typeof queuedOut === 'object' ? (queuedOut.state ?? null) : null,
        failure: queuedOut && typeof queuedOut === 'object' ? (queuedOut.failure ?? null) : null,
      });
    }
    if (out && typeof out === 'object' && queuedTurns.length) {
      out.delivery.queued_turns = queuedTurns;
    }
    bus.state(out.state || 'idle');
    setDroidPresence(out.state || 'idle', out.state === 'concerned' ? 'blocked' : null);
    // The turn says whether the model that answered has measured evidence. An
    // unmeasured model is allowed to answer; it is never allowed to answer
    // silently.
    if (out && typeof out === 'object') {
      out.evidence = await describeServingModel({ observedModelSha256: lastServingDigest() });
    }
    return sendJson(res, 200, out);
  }

  // THE CONVERSATION AFFORDANCES. A side chat, a manual compact and a fork
  // are operator acts on the conversation, so each one is approved.
  if (p === '/api/session/affordances' && req.method === 'GET') {
    return sendJson(res, 200, await invoke('conversation_affordances'));
  }
  if (p === '/api/session/side-chat' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('conversation_side_chat', { text: body?.text ?? '' }));
  }
  if (p === '/api/session/compact' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('conversation_compact', { requestedBy: body?.requestedBy ?? 'operator' }));
  }
  if (p === '/api/session/fork' && req.method === 'POST') {
    const body = await opBody(req);
    return sendJson(res, 200, await invokeOperatorApproved('conversation_fork', { at: body?.at ?? null, id: body?.id ?? null }));
  }

  if (p === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    // The hello frame carries the turn snapshot, so a page that opens mid
    // turn is immediately truthful instead of waiting for the next event.
    res.write(`data: ${JSON.stringify({ type: 'hello', ts: new Date().toISOString(), turn: turnState.snapshot() })}\n\n`);
    const onEvent = (e) => { if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(e)}\n\n`); };
    bus.on('event', onEvent);
    const ka = setInterval(() => res.write(': keepalive\n\n'), 20000);
    res.on('close', () => {
      clearInterval(ka);
      bus.off('event', onEvent);
    });
    return undefined;
  }

  return sendJson(res, 404, { error: 'NOT_FOUND', path: p });
}

export function createCovertOperatorApi({ covertStatus = createCovertStatusService(), pairingGrants = null, turnCancel = createTurnCancelRegistry() } = {}) {
  if (!covertStatus || typeof covertStatus.getStatus !== 'function') throw new TypeError('INVALID_COVERT_STATUS_SERVICE');
  if (!turnCancel || typeof turnCancel.cancel !== 'function') throw new TypeError('INVALID_TURN_CANCEL_REGISTRY');
  return (req, res, url) => api(req, res, url, { covertStatus, pairingGrants, turnCancel });
}

export function createServer(options = {}) {
  planDraftChat = typeof options.planDraftChat === 'function' ? options.planDraftChat : null;
  const access = options.access ?? new HttpAccess({ operatorToken: ensureHttpToken(CIPHER_HOME) });
  // SILENT SAME-DEVICE ORIGINS (operator law 2026-11-21): configured via
  // CIPHER_SILENT_ORIGINS (comma-separated exact origins, e.g. the daemon's
  // own UI origin and pinned platform extension origins). Empty/unset keeps
  // behavior byte-identical to before. Activation = operator-authorized restart.
  const silentOrigins = Array.isArray(options.silentOrigins)
    ? options.silentOrigins
    : String(process.env.CIPHER_SILENT_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  // SAME-DEVICE SILENT BOOTSTRAP (operator law 2026-11-21, reaffirmed
  // 2026-11-24): a browser navigating to the daemon's own origin gets an
  // operator session with NO pairing ritual - no token, no QR, no ceremony.
  // The daemon binds loopback only (LOOPBACK_BIND_REQUIRED in startServer),
  // so "same device" is a property of the bind, not of a guess. Set
  // CIPHER_SAME_DEVICE_BOOTSTRAP=0 to turn it off.
  const sameDeviceBootstrap = options.sameDeviceBootstrap !== undefined
    ? options.sameDeviceBootstrap
    : !/^(0|false|no|off)$/i.test(String(process.env.CIPHER_SAME_DEVICE_BOOTSTRAP ?? '1'));
  // PAIRING GRANTS: one table per server, so two daemons in one process never
  // share a grant. The offer route mints into it and the transport redeems from
  // it; a caller that supplies its own operatorApi gets no offer at all.
  const pairingGrants = options.pairingGrants ?? new PairingGrants();
  const operatorApi = options.operatorApi ?? createCovertOperatorApi({ covertStatus: options.covertStatus, pairingGrants });
  const server = createAuthenticatedServer({ ...options, silentOrigins, sameDeviceBootstrap, pairingGrants, access, host: HOST, port: PORT, operatorApi, serveStatic });
  // The telemetry probe is ONE long-lived typeperf child owned by the module, not by
  // this server. Its piped stdout and stderr keep the HOST process alive after the
  // listener closes, so an embedded server that only closed its socket could finish
  // its work and never exit. Closing the server now stops the probe; readSignals()
  // restarts it on demand, so a second server in the same process heals itself.
  server.on('close', () => { stopTelemetry(); });
  // SCHEDULED TASKS: the runner ticks while the daemon runs (unref'd timers, so
  // it never keeps a test process alive). CIPHER_SCHEDULER=0 disables it.
  if (options.scheduler !== false && !/^(0|false|no|off)$/i.test(String(process.env.CIPHER_SCHEDULER ?? '1'))) {
    schedules.startScheduler({ execute: runScheduledTask });
  }
  server.on('close', () => { try { schedules.stopScheduler(); } catch { /* best effort */ } });
  // The operator's MCP servers connect in the background, so a slow or broken
  // server never delays the daemon; every child is closed when the process exits.
  if (options.mcp !== false) startMcp();
  // LIFECYCLE HOOKS - SessionStart, once, at boot. Fire-and-forget: a hook
  // never delays the daemon.
  try {
    const cfg = readHooks();
    if (cfg.handlers.length) {
      runHooks(handlersFor(cfg, 'SessionStart'), { event: 'SessionStart', home: CIPHER_HOME, cwd: process.cwd(), at: new Date().toISOString() }).catch(() => {});
    }
  } catch { /* a hook never breaks boot */ }
  return server;
}

export function startServer() {
  if (!['127.0.0.1', '::1', 'localhost'].includes(HOST)) throw new Error('LOOPBACK_BIND_REQUIRED');
  const server = createServer();
  return new Promise((resolve, reject) => {
    // Without an error handler, a bind failure (EADDRINUSE) leaves the
    // promise unsettled and the daemon alive but not listening — a silent
    // failure that looks like a hang.
    server.once('error', (err) => reject(err));
    server.listen(PORT, HOST, () => resolve({ server, url: `http://${HOST}:${PORT}/` }));
  });
}
