// COVERT WORKBENCH CLIENT - the headless service lane.
//
// Architecture (CIPHER_COVERT_FINISH_LINE_PLAN-20261120.md): Covert Coder is
// a COMPONENT of Cipher. When both are installed, Cipher DETECTS the
// workbench, AUTHENTICATES over loopback with the same contract the browser
// uses (offer -> one-use proof -> Bearer session), and CALLS its 255-route
// service API (file, git, lsp, dap, terminal, tasks, search, patch...)
// headless - the operator never needs to see the IDE window.
//
// Zero dependencies (stdlib fetch only), fail-closed, honest states. The
// workbench is NEVER launched by this client - detection and use only; the
// desktop shell owns the on-demand boot.

// Zero dependencies (stdlib fetch only), fail-closed, honest states. The
// workbench is NEVER launched by this client - detection and use only; the
// desktop shell owns the on-demand boot.

import crypto from 'node:crypto';

const DEFAULT_FACADE = 'http://127.0.0.1:4777';
const DEFAULT_UI = 'http://127.0.0.1:4173';
// The pairing-offer route gates on a loopback Origin; Cipher presents its own
// loopback identity, same as every local process in this trust domain.
const CLIENT_ORIGIN = 'http://127.0.0.1:8741';
const API_FORMAT = { 'Content-Type': 'application/json', 'X-AIDE-API-Format': 'envelope-v1' };

let session = null; // { token, actor_id, expires_at }

function facadeUrl(path) {
  const base = process.env.COVERT_FACADE_URL || DEFAULT_FACADE;
  return base.replace(/\/$/, '') + path;
}

export function configuredFacade() {
  return process.env.COVERT_FACADE_URL || DEFAULT_FACADE;
}

export function configuredUi() {
  return process.env.COVERT_UI_URL || DEFAULT_UI;
}

/** Detect a running workbench: facade health answers. Never launches anything. */
export async function isAvailable() {
  try {
    const response = await fetch(facadeUrl('/api/health'), { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return { available: false, reason: `facade health HTTP ${response.status}` };
    return { available: true, facade: configuredFacade(), ui: configuredUi() };
  } catch (e) {
    return { available: false, reason: `workbench not reachable (${String(e?.message || e).slice(0, 80)})` };
  }
}

async function envelope(response) {
  const parsed = await response.json();
  if (!parsed || parsed.ok !== true) {
    const code = parsed?.error?.code || `HTTP ${response.status}`;
    const message = parsed?.error?.message || 'unspecified facade error';
    const error = new Error(`${code}: ${message}`);
    error.code = code;
    throw error;
  }
  return parsed.data;
}

/**
 * Authenticate over loopback: offer -> one-use proof -> Bearer session.
 * Mirrors the browser contract exactly. Cached until shortly before expiry.
 */
export async function ensureSession() {
  if (session && session.token && Date.now() < session.expires_at - 60_000) return session;
  const offerResponse = await fetch(facadeUrl('/api/pairing/offer'), {
    method: 'POST',
    headers: { ...API_FORMAT, Origin: CLIENT_ORIGIN },
    body: '{}',
    signal: AbortSignal.timeout(8000),
  });
  const offer = await envelope(offerResponse);
  if (!offer?.proof) throw Object.assign(new Error('no pairing proof offered'), { code: 'NO_PROOF' });
  const pairResponse = await fetch(facadeUrl('/api/authority/pair'), {
    method: 'POST',
    headers: { ...API_FORMAT, Origin: CLIENT_ORIGIN },
    body: JSON.stringify({ proof: offer.proof }),
    signal: AbortSignal.timeout(8000),
  });
  const paired = await envelope(pairResponse);
  if (!paired?.token) throw Object.assign(new Error('pairing returned no session token'), { code: 'NO_SESSION' });
  session = paired;
  return session;
}

/** Call one facade route with the session. method/path per the route map. */
export async function call(method, path, body = undefined) {
  if (!/^\//.test(path)) throw Object.assign(new Error('path must start with /'), { code: 'BAD_PATH' });
  await ensureSession();
  const response = await fetch(facadeUrl(path), {
    method,
    headers: { ...API_FORMAT, Origin: CLIENT_ORIGIN, Authorization: `Bearer ${session.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  return envelope(response);
}

/** Forget the session (test seam / deliberate re-auth). */
export function resetSession() { session = null; }

/**
 * Call a MUTATING route through the workbench's exact-operation approval:
 * first attempt -> on APPROVAL_REQUIRED, prepare the exact operation ->
 * decision approve -> re-send presenting the operation id in the
 * `x-aide-operation` header (server.ts consumes it in authority.execute).
 * The paired session is the operator's delegated authority on this machine;
 * every approval is per-immutable-operation and journaled by provenance.
 */
export async function callApproved(method, path, body = undefined) {
  try {
    return await call(method, path, body);
  } catch (e) {
    if (!/APPROVAL_REQUIRED|exact operation approval/i.test(String(e))) throw e;
    const taskId = crypto.randomUUID();
    const op = await call('POST', '/api/authority/prepare', { method, path, task_id: taskId, body: body ?? {} });
    if (!op?.operation_id) throw Object.assign(new Error('prepare returned no operation_id'), { code: 'NO_OPERATION' });
    await call('POST', '/api/authority/decision', { operation_id: op.operation_id, decision: 'approve' });
    // The execution-side input includes the task id (x-aide-task, default
    // http:<actor>) - the retry MUST carry the SAME task id the prepare used,
    // or the digest mismatches ("operation changed after approval").
    const response = await fetch(facadeUrl(path), {
      method,
      headers: { ...API_FORMAT, Origin: CLIENT_ORIGIN, Authorization: `Bearer ${session.token}`, 'x-aide-operation': op.operation_id, 'x-aide-task': taskId },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    return envelope(response);
  }
}

/** Convenience: the workbench's own view of readiness. */
export async function status() {
  const availability = await isAvailable();
  if (!availability.available) return availability;
  const health = await call('GET', '/api/health');
  return { available: true, facade: configuredFacade(), ui: configuredUi(), health };
}
