// THE EGRESS GUARD.
//
// The sovereignty claim is that a mission on this machine needs no external
// connection. That claim is only worth something if it is MEASURED, so the
// harness observes its own process for the duration of a mission: every
// outbound API is intercepted, the attempt is recorded, and the attempt is
// refused. A mission that completes with zero recorded attempts has proved
// zero external connections FOR THIS PROCESS.
//
// THE LIMIT IS STATED, NOT HIDDEN: this guard observes the harness process.
// It does not observe sockets opened by a child process it spawns. A mission
// that runs a command must therefore also be audited by capability class.
//
// LOOPBACK IS THE MACHINE, NOT EGRESS (2026-12-05). A local-first mission must
// be able to reach its own certified engine on 127.0.0.1, so `allowLoopback`
// permits 127.0.0.0/8, localhost and ::1 - and still RECORDS the call, so a
// receipt says what the mission reached instead of implying zero. Everything
// else stays refused. The default is unchanged: without the option, loopback
// is refused exactly as before.
//
// RE-ENTRANT BY CONSTRUCTION. The first version patched the globals and
// restored them in a finally, so two OVERLAPPING guards restored each other's
// wrappers: the outer restored the real fetch while the inner still ran, and the
// inner then wrote the outer's blocking wrapper back as if it were the
// original - leaving globalThis.fetch patched forever, and leaving the first
// mission unprotected. A mission runner that wraps each step is exactly that
// shape. So one install is shared, every active guard has its own sink, and
// the patches come off once when the last guard leaves.

import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';

export const EGRESS_GUARD_SCHEMA = 'cipher-harness-egress-guard/1';

const isLoopbackHost = (host) =>
  typeof host === 'string' && (host === 'localhost' || host === '::1' || /^127\./.test(host));

// The target arrives in several shapes: a URL string, an options object, or a
// (port, host) pair. Read the host out of whichever one the caller used.
function normaliseHost(candidate) {
  const trimmed = String(candidate).trim();
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']');
    return end > 0 ? trimmed.slice(1, end) : trimmed;
  }
  // Exactly one colon means host:port. More than one is an IPv6 literal.
  return trimmed.split(':').length - 1 === 1 ? trimmed.split(':')[0] : trimmed;
}

function hostOf(args) {
  const first = args[0];
  if (typeof first === 'string') {
    try { return new URL(first).hostname.replace(/^\[|\]$/g, ''); } catch { /* not a URL */ }
  }
  let candidate = null;
  if (first && typeof first === 'object') candidate = first.hostname ?? first.host ?? null;
  else if (typeof first === 'number' && typeof args[1] === 'string') candidate = args[1];
  else if (typeof first === 'string') candidate = first;
  return typeof candidate === 'string' ? normaliseHost(candidate) : null;
}

let depth = 0;
let originals = null;
const sinks = [];

function install() {
  originals = [];
  const patch = (obj, key, replacement) => {
    if (!obj || !(key in obj)) return;
    originals.push([obj, key, obj[key]]);
    obj[key] = replacement(obj[key]);
  };
  const wrap = (api) => (original) => function (...args) {
    const host = hostOf(args);
    // FAIL CLOSED: any active guard that forbids loopback wins, so an outer
    // strict guard is never loosened by an inner permissive one.
    const permitted = sinks.length > 0 && isLoopbackHost(host) && sinks.every((s) => s.allowLoopback);
    const record = { api, target: String(args[0]), at: new Date().toISOString(), permitted };
    for (const sink of sinks) sink.attempts.push(record);
    if (permitted) return original.apply(this, args);
    const err = new Error('EGRESS_BLOCKED_BY_HARNESS_GUARD');
    err.code = 'EGRESS_BLOCKED';
    err.api = api;
    throw err;
  };
  patch(net, 'connect', wrap('net.connect'));
  patch(net, 'createConnection', wrap('net.createConnection'));
  patch(tls, 'connect', wrap('tls.connect'));
  patch(http, 'request', wrap('http.request'));
  patch(https, 'request', wrap('https.request'));
  if (dns && typeof dns.lookup === 'function') patch(dns, 'lookup', wrap('dns.lookup'));
  if (dns && dns.promises && typeof dns.promises.lookup === 'function') patch(dns.promises, 'lookup', wrap('dns.promises.lookup'));
  if (typeof globalThis.fetch === 'function') patch(globalThis, 'fetch', wrap('fetch'));
}

function uninstall() {
  if (!originals) return;
  for (const entry of originals.reverse()) {
    try { entry[0][entry[1]] = entry[2]; } catch { /* a frozen slot is reported by the attempt list, not hidden */ }
  }
  originals = null;
}

export async function withEgressGuard(fn, { allowLoopback = false } = {}) {
  const attempts = [];
  if (depth === 0) install();
  depth += 1;
  sinks.push({ attempts, allowLoopback });
  try {
    const result = await fn();
    return {
      schema: EGRESS_GUARD_SCHEMA,
      result,
      attempts,
      attempts_count: attempts.length,
      blocked_count: attempts.filter((a) => a.permitted !== true).length,
      scope: 'HARNESS_PROCESS',
      allow_loopback: allowLoopback,
      nested_depth: depth - 1,
    };
  } finally {
    sinks.pop();
    depth -= 1;
    if (depth === 0) uninstall();
  }
}
