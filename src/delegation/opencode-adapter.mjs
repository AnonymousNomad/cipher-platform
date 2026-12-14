import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

// Independent specialist-session adapter.
//
// Uses the installed opencode CLI in a NEW process and NEW session. It never
// passes --continue/--session, never attaches to an existing worker, and never
// touches the current ZCode session. The child runs in the task's isolated
// workspace with an explicit model. A pending task is not "dispatched" until a
// real session id is observed.

const EXE_CANDIDATES = [
  process.env.CIPHER_OPENCODE_EXE,
  'E:/nodejs/node-v26.4.0-win-x64/node_modules/.opencode-ai-3SSEl1GE/bin/opencode.exe',
  'E:/nodejs/node-v26.4.0-win-x64/opencode.cmd',
];

const MODELS = {
  // Free routes observed with cost=0 during adapter qualification.
  'glm-zcode': process.env.CIPHER_DELEGATION_GLM_MODEL || 'opencode/glm-5.3-flash-free',
  deepseek: process.env.CIPHER_DELEGATION_DEEPSEEK_MODEL || 'opencode/deepseek-v4.1-flash-free',
  // MiniMax's paid route is not auto-selected. An operator may configure an
  // approved model explicitly; otherwise the task remains pending.
  minimax: process.env.CIPHER_DELEGATION_MINIMAX_MODEL || null,
};

export function executable() {
  for (const p of EXE_CANDIDATES.filter(Boolean)) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* not here */ }
  }
  return null;
}

export function modelFor(specialist) {
  return MODELS[String(specialist || '').toLowerCase()] || null;
}

/**
 * WHERE THE INFERENCE ACTUALLY GOES.
 *
 * The task permission record used to say `network: NONE`, and that was
 * AMBIGUOUS to the point of being misleading: it governs the specialist's
 * TOOLS, not the model's own inference request. MEASURED (2026-11-18): a live
 * specialist session opens HTTPS/443 to Cloudflare-hosted endpoints
 * (2606:4700::/32, 2600:1404::/32, 2600:1901::/32) plus loopback. The
 * inference is therefore NOT offline execution, and no receipt may describe it
 * as such.
 *
 * The five things are now distinct:
 *   1. filesystem permissions        - WORKSPACE_ONLY
 *   2. tool network permissions      - NONE (the specialist's own tools)
 *   3. inference-provider egress     - DECLARED, per route, here
 *   4. prohibited destinations        - every external destination that is
 *                                      not the authorised inference provider
 *   5. cost and spending authorisation - NO_PAID_PROVIDER_WITHOUT_APPROVED_BUDGET
 */
export function providerFor(model) {
  const m = String(model || '').trim();
  const provider = m.includes('/') ? m.split('/')[0] : null;
  if (!provider) return null;
  // The operator's own OpenCode configuration may point a provider at a
  // different gateway. The built-in `opencode` provider is the Zen gateway;
  // `gmi-cloud` is the operator's configured endpoint in opencode.jsonc.
  const configured = { 'gmi-cloud': 'https://api.gmi-serving.com/v1' };
  return {
    provider,
    route: m,
    transport: 'HTTPS',
    gateway: configured[provider] || 'opencode zen gateway (provider-managed HTTPS endpoint)',
    note: 'the model request itself reaches this provider; the specialist\'s own tools have no network',
  };
}

// The MODEL REGISTRY, cached.
//
// MEASURED (2026-11-18): the adapter reported `glm-zcode` as AVAILABLE while
// its route `opencode/glm-5.3-flash-free` no longer existed in the registry.
// The executable existed, so the old check passed, and the operator was told a
// dead route was live. Availability now means "the executable exists AND the
// mapped route is still published".
//
// The registry is read from the opencode CLI, so it is cached: a check must not
// cost a subprocess on every dispatch, and it must not widen network access
// beyond the one call the CLI already makes.
const ROUTE_TTL_MS = 10 * 60 * 1000;
// A FAILED READ IS CACHED TOO, FOR A SHORTER TIME.
//
// MEASURED 2026-12-02: the registry read that FAILED did not update the
// cache timestamp, so every route read re-ran the subprocess. One read of
// the route table cost about 15 seconds and six spawned processes, and a
// surface that polls every five seconds was permanently behind. A failure
// is a fact about the registry as well, so it is cached for a minute.
// A forced fresh read is still available through { fresh: true }, and the
// dispatch path fails closed on UNKNOWN either way.
const ROUTE_FAILURE_TTL_MS = 60 * 1000;
// The registry read is a local CLI call, not a network call. Three minutes
// of blocking was never a bound anyone could wait for; a minute is still
// generous next to the two seconds it actually takes.
const ROUTE_READ_TIMEOUT_MS = 60 * 1000;
let _routes = null;
let _routesAt = 0;
let _routesFailedAt = 0;

