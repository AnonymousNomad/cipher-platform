// PLAN MODE live acceptance: real certified engine, real local file effects,
// real WORK pixels, and explicit cleanup. Production is never a fallback.
// Usage: node scripts/verify-plan-mode-live.mjs <E:\CipherScratch\plan-mode-live-*>

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertScratchPath, assertLeaseGrant, assertLocalPlan, shouldReleaseLease, isTransientFetchError } from './plan-live-contract.mjs';
import { startIsolatedDaemon, childExit, stopTrackedChild, waitForPort } from './start-plan-mode-isolated.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = path.resolve(process.argv[2] || '');
const leaseFile = path.join(scratch, 'lease.json');
const artifactDir = path.join(ROOT, 'artifacts', path.basename(scratch));
const base = 'http://127.0.0.1:8799';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const report = {
  at: new Date().toISOString(), scratch, base, engineBase: 'http://127.0.0.1:8798',
  execution_path: 'resident-local', checks: [], captures: [], errors: [],
};
let daemon = null;
let session = null;
let goalId = null;
let plan = null;
let missionDone = false;
let cleanup = { daemon_stopped: false, engine_port_closed: false, daemon_port_closed: false, lease_released: false };

fs.mkdirSync(artifactDir, { recursive: true });
fs.mkdirSync(path.join(scratch, 'evidence'), { recursive: true });

function saveReport(verdict = 'IN_PROGRESS') {
  report.verdict = verdict;
  report.cleanup = cleanup;
  report.mission_done = missionDone;
  const bytes = JSON.stringify(report, null, 2);
  fs.writeFileSync(path.join(scratch, 'evidence', 'report.json'), bytes, 'utf8');
  fs.writeFileSync(path.join(artifactDir, 'report.json'), bytes, 'utf8');
}

function check(name, pass, detail = null) {
  report.checks.push({ name, pass: Boolean(pass), detail });
  return Boolean(pass);
}

async function establishSession() {
  const navigation = await new Promise((resolve, reject) => {
    const request = http.request(`${base}/desktop/work.html`, {
      headers: { 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'same-origin' },
    }, (response) => {
      response.resume();
      resolve({ status: response.statusCode, setCookie: response.headers['set-cookie'] || [] });
    });
    request.on('error', reject);
    request.end();
  });
  if (navigation.status !== 200) throw new Error(`NAVIGATION_FAILED_${navigation.status}`);
  const cookie = navigation.setCookie.map((item) => item.split(';')[0]).join('; ');
  if (!cookie) throw new Error('NO_SESSION_COOKIE - same-device silent bootstrap failed');
  const response = await fetch(`${base}/api/session`, { headers: { cookie } });
  const body = await response.json();
  if (body.authenticated !== true || !body.csrf) throw new Error('NO_OPERATOR_SESSION');
  session = { cookie, csrf: body.csrf };
}

async function api(route, method = 'GET', payload = undefined) {
  const attempts = method === 'GET' ? 3 : 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      if (!session) await establishSession();
      const response = await fetch(`${base}${route}`, {
        method,
        headers: {
          cookie: session.cookie,
          'X-Cipher-CSRF': session.csrf,
          'Content-Type': 'application/json',
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      const text = await response.text();
      let body;
      try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
      if (!response.ok) {
        const error = new Error(`${method} ${route} -> ${response.status}: ${text.slice(0, 500)}`);
        error.status = response.status;
        error.body = body;
        throw error;
      }
      return body;
    } catch (error) {
      const transient = isTransientFetchError(error);
      report.transient_errors ||= [];
      report.transient_errors.push({ route, method, attempt, transient, code: error?.cause?.code || null });
      if (!transient || attempt === attempts) throw error;
      await sleep(500 * attempt);
    }
  }
  throw new Error('UNREACHABLE_API_RETRY_STATE');
}

function capture(label, extra = []) {
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'capture-plan-mode-ui.mjs'), base, artifactDir, label, ...extra,
  ], { encoding: 'utf8', timeout: 120000, windowsHide: true });
  const record = { label, status: result.status, error: result.error?.message || null };
  report.captures.push(record);
  return result.status === 0;
}

async function waitForEngine() {
  const deadline = Date.now() + 240000;
  let latest = null;
  while (Date.now() < deadline) {
    latest = await api('/api/engine');
    if (latest.ready === true && latest.certified === true) return latest;
    await sleep(1500);
  }
  throw new Error(`ENGINE_NOT_READY: ${latest?.reason || 'timeout'}`);
}

