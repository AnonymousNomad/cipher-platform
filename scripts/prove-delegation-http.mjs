// THE DELEGATION HTTP PROOF - POST /api/delegation/local driven over real HTTP.
//
// WHAT THIS PROVES
//   That the local-helper delegation lane works through the PRODUCT'S OWN HTTP
//   ROUTES, not only through a proof script calling the internals: an operator
//   session creates a bounded advisory task, a real sidecar seat started by the
//   product's own launcher answers it, and the task is read back through the
//   read routes with attribution that names the seat and never the resident.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted: every node-side fetch
//   and every browser request is recorded, and a request naming either port is
//   REFUSED rather than sent. Nothing may leave loopback at all. The seat runs
//   on its own port with its own token file inside a scratch home, and the
//   Cipher daemon is a scratch instance on its own port. The certified artifact
//   directory is never written: the engine's working directory is the seat's
//   own state directory.
//
// WHY THIS SCRIPT HOLDS THE RESIDENT PORT
//   The scratch daemon's resident engine port is pointed at a port THIS script
//   holds with a socket that accepts and closes. The supervisor's ownership
//   decision is a pure function: a port held by a process it does not own is
//   REFUSED - never terminated, never recycled - so this proof cannot spawn a
//   resident engine and cannot reach the production one. The delegation turns
//   are served by the sidecar seat, which never uses the resident gate.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'delegation-http-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'delegation-http-' + STAMP);

const SEAT_ID = process.env.DELEGATION_HTTP_SEAT || 'distill-cpu';
const SEAT_PORT = Number(process.env.DELEGATION_HTTP_SEAT_PORT || 8794);
const CIPHER_PORT = String(process.env.DELEGATION_HTTP_CIPHER_PORT || 8796);
const RESIDENT_PORT = Number(process.env.DELEGATION_HTTP_RESIDENT_PORT || 8795);
const PRODUCTION_PORTS = [8741, 8788];

// CIPHER_HOME MUST be scratch before any src import.
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(RESIDENT_PORT);
process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const isLoopback = (target) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(String(target));
const has64 = (text) => /\b[0-9a-fA-F]{64}\b/.test(String(text || ''));
// A credential PATH is a token file location: a token_file key, or a value that
// names a token file. An instruction that names the ENVIRONMENT VARIABLE a seat
// needs (CIPHER_SEAT_<ID>_TOKEN_FILE) is not a credential path and must not be
// counted as one. The first version of this regex did exactly that and reported
// a leak in a projection that carries none - MEASURED against seatProjection():
// the only matches were inside unconfigured-seat detail strings.
const hasCredentialPath = (text) => /["']token_file["']\s*:|engine-token\.txt|\.token["']/i.test(String(text || ''));

// Every node-side request is recorded. A production port is refused rather than
// sent, and anything that is not loopback is recorded as egress.
const nodeOrigins = [];
const externalOrigins = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  const clean = target.replace(/\?.*$/, '');
  nodeOrigins.push(clean);
  if (!isLoopback(target)) externalOrigins.push(clean);
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

// The resident port is held by this process, so the supervisor can only refuse.
const residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
await new Promise((resolve, reject) => {
  residentGuard.once('error', reject);
  residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve);
});

const { startSeat, stopSeat, seatStatus } = await import('../src/engine/seat-launcher.mjs');
const { seatEntry, seatEndpoint } = await import('../src/models/seats.mjs');
const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

function listeners(ports) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      'Get-NetTCPConnection -LocalPort ' + ports.join(',') + ' -State Listen -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess | ConvertTo-Json -Compress'],
      { encoding: 'utf8', timeout: 25000, windowsHide: true });
    const text = String(out).trim();
    if (!text) return {};
    const parsed = JSON.parse(text);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const map = {};
    for (const row of rows) map[String(row.LocalPort)] = Number(row.OwningProcess);
    return map;
  } catch {
    return {};
  }
}

const TASK_A = {
  role: 'cipher-local-planner',
  objective: 'State in one sentence what a Python list comprehension does. Do not write code.',
  acceptance_criteria: ['Exactly one sentence, no code block.'],
  constraints: ['No code.'],
};

const TASK_B = {
  role: 'cipher-local-reviewer',
  objective: 'Name the three primary colours of pigment in one short sentence. Do not write code.',
  acceptance_criteria: ['Exactly one sentence, no code block.'],
  constraints: ['No code.'],
};

