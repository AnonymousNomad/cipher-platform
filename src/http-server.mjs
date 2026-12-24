import http from 'node:http';
import { HttpAccess, HttpError, AUTH_PROTOCOL, bindPrincipal, requireOperator, validateOrigin, readJsonBody } from './http-access.mjs';
import { PAIRING_REFUSALS } from './pairing.mjs';
import { CHAT_MODES, normalizeChatMode } from './chat-mode.mjs';
import { BUILD, VERSION } from './config.mjs';

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

// BUILD identifies which bytes are answering. A health check that only says
// "something is listening" cannot distinguish a deployed build from the process
// that was supposed to be replaced (measured 2026-11-22).
const IDENTITY = Object.freeze({ service: 'cipher', auth: AUTH_PROTOCOL, version: VERSION, build: BUILD });

// SAME-DEVICE SILENT BOOTSTRAP (operator law 2026-11-21, reaffirmed 2026-11-24)
// The owner must never perform a pairing ritual on his own machine: no token
// entry, no QR, no ceremony. When a BROWSER navigates to the daemon's own
// origin, the daemon grants a persistent operator session and the cookie
// rides back on the document.
//
// The trust signal is the browser-navigation header set. Sec-Fetch-* are
// forbidden header names: a page cannot set them, so only the browser can,
// and only from the real relationship to the request.
//
//   - a web page on another origin  -> Sec-Fetch-Site: cross-site -> REFUSED
//   - an arbitrary local process      -> no Sec-Fetch-* at all      -> REFUSED
//   - a local process forging them    -> same trust class as one that reads
//                                       the operator token file, which the
//                                       operator's own law permits for
//                                       worker lanes ("AI worker lanes read
//                                       it themselves")
//
// Only a top-level DOCUMENT load qualifies. Sub-resource fetches, iframes and
// API calls never bootstrap. The daemon's 401 gate over /api/ is untouched:
// this only decides whether the operator session exists to begin with.
function isSameDeviceDocument(req, host, port) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (String(req.headers['sec-fetch-dest'] || '') !== 'document') return false;
  if (String(req.headers['sec-fetch-mode'] || '') !== 'navigate') return false;
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site !== 'same-origin' && site !== 'none') return false;
  const requested = String(req.headers.host || '').toLowerCase();
  if (!requested) return false;
  return new Set([
    `${host}:${port}`, `127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`,
  ]).has(requested);
}

export const CHAT_MESSAGE_MAX_LENGTH = 32000;

// ONE VALIDATOR FOR /api/chat. The transport gate below and the operator route
// in server.mjs both call this, so the accepted body keys and the error codes
// are declared once. A message is required; delivery is optional (steer |
// queued) and mode is optional (talk | plan | build).
export function validateChatRequest(body) {
  const value = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  if (Object.keys(value).some(k => k !== 'message' && k !== 'delivery' && k !== 'mode') || typeof value.message !== 'string' ||
      !value.message.trim() || value.message.length > CHAT_MESSAGE_MAX_LENGTH) {
    return { ok: false, status: 400, code: 'INVALID_MESSAGE', extra: {} };
  }
  if (value.delivery !== undefined && value.delivery !== null && value.delivery !== 'steer' && value.delivery !== 'queued') {
    return { ok: false, status: 400, code: 'INVALID_DELIVERY_MODE', extra: {} };
  }
  let mode = null;
  if (value.mode !== undefined && value.mode !== null) {
    mode = normalizeChatMode(value.mode);
    if (!mode) return { ok: false, status: 400, code: 'INVALID_MODE', extra: { allowed: [...CHAT_MODES], detail: 'mode must be talk, plan or build' } };
  }
  return { ok: true, message: value.message, delivery: value.delivery ?? null, mode };
}