async function main() {
  report.stage = 'preflight';
  assertScratchPath(scratch);
  const lease = JSON.parse(fs.readFileSync(leaseFile, 'utf8'));
  assertLeaseGrant(lease, lease.lease_id);
  if (fs.existsSync(path.join(scratch, 'home', 'state', 'goals.jsonl'))) throw new Error('LIVE_SCRATCH_NOT_FRESH');

  report.stage = 'daemon-start';
  daemon = await startIsolatedDaemon({ scratch });
  report.daemon_log = daemon.logFile;
  const healthDeadline = Date.now() + 60000;
  for (;;) {
    try {
      const health = await fetch(`${base}/health`);
      if (health.ok) break;
    } catch { /* daemon is starting */ }
    if (Date.now() > healthDeadline) throw new Error('DAEMON_NOT_READY');
    if (daemon.child.exitCode !== null) throw new Error(`DAEMON_EXITED_${daemon.child.exitCode}`);
    await sleep(500);
  }
  report.stage = 'status';
  const status = await api('/api/status');
  if (path.resolve(status.home).toLowerCase() !== path.join(scratch, 'home').toLowerCase()) {
    throw new Error(`CIPHER_HOME_MISMATCH: ${status.home}`);
  }
  report.stage = 'engine-ready';
  const engine = await waitForEngine();
  report.engine = {
    ready: engine.ready === true,
    certified: engine.certified === true,
    build: engine.build_id_observed || engine.build_id_expected || null,
    model: engine.model_identity || null,
  };

  report.stage = 'goal-create';
  const workspace = path.join(scratch, 'missions', 'local-proof');
  fs.mkdirSync(workspace, { recursive: true });
  const created = await api('/api/goals', 'POST', {
    objective: 'Create first.txt containing CIPHER_PLAN_S1, then second.txt containing CIPHER_PLAN_S2 in the mission workspace using local tools only.',
    acceptance: ['file contains: first.txt :: CIPHER_PLAN_S1', 'file contains: second.txt :: CIPHER_PLAN_S2'],
    workspace,
    operator_requested: true,
    budget: { max_steps: 6, max_tool_calls: 12, max_defers: 2, max_ms: 600000 },
  });
  goalId = created.goal.id;
  report.goal_id = goalId;
  report.stage = 'plan-draft';
  const drafted = await api(`/api/goals/${encodeURIComponent(goalId)}/plan/draft`, 'POST', {
    instructions: 'Exactly two ordered steps S1 then S2. S1 writes first.txt with CIPHER_PLAN_S1. S2 writes second.txt with CIPHER_PLAN_S2. Use fs_write and optionally fs_read only. Do not delegate.',
  });
  plan = drafted.plan;
  assertLocalPlan(plan);
  report.plan = plan;
  capture('awaiting');
  capture('modify', ['--modify']);

  report.stage = 'approve';
  const approved = await api(`/api/goals/${encodeURIComponent(goalId)}/plan/approve`, 'POST', { expected_version: plan.version });
  report.approval = approved.plan.approval;
  const grant = await api('/api/authority/grant', 'POST', {
    name: 'fs_write', scope: 'standing', note: 'isolated PLAN MODE scratch acceptance only',
  });
  report.scratch_authority_grant = grant;
  await api(`/api/goals/${encodeURIComponent(goalId)}/run`, 'POST', {});
  capture('running');

  report.stage = 'goal-poll';
  let goal = null;
  const deadline = Date.now() + 600000;
  while (Date.now() < deadline) {
    goal = (await api(`/api/goals/${encodeURIComponent(goalId)}`)).goal;
    if (['done', 'exhausted', 'stopped', 'blocked', 'blocked_plan'].includes(goal.status)) break;
    await sleep(2000);
  }
  report.goal = goal;
  missionDone = goal?.status === 'done';
  check('goal reached done with real local execution', missionDone, goal?.stopped_reason || null);
  const first = path.join(workspace, 'first.txt');
  const second = path.join(workspace, 'second.txt');
  const firstText = fs.existsSync(first) ? fs.readFileSync(first, 'utf8') : null;
  const secondText = fs.existsSync(second) ? fs.readFileSync(second, 'utf8') : null;
  report.files = {
    first: { path: first, content: firstText, sha256: firstText === null ? null : crypto.createHash('sha256').update(firstText).digest('hex') },
    second: { path: second, content: secondText, sha256: secondText === null ? null : crypto.createHash('sha256').update(secondText).digest('hex') },
  };
  check('first.txt has exact independently read content', firstText === 'CIPHER_PLAN_S1');
  check('second.txt has exact independently read content', secondText === 'CIPHER_PLAN_S2');
  check('steps executed in approved order', JSON.stringify(goal?.attempts?.map((attempt) => attempt.step_id)) === JSON.stringify(['S1', 'S2']), goal?.attempts?.map((attempt) => attempt.step_id));
  const events = (goal?.attempts || []).flatMap((attempt) => (attempt.execution_trace?.events || []).map((event) => ({ attempt, event })));
  check('every tool event cites the approved plan and active step', events.filter(({ event }) => event.kind.startsWith('tool.execution')).every(({ attempt, event }) => event.data?.plan_id === plan.id && event.data?.plan_version === plan.version && event.data?.step_id === attempt.step_id));
  check('no unplanned tool ran in the mission', !events.some(({ event }) => event.kind.startsWith('tool.execution') && event.data?.step_id === 'UNPLANNED'));
  check('all original goal acceptance checks verified', (goal?.acceptance_checks || []).length === 2 && goal.acceptance_checks.every((entry) => entry.status === 'VERIFIED'));
  capture('verified');
  capture('verified-narrow', ['--narrow']);
  capture('unavailable', ['--unavailable']);
}

