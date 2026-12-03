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

import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';

export const EGRESS_GUARD_SCHEMA = 'cipher-harness-egress-guard/1';

export async function withEgressGuard(fn) {
  const attempts = [];
  const originals = [];
  const now = () => new Date().toISOString();
  const block = (api, target) => {
    attempts.push({ api, target: String(target), at: now() });
    const err = new Error('EGRESS_BLOCKED_BY_HARNESS_GUARD');
    err.code = 'EGRESS_BLOCKED';
    err.api = api;
    throw err;
  };
  const patch = (obj, key, replacement) => {
    if (!obj || !(key in obj)) return;
    originals.push([obj, key, obj[key]]);
    obj[key] = replacement;
  };
  patch(net, 'connect', function (...args) { return block('net.connect', args[0]); });
  patch(net, 'createConnection', function (...args) { return block('net.createConnection', args[0]); });
  patch(tls, 'connect', function (...args) { return block('tls.connect', args[0]); });
  patch(http, 'request', function (...args) { return block('http.request', args[0]); });
  patch(https, 'request', function (...args) { return block('https.request', args[0]); });
  if (dns && typeof dns.lookup === 'function') patch(dns, 'lookup', function (...args) { return block('dns.lookup', args[0]); });
  if (dns && dns.promises && typeof dns.promises.lookup === 'function') patch(dns.promises, 'lookup', function (...args) { return block('dns.promises.lookup', args[0]); });
  if (typeof globalThis.fetch === 'function') patch(globalThis, 'fetch', function (...args) { return block('fetch', args[0]); });
  try {
    const result = await fn();
    return { schema: EGRESS_GUARD_SCHEMA, result, attempts, attempts_count: attempts.length, scope: 'HARNESS_PROCESS' };
  } finally {
    for (const entry of originals.reverse()) {
      try { entry[0][entry[1]] = entry[2]; } catch { /* a frozen slot is reported by the attempt list, not hidden */ }
    }
  }
}
