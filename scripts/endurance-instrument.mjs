// THE ENDURANCE INSTRUMENT - bounded stress, abort, cancellation and restart
// against an ISOLATED daemon.
//
// WHAT THIS IS FOR
//   Phase 3 asks four questions the product has never answered with evidence:
//   does the daemon survive concurrent load and refuse honestly, does an
//   aborted request or a cancelled turn leave anything behind, does state
//   survive a REAL restart, and what happens to memory. This instrument
//   measures each one against a real daemon and records the numbers.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted and a fetch naming
//   either is refused. Nothing leaves loopback. No token file is created, read
//   or written: the daemon is given an injected HttpAccess with a fixture
//   operator token, so no real credential exists anywhere in this process. The
//   resident engine port is held by this script's own socket, so nothing can
//   spawn a resident engine.
//
// WHAT IT CANNOT MEASURE, AND SAYS SO
//   A long-running turn needs a resident engine, and a seat start/stop cycle
//   needs a product route that does not exist. Both are declared NOT_MEASURED
//   with their reason. Neither is quietly dropped and neither can pass.
//
// MEMORY PRESSURE IS OBSERVED, NEVER MANUFACTURED
//   This instrument shares the machine with a live walkthrough and with the
//   operator. It records free memory and its own resident size before and
//   after the workload. It never allocates to make the machine hurt.
//
// THE RESTART IS A REAL RESTART
//   A second daemon is started in a SECOND PROCESS on the same home and the
//   same port. Restarting inside this process would keep every in-memory
//   structure alive and would measure nothing.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
const PRODUCTION_PORTS = [8741, 8788];
const FIXTURE_TOKEN = 'a'.repeat(64);
const CAP_MS = 20000;

const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const cap = (text, n) => { const s = String(text == null ? '' : text); return s.length > n ? s.slice(0, n) + '...' : s; };

// ---------------------------------------------------------------- the guard
export function makeFetchGuard({ productionPorts = [], realFetch, nodeOrigins = [], externalOrigins = [], productionHits = [] } = {}) {
  return async function guardedFetch(url, init) {
    const target = String(url);
    const bare = target.replace(/\?.*$/, '');
    nodeOrigins.push(bare);
    if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(target)) externalOrigins.push(bare);
    for (const port of productionPorts) {
      if (target.includes(':' + port)) {
        productionHits.push(bare);
        throw new Error('PRODUCTION_CONTACT_REFUSED ' + bare);
      }
    }
    return realFetch(url, init);
  };
}

// ------------------------------------------------------------- the aggregate
// The verdict of a concurrent case is its WORST request, never its best and
// never its average. An aggregate can never be better than what it contains.
export function aggregate(observations) {
  const list = (observations || []).filter(Boolean);
  if (!list.length) return { recorded: false, detail: 'no request was made' };
  const severity = (o) => {
    if (o.timedOut) return 5;
    if (o.error) return 4;
    if (o.aborted) return 3;
    const status = Number(o.status || 0);
    const code = o.json && typeof o.json.error === 'string' ? o.json.error : null;
    if (status >= 400 && !code) return 2;
    return 0;
  };
  let worst = list[0];
  for (const o of list) if (severity(o) > severity(worst)) worst = o;
  return { ...worst, recorded: true, requests: list.length };
}

