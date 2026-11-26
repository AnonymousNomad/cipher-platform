import crypto from 'node:crypto';

const SESSION_COOKIE = 'cipher_session';
const BODY = Symbol('cipherHttpBody');
const AUTH = Symbol('cipherHttpAuth');
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
export const AUTH_PROTOCOL = 'session-v1';

export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const digest = (s) => crypto.createHash('sha256').update(s).digest();
const secret = () => crypto.randomBytes(32).toString('base64url');
function equal(a, b) {
  return typeof a === 'string' && typeof b === 'string' &&
    crypto.timingSafeEqual(digest(a), digest(b));
}
function cookie(req) {
  const matches = String(req.headers.cookie || '').split(';')
    .map(s => s.trim()).filter(s => s.startsWith(SESSION_COOKIE + '='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(SESSION_COOKIE.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

// Credentials and sessions are never part of an object's JSON representation.
// Only trusted native/bootstrap code may issue a role; request bodies cannot.
export class HttpAccess {
  #operatorToken;
  #sessions = new Map();
  #observers = new Map();
  #originSessions = new Map();
  #now;
  constructor({ operatorToken = null, now = Date.now, maxSessions = 32,
    operatorTtlMs = 12 * 60 * 60 * 1000, guestTtlMs = 15 * 60 * 1000,
    guestIdleMs = 5 * 60 * 1000, guestRequests = 20 } = {}) {
    if (operatorToken !== null && !/^[a-f0-9]{64}$/.test(operatorToken)) throw new Error('INVALID_HTTP_AUTH_CONFIGURATION');
    this.#operatorToken = operatorToken;
    this.instance = crypto.randomUUID();
    this.#now = now;
    this.maxSessions = maxSessions;
    this.operatorTtlMs = operatorTtlMs;
    this.guestTtlMs = guestTtlMs;
    this.guestIdleMs = guestIdleMs;
    this.guestRequests = guestRequests;
  }
  #prune() {
    const now = this.#now();
    for (const [id, s] of this.#sessions) {
      if (now >= s.expires || (s.role === 'guest' && now - s.seen >= this.guestIdleMs)) this.#remove(id, s);
    }
  }
  #remove(id, session) {
    this.#sessions.delete(id);
    const observers = this.#observers.get(session);
    this.#observers.delete(session);
    for (const stop of [...(observers || [])]) stop();
  }
  #issue(role, subject, secure) {
    this.#prune();
    if (this.#sessions.size >= this.maxSessions) throw new HttpError(429, 'SESSION_CAPACITY');
    if (typeof subject !== 'string' || !subject || subject.length > 128) throw new Error('INVALID_SESSION_SUBJECT');
    const id = secret();
    const csrf = secret();
    const now = this.#now();
    const expires = now + (role === 'operator' ? this.operatorTtlMs : this.guestTtlMs);
    const session = { role, subject, csrf, expires, seen: now, requests: 0, history: [] };
    this.#sessions.set(digest(id).toString('hex'), session);
    return { id, csrf, expires, cookie: this.cookieHeader(id, expires, secure) };
  }
  issueOperatorSession({ secure = false } = {}) { return this.#issue('operator', 'operator', secure); }
  // Not an HTTP endpoint. A future accepted gateway must authenticate the
  // visitor before calling this trusted issuance method.
  issueGuestSession(subject, { secure = true } = {}) { return this.#issue('guest', subject, secure); }
  cookieHeader(id, expires, secure = false) {
    return SESSION_COOKIE + '=' + id + '; Path=/; HttpOnly; SameSite=Strict; Expires=' +
      new Date(expires).toUTCString() + (secure ? '; Secure' : '');
  }
  clearCookie(secure = false) {
    return SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' + (secure ? '; Secure' : '');
  }
  authenticate(req) {
    this.#prune();
    const bearer = /^Bearer ([a-f0-9]{64})$/.exec(String(req.headers.authorization || ''));
    if (bearer && this.#operatorToken && equal(bearer[1], this.#operatorToken)) {
      return { role: 'operator', subject: 'operator', via: 'native-bearer', session: null };
    }
    // A supplied invalid Authorization header never falls back to a cookie.
    if (req.headers.authorization !== undefined) return null;
    const id = cookie(req);
    const session = id && this.#sessions.get(digest(id).toString('hex'));
    if (!session) return null;
    session.seen = this.#now();
    return { role: session.role, subject: session.subject, via: 'cookie', session };
  }
  // SILENT SAME-DEVICE ORIGINS (operator law 2026-11-21): a configured trusted
  // origin - the daemon's own served UI, or a pinned platform extension - is
  // granted a persistent operator session WITHOUT any pairing ritual. Browser
  // pages cannot forge these origins (the browser sets Origin itself), and a
  // local process gains nothing it did not already have via the operator
  // token file. Empty configuration leaves behavior byte-identical to before.
  originSession(origin) {
    const key = String(origin || '');
    if (!key) throw new Error('ORIGIN_REQUIRED');
    const existing = this.#originSessions.get(key);
    if (existing) {
      const session = this.#sessions.get(digest(existing.id).toString('hex'));
      if (session) {
        session.seen = this.#now();
        return { role: session.role, subject: session.subject, via: 'origin-trust', session };
      }
      this.#originSessions.delete(key); // revoked or expired: fall through and re-issue
    }
    const subject = 'origin:' + key.slice(0, 112);
    const issued = this.#issue('operator', subject, false);
    this.#originSessions.set(key, { id: issued.id });
    const session = this.#sessions.get(digest(issued.id).toString('hex'));
    return { role: 'operator', subject, via: 'origin-trust', session };
  }
  // SAME-DEVICE SILENT BOOTSTRAP (operator law 2026-11-21, reaffirmed
  // 2026-11-24: "I do not want to have to provide a connection token or
  // anything to my own hardware on my own laptop that I've built myself -
  // that's fucking absurd").
  //
  // A browser NAVIGATING to the daemon's own origin is granted a persistent
  // operator session, and the session cookie rides back on the document
  // response. The human never sees, types or scans anything.
  //
  // The caller decides WHEN this applies, and it may only do so for a
  // top-level document navigation the browser itself identified. Sec-Fetch-*
  // are FORBIDDEN header names: a page cannot set them, so only the browser
  // can, and only from the real relationship to the request. A web page on
  // another origin is marked cross-site and is refused. A local process sends
  // no Sec-Fetch-* at all and is refused by default; a local process willing
  // to forge them sits in the same trust class as one that reads the operator
  // token file, which this same law explicitly permits for worker lanes.
  //
  // One session per device, reused across navigations. This never mints a
  // native-bearer principal and never re-bootstraps: the native-bearer rule
  // on /api/session/start still binds.
  sameDeviceSession({ secure = false } = {}) {
    const key = 'same-device';
    const existing = this.#originSessions.get(key);
    if (existing) {
      const session = this.#sessions.get(digest(existing.id).toString('hex'));
      if (session) {
        session.seen = this.#now();
        return {
          role: session.role, subject: session.subject, via: 'same-device', session,
          cookie: this.cookieHeader(existing.id, session.expires, secure),
        };
      }
      this.#originSessions.delete(key); // revoked or expired: fall through and re-issue
    }
    const issued = this.#issue('operator', key, secure);
    this.#originSessions.set(key, { id: issued.id });
    const session = this.#sessions.get(digest(issued.id).toString('hex'));
    return { role: 'operator', subject: key, via: 'same-device', session, cookie: issued.cookie };
  }
  revoke(principal) {
    for (const [id, session] of this.#sessions) if (session === principal?.session) this.#remove(id, session);
  }
  observeSession(principal, onEnd) {
    if (principal.via === 'native-bearer') return () => {};
    if (!this.isActive(principal)) throw new HttpError(401, 'SESSION_EXPIRED');
    const session = principal.session;
    const observers = this.#observers.get(session) || new Set();
    this.#observers.set(session, observers);
    let timer;
    let stopped = false;
    const cleanup = () => {
      stopped = true;
      clearTimeout(timer);
      observers.delete(stop);
      if (!observers.size) this.#observers.delete(session);
    };
    const stop = () => { if (!stopped) { cleanup(); onEnd(); } };
    const expire = () => {
      this.#prune();
      // A backwards clock adjustment must not expire a still-valid session.
      if (!stopped) { timer = setTimeout(expire, Math.max(1, session.expires - this.#now())); timer.unref(); }
    };
    observers.add(stop);
    timer = setTimeout(expire, Math.max(1, session.expires - this.#now()));
    timer.unref();
    return cleanup;
  }
  isActive(principal) {
    this.#prune();
    return principal.via === 'native-bearer' || [...this.#sessions.values()].includes(principal.session);
  }
  requireCsrf(req, principal) {
    if (!SAFE.has(req.method) && principal.via === 'cookie' &&
      !equal(String(req.headers['x-cipher-csrf'] || ''), principal.session.csrf)) {
      throw new HttpError(403, 'CSRF_REQUIRED');
    }
  }
  history(principal) { return principal.session.history.map(t => ({ ...t })); }
  admitGuest(principal) {
    if (principal.session.requests >= this.guestRequests) throw new HttpError(429, 'SESSION_QUOTA');
    principal.session.requests++;
  }
  appendGuest(principal, message, reply) {
    principal.session.history.push({ operator: message, reply });
    principal.session.history = principal.session.history.slice(-20);
  }
}

export function bindPrincipal(req, principal) { req[AUTH] = principal; }
export function requestPrincipal(req) { return req[AUTH] || null; }
export function requireOperator(req) {
  if (requestPrincipal(req)?.role !== 'operator') throw new HttpError(403, 'OPERATOR_REQUIRED');
}

export function validateOrigin(req, origins) {
  const expected = new Set(origins);
  const host = String(req.headers.host || '');
  if (![...expected].some(o => new URL(o).host === host)) throw new HttpError(403, 'HOST_DENIED');
  const origin = req.headers.origin;
  if (origin !== undefined && (typeof origin !== 'string' || !expected.has(origin))) throw new HttpError(403, 'ORIGIN_DENIED');
}

export function readJsonBody(req, limit = 1_000_000) {
  if (req[BODY]) return req[BODY];
  req[BODY] = new Promise((resolve, reject) => {
    const validType = /^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(req.headers['content-type'] || ''));
    const length = req.headers['content-length'];
    // A modest rejected upload is discarded before closing the response.
    // Closing with a body still in flight produced an observed connection
    // reset. Discarding has its own hard byte/time ceiling and never admits
    // an oversized body to a handler or buffers it for JSON parsing.
    const discardLimit = limit * 2;
    if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > discardLimit)) {
      reject(new HttpError(413, 'BODY_TOO_LARGE')); return;
    }
    const chunks = [];
    let bytes = 0;
    let settled = false;
    let rejection = !validType ? new HttpError(415, 'JSON_REQUIRED')
      : Number(length) > limit ? new HttpError(413, 'BODY_TOO_LARGE') : null;
    const timer = setTimeout(() => { req.pause(); fail(new HttpError(408, 'REQUEST_TIMEOUT')); }, 15000);
    timer.unref();
    const fail = e => { if (!settled) { settled = true; clearTimeout(timer); reject(e); } };
    req.on('data', chunk => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > discardLimit) { req.pause(); fail(new HttpError(413, 'BODY_TOO_LARGE')); return; }
      if (bytes > limit && !rejection) { rejection = new HttpError(413, 'BODY_TOO_LARGE'); chunks.length = 0; }
      if (!rejection) chunks.push(chunk);
    });
    req.on('aborted', () => fail(new HttpError(400, 'REQUEST_ABORTED')));
    req.on('error', () => fail(new HttpError(400, 'REQUEST_FAILED')));
    req.on('end', () => {
      if (settled) return;
      if (rejection) { fail(rejection); return; }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
        settled = true; clearTimeout(timer); resolve(value);
      } catch { fail(new HttpError(400, 'INVALID_JSON')); }
    });
  });
  return req[BODY];
}
