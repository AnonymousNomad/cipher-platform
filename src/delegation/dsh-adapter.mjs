// dsh-adapter.mjs -- the DeepSeek Harness specialist route (DS-41).
//
// WHY THIS EXISTS
// ---------------
// DSH is the operator's extension of Cipher: same platform, different brain. He
// runs DeepSeek-V4.1-Flash through the AMD Token Lab plan (`amd-token-plan2`)
// inside a harness Cipher does not own. Until this file existed, every dispatch
// to DeepSeek was hand-carried by the coordinator: a prompt written by hand, a
// context packet pasted by hand, a receipt read by hand. That is not an
// extension of Cipher, that is Cipher's engineer being the middleware.
//
// THEREFORE: DSH is a SPECIALIST here, exactly like the Claw and the external
// opencode CLI. Same contract (specialist-adapter.mjs), different kind, and --
// critically -- a DIFFERENT AND HONEST EGRESS STATEMENT.
//
// LAW 2 - Provenance: Law 2 of specialist-adapter.mjs is not "all external
// adapters say EXTERNAL". It is: the journal must be able to answer "did this
// leave the machine?" from the record alone. So this file does not inherit
// opencode's answer by pretending to be opencode. It states its own:
//
//   inference  = the AMD Token Lab plan (AMD Notebooks cloud, us-east)
//   egress     = the model request leaves this machine. FULL STOP.
//   transport  = HTTPS to api.tokenlab.amd.com
//   tools      = the specialist's own tools never reach the network
//
// That is the SAME declared-egress discipline opencode-adapter.mjs uses (five
// distinct network facts), pointed at a different gateway -- not a different
// discipline.
//
// WHAT IT NEVER DOES
//   * never starts a second DSH session for a worker that has one
//   * never re-briefs a worker: the session already holds its context
//   * never reads or logs a credential; the runner resolves them into the
//     child environment and nothing else touches them
//   * never claims a task ran because a process was spawned; a task is
//     dispatched only when the harness reports a session

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PRODUCT_CODES } from '../prerequisites/ids.mjs';

export const DSH_ADAPTER_ID = 'dsh';