const report = {
  schema: 'cipher-delegation-http/1',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - the delegation lane driven over real HTTP; production 8741/8788 never contacted',
  home: HOME,
  ports: { seat: SEAT_PORT, cipher: Number(CIPHER_PORT), resident_guard: RESIDENT_PORT },
  resident_guard: { port: RESIDENT_PORT, held: true, reason: 'SUPERVISOR_OWNERSHIP_DECISION_IS_REFUSE_WHEN_PORT_IS_HELD_BY_ANOTHER_PROCESS' },
  port_table_before: null,
  session: null,
  seat_start: null,
  seat_endpoint: null,
  seat_status_after_start: null,
  seats_route: null,
  unapproved_post: null,
  unknown_seat: null,
  seat_and_job: null,
  named_seat: null,
  job_routed: null,
  list_route: null,
  invalid_id: null,
  unknown_id: null,
  cancel_route: null,
  seat_stop: null,
  seat_status_after_stop: null,
  port_table_after: null,
  node_origins: null,
  browser_origins: null,
  console: { errors: [], page_errors: [] },
  checks: {},
  failure: null,
  verdict: null,
};

let browser = null;
let server = null;
let seatStarted = false;
let seatStopped = false;
const browserRequests = [];

function taskProjection(task) {
  if (!task || typeof task !== 'object') return null;
  return {
    id: task.id ?? null,
    status: task.status ?? null,
    dispatch_status: task.dispatch_status ?? null,
    seat: task.seat ?? null,
    job: task.job ?? null,
    role: task.role?.id ?? null,
    role_display_name: task.role?.display_name ?? null,
    project: task.project ?? null,
    context_bytes: task.context_bytes ?? null,
    result_present: typeof task.result?.text === 'string',
    result_chars: typeof task.result?.text === 'string' ? task.result.text.length : null,
    result_head: typeof task.result?.text === 'string' ? redact(task.result.text).slice(0, 300) : null,
    result_sha256_present: typeof task.result?.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(task.result.sha256),
    engine_build_id: task.engine?.build_id ?? null,
    engine_model_label: task.engine?.model_label ?? null,
    engine_seat: task.engine?.seat ?? null,
    engine_model_digest_present: typeof task.engine?.model_sha256 === 'string',
    usage: task.usage ?? null,
    error: task.error ?? null,
    verification: task.verification ?? null,
    history: Array.isArray(task.history) ? task.history.map((entry) => String(entry.event || 'UNKNOWN')) : [],
    created_at: task.created_at ?? null,
    completed_at: task.completed_at ?? null,
  };
}

const apiGet = (page, p) => page.evaluate(async (path) => {
  const response = await fetch(path, { credentials: 'same-origin' });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  return { status: response.status, body, raw: text };
}, p);

let csrfToken = null;

const apiPost = (page, p, payload) => page.evaluate(async ({ path, payload, csrf }) => {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'X-Cipher-CSRF': csrf || '' },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  return { status: response.status, body, raw: text };
}, { path: p, payload, csrf: csrfToken });

async function createAndSettle(page, label, payload, deadlineMs) {
  const postedAt = Date.now();
  const post = await apiPost(page, '/api/delegation/local', payload);
  const envelope = post.body && typeof post.body === 'object' ? post.body : null;
  const rawId = /child-[a-f0-9-]{36}/i.exec(post.raw || '');
  const taskId = envelope?.result?.task?.id ?? envelope?.task?.id ?? (rawId ? rawId[0] : null);
  const record = {
    label,
    post_status: post.status,
    post_ok: envelope?.ok === true,
    post_error: envelope?.error ?? null,
    post_result_error: envelope?.result?.error ?? null,
    post_detail: envelope?.detail ? redact(String(envelope.detail)).slice(0, 300) : null,
    post_authority: envelope?.authority ?? null,
    post_verification: envelope?.verification ?? null,
    post_receipt_present: typeof envelope?.receipt_id === 'string' && envelope.receipt_id.length > 0,
    post_receipt_id: redact(String(envelope?.receipt_id ?? '')),
    post_timing_ms: envelope?.timing_ms ?? null,
    post_raw_carries_credential_path: hasCredentialPath(post.raw),
    post_raw_carries_64hex: has64(post.raw),
    task_id: taskId,
    settled: false,
    poll_count: 0,
    observed_statuses: [],
    final: null,
    final_raw_carries_credential_path: null,
    final_raw_carries_64hex: null,
    wall_ms: null,
  };
  if (!taskId) { record.wall_ms = Date.now() - postedAt; return record; }
  const deadline = Date.now() + deadlineMs;
  while (Date.now() < deadline) {
    const got = await apiGet(page, '/api/delegation/local/' + encodeURIComponent(taskId));
    record.poll_count += 1;
    const task = got.body?.task ?? null;
    const status = task?.status ?? null;
    if (status && !record.observed_statuses.includes(status)) record.observed_statuses.push(status);
    if (task && ['COMPLETE', 'FAILED', 'CANCELLED'].includes(task.status)) {
      record.settled = true;
      record.final = taskProjection(task);
      record.final_raw_carries_credential_path = hasCredentialPath(got.raw);
      record.final_raw_carries_64hex = has64(got.raw);
      break;
    }
    await sleep(2000);
  }
  record.wall_ms = Date.now() - postedAt;
  return record;
}