async function cleanupLive() {
  try {
    if (session) await api('/api/shutdown', 'POST', {});
    cleanup.daemon_stopped = daemon ? await childExit(daemon.child, 30000) : true;
  } catch (error) {
    report.errors.push(`shutdown: ${String(error?.message || error)}`);
  }
  if (daemon && !cleanup.daemon_stopped) cleanup.daemon_stopped = await stopTrackedChild(daemon.child);
  cleanup.daemon_port_closed = await waitForPort(8799, { open: false, timeoutMs: 30000 });
  cleanup.engine_port_closed = await waitForPort(8798, { open: false, timeoutMs: 30000 });
  if (daemon && !cleanup.daemon_stopped && cleanup.daemon_port_closed && cleanup.engine_port_closed) {
    cleanup.daemon_stopped = await childExit(daemon.child, 30000);
  }
  if (fs.existsSync(leaseFile) && shouldReleaseLease(cleanup)) {
    const released = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'plan-mode-lease.mjs'), 'release', leaseFile], {
      encoding: 'utf8', timeout: 60000, windowsHide: true,
    });
    const releaseFile = `${leaseFile}.release.json`;
    const releaseBody = fs.existsSync(releaseFile) ? JSON.parse(fs.readFileSync(releaseFile, 'utf8')) : null;
    cleanup.lease_released = released.status === 0 && releaseBody?.release?.released === true;
    cleanup.lease_id = releaseBody?.lease_id || null;
  } else if (fs.existsSync(leaseFile)) {
    cleanup.lease_retained_for_recovery = true;
    cleanup.lease_id = JSON.parse(fs.readFileSync(leaseFile, 'utf8')).lease_id || null;
  }
}

try {
  await main();
} catch (error) {
  report.failure = {
    stage: report.stage || null,
    code: error?.body?.error || error?.code || error?.name || 'ERROR',
    message: String(error?.message || error),
    detail: error?.body?.detail ?? null,
  };
  report.errors.push(String(error?.stack || error?.message || error));
} finally {
  await cleanupLive();
  check('isolated daemon stopped', cleanup.daemon_stopped);
  check('daemon port 8799 closed', cleanup.daemon_port_closed);
  check('engine port 8798 closed', cleanup.engine_port_closed);
  check('MODEL lease released', cleanup.lease_released, cleanup.lease_id);
  const captureClean = report.captures.length > 0 && report.captures.every((entry) => entry.status === 0);
  check('all browser captures completed without console/page errors', captureClean, report.captures);
  const passed = missionDone && report.errors.length === 0 && report.checks.every((entry) => entry.pass);
  saveReport(passed ? 'PASS_PLAN_MODE_LIVE' : 'FAIL_PLAN_MODE_LIVE');
  console.log(JSON.stringify({ verdict: report.verdict, goal_id: goalId, checks: report.checks, errors: report.errors, report: path.join(artifactDir, 'report.json') }, null, 2));
  process.exitCode = passed ? 0 : 1;
}