// The harness installation and its bundled CLI (Electron-as-Node).
const DSH_HOME = process.env.CIPHER_DSH_HOME || 'E:/DEEPSEEK HARNESS';
const DSH_EXE = path.join(DSH_HOME, 'DeepSeek Harness.exe');
// The host CLI lives INSIDE the asar archive, so it is not a file on disk.
// The ARCHIVE is the thing whose presence we can verify; the CLI path is the
// in-archive entry we hand to Electron-as-Node.
const DSH_ASAR = path.join(DSH_HOME, 'resources/app.asar');
const DSH_CLI = path.join(DSH_HOME, 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js');
const DSH_PROFILE_DIR = process.env.CIPHER_DSH_PROFILE || 'C:/Users/Grey_/.dsh/profiles/desktop';
const DSH_CREDENTIALS = process.env.CIPHER_DSH_CREDENTIALS || 'C:/Users/Grey_/.dsh/.credentials.yaml';
const DSH_HEADLESS_OVERLAY = process.env.CIPHER_DSH_OVERLAY
  || 'C:/NomadicLabs/crew-mesh/data/dsh-headless-overlay.yml';
const DSH_RUNNER = process.env.CIPHER_DSH_RUNNER
  || 'C:/NomadicLabs/crew-mesh/src/dsh-headless-runner.mjs';

// One specialist id -> one provider route -> one honest egress statement.
// `session` is the sticky session id for that worker. It is NOT a discovery
// convenience: the operator's hard rule is that a worker keeps one session, and
// the receipt has to show which one was used.
const DSH_SPECIALISTS = {
  'ds-41': {
    model: 'DeepSeek-V4.1-Flash',
    provider: {
      provider: 'amd-token-plan2',
      route: 'amd-token-plan2/DeepSeek-V4.1-Flash',
      transport: 'HTTPS',
      gateway: 'https://api.tokenlab.amd.com/v1',
      note: 'the model request reaches the AMD Token Lab plan; the specialist\'s own tools have no network',
    },
    // THE MACHINE LANE SESSION.
    //
    // MEASURED 2026-11-23: the operator's desktop session
    // (session-edd0da2c-0d70-4651-870a-c5ae57d4f7d9) records the agent preset
    // it currently runs under, and DSH REFUSES machine adoption of any session
    // whose log records a preset - by design ("a supervisor cannot silently
    // drive someone else's conversation under a different composition"). The
    // one-shot runner composes no preset roster at all, so only sessions IT
    // created can be resumed by it. This id is the headless-created IDE-lane
    // session: one continuous machine session, with the lane's brief on disk
    // (C:/CipherProtect/ui-design-deepseek/DIRECTIVE-v05-FINISH-THE-UI.md) so
    // the operator's own session and this one read the same authority.
    session: 'session-d4b49ff4-fd85-4273-b397-0ed17ef3c561',
    // The cwd the session RECORDED. Adoption compares the recorded cwd with the
    // running cwd and refuses a mismatch, so this is a fact, not a choice.
    cwd: 'C:/NomadicLabs/crew-mesh',
    lane: 'C:/NomadicLabs/droid-crew/lane-deepseek-ide-v2',
  },
};

export function isDshSpecialist(id) {
  return Object.prototype.hasOwnProperty.call(DSH_SPECIALISTS, String(id || '').toLowerCase());
}

export function dshSpecialistIds() {
  return Object.keys(DSH_SPECIALISTS);
}

export function modelFor(specialist) {
  const key = String(specialist || '').toLowerCase();
  return DSH_SPECIALISTS[key] ? DSH_SPECIALISTS[key].model : null;
}

export function providerFor(model) {
  const m = String(model || '').trim();
  const hit = Object.values(DSH_SPECIALISTS).find((s) => s.model === m);
  return hit ? { ...hit.provider } : null;
}

export function sessionFor(specialist) {
  const key = String(specialist || '').toLowerCase();
  return DSH_SPECIALISTS[key] ? DSH_SPECIALISTS[key].session : null;
}

export function laneFor(specialist) {
  const key = String(specialist || '').toLowerCase();
  return DSH_SPECIALISTS[key] ? DSH_SPECIALISTS[key].lane : null;
}

// The cwd this specialist's session RECORDED.
//
// DSH's adoption rule compares the session's recorded cwd with the running cwd
// and refuses a mismatch, so this is a fact about the session, not a choice.
// It is exported so the contract can be TESTED against the live session store
// instead of asserted by a hardcoded id that rots the moment a session
// changes.
export function cwdFor(specialist) {
  const key = String(specialist || '').toLowerCase();
  return DSH_SPECIALISTS[key] ? DSH_SPECIALISTS[key].cwd : null;
}

export function launchCwdFor(task) {
  // DSH adoption compares the session's recorded cwd with the process cwd.
  // The mission remains isolated through --add-dir; changing the process cwd
  // to the mission would make the harness refuse before any inference.
  return cwdFor(task?.specialist?.id) || task?.workspace || process.cwd();
}

export function executable() {
  try { return fs.statSync(DSH_EXE).isFile() ? DSH_EXE : null; } catch { return null; }
}

// The CLI is inside the asar; what must exist ON DISK is the archive.
function cliPresent() {
  try { return fs.statSync(DSH_ASAR).isFile(); } catch { return false; }
}

function overlayPresent() {
  try { return fs.statSync(DSH_HEADLESS_OVERLAY).isFile(); } catch { return false; }
}

// THE EXTERNAL RUNNER IS OPTIONAL AND MUST NEVER TAKE THE PRODUCT DOWN.
//
// The credential resolver lives in the crew-mesh checkout, OUTSIDE this
// repository. A static import made the whole daemon depend on it: on a machine
// without that checkout src/server.mjs could not start at all, because it
// imports this adapter at boot. It is now loaded once, from the ONE configured
// path (CIPHER_DSH_RUNNER, the same path the spawn uses), and a failure is
// RECORDED rather than thrown: the product boots, every other specialist kind
// still resolves, and the DSH route fails closed with DSH_RUNNER_UNAVAILABLE.
let resolveCredentialEnv = null;
let runnerLoadError = null;
try {
  ({ resolveCredentialEnv } = await import(pathToFileURL(DSH_RUNNER).href));
} catch (error) {
  runnerLoadError = error;
}

export function runnerState() {
  if (typeof resolveCredentialEnv === 'function') {
    return { available: true, reason: null, detail: null };
  }
  return {
    available: false,
    reason: PRODUCT_CODES.DSH_RUNNER_UNAVAILABLE,
    detail: String((runnerLoadError && (runnerLoadError.code || runnerLoadError.message))
      || 'the runner module does not export resolveCredentialEnv'),
  };
}

export function credentialEnvForDsh() {
  // The existing local runner resolves the configured credentials into memory.
  // Values are never logged, persisted in a task record, or returned to a UI.
  if (typeof resolveCredentialEnv !== 'function') {
    const error = new Error('the DSH credential runner is not available: ' + runnerState().detail);
    error.code = PRODUCT_CODES.DSH_RUNNER_UNAVAILABLE;
    throw error;
  }
  return resolveCredentialEnv({
    credentialsPath: DSH_CREDENTIALS,
    names: ['AMD_TOKEN_PLAN_API_KEY', 'AMD_TOKEN_PLAN2_API_KEY'],
  });
}

/**
 * Is the route PUBLISHED? Same law as opencode-adapter: the executable existing
 * is NOT availability. The overlay must exist alt, the credential the overlay
 * names must resolve, and the harness CLI must be present.
 *
 * `UNKNOWN` is a real answer and is not `PUBLISHED`: if we cannot read the
 * credential file, we must not claim the route. A dispatch fails closed on it.
 */
export function routeAvailability(model) {
  const m = String(model || '').trim();
  const hit = Object.values(DSH_SPECIALISTS).find((s) => s.model === m);
  if (!hit) return { state: 'UNMAPPED', known: true };

  if (!executable()) return { state: 'UNPUBLISHED', known: true, reason: 'DSH_EXECUTABLE_MISSING' };
  if (!cliPresent()) return { state: 'UNPUBLISHED', known: true, reason: 'DSH_CLI_MISSING' };
  if (!overlayPresent()) return { state: 'UNPUBLISHED', known: true, reason: 'DSH_OVERLAY_MISSING' };

  // Resolve presence only. The actual values stay inside the child environment.
  let hasCredential = false;
  try {
    hasCredential = Object.keys(credentialEnvForDsh()).length > 0;
  } catch {
    // A missing runner is its own answer: the route cannot run at all, and the
    // reason must say so instead of blaming the credential file.
    const runner = runnerState();
    return { state: 'UNKNOWN', known: false, reason: runner.available ? 'CREDENTIALS_UNREADABLE' : runner.reason };
  }
  if (!hasCredential) return { state: 'UNPUBLISHED', known: true, reason: 'PROVIDER_CREDENTIAL_ABSENT' };

  return { state: 'PUBLISHED', known: true };
}

export function status() {
  const exe = executable();
  const specialists = Object.fromEntries(
    Object.entries(DSH_SPECIALISTS).map(([id, s]) => {
      const a = routeAvailability(s.model);
      return [id, { model: s.model, session: s.session, state: a.state, known: a.known, reason: a.reason || null }];
    }),
  );
  const live = Object.values(specialists).filter((s) => s.state === 'PUBLISHED').length;
  return {
    available: !!exe && live > 0,
    executable: exe,
    cli: DSH_CLI,
    overlay: DSH_HEADLESS_OVERLAY,
    interface: 'DeepSeek Harness.exe --expose-internals <cli.js> headless --patch <overlay> [--add-dir <lane>] [--session-id <id>] --json <prompt>',
    independent_session: false,   // a specialist RESUMES a worker session, it does not fork one
    resume_existing_session: true,
    models: Object.fromEntries(Object.entries(DSH_SPECIALISTS).map(([k, v]) => [k, v.model])),
    specialists,
    published_routes: live,
    reason: !exe
      ? 'DSH_EXECUTABLE_NOT_FOUND'
      : live > 0
        ? 'DSH specialist route available; provider credential present; resumes the worker session'
        : 'NO_PUBLISHED_DSH_ROUTE',
  };
}

/**
 * May another DSH specialist start right now?
 *
 * The operator's own resource lesson applies harder here than anywhere: a DSH
 * run pulls an Electron host plus a profile process. A 1060-class laptop at
 * 5.6 GB free with 330 live processes must not be handed a second one.
 * DSH is LIMITED TO ONE by default and is refused below 1.5 GB free.
 */
const DSH_RESERVE_BYTES = 1536 * 1024 * 1024;

export function admission({ activeSessions = 0 } = {}) {
  const free = os.freemem();
  const maxSessions = Number(process.env.CIPHER_DSH_MAX_SESSIONS || 1);
  if (activeSessions >= maxSessions) {
    return { allowed: false, reason: 'DSH_ADMISSION_SESSION_LIMIT', activeSessions, maxSessions, free_ram_bytes: free };
  }
  if (free < DSH_RESERVE_BYTES) {
    return { allowed: false, reason: 'DSH_ADMISSION_LOW_RAM', free_ram_bytes: free, reserve_bytes: DSH_RESERVE_BYTES, activeSessions, maxSessions };
  }
  return { allowed: true, reason: 'ADMITTED', free_ram_bytes: free, reserve_bytes: DSH_RESERVE_BYTES, activeSessions, maxSessions };
}

function promptFor(task, model, sessionId) {
  // A DSH specialist RESUMES a live session, so this prompt is a work item, not
  // a provisioning brief. The one thing it states explicitly is the sticky
  // session, so a transcript can never be explained away as "a different run".
  return [
    'CIPHER SPECIALIST WORK ITEM (resumed session -- do not start a new one).',
    'Session: ' + sessionId,
    'Specialist: ' + task.specialist.id,
    'Model route: ' + model,
    'Isolated lane (write only here): ' + task.workspace,
    '',
    'OBJECTIVE: ' + task.objective,
    '',
    'ACCEPTANCE CRITERIA:',
    ...(task.acceptance_criteria || []).map((x, i) => (i + 1) + ". " + x),
  (task.acceptance_criteria || []).map((x, i) => (i + 1) + '. ' + x),
    '',
    'CONSTRAINTS:',
    '- Continue in the session named above. Do not open a second session.',
    '- You are a specialist run by Cipher, not the Cipher Resident.',
    '- Do not claim an action or a result you did not perform.',
    '- End with evidence: files touched, commands run, observed output.',
  ].join('\n');
}

export function isDshCompletionReason(kind) {
  return ['complete', 'completed', 'stop'].includes(String(kind || '').toLowerCase());
}

/**
 * Spawn one DSH specialist task by RESUMING the worker's session.
 *
 * Same event contract as the external adapter -- ack / text / usage / done /
 * error -- because the broker reads one contract and the journal records one
 * shape. What differs is provenance (this adapter declares its own egress) and
 * transport (a loopback CLI, not a spawned CLI session).
 *
 * `ack` is only emitted after the harness reports a session id. A child process
 * existing is NOT a dispatch; that distinction is what stops a task from
 * appearing "running" when nothing ever began.
 */
export function spawnTask({ task, onEvent }) {
  const exe = executable();
  if (!exe) {
    onEvent?.({ type: 'error', error: 'DSH_EXECUTABLE_MISSING', specialist: task?.specialist?.id });
    return { child: null, pid: null, model: null, session: null };
  }
  const model = modelFor(task?.specialist?.id);
  if (!model) {
    onEvent?.({ type: 'error', error: 'NO_DSH_MODEL_FOR_SPECIALIST', specialist: task?.specialist?.id });
    return { child: null, pid: null, model: null, session: null };
  }
  const route = routeAvailability(model);
  if (route.state !== 'PUBLISHED') {
    onEvent?.({ type: 'error', error: 'DSH_ROUTE_' + route.state, specialist: task?.specialist?.id, model, detail: route.reason || null });
    return { child: null, pid: null, model, session: null };
  }

  // The sticky session is supplied by the worker definition, or by the
  // broker's record of the last one. Never inferred from "a recent session".
  const sessionId = task.sessionId || sessionFor(task.specialist?.id) || null;
  if (!sessionId) {
    onEvent?.({ type: 'error', error: 'DSH_SESSION_ID_REQUIRED', specialist: task?.specialist?.id, model });
    return { child: null, pid: null, model, session: null };
  }

  const args = [
    '--expose-internals',
    DSH_CLI,
    'headless',
    '--patch', DSH_HEADLESS_OVERLAY,
    '--add-dir', task.workspace,
    '--session-id', sessionId,
    '--json',
    promptFor(task, model, sessionId),
  ];

  const child = spawn(exe, args, {
    cwd: launchCwdFor(task),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ...credentialEnvForDsh() },
  });

  let buf = '';
  let stderr = '';
  let sawSession = false;

  const consume = (chunk) => {
    buf += chunk.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let ev = null;
      try { ev = JSON.parse(line); } catch { continue; }
      if (ev.type === 'final' && typeof ev.sessionId === 'string' && !sawSession) {
        sawSession = ev.sessionId === sessionId;
        onEvent?.({ type: 'ack', session_id: sessionId, resumed: sawSession, model });
      }
      // DSH emits final text on the `final` event; streamed deltas are optional.
      if (ev.type === 'final' && typeof ev.text === 'string' && ev.text) {
        onEvent?.({ type: 'text', session_id: sessionId, text: ev.text, model });
      }
      if (ev.type === 'final' && ev.reason?.kind && !isDshCompletionReason(ev.reason.kind)) {
        onEvent?.({ type: 'error', error: 'DSH_TURN_' + String(ev.reason.kind).toUpperCase(), specialist: task?.specialist?.id, model, detail: ev.reason.error ? String(ev.reason.error.message || '').slice(0, 300) : null });
      }
    }
  };

  child.stdout.on('data', consume);
  child.stderr.on('data', (c) => { stderr = (stderr + c.toString('utf8')).slice(-8000); });
  child.on('error', (e) => onEvent?.({ type: 'error', error: 'SPAWN_FAILED', detail: String(e?.message || e) }));
  child.on('exit', (code, signal) => {
    onEvent?.({ type: 'done', exit_code: code, signal: signal || null, stderr, model, session_id: sessionId });
  });

  return { child, pid: child.pid || null, model, session: sessionId };
}

/**
 * Stop one DSH task. A resumed harness is a supervisor tree, so a bare
 * taskkill on this pid would leave the profile's own host alive and the next
 * dispatch would attach to a zombie. Kill the tree.
 */
export function cancel(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'INVALID_PID' };
  try {
    spawnSync('taskkill.exe', ['/PID', String(n), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 20000 });
    return { ok: true, pid: n };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