const refusedWith = (record, code) => record.post_error === code
  || record.post_result_error === code
  || (record.final && record.final.error === code);

try {
  report.port_table_before = listeners([...PRODUCTION_PORTS, SEAT_PORT, Number(CIPHER_PORT), RESIDENT_PORT]);

  const seat = seatEntry(SEAT_ID);
  if (!seat) throw new Error('SEAT_MISSING_FROM_TABLE ' + SEAT_ID);
  if (seat.lane !== 'sidecar') throw new Error('SEAT_IS_NOT_A_SIDECAR ' + SEAT_ID);

  const startedAt = Date.now();
  const started = await startSeat(SEAT_ID, { port: SEAT_PORT });
  report.seat_start = {
    ok: started.ok === true,
    started: started.started === true,
    reason: started.reason ?? null,
    detail: started.detail ? redact(String(started.detail)).slice(0, 300) : null,
    pid: started.pid ?? null,
    port: started.port ?? null,
    ready_ms: started.ready_ms ?? null,
    expected_from_table: started.expected_from_table ?? null,
    identity: started.identity ?? null,
    placement: started.placement ?? null,
    token: started.token ?? null,
    wall_ms: Date.now() - startedAt,
  };
  if (started.ok !== true) throw new Error('SEAT_START_REFUSED ' + (started.reason || 'UNKNOWN'));
  seatStarted = true;

  const endpoint = seatEndpoint(seat);
  report.seat_endpoint = {
    configured: endpoint.configured === true,
    reason: endpoint.reason ?? null,
    host: endpoint.host ?? null,
    port: endpoint.port ?? null,
  };
  report.seat_status_after_start = await seatStatus(SEAT_ID);

  ({ server } = await startServer());

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (message) => { if (message.type() === 'error') report.console.errors.push(redact(message.text())); });
  page.on('pageerror', (error) => report.console.page_errors.push(redact(String(error && error.stack ? error.stack : error))));
  page.on('request', (request) => browserRequests.push({ url: request.url(), method: request.method() }));
  await page.goto('http://127.0.0.1:' + CIPHER_PORT + '/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('#message', { timeout: 90000 });

  // THE OPERATOR SESSION. The same-device silent bootstrap already ran on
  // navigation; the shipped surfaces read their CSRF token from this route and
  // send it as X-Cipher-CSRF. Only the PRESENCE of the token is recorded - never
  // its value and never its length.
  const session = await apiGet(page, '/api/session');
  report.session = {
    status: session.status,
    authenticated: session.body?.authenticated === true,
    role: session.body?.role ?? null,
    csrf_present: typeof session.body?.csrf === 'string' && session.body.csrf.length > 0,
  };
  if (!report.session.csrf_present) throw new Error('SESSION_CSRF_ABSENT');
  csrfToken = session.body.csrf;

  // 1. The read-only team projection.
  const seatsRoute = await apiGet(page, '/api/seats');
  report.seats_route = {
    status: seatsRoute.status,
    schema: seatsRoute.body?.schema ?? null,
    seat_count: Array.isArray(seatsRoute.body?.seats) ? seatsRoute.body.seats.length : null,
    seat_ids: Array.isArray(seatsRoute.body?.seats) ? seatsRoute.body.seats.map((s) => String(s.id)) : null,
    configured_ids: Array.isArray(seatsRoute.body?.seats)
      ? seatsRoute.body.seats.filter((s) => s.endpoint?.configured === true).map((s) => String(s.id))
      : null,
    carries_digest: has64(seatsRoute.raw),
    carries_credential_path: hasCredentialPath(seatsRoute.raw),
  };

  // 2. The operator's confirmation flag is not optional.
  const unapproved = await apiPost(page, '/api/delegation/local', {
    role: TASK_A.role,
    objective: TASK_A.objective,
    acceptance_criteria: TASK_A.acceptance_criteria,
    constraints: TASK_A.constraints,
    seat: SEAT_ID,
  });
  report.unapproved_post = {
    status: unapproved.status,
    refused: /OPERATOR_CONFIRMATION_REQUIRED/.test(unapproved.raw || ''),
    body_error: unapproved.body?.error ?? null,
  };

  // 3. An unknown seat is refused, and the running seat is never substituted.
  report.unknown_seat = await createAndSettle(page, 'unknown-seat', {
    approved: true,
    role: TASK_A.role,
    objective: TASK_A.objective,
    acceptance_criteria: TASK_A.acceptance_criteria,
    constraints: TASK_A.constraints,
    seat: 'no-such-seat',
  }, 60000);

  // 4. Naming both a seat and a job is refused.
  report.seat_and_job = await createAndSettle(page, 'seat-and-job', {
    approved: true,
    role: TASK_A.role,
    objective: TASK_A.objective,
    acceptance_criteria: TASK_A.acceptance_criteria,
    constraints: TASK_A.constraints,
    seat: SEAT_ID,
    job: 'sidecar',
  }, 60000);

  // 5. The operator NAMES the seat.
  report.named_seat = await createAndSettle(page, 'named-seat', {
    approved: true,
    role: TASK_A.role,
    objective: TASK_A.objective,
    acceptance_criteria: TASK_A.acceptance_criteria,
    constraints: TASK_A.constraints,
    seat: SEAT_ID,
  }, 300000);

  // 6. The operator names the JOB and the product's own router picks the seat.
  report.job_routed = await createAndSettle(page, 'job-routed', {
    approved: true,
    role: TASK_B.role,
    objective: TASK_B.objective,
    acceptance_criteria: TASK_B.acceptance_criteria,
    constraints: TASK_B.constraints,
    job: 'sidecar',
  }, 300000);

  // 7. The list route.
  const listRoute = await apiGet(page, '/api/delegation/local');
  const listIds = Array.isArray(listRoute.body?.tasks) ? listRoute.body.tasks.map((t) => String(t.id)) : [];
  report.list_route = { status: listRoute.status, count: listIds.length, ids: listIds, carries_credential_path: hasCredentialPath(listRoute.raw) };

  // 8. The read route's own validation.
  const invalidId = await apiGet(page, '/api/delegation/local/not-a-task-id');
  report.invalid_id = { status: invalidId.status, body_error: invalidId.body?.error ?? null };
  const unknownId = await apiGet(page, '/api/delegation/local/child-00000000-0000-4000-8000-000000000000');
  report.unknown_id = { status: unknownId.status, body_error: unknownId.body?.error ?? null };

  // 9. The cancel route against a terminal task: it must change nothing.
  const cancel = await apiPost(page, '/api/delegation/local/cancel', { id: report.named_seat.task_id });
  report.cancel_route = {
    status: cancel.status,
    ok: cancel.body?.ok === true,
    note: cancel.body?.result?.note ?? null,
    task_status_after: cancel.body?.result?.task?.status ?? null,
  };
} catch (error) {
  report.failure = redact(String(error && error.message ? error.message : error));
} finally {
  if (browser) { try { await browser.close(); } catch { /* best effort */ } }
  if (server) { try { await new Promise((resolve) => server.close(resolve)); } catch { /* best effort */ } }
  if (seatStarted && !seatStopped) {
    try {
      const stopped = await stopSeat(SEAT_ID);
      seatStopped = true;
      report.seat_stop = {
        ok: stopped.ok === true,
        stopped: stopped.stopped === true,
        reason: stopped.reason ?? null,
        detail: stopped.detail ? redact(String(stopped.detail)).slice(0, 300) : null,
        pid: stopped.pid ?? null,
        port: stopped.port ?? null,
        port_free: stopped.port_free ?? null,
        via: stopped.via ?? null,
      };
      report.seat_status_after_stop = await seatStatus(SEAT_ID);
    } catch (error) {
      report.seat_stop = { error: redact(String(error && error.message ? error.message : error)) };
    }
  }
  try { residentGuard.close(); } catch { /* best effort */ }
  await sleep(1500);
  report.port_table_after = listeners([...PRODUCTION_PORTS, SEAT_PORT, Number(CIPHER_PORT), RESIDENT_PORT]);
  report.node_origins = nodeOrigins.slice(0, 300);
  report.browser_origins = browserRequests.map((r) => r.url.replace(/\?.*$/, '')).slice(0, 300);

  const before = report.port_table_before || {};
  const after = report.port_table_after || {};
  const nodeProduction = nodeOrigins.filter((t) => PRODUCTION_PORTS.some((port) => t.includes(':' + port)));
  const browserHttp = browserRequests.map((r) => r.url).filter((u) => /^https?:/i.test(u));
  const browserProduction = browserHttp.filter((u) => PRODUCTION_PORTS.some((port) => u.includes(':' + port)));
  const browserExternal = browserHttp.filter((u) => !isLoopback(u));
  const named = report.named_seat || {};
  const routed = report.job_routed || {};
  const listIds = report.list_route?.ids || [];

  // A deliberate refusal probe necessarily makes the browser log a resource
  // failure. Only a failure outside 400/403/404, or more of them than the probes
  // this script made, counts against the proof.
  const DELIBERATE_REFUSAL_PROBES = 3;
  const resourceConsole = report.console.errors.filter((text) => /Failed to load resource/.test(text));
  const expectedStatusConsole = resourceConsole.filter((text) => /status of (400|403|404)/.test(text));
  const unexpectedConsole = report.console.errors.filter((text) => !/Failed to load resource/.test(text));
  report.console_classification = {
    total: report.console.errors.length,
    resource_failures: resourceConsole.length,
    expected_status_failures: expectedStatusConsole.length,
    unexpected: unexpectedConsole,
    deliberate_refusal_probes: DELIBERATE_REFUSAL_PROBES,
    note: 'A deliberate refusal probe necessarily makes the browser log a resource failure. Only failures outside 400/403/404, or more of them than the probes made, count against the proof.',
  };

  report.checks = {
    seat_started_by_product_launcher: report.seat_start?.ok === true && report.seat_start?.started === true,
    seat_identity_matches_pin: report.seat_start?.identity?.matches === true,
    seat_serving_after_start: report.seat_status_after_start?.serving === true,
    seats_route_answered: report.seats_route?.status === 200 && Array.isArray(report.seats_route?.seat_ids),
    seats_route_names_our_seat: Array.isArray(report.seats_route?.seat_ids) && report.seats_route.seat_ids.includes(SEAT_ID),
    seats_route_carries_no_digest: report.seats_route?.carries_digest === false,
    seats_route_carries_no_credential_path: report.seats_route?.carries_credential_path === false,
    unapproved_post_refused: report.unapproved_post?.status === 403 && report.unapproved_post?.refused === true,
    unknown_seat_refused: refusedWith(report.unknown_seat || {}, 'LOCAL_HELPER_SEAT_UNKNOWN'),
    seat_and_job_both_named_refused: refusedWith(report.seat_and_job || {}, 'LOCAL_HELPER_SEAT_AND_JOB_BOTH_NAMED'),
    named_seat_task_created: typeof named.task_id === 'string' && named.post_ok === true,
    named_seat_task_settled: named.settled === true,
    named_seat_task_completed: named.final?.status === 'COMPLETE',
    named_seat_attribution_is_the_seat: named.final?.seat === SEAT_ID && named.final?.engine_seat === SEAT_ID,
    named_seat_result_has_text: named.final?.result_present === true && named.final?.result_chars > 0,
    named_seat_receipt_present: named.post_receipt_present === true,
    named_seat_operator_authority_recorded: Boolean(named.post_authority),
    job_routed_task_completed: routed.final?.status === 'COMPLETE',
    // A job-routed task records the JOB and leaves task.seat null by design:
    // create() only writes task.seat when a seat is NAMED. The seat that actually
    // answered is carried by the engine block and by the verification attribution.
    job_routed_to_the_same_seat: routed.final?.job === 'sidecar'
      && routed.final?.engine_seat === SEAT_ID
      && routed.final?.verification?.attribution?.seat === SEAT_ID,
    job_routed_attribution_is_independent_model: routed.final?.verification?.attribution?.independent_model === true
      && routed.final?.verification?.attribution?.shared_model === false,
    named_seat_attribution_is_independent_model: named.final?.verification?.attribution?.independent_model === true
      && named.final?.verification?.attribution?.shared_model === false,
    job_routed_result_has_text: routed.final?.result_present === true && routed.final?.result_chars > 0,
    list_route_contains_both_tasks: listIds.includes(named.task_id) && listIds.includes(routed.task_id),
    invalid_id_refused: report.invalid_id?.status === 400,
    unknown_id_refused: report.unknown_id?.status === 404,
    cancel_route_left_terminal_task_unchanged: report.cancel_route?.status === 200 && report.cancel_route?.note === 'terminal_state_unchanged',
    no_credential_path_in_any_answer: [named, routed, report.unknown_seat || {}, report.seat_and_job || {}]
      .every((r) => r.post_raw_carries_credential_path !== true && r.final_raw_carries_credential_path !== true),
    no_production_request: nodeProduction.length === 0 && browserProduction.length === 0,
    no_external_request: externalOrigins.length === 0 && browserExternal.length === 0,
    production_pids_unchanged: before['8741'] === after['8741'] && before['8788'] === after['8788'],
    seat_stopped_by_product_launcher: report.seat_stop?.stopped === true,
    seat_port_released: after[String(SEAT_PORT)] === undefined,
    resident_guard_port_released: after[String(RESIDENT_PORT)] === undefined,
    cipher_port_released: after[String(CIPHER_PORT)] === undefined,
    session_authenticated_operator: report.session?.authenticated === true && report.session?.role === 'operator',
    session_csrf_present: report.session?.csrf_present === true,
    no_page_errors: report.console.page_errors.length === 0,
    no_unexpected_console_errors: unexpectedConsole.length === 0
      && resourceConsole.length === expectedStatusConsole.length
      && resourceConsole.length <= DELIBERATE_REFUSAL_PROBES,
  };
  report.failure_checks = Object.entries(report.checks).filter(([, ok]) => !ok).map(([name]) => name);
  report.verdict = report.failure === null && report.failure_checks.length === 0
    ? 'PASS_DELEGATION_HTTP'
    : 'FAIL_DELEGATION_HTTP';
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
}