export function availableRoutes({ fresh = false } = {}) {
  if (!fresh && _routes && Date.now() - _routesAt < ROUTE_TTL_MS) return _routes;
  if (!fresh && !_routes && _routesFailedAt && Date.now() - _routesFailedAt < ROUTE_FAILURE_TTL_MS) return null;
  const exe = executable();
  if (!exe) { _routes = null; _routesFailedAt = Date.now(); return null; }
  try {
    const r = spawnSync(exe, ['models'], { encoding: 'utf8', timeout: ROUTE_READ_TIMEOUT_MS, windowsHide: true });
    const text = String(r.stdout || '');
    if (r.status !== 0 || !text.trim()) { _routes = null; _routesFailedAt = Date.now(); return null; }
    _routes = new Set(
      text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes('/')),
    );
    _routesAt = Date.now();
    _routesFailedAt = 0;
  } catch {
    _routes = null;
    _routesFailedAt = Date.now();
  }
  return _routes;
}

/**
 * Is a mapped model route still published?
 *
 * `unknown` is a real answer and is NOT 'false': if the registry could not be
 * read, the route is UNKNOWN, and the caller must decide. Treating unknown as
 * available would repeat the defect; treating it as unavailable would take the
 * specialist offline whenever the registry is slow. The caller fails closed on
 * UNKNOWN for a DISPATCH and reports it honestly.
 */
export function routeAvailability(model, { routes: suppliedRoutes } = {}) {
  const m = String(model || '').trim();
  if (!m) return { state: 'UNMAPPED', known: false };
  const mapped = Object.values(MODELS).filter(Boolean).includes(m);
  const routes = suppliedRoutes === undefined ? availableRoutes() : suppliedRoutes;
  if (!routes) {
    // A route this adapter does not publish is UNPUBLISHED even when the
    // external registry is down. A mapped route is UNKNOWN instead: its live
    // availability cannot be proven, and dispatch must still fail closed.
    return mapped
      ? { state: 'UNKNOWN', known: false, reason: 'MODEL_REGISTRY_UNREADABLE' }
      : { state: 'UNPUBLISHED', known: true, reason: 'MODEL_ROUTE_UNMAPPED' };
  }
  if (routes.has(m)) return { state: 'PUBLISHED', known: true };
  return { state: 'UNPUBLISHED', known: true, reason: 'MODEL_ROUTE_UNAVAILABLE' };
}

export function status() {
  const exe = executable();
  const specialists = Object.fromEntries(Object.entries(MODELS).map(([k, v]) => {
    if (!v) return [k, { model: null, state: 'UNMAPPED', known: true }];
    const a = routeAvailability(v);
    return [k, { model: v, state: a.state, known: a.known, reason: a.reason || null }];
  }));
  const live = Object.values(specialists).filter((s) => s.state === 'PUBLISHED').length;
  return {
    available: !!exe && live > 0,
    executable: exe,
    interface: 'opencode run --pure --dir <workspace> --model <model> --title <child-id> --format json',
    independent_session: true,
    resume_existing_session: false,
    models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, v])),
    specialists,
    published_routes: live,
    reason: !exe
      ? 'OPENCODE_CLI_NOT_FOUND'
      : live > 0
        ? 'New-process/new-session adapter available; the mapped model route is published'
        : 'NO_PUBLISHED_MODEL_ROUTE: every mapped route is unpublished or unreadable',
  };
}

export function admission({ activeSessions = 0 } = {}) {
  const free = os.freemem();
  const reserve = 512 * 1024 * 1024;
  const maxSessions = Number(process.env.CIPHER_DELEGATION_MAX_SESSIONS || 1);
  if (activeSessions >= maxSessions) {
    return { allowed: false, reason: 'RESOURCE_ADMISSION_SESSION_LIMIT', activeSessions, maxSessions, free_ram_bytes: free };
  }
  if (free < reserve) {
    return { allowed: false, reason: 'RESOURCE_ADMISSION_LOW_RAM', free_ram_bytes: free, reserve_bytes: reserve, activeSessions, maxSessions };
  }
  return { allowed: true, reason: 'ADMITTED', free_ram_bytes: free, reserve_bytes: reserve, activeSessions, maxSessions };
}

