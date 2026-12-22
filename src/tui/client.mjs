// THE TERMINAL CLIENT'S TRANSPORT.
//
// The CLI talks to the running daemon on loopback, with the operator token
// read from the same place the daemon itself wrote it (state/http-auth/
// operator.token). The token value is never printed, logged or returned in any
// output: it only ever goes into one Authorization header.

import http from 'node:http';
import { CIPHER_HOME, HOST, PORT } from '../config.mjs';
import { readHttpToken } from '../http-credential.mjs';

export const DEFAULT_TIMEOUT_MS = 30000;
// A model turn can run for minutes (thinking, tools, a cold prompt); the
// client waits longer than the daemon's own work instead of cutting it off.
export const TURN_TIMEOUT_MS = 30 * 60 * 1000;

export function tokenFromHome(home = CIPHER_HOME) {
  return readHttpToken(home);
}

export function defaultBaseUrl() {
  return `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`;
}

// One HTTP request to the daemon. Resolves to
//   { ok, status, data, error }
// ok is true only for a 2xx response with a JSON (or empty) body.
// error is a short code: NO_TOKEN, UNREACHABLE, TIMEOUT, ABORTED, HTTP_ERROR.
export function requestJson(urlString, { method = 'GET', body, headers = {}, token = null, timeoutMs = DEFAULT_TIMEOUT_MS, signal = null } = {}) {
  return new Promise((resolve) => {
    let target;
    try { target = new URL(urlString); } catch { resolve({ ok: false, status: 0, data: null, error: 'BAD_URL' }); return; }
    const lib = target.protocol === 'https:' ? null : http;
    if (!lib) { resolve({ ok: false, status: 0, data: null, error: 'BAD_PROTOCOL' }); return; }
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), 'utf8');
    const h = { Accept: 'application/json', ...headers };
    if (token) h.Authorization = 'Bearer ' + token;
    if (payload) { h['Content-Type'] = 'application/json'; h['Content-Length'] = payload.length; }
    let settled = false;
    const done = (value) => { if (settled) return; settled = true; if (timer) clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); resolve(value); };
    let timer = null;
    function onAbort() { req.destroy(); done({ ok: false, status: 0, data: null, error: 'ABORTED' }); }
    const req = lib.request(target, { method, headers: h }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = null; }
        const status = res.statusCode || 0;
        if (status >= 200 && status < 300) done({ ok: true, status, data });
        else done({ ok: false, status, data, error: (data && (data.error || data.message)) || `HTTP_${status}` });
      });
      res.on('error', () => done({ ok: false, status: 0, data: null, error: 'NETWORK_ERROR' }));
    });
    req.on('error', (err) => {
      const code = err && err.code ? String(err.code) : 'NETWORK_ERROR';
      done({ ok: false, status: 0, data: null, error: code === 'ECONNREFUSED' ? 'UNREACHABLE' : code });
    });
    if (timeoutMs > 0) timer = setTimeout(() => { req.destroy(); done({ ok: false, status: 0, data: null, error: 'TIMEOUT' }); }, timeoutMs);
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    if (payload) req.write(payload);
    req.end();
  });
}

export function createClient({ baseUrl = defaultBaseUrl(), token = tokenFromHome(), timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const base = String(baseUrl).replace(/\/+$/, '');
  const get = (path, opts = {}) => requestJson(base + path, { method: 'GET', token, timeoutMs, ...opts });
  const post = (path, body = {}, opts = {}) => requestJson(base + path, { method: 'POST', body, token, timeoutMs, ...opts });
  return { baseUrl: base, token, timeoutMs, get, post, request: (path, opts) => requestJson(base + path, { token, timeoutMs, ...opts }) };
}

// The daemon's event lane (SSE). Used only to show a turn's progress; losing
// it never breaks a turn. Returns { close }.
export function openEvents(client, onFrame) {
  let closed = false;
  let req = null;
  let reconnect = null;
  let lastError = null;
  const connect = () => {
    if (closed || !client.token) return;
    try {
      const target = new URL(client.baseUrl + '/api/events');
      req = http.request(target, { method: 'GET', headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + client.token } }, (res) => {
        res.setEncoding('utf8');
        let buf = '';
        res.on('data', (chunk) => {
          buf += chunk;
          let sep;
          while ((sep = buf.indexOf('\n\n')) !== -1) {
            const block = buf.slice(0, sep); buf = buf.slice(sep + 2);
            for (const line of block.split(/\r?\n/)) {
              if (!line.startsWith('data:')) continue;
              try { onFrame(JSON.parse(line.slice(5).trim())); } catch { /* a bad frame is ignored */ }
            }
          }
        });
        res.on('end', () => { if (!closed) schedule(); });
        res.on('error', () => { if (!closed) schedule(); });
      });
      req.on('error', (err) => { lastError = err; if (!closed) schedule(); });
      req.end();
    } catch (err) { lastError = err; if (!closed) schedule(); }
  };
  const schedule = () => { if (closed || reconnect) return; reconnect = setTimeout(() => { reconnect = null; connect(); }, 3000); if (reconnect.unref) reconnect.unref(); };
  connect();
  return {
    close() { closed = true; if (reconnect) clearTimeout(reconnect); if (req) req.destroy(); },
    get lastError() { return lastError; },
  };
}