console.log('VERDICT=' + report.verdict);
console.log('FAILURE=' + JSON.stringify(report.failure));
console.log('FAILED_CHECKS=' + JSON.stringify(report.failure_checks));
console.log('SEAT=' + SEAT_ID + ' READY_MS=' + (report.seat_start ? report.seat_start.ready_ms : 'none'));
console.log('NAMED_TASK=' + (report.named_seat ? report.named_seat.task_id : 'none') + ' STATUS=' + (report.named_seat && report.named_seat.final ? report.named_seat.final.status : 'none'));
console.log('NAMED_TEXT=' + (report.named_seat && report.named_seat.final ? JSON.stringify(report.named_seat.final.result_head) : 'none'));
console.log('NAMED_SEAT_ATTRIBUTION=' + (report.named_seat && report.named_seat.final ? report.named_seat.final.seat : 'none'));
console.log('ROUTED_TASK=' + (report.job_routed ? report.job_routed.task_id : 'none') + ' STATUS=' + (report.job_routed && report.job_routed.final ? report.job_routed.final.status : 'none'));
console.log('ROUTED_TEXT=' + (report.job_routed && report.job_routed.final ? JSON.stringify(report.job_routed.final.result_head) : 'none'));
console.log('UNKNOWN_SEAT=' + JSON.stringify(report.unknown_seat ? { post_error: report.unknown_seat.post_error, final_error: report.unknown_seat.final ? report.unknown_seat.final.error : null } : null));
console.log('SEAT_AND_JOB=' + JSON.stringify(report.seat_and_job ? { post_error: report.seat_and_job.post_error, final_error: report.seat_and_job.final ? report.seat_and_job.final.error : null } : null));
console.log('OUT=' + OUT);