// -------------------------------------------------------------- the verdict
export function classify(def, obs) {
  if (def && def.measured === false) return { status: 'NOT_MEASURED', reason: String(def.reason || 'declared unmeasured') };
  if (!obs) return { status: 'NOT_MEASURED', reason: 'the case was declared but never measured' };
  const expect = def.expect || { kind: 'answered' };
  if (obs.timedOut) return { status: 'FAIL', reason: 'NO_ANSWER_WITHIN_CAP' };
  if (expect.kind === 'aborted') {
    if (obs.aborted === true) return { status: 'PASS', reason: 'the client aborted the request on purpose' };
    if (obs.status) return { status: 'NOT_MEASURED', reason: 'the request answered in ' + Number(obs.ms || 0) + ' ms before the abort could fire, so nothing was aborted' };
    return { status: 'FAIL', reason: 'the request was expected to abort and neither aborted nor answered' };
  }
  if (obs.error) return { status: 'FAIL', reason: 'TRANSPORT_ERROR ' + String(obs.error) };
  const status = Number(obs.status || 0);
  const code = obs.json && typeof obs.json.error === 'string' ? obs.json.error : null;
  if (status >= 500 && !code) return { status: 'FAIL', reason: 'UNTYPED_SERVER_FAILURE ' + status };
  if (expect.kind === 'status') {
    if (status !== Number(expect.status)) return { status: 'FAIL', reason: 'EXPECTED_STATUS ' + expect.status + ' GOT ' + status };
    if (expect.errorCode && code !== expect.errorCode) return { status: 'FAIL', reason: 'EXPECTED_ERROR_CODE ' + expect.errorCode + ' GOT ' + (code || 'none') };
    for (const key of expect.jsonKeys || []) {
      if (!obs.json || !(key in obs.json)) return { status: 'FAIL', reason: 'MISSING_JSON_KEY ' + key };
    }
    for (const key of Object.keys(expect.jsonEquals || {})) {
      if (!obs.json || obs.json[key] !== expect.jsonEquals[key]) {
        return { status: 'FAIL', reason: 'EXPECTED_JSON ' + key + '=' + String(expect.jsonEquals[key]) + ' GOT ' + String(obs.json ? obs.json[key] : 'absent') };
      }
    }
    return { status: 'PASS', reason: 'status ' + status + (code ? ' ' + code : '') };
  }
  if (expect.kind === 'contains') {
    if (status !== Number(expect.status)) return { status: 'FAIL', reason: 'EXPECTED_STATUS ' + expect.status + ' GOT ' + status };
    const text = String(obs.text == null ? '' : obs.text);
    return text.includes(String(expect.text))
      ? { status: 'PASS', reason: 'the answer carries ' + String(expect.text) }
      : { status: 'FAIL', reason: 'MISSING_TEXT ' + String(expect.text) };
  }
  if (expect.kind === 'recorded') {
    for (const key of ['free_before_mb', 'free_after_mb', 'rss_before_mb', 'rss_after_mb']) {
      if (obs.recorded !== true || typeof obs[key] !== 'number') return { status: 'FAIL', reason: 'MISSING_MEASUREMENT ' + key };
    }
    return { status: 'PASS', reason: 'free ' + obs.free_before_mb + ' -> ' + obs.free_after_mb + ' MB, rss ' + obs.rss_before_mb + ' -> ' + obs.rss_after_mb + ' MB' };
  }
  if (expect.kind === 'clean') {
    return obs.clean === true
      ? { status: 'PASS', reason: String(obs.detail || 'clean') }
      : { status: 'FAIL', reason: 'HYGIENE ' + String(obs.detail || 'something was left behind') };
  }
  if (status >= 200 && status < 400) return { status: 'PASS', reason: 'answered ' + status };
  if (code) return { status: 'PASS', reason: 'refused with a typed code ' + code };
  return { status: 'FAIL', reason: 'REFUSAL_WITHOUT_A_CODE ' + status };
}

export function verdictFor(cases, guards = {}) {
  const counts = { PASS: 0, FAIL: 0, REVIEW: 0, NOT_MEASURED: 0 };
  for (const c of cases || []) counts[c.status] = (counts[c.status] || 0) + 1;
  const reasons = [];
  if (guards.runFailure) reasons.push('RUN_FAILURE ' + String(guards.runFailure));
  if (guards.hygieneOk === false) reasons.push('HYGIENE_FAILED ' + String(guards.hygieneDetail || ''));
  if ((guards.externalOrigins || []).length) reasons.push('EXTERNAL_ORIGIN ' + guards.externalOrigins.join(','));
  if (guards.productionContacted) reasons.push('PRODUCTION_PORT_CONTACTED');
  let verdict = 'PASS';
  if (counts.FAIL > 0 || reasons.length) verdict = 'FAIL';
  else if (counts.REVIEW > 0 || counts.NOT_MEASURED > 0) verdict = 'PASS_WITH_REVIEWS';
  if (!(cases || []).length) { verdict = 'FAIL'; reasons.push('NO_CASE_MEASURED'); }
  return { verdict, counts, reasons };
}