function promptFor(task, model) {
  return [
    'You are a freshly provisioned specialist session, not the Cipher Resident.',
    `Child task id: ${task.id}`,
    `Specialist worker: ${task.specialist.id}`,
    `Model route: ${model}`,
    `Isolated workspace: ${task.workspace}`,
    '',
    `OBJECTIVE: ${task.objective}`,
    '',
    'ACCEPTANCE CRITERIA:',
    ...(task.acceptance_criteria || []).map((x, i) => `${i + 1}. ${x}`),
    '',
    'CONSTRAINTS:',
    '- Work only inside the isolated workspace named above.',
    '- Do not read, write, or mutate any other project or active worker session.',
      '- Your TOOLS must not access the network. (Your model request reaches the',
      '  inference provider, as every model call does; that is not a tool action.)',
    '- Do not claim an action or result you did not perform.',
    '- Return a concise result with concrete evidence (files, commands, observations).',
    '- Attribution: this work is specialist-authored; it is not a Cipher Resident achievement.',
    '',
    'Begin now. Return the result in your final response.',
  ].join('\n');
}

/**
 * Spawn one independent specialist session.
 * Returns { child, pid, model }. Events: ack, text, usage, done, error.
 */
export function spawnTask({ task, onEvent }) {
  const exe = executable();
  if (!exe) {
    onEvent?.({ type: 'error', error: 'OPENCODE_CLI_NOT_FOUND' });
    return { child: null, pid: null, model: null };
  }
  const model = modelFor(task.specialist?.id);
  if (!model) {
    onEvent?.({ type: 'error', error: 'NO_BUDGETED_MODEL_FOR_SPECIALIST', specialist: task.specialist?.id });
    return { child: null, pid: null, model: null };
  }
  // The route must be PUBLISHED before a process is spawned. The old check
  // only proved the executable existed, so a dead model route produced a child
  // that failed with a provider error instead of a clear refusal.
  const route = routeAvailability(model);
  if (route.state !== 'PUBLISHED') {
    onEvent?.({
      type: 'error',
      error: route.state === 'UNPUBLISHED' ? 'MODEL_ROUTE_UNAVAILABLE' : 'MODEL_REGISTRY_UNREADABLE',
      specialist: task.specialist?.id,
      model,
      detail: route.reason || null,
    });
    return { child: null, pid: null, model: null };
  }
  const args = [
    'run',
    '--pure',
    '--dir', task.workspace,
    '--model', model,
    '--title', task.id,
    '--format', 'json',
    ...(task.permissions?.auto_approve_tools === true ? ['--auto'] : []),
    promptFor(task, model),
  ];
  const child = spawn(exe, args, {
    cwd: task.workspace,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  let stderr = '';
  const consume = (chunk) => {
    buf += chunk.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let ev = null;
      try { ev = JSON.parse(line); } catch { continue; }
      if (ev.sessionID && (ev.type === 'step_start' || ev.type === 'text')) {
        onEvent?.({ type: 'ack', session_id: ev.sessionID });
      }
      if (ev.type === 'text' && ev.part?.text) {
        onEvent?.({ type: 'text', session_id: ev.sessionID, text: ev.part.text });
      }
      if (ev.type === 'step_finish' && ev.part) {
        onEvent?.({ type: 'usage', session_id: ev.sessionID, tokens: ev.part.tokens || null, cost: ev.part.cost ?? null, reason: ev.part.reason || null });
      }
    }
  };
  child.stdout.on('data', consume);
  child.stderr.on('data', (c) => { stderr = (stderr + c.toString('utf8')).slice(-8000); });
  child.on('error', (e) => onEvent?.({ type: 'error', error: 'SPAWN_FAILED', detail: String(e?.message || e) }));
  child.on('exit', (code, signal) => onEvent?.({ type: 'done', exit_code: code, signal: signal || null, stderr }));
  return { child, pid: child.pid, model };
}

export function cancel(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'INVALID_PID' };
  try {
    spawnSync('taskkill.exe', ['/PID', String(n), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 15000 });
    return { ok: true, pid: n };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
