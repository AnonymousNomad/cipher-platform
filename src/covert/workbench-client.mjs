// COVERT WORKBENCH CLIENT - automatic same-device transport.
// Session establishment remains the existing invisible offer -> one-use proof
// -> Bearer exchange. Phase-1 product integration receives only read(); the
// legacy low-level call() is not exposed to WORK, the daemon, or model tools.
// This client never launches Covert and never approves a mutation.

const DEFAULT_FACADE = 'http://127.0.0.1:4777';
const DEFAULT_UI = 'http://127.0.0.1:4173';
const API_FORMAT = { 'Content-Type': 'application/json', 'X-AIDE-API-Format': 'envelope-v1' };
const READ_ROUTES = new Set(['/api/health', '/api/workspace', '/api/git/status', '/api/lsp/status']);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

let session = null; // { token, actor_id, expires_at }

function configuredLoopback(value) {
  let parsed;
  try { parsed = new URL(value); }
  catch { throw Object.assign(new Error('Covert loopback URL is invalid.'), { code: 'COVERT_CONFIG_INVALID' }); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !LOOPBACK_HOSTS.has(parsed.hostname)
    || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw Object.assign(new Error('Covert requires a root loopback HTTP(S) URL.'), { code: 'COVERT_CONFIG_INVALID' });
  }
  return parsed.origin;
}

function facadeUrl(path) {
  return configuredFacade() + path;
}

export function configuredFacade() {
  return configuredLoopback(process.env.COVERT_FACADE_URL || DEFAULT_FACADE);
}

export function configuredUi() {
  return configuredLoopback(process.env.COVERT_UI_URL || DEFAULT_UI);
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
  let parsed;
  try { parsed = await response.json(); }
  catch {
    const error = new Error('Covert returned a malformed envelope.');
    error.code = 'COVERT_ENVELOPE_INVALID';
    throw error;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || typeof parsed.ok !== 'boolean') {
    const error = new Error('Covert returned an invalid envelope.');
    error.code = 'COVERT_ENVELOPE_INVALID';
    throw error;
  }
  if (parsed.ok !== true) {
    if (!parsed.error || typeof parsed.error.code !== 'string' || typeof parsed.error.message !== 'string') {
      const error = new Error('Covert returned an invalid error envelope.');
      error.code = 'COVERT_ENVELOPE_INVALID';
      throw error;
    }
    const code = parsed.error.code.slice(0, 120) || `HTTP ${response.status}`;
    const message = parsed.error.message.slice(0, 240);
    const error = new Error(`${code}: ${message}`);
    error.code = code;
    throw error;
  }
  if (!Object.hasOwn(parsed, 'data')) {
    const error = new Error('Covert returned an envelope without data.');
    error.code = 'COVERT_ENVELOPE_INVALID';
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
    headers: { ...API_FORMAT, Origin: configuredFacade() },
    body: '{}',
    signal: AbortSignal.timeout(8000),
  });
  const offer = await envelope(offerResponse);
  if (!offer?.proof) throw Object.assign(new Error('no pairing proof offered'), { code: 'NO_PROOF' });
  const pairResponse = await fetch(facadeUrl('/api/authority/pair'), {
    method: 'POST',
    headers: { ...API_FORMAT, Origin: configuredFacade() },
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
    headers: { ...API_FORMAT, Origin: configuredFacade(), Authorization: `Bearer ${session.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  try { return await envelope(response); }
  catch (error) {
    if (['FORBIDDEN', 'UNAUTHORIZED', 'SESSION_EXPIRED'].includes(error?.code)) resetSession();
    throw error;
  }
}

/** The only route boundary supplied to the Phase-1 status service. */
export async function read(path) {
  if (!READ_ROUTES.has(path)) {
    const error = new Error('Covert mutations and non-allowlisted routes are disabled in Phase 1.');
    error.code = 'COVERT_MUTATIONS_DISABLED';
    throw error;
  }
  return call('GET', path);
}

/** Forget the session (test seam / deliberate re-auth). */
export function resetSession() { session = null; }

/** Phase 1 never prepares, approves, or forwards a mutation. */
export async function callApproved(method, path, body = undefined) {
  void body;
  const label = `${String(method).slice(0, 16)} ${String(path).slice(0, 200)}`;
  const error = new Error(`COVERT_MUTATIONS_DISABLED: ${label} was not forwarded.`);
  error.code = 'COVERT_MUTATIONS_DISABLED';
  error.approved = false;
  error.executed = false;
  throw error;
}

/** Convenience: the workbench's own view of readiness. */
export async function status() {
  const availability = await isAvailable();
  if (!availability.available) return availability;
  const health = await call('GET', '/api/health');
  return { available: true, facade: configuredFacade(), ui: configuredUi(), health };
}