export function pressurePolicy(freeMb) {
  return {
    measure: true,
    manufacture: false,
    free_mb: Number(freeMb),
    reason: 'PRESSURE_OBSERVED_NEVER_MANUFACTURED - this instrument shares the machine with a live walkthrough and with the operator',
  };
}

// ----------------------------------------------------------------- the plan
export function planCases() {
  return [
    { id: 'concurrency-read-20', group: 'concurrency', label: '20 concurrent reads of /api/status',
      expect: { kind: 'answered' },
      run: { kind: 'concurrent', n: 20, requests: [{ method: 'GET', route: '/api/status' }] } },
    { id: 'concurrency-mixed-24', group: 'concurrency', label: '24 concurrent reads across six routes',
      expect: { kind: 'answered' },
      run: { kind: 'concurrent', n: 24, requests: [
        { method: 'GET', route: '/api/status' },
        { method: 'GET', route: '/api/turn' },
        { method: 'GET', route: '/api/memory' },
        { method: 'GET', route: '/api/capabilities' },
        { method: 'GET', route: '/api/chat/history' },
        { method: 'GET', route: '/api/seats' },
      ] } },
    { id: 'concurrency-chat-8', group: 'concurrency', label: '8 concurrent chat turns',
      expect: { kind: 'answered' },
      run: { kind: 'concurrent', n: 8, requests: [{ method: 'POST', route: '/api/chat', body: { message: 'endurance probe' } }] } },
    { id: 'health-after-load', group: 'concurrency', label: 'the daemon still answers after the load',
      expect: { kind: 'status', status: 200 },
      run: { kind: 'single', method: 'GET', route: '/api/status' } },
    { id: 'turn-idle-after-load', group: 'concurrency', label: 'no turn is left claiming to be live',
      expect: { kind: 'status', status: 200, jsonKeys: ['live'], jsonEquals: { live: false } },
      run: { kind: 'single', method: 'GET', route: '/api/turn' } },
    { id: 'abort-chat-mid-turn', group: 'abort', label: 'a chat turn aborted by the client after 40 ms',
      expect: { kind: 'aborted' },
      run: { kind: 'single', method: 'POST', route: '/api/chat', body: { message: 'endurance abort probe' }, abortAfterMs: 5 } },
    { id: 'health-after-abort', group: 'abort', label: 'the daemon still answers after the abort',
      expect: { kind: 'status', status: 200 },
      run: { kind: 'single', method: 'GET', route: '/api/status' } },
    { id: 'turn-idle-after-abort', group: 'abort', label: 'an aborted turn leaves no live turn behind',
      expect: { kind: 'status', status: 200, jsonKeys: ['live'], jsonEquals: { live: false } },
      run: { kind: 'turn-until-idle', capMs: 3000 } },
    { id: 'delegation-refuses-unapproved', group: 'cancellation', label: 'a local helper turn without operator approval is refused',
      expect: { kind: 'status', status: 403, errorCode: 'OPERATOR_CONFIRMATION_REQUIRED' },
      run: { kind: 'single', method: 'POST', route: '/api/delegation/local', body: { role: 'advisor', objective: 'endurance probe' } } },
    { id: 'delegation-cancel-invalid-id', group: 'cancellation', label: 'a cancel with a malformed id is refused',
      expect: { kind: 'status', status: 400, errorCode: 'INVALID_LOCAL_HELPER_CANCEL' },
      run: { kind: 'single', method: 'POST', route: '/api/delegation/local/cancel', body: { id: 'not-a-child-id' } } },
    { id: 'delegation-cancel-unknown-id', group: 'cancellation', label: 'a cancel for a turn that does not exist is refused',
      expect: { kind: 'status', status: 404, errorCode: 'LOCAL_HELPER_NOT_FOUND' },
      run: { kind: 'single', method: 'POST', route: '/api/delegation/local/cancel', body: { id: 'child-00000000-0000-0000-0000-000000000000' } } },
    { id: 'delegation-approved-turn', group: 'cancellation', label: 'an approved local helper turn answers or refuses with a code',
      expect: { kind: 'answered' },
      run: { kind: 'single', method: 'POST', route: '/api/delegation/local', body: { approved: true, role: 'advisor', objective: 'endurance probe' } } },
    { id: 'marker-write', group: 'restart', label: 'a memory record is written before the restart',
      expect: { kind: 'answered' },
      run: { kind: 'marker-write' } },
    { id: 'marker-read-before-restart', group: 'restart', label: 'the marker is readable before the restart',
      expect: { kind: 'contains', status: 200, text: 'MARKER' },
      run: { kind: 'marker-read' } },
    { id: 'restart-fresh-daemon-answers', group: 'restart', label: 'a freshly started daemon on the same home answers',
      expect: { kind: 'status', status: 200 },
      run: { kind: 'restart' } },
    { id: 'restart-marker-survives', group: 'restart', label: 'the marker written before the restart is still there',
      expect: { kind: 'contains', status: 200, text: 'MARKER' },
      run: { kind: 'restart-marker' } },
    { id: 'memory-observed', group: 'memory', label: 'free memory and resident size before and after',
      expect: { kind: 'recorded' },
      run: { kind: 'memory' } },
    { id: 'hygiene-clean', group: 'hygiene', label: 'no listener and no child process is left behind',
      expect: { kind: 'clean' },
      run: { kind: 'hygiene' } },
    { id: 'long-running-turn', group: 'abort', measured: false,
      reason: 'NOT_MEASURED - a long-running turn needs a resident engine, and this instrument holds the resident port so nothing can spawn one',
      expect: { kind: 'answered' } },
    { id: 'seat-start-stop-cycle', group: 'hygiene', measured: false,
      reason: 'NOT_MEASURED - no product route starts or stops a seat; src/engine/seat-launcher.mjs has no HTTP surface',
      expect: { kind: 'answered' } },
  ];
}