// The existing Cipher HTTP service uses this single entry gate. Guests never
// reach the private router; a future isolated guest adapter must be supplied
// explicitly and qualified separately from this transport contract.
export function createAuthenticatedServer({
  host = '127.0.0.1', port = 0, access = new HttpAccess(),
  operatorApi, serveStatic, guestChat = null, trustedOrigins = null,
  secureCookies = false, guestTimeoutMs = 30000, silentOrigins = null,
  sameDeviceBootstrap = true, pairingGrants = null,
} = {}) {
let guestActive = false;
// MEASURED (2026-11-16, failure-injection battery): one global boolean refused
// EVERY concurrent operator turn with a generic 429 SERVICE_BUSY, so Cipher
// could only ever answer one question at a time. Nothing in the turn path
// needs that: the execution trace is per-request (AsyncLocalStorage), the
// chat log is append-only, and the deterministic tool routes never touch the
// model at all. Operator turns now run with a bounded capacity, and the
// refusal names the real reason instead of hiding behind SERVICE_BUSY.
const OPERATOR_TURN_CAPACITY = 8;
let operatorTurnsActive = 0;
  const server = http.createServer((req, res) => {
    const origins = [...new Set([
      ...(Array.isArray(trustedOrigins) ? trustedOrigins : ['http://127.0.0.1:' + server.address()?.port,
        'http://localhost:' + server.address()?.port, 'http://[::1]:' + server.address()?.port]),
      ...(Array.isArray(silentOrigins) ? silentOrigins : []),
    ])];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const dispatch = async () => {
      validateOrigin(req, origins);
      const url = new URL(req.url, 'http://' + host + ':' + port);
      if (url.pathname === '/health' && req.method === 'GET') return json(res, 200, IDENTITY);
      if (!url.pathname.startsWith('/api/')) {
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
        if (sameDeviceBootstrap !== false && isSameDeviceDocument(req, host, server.address()?.port ?? port)) {
          try {
            const principal = access.sameDeviceSession({ secure: secureCookies });
            res.setHeader('Set-Cookie', principal.cookie);
          } catch {
            // Session capacity or issuance failure: the document still renders
            // and the page shows its honest state. Never fail the page over it.
          }
        }
        // THE FACE: the approved Cipher platform surface is DeepSeek's v03
        // desktop design (operator 2026-11-24: "the desktop one is the one
        // that I approve of"). The desktop shell's CHAT nav loads Url("/"), so
        // / must BE that surface. The older circuit deck is NOT deleted - it
        // stays on disk and is still reachable at /index.html.
        const rel = url.pathname === '/' ? 'desktop/index.html' : url.pathname.replace(/^\//, '');
        return serveStatic(res, rel);
      }
      res.setHeader('X-Cipher-Auth', AUTH_PROTOCOL);
      res.setHeader('X-Cipher-Instance', access.instance);
      let principal = access.authenticate(req);
      // SILENT SAME-DEVICE ORIGINS: a configured trusted origin is authenticated
      // without any pairing ritual (operator law 2026-11-21). Unlisted origins
      // keep the exact pre-patch behavior (401 ACCESS_REQUIRED).
      if (!principal && Array.isArray(silentOrigins) && req.headers.origin !== undefined &&
          silentOrigins.includes(String(req.headers.origin))) {
        principal = access.originSession(String(req.headers.origin));
      }
      // PAIRING GRANT (single use, short lived): a scanned code may open ONE
      // operator session, and only here. It is not a session, it opens no other
      // route, and probing with it does not spend it - redemption happens on
      // this branch alone, never as a side effect of an unrelated request.
      if (!principal && pairingGrants && url.pathname === '/api/session/start' && req.method === 'POST') {
        const presented = /^Bearer ([a-f0-9]{64})$/.exec(String(req.headers.authorization || ''));
        if (presented) {
          // TRANSPORT VALIDATION BEFORE REDEMPTION: a wrong content type,
          // malformed JSON or a non-empty body is refused while the single-use
          // grant is still live (the empty-object law is re-checked below).
          const body = await readJsonBody(req);
          if (Object.keys(body).length) throw new HttpError(400, 'INVALID_SESSION_REQUEST');
          try { pairingGrants.redeem(presented[1]); }
          catch (error) {
            // Recognise the module's OWN declared codes and re-throw anything
            // else, so a genuine internal fault stays a 500. A class-identity
            // check would silently turn a correct refusal into a 500 whenever
            // the grant table came from a second copy of the module.
            if (!Object.values(PAIRING_REFUSALS).includes(error?.code)) throw error;
            throw new HttpError(401, error.code);
          }
          principal = { role: 'operator', subject: 'operator', via: 'pairing-grant', session: null };
        }
      }
      if (url.pathname === '/api/session' && req.method === 'GET') {
        return json(res, 200, principal
          ? { authenticated: true, role: principal.role, csrf: principal.session?.csrf ?? null, expires: principal.session?.expires ?? null }
          : { authenticated: false });
      }
      if (!principal) throw new HttpError(401, 'ACCESS_REQUIRED');
      access.requireCsrf(req, principal);
      bindPrincipal(req, principal);
      if (!['GET', 'HEAD'].includes(req.method)) await readJsonBody(req);
      if (url.pathname === '/api/session/start' && req.method === 'POST') {
        if (principal.via !== 'native-bearer' && principal.via !== 'pairing-grant') throw new HttpError(403, 'NATIVE_BOOTSTRAP_REQUIRED');
        if (Object.keys(await readJsonBody(req)).length) throw new HttpError(400, 'INVALID_SESSION_REQUEST');
        const session = access.issueOperatorSession({ secure: secureCookies });
        res.setHeader('Set-Cookie', session.cookie);
        return json(res, 200, { authenticated: true, role: 'operator', csrf: session.csrf, expires: session.expires });
      }
      if (url.pathname === '/api/session/logout' && req.method === 'POST') {
        access.revoke(principal);
        res.setHeader('Set-Cookie', access.clearCookie(secureCookies));
        return json(res, 200, { ok: true });
      }
      if (principal.role === 'guest') {
        if (url.pathname === '/api/chat/history' && req.method === 'GET') return json(res, 200, { turns: access.history(principal) });
        if (url.pathname !== '/api/chat' || req.method !== 'POST') throw new HttpError(403, 'GUEST_ROUTE_DENIED');
        const body = await readJsonBody(req);
        if (Object.keys(body).some(k => k !== 'message') || typeof body.message !== 'string' ||
          !body.message.trim() || body.message.length > 4000) throw new HttpError(400, 'INVALID_MESSAGE');
        if (typeof guestChat !== 'function') throw new HttpError(503, 'GUEST_SERVICE_NOT_CONFIGURED');
        if (guestActive) throw new HttpError(429, 'SERVICE_BUSY');
        access.admitGuest(principal);
        guestActive = true;
        const controller = new AbortController();
        const abort = () => controller.abort();
        req.on('aborted', abort);
        res.on('close', () => { if (!res.writableFinished) abort(); });
        let timer;
        let timedOut = false;
        const work = Promise.resolve().then(() => guestChat({
          message: body.message, history: access.history(principal), maxTokens: 128, signal: controller.signal,
        }));
        // Abandoned non-cooperative work retains the slot until it really
        // stops. Timeouts cannot manufacture spare inference capacity.
        work.finally(() => { guestActive = false; clearTimeout(timer); }).catch(() => {});
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => { timedOut = true; abort(); reject(new HttpError(504, 'GUEST_REQUEST_TIMEOUT')); }, guestTimeoutMs);
        });
        let result;
        try { result = await Promise.race([work, timeout]); }
        catch (error) { throw timedOut ? error : new HttpError(503, 'GUEST_REQUEST_FAILED'); }
        if (controller.signal.aborted) throw new HttpError(499, 'GUEST_REQUEST_CANCELLED');
        if (!access.isActive(principal)) throw new HttpError(401, 'SESSION_EXPIRED');
        if (!result || typeof result.reply !== 'string' || !result.reply.trim() || result.reply.length > 8000) throw new HttpError(503, 'GUEST_RESPONSE_INVALID');
        access.appendGuest(principal, body.message, result.reply);
        return json(res, 200, { intent: 'model', state: 'idle', reply: result.reply });
      }
      requireOperator(req);
      if (url.pathname === '/api/chat' && req.method === 'POST') {
        const body = await readJsonBody(req);
        // ONE VALIDATOR FOR /api/chat (validateChatRequest): the operator route
        // calls the same function, so a new body key is added once. The GUEST
        // path above stays message-only: a guest cannot steer the operator's turn.
        const validated = validateChatRequest(body);
        if (!validated.ok) throw new HttpError(validated.status, validated.code);
        if (operatorTurnsActive >= OPERATOR_TURN_CAPACITY) {
          res.setHeader('Retry-After', '2');
          throw new HttpError(429, 'TURN_CAPACITY');
        }
        operatorTurnsActive++;
        try { return await operatorApi(req, res, url); }
        // Closing the panel is not proof that its tools/model stopped. Keep
        // the slot until the actual turn settles; no hidden retry/queue.
        finally { operatorTurnsActive--; }
      }
      if (url.pathname === '/api/events') {
        const unsubscribe = access.observeSession(principal, () => res.end());
        res.once('close', unsubscribe);
      }
      return operatorApi(req, res, url);
    };
    dispatch().catch(err => {
      const status = err instanceof HttpError ? err.status : 500;
      const code = err instanceof HttpError ? err.code : 'INTERNAL_ERROR';
      if (status === 500) console.error('[cipher] HTTP request failed; inspect private runtime evidence.');
      if (!res.headersSent && !res.destroyed) {
        if ([408, 413, 415].includes(status)) res.setHeader('Connection', 'close');
        json(res, status, { error: code });
      }
    });
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.maxHeadersCount = 64;
  return server;
}