// -------------------------------------------------------------- the restart
async function runRestartProbe() {
  const HOME = String(process.env.ENDURANCE_HOME || '');
  const CIPHER_PORT = String(process.env.ENDURANCE_CIPHER_PORT || '');
  const RESIDENT_PORT = Number(process.env.ENDURANCE_RESIDENT_PORT || 0);
  if (!HOME || !CIPHER_PORT || !RESIDENT_PORT) {
    process.stderr.write('RESTART_PROBE_MISCONFIGURED\n');
    process.exit(2);
  }
  process.env.CIPHER_HOME = HOME;
  process.env.CIPHER_PORT = CIPHER_PORT;
  process.env.CIPHER_PRODUCTION = '0';
  process.env.CIPHER_ACTOR_WORKER = 'minimax';
  process.env.COVERT_PORT = String(RESIDENT_PORT);
  process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');
  const guard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
  await new Promise((resolve, reject) => { guard.once('error', reject); guard.listen(RESIDENT_PORT, '127.0.0.1', resolve); });
  const { createServer } = await import('../src/server.mjs');
  const { HttpAccess } = await import('../src/http-access.mjs');
  const access = new HttpAccess({ operatorToken: FIXTURE_TOKEN });
  const server = createServer({ access });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(CIPHER_PORT), '127.0.0.1', resolve); });
  process.stdout.write('READY\n');
  await new Promise(() => {});
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const probeServer = net.createServer();
    probeServer.once('error', () => resolve(false));
    probeServer.listen(port, '127.0.0.1', () => { probeServer.close(() => resolve(true)); });
  });
}

function waitExit(child, ms) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve(true);
    const timer = setTimeout(() => resolve(false), ms);
    child.once('exit', () => { clearTimeout(timer); resolve(true); });
  });
}

function memorySnapshot() {
  return {
    free_mb: Math.round(os.freemem() / 1048576),
    total_mb: Math.round(os.totalmem() / 1048576),
    rss_mb: Math.round(process.memoryUsage().rss / 1048576),
  };
}

function stats(observations) {
  const list = (observations || []).filter(Boolean);
  const ms = list.map((o) => Number(o.ms || 0)).sort((a, b) => a - b);
  if (!ms.length) return null;
  const statuses = {};
  for (const o of list) {
    const key = o.timedOut ? 'TIMEOUT' : o.error ? 'ERROR ' + o.error : o.aborted ? 'ABORTED' : String(o.status);
    statuses[key] = (statuses[key] || 0) + 1;
  }
  return {
    requests: ms.length,
    min_ms: ms[0],
    median_ms: ms[Math.floor(ms.length / 2)],
    max_ms: ms[ms.length - 1],
    statuses,
  };
}

// --------------------------------------------------------------- the runner
async function main() {
  if (String(process.env.ENDURANCE_ROLE || 'runner') === 'restart-probe') return await runRestartProbe();

  const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
  const HOME = process.env.ENDURANCE_HOME || path.join('L:/CipherScratch', 'endurance-' + STAMP);
  const OUT = path.join(REPO, 'artifacts', 'endurance-' + STAMP);
  const DOC = path.join(REPO, 'docs', 'audit', '2026-12-05-endurance.md');
  const CIPHER_PORT = String(process.env.ENDURANCE_CIPHER_PORT || 8801);
  const RESIDENT_PORT = Number(process.env.ENDURANCE_RESIDENT_PORT || 8802);
  const BASE = 'http://127.0.0.1:' + CIPHER_PORT;
  const marker = 'endurance-marker-' + STAMP;

  process.env.CIPHER_HOME = HOME;
  process.env.CIPHER_PORT = CIPHER_PORT;
  process.env.CIPHER_PRODUCTION = '0';
  process.env.CIPHER_ACTOR_WORKER = 'minimax';
  process.env.COVERT_PORT = String(RESIDENT_PORT);
  process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

  fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(path.dirname(DOC), { recursive: true });

  const nodeOrigins = [];
  const externalOrigins = [];
  const productionHits = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = makeFetchGuard({ productionPorts: PRODUCTION_PORTS, realFetch, nodeOrigins, externalOrigins, productionHits });

  const results = [];
  let runFailure = '';
  let server = null;
  let residentGuard = null;
  const sockets = new Set();
  let child = null;
  let childStderr = '';
  let markerBefore = false;
  let serverClosed = false;

  async function probe({ method = 'GET', route, body = null, abortAfterMs = null, capMs = CAP_MS }) {
    const controller = new AbortController();
    let timedOut = false;
    const started = Date.now();
    const capTimer = setTimeout(() => { timedOut = true; controller.abort(); }, capMs);
    const abortTimer = abortAfterMs === null ? null : setTimeout(() => controller.abort(), abortAfterMs);
    try {
      const headers = { Authorization: 'Bearer ' + FIXTURE_TOKEN };
      if (body !== null) headers['Content-Type'] = 'application/json';
      const res = await fetch(BASE + route, {
        method,
        headers,
        body: body === null ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* a non-JSON body is itself evidence */ }
      return { status: res.status, json, text: redact(text), ms: Date.now() - started };
    } catch (error) {
      if (timedOut) return { timedOut: true, ms: Date.now() - started };
      if (controller.signal.aborted === true) return { aborted: true, ms: Date.now() - started };
      return { error: String((error && (error.code || error.message)) || error), ms: Date.now() - started };
    } finally {
      clearTimeout(capTimer);
      if (abortTimer) clearTimeout(abortTimer);
    }
  }

  async function closeOwnDaemon() {
    if (serverClosed) return;
    serverClosed = true;
    for (const socket of sockets) { try { socket.destroy(); } catch { /* nothing to do */ } }
    if (server) await new Promise((resolve) => { server.close(() => resolve()); setTimeout(resolve, 4000); });
    if (residentGuard) await new Promise((resolve) => { residentGuard.close(() => resolve()); setTimeout(resolve, 4000); });
  }

  async function startRestartProbe() {
    await closeOwnDaemon();
    child = spawn(process.execPath, [SELF], {
      env: {
        ...process.env,
        ENDURANCE_ROLE: 'restart-probe',
        ENDURANCE_HOME: HOME,
        ENDURANCE_CIPHER_PORT: CIPHER_PORT,
        ENDURANCE_RESIDENT_PORT: String(RESIDENT_PORT),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stderr.on('data', (chunk) => { childStderr += String(chunk); });
    const ready = await new Promise((resolve) => {
      let seen = '';
      const timer = setTimeout(() => resolve(false), 25000);
      child.stdout.on('data', (chunk) => {
        seen += String(chunk);
        if (seen.includes('READY')) { clearTimeout(timer); resolve(true); }
      });
      child.once('exit', () => { clearTimeout(timer); resolve(false); });
    });
    return ready;
  }

  const plan = planCases();
  const before = memorySnapshot();
  let after = null;

  try {
    residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
    await new Promise((resolve, reject) => { residentGuard.once('error', reject); residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve); });
    const { createServer } = await import('../src/server.mjs');
    const { HttpAccess } = await import('../src/http-access.mjs');
    const access = new HttpAccess({ operatorToken: FIXTURE_TOKEN });
    server = createServer({ access });
    server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(CIPHER_PORT), '127.0.0.1', resolve); });

    for (const rawDef of plan) {
      const def = { ...rawDef, expect: { ...rawDef.expect } };
      if (def.expect.text === 'MARKER') def.expect.text = marker;
      if (def.measured === false) {
        results.push({ ...def, status: 'NOT_MEASURED', reason: def.reason, observation: null });
        console.log('CASE ' + def.id + ' NOT_MEASURED ' + def.reason);
        continue;
      }
      let observation = null;
      let detail = null;
      try {
        if (def.run.kind === 'single') {
          observation = await probe(def.run);
        } else if (def.run.kind === 'concurrent') {
          const requests = [];
          for (let i = 0; i < def.run.n; i += 1) requests.push(def.run.requests[i % def.run.requests.length]);
          const observations = await Promise.all(requests.map((r) => probe(r)));
          observation = aggregate(observations);
          detail = stats(observations);
        } else if (def.run.kind === 'turn-until-idle') {
          const startedPoll = Date.now();
          let last = null;
          let polls = 0;
          while (Date.now() - startedPoll < Number(def.run.capMs || 3000)) {
            last = await probe({ method: 'GET', route: '/api/turn' });
            polls += 1;
            if (last && last.json && last.json.live === false) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          observation = last;
          detail = { polls, settled_ms: Date.now() - startedPoll };
        } else if (def.run.kind === 'marker-write') {
          observation = await probe({ method: 'POST', route: '/api/memory', body: { form: 'operator', text: marker, tags: ['endurance'], source: 'endurance' } });
        } else if (def.run.kind === 'marker-read') {
          observation = await probe({ method: 'GET', route: '/api/memory?q=' + encodeURIComponent(marker) });
          markerBefore = String(observation.text || '').includes(marker);
        } else if (def.run.kind === 'restart') {
          const ready = await startRestartProbe();
          if (!ready) {
            observation = { error: 'RESTART_PROBE_NEVER_READY ' + cap(redact(childStderr), 300), ms: 0 };
          } else {
            observation = await probe({ method: 'GET', route: '/api/status' });
          }
        } else if (def.run.kind === 'restart-marker') {
          observation = markerBefore
            ? await probe({ method: 'GET', route: '/api/memory?q=' + encodeURIComponent(marker) })
            : null;
        } else if (def.run.kind === 'memory') {
          after = memorySnapshot();
          observation = {
            recorded: true,
            free_before_mb: before.free_mb,
            free_after_mb: after.free_mb,
            rss_before_mb: before.rss_mb,
            rss_after_mb: after.rss_mb,
            total_mb: before.total_mb,
            policy: pressurePolicy(before.free_mb),
          };
        } else if (def.run.kind === 'hygiene') {
          const problems = [];
          if (child && child.exitCode === null && child.signalCode === null) {
            child.kill();
            const exited = await waitExit(child, 8000);
            if (!exited) {
              problems.push('the restart probe process did not exit');
              try { child.kill('SIGKILL'); } catch { /* nothing more to do */ }
            }
          }
          for (const port of [Number(CIPHER_PORT), RESIDENT_PORT]) {
            const free = await portIsFree(port);
            if (!free) problems.push('a listener is still on port ' + port);
          }
          observation = {
            clean: problems.length === 0,
            detail: problems.length === 0
              ? 'no listener on ' + CIPHER_PORT + ' or ' + RESIDENT_PORT + ' and no child process survived'
              : problems.join('; '),
          };
        }
      } catch (error) {
        observation = { error: String((error && (error.code || error.message)) || error), ms: 0 };
      }
      const verdict = classify(def, observation);
      results.push({ ...def, status: verdict.status, reason: verdict.reason, observation, detail });
      console.log('CASE ' + def.id + ' ' + verdict.status + ' ' + verdict.reason + (detail ? ' ' + JSON.stringify(detail) : ''));
    }
  } catch (error) {
    runFailure = String((error && (error.code || error.message)) || error);
    console.log('RUN_FAILURE ' + runFailure);
  } finally {
    try { await closeOwnDaemon(); } catch { /* nothing more to do */ }
    if (child && child.exitCode === null && child.signalCode === null) {
      try { child.kill(); } catch { /* nothing more to do */ }
      await waitExit(child, 5000);
    }
  }

  const hygieneCase = results.find((r) => r.id === 'hygiene-clean');
  const hygieneOk = hygieneCase ? hygieneCase.status === 'PASS' : false;
  const summary = verdictFor(results, {
    runFailure,
    hygieneOk,
    hygieneDetail: hygieneCase ? hygieneCase.reason : 'the hygiene case never ran',
    externalOrigins,
    productionContacted: productionHits.length > 0,
  });

  const report = {
    instrument: 'endurance-instrument',
    stamp: STAMP,
    verdict: summary.verdict,
    counts: summary.counts,
    reasons: summary.reasons,
    run_failure: runFailure,
    home: HOME,
    cipher_port: Number(CIPHER_PORT),
    resident_port: RESIDENT_PORT,
    marker,
    memory: { before, after: after || null, policy: pressurePolicy(before.free_mb) },
    cases: results,
    external_origins: externalOrigins,
    production_hits: productionHits,
    node_origins: Array.from(new Set(nodeOrigins)),
  };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

  const doc = [];
  doc.push('# Endurance record - ' + STAMP);
  doc.push('');
  doc.push('Instrument: `scripts/endurance-instrument.mjs`, run against an isolated daemon on 127.0.0.1:' + CIPHER_PORT + ' with the resident port ' + RESIDENT_PORT + ' held by the instrument itself.');
  doc.push('');
  doc.push('- Verdict: **' + summary.verdict + '**');
  doc.push('- Cases: ' + results.length + ' (' + summary.counts.PASS + ' pass, ' + summary.counts.FAIL + ' fail, ' + summary.counts.REVIEW + ' review, ' + summary.counts.NOT_MEASURED + ' not measured)');
  doc.push('- External origins: ' + externalOrigins.length + '; production ports contacted: ' + productionHits.length);
  doc.push('- Run failure: ' + (runFailure || 'none'));
  doc.push('');
  doc.push('## Memory, observed and never manufactured');
  doc.push('');
  doc.push('Free memory ' + before.free_mb + ' MB before and ' + (after ? after.free_mb : 'not measured') + ' MB after, of ' + before.total_mb + ' MB total. The resident size of the instrument process, which hosts the daemon in the same process, went from ' + before.rss_mb + ' MB to ' + (after ? after.rss_mb : 'not measured') + ' MB.');
  doc.push('');
  doc.push('No memory was allocated to create pressure: ' + pressurePolicy(before.free_mb).reason + '.');
  doc.push('');
  doc.push('## Cases');
  doc.push('');
  doc.push('| case | group | status | reason |');
  doc.push('| --- | --- | --- | --- |');
  for (const r of results) doc.push('| ' + r.id + ' | ' + r.group + ' | ' + r.status + ' | ' + String(r.reason).replace(/\|/g, '/') + ' |');
  doc.push('');
  doc.push('## What this record does not prove');
  doc.push('');
  for (const r of results.filter((x) => x.status === 'NOT_MEASURED')) doc.push('- ' + r.id + ': ' + r.reason);
  doc.push('');
  fs.writeFileSync(DOC, doc.join('\n') + '\n');

  console.log('VERDICT=' + summary.verdict);
  console.log('COUNTS=' + JSON.stringify(summary.counts));
  console.log('REPORT=' + path.join(OUT, 'report.json'));
  console.log('DOC=' + DOC);
  process.exit(summary.verdict === 'FAIL' ? 1 : 0);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(SELF);
if (invokedDirectly) {
  await main();
}
