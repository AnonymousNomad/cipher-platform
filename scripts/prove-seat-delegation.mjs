// THE SEAT DELEGATION PROOF - a real seat serving a real local-helper turn.
//
// WHAT THIS PROVES
//   That the seat wiring is not a document: a seat from the product's own table
//   is started on the CERTIFIED engine, and the product's own delegation path
//   (runLocalHelper -> the real resident loop -> the seat client) answers a
//   bounded, tool-free advisory turn through it, with attribution that names
//   the seat and never the resident.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted: every fetch is wrapped,
//   recorded, and REFUSED if it names either port. The seat runs in a scratch
//   home on L: with its own port and its own token file, and no HTTP request is
//   made to it until its port is proven to be owned by this script's own child.
//   The certified artifact directory is never written: the engine's working
//   directory is the scratch home.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'seat-delegation-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'seat-delegation-' + STAMP);

const ENGINE_EXE = 'E:\\covert-engine-r7\\covert-engine.exe';
const ENGINE_DLL = 'E:\\covert-engine-r7\\llama.dll';
const PRODUCTION_PORTS = [8741, 8788];

const SEAT_ID = process.env.SEAT_DELEGATION_SEAT || 'distill-cpu';
const PORT = Number(process.env.SEAT_DELEGATION_PORT || 8793);
const READY_TIMEOUT_MS = Number(process.env.SEAT_DELEGATION_READY_TIMEOUT_MS || 420000);

// CIPHER_HOME MUST be scratch before any src import.
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const { ensureEngineToken } = await import('../src/engine/supervisor.mjs');
const { seatEntry, seatEndpoint, seatEnvKey } = await import('../src/models/seats.mjs');
const { seatHealth } = await import('../src/engine/seat-client.mjs');
const { runLocalHelper } = await import('../src/delegation/local-helper.mjs');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');

// Every request this proof makes is recorded, and a request to production is
// refused rather than sent. A seat turn that reached for the resident would be
// a finding, not a convenience.
const requestOrigins = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  requestOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

const portAccepts = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port: Number(port) });
  const done = (value) => { try { socket.destroy(); } catch { /* already gone */ } resolve(value); };
  socket.setTimeout(1500);
  socket.on('connect', () => done(true));
  socket.on('error', () => done(false));
  socket.on('timeout', () => done(false));
});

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

function portOwner(port) {
  const value = listeners([port])[String(port)];
  return Number.isFinite(value) ? value : null;
}

function argvFor(seat, port, tokenFile) {
  const p = seat.placement;
  const argv = [
    'serve', '--bind', '127.0.0.1', '--port', String(port), '--model', seat.identity.file,
    '--ctx', String(p.ctx), '--threads', String(p.threads),
    '--batch', String(p.batch), '--ubatch', String(p.ubatch),
    '--device', p.device, '--n-gpu-layers', String(p.n_gpu_layers),
  ];
  if (p.cpu_tensor) argv.push('--cpu-tensor', p.cpu_tensor);
  if (p.no_swa_full) argv.push('--no-swa-full');
  argv.push('--token-file', tokenFile, '--llama-dll', ENGINE_DLL);
  return argv;
}

const report = {
  schema: 'cipher-seat-delegation/1',
  at: new Date().toISOString(),
  home: HOME,
  seat_id: SEAT_ID,
  port: PORT,
  engine_exe: ENGINE_EXE,
  port_table_before: null,
  seat: null,
  named_seat_turn: null,
  job_routed_turn: null,
  refusal_turn: null,
  route_projection: null,
  request_origins: null,
  port_table_after: null,
  checks: {},
  failure: null,
  verdict: null,
};

const children = [];
function killAll() {
  for (const child of children) {
    try { child.kill(); } catch { /* already gone */ }
  }
}
process.on('exit', killAll);

let entry = null;

async function startSeat(seat) {
  const endpoint = seatEndpoint(seat);
  if (!endpoint.configured) throw new Error('SEAT_NOT_CONFIGURED ' + endpoint.reason);
  if (await portAccepts(PORT)) throw new Error('SEAT_PORT_ALREADY_LISTENING port=' + PORT);

  const tail = [];
  const push = (chunk) => { tail.push(redact(String(chunk))); if (tail.length > 60) tail.shift(); };
  const startedAt = Date.now();
  const child = spawn(ENGINE_EXE, argvFor(seat, PORT, endpoint.token_file), {
    cwd: HOME,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', push);
  child.stderr.on('data', push);
  children.push(child);

  // No HTTP until this port is proven to be MINE.
  let owned = false;
  while (Date.now() - startedAt < READY_TIMEOUT_MS) {
    if (child.exitCode !== null) throw new Error('SEAT_ENGINE_EXITED code=' + child.exitCode + ' tail=' + tail.slice(-4).join(' | '));
    if (await portAccepts(PORT)) {
      const owner = portOwner(PORT);
      if (owner === child.pid) { owned = true; break; }
      if (owner !== null) throw new Error('SEAT_PORT_OWNER_MISMATCH owner=' + owner + ' child=' + child.pid);
    }
    await sleep(2000);
  }
  if (!owned) throw new Error('SEAT_PORT_NEVER_OPENED tail=' + tail.slice(-4).join(' | '));

  let health = null;
  while (Date.now() - startedAt < READY_TIMEOUT_MS) {
    health = await seatHealth(seat, { timeoutMs: 8000 });
    if (health.ok && health.identity.model_loaded === true && health.identity.session_phase === 'READY') break;
    if (child.exitCode !== null) throw new Error('SEAT_ENGINE_EXITED code=' + child.exitCode + ' tail=' + tail.slice(-4).join(' | '));
    await sleep(2000);
  }
  if (!health || !health.ok || health.identity.session_phase !== 'READY') {
    throw new Error('SEAT_NOT_READY reason=' + (health && health.reason) + ' tail=' + tail.slice(-6).join(' | '));
  }
  return {
    id: seat.id,
    port: PORT,
    pid: child.pid,
    ready_after_ms: Date.now() - startedAt,
    identity: health.identity,
    child,
  };
}

async function stopSeat(record) {
  if (!record || !record.child) return;
  try { record.child.kill(); } catch { /* already gone */ }
  for (let i = 0; i < 20; i += 1) {
    if (!(await portAccepts(record.port))) return;
    await sleep(500);
  }
  try { execFileSync('taskkill', ['/PID', String(record.pid), '/T', '/F'], { windowsHide: true, timeout: 15000 }); } catch { /* best effort */ }
}

const TASK = {
  id: 'child-11111111-2222-4333-8444-555555555555',
  specialist: { id: 'cipher-local-planner' },
  objective: 'State in one sentence what a Python list comprehension does. Do not write code.',
  context: '',
  acceptance_criteria: ['Exactly one sentence, no code block.'],
  constraints: ['No code.'],
};

function turnRecord(result, wallMs) {
  return {
    ok: result?.ok === true,
    error: result?.error ?? null,
    reason: result?.reason ?? null,
    detail: result?.detail ? redact(String(result.detail)).slice(0, 300) : null,
    text_chars: typeof result?.text === 'string' ? result.text.length : null,
    text_head: typeof result?.text === 'string' ? redact(result.text).slice(0, 300) : null,
    attribution: result?.attribution ?? null,
    engine: result?.engine ?? null,
    timings: result?.timings ?? null,
    tool_calls: result?.tool_calls ?? null,
    wall_ms: wallMs,
  };
}

try {
  report.port_table_before = listeners([...PRODUCTION_PORTS, PORT]);

  const seat = seatEntry(SEAT_ID);
  if (!seat) throw new Error('SEAT_MISSING_FROM_TABLE ' + SEAT_ID);
  if (seat.lane !== 'sidecar') throw new Error('SEAT_IS_NOT_A_SIDECAR ' + SEAT_ID);

  const tokenFile = path.join(HOME, 'state', 'seat-' + seat.id + '.token');
  const token = ensureEngineToken(tokenFile);
  if (!token.ok) throw new Error('SEAT_TOKEN_UNAVAILABLE ' + token.reason);
  const key = seatEnvKey(seat.id);
  process.env[key + '_PORT'] = String(PORT);
  process.env[key + '_TOKEN_FILE'] = tokenFile;

  entry = await startSeat(seat);
  report.seat = { ...entry, child: undefined, placement: seat.placement, registry_id: seat.registry_id };

  // 1. The operator NAMES the seat.
  const namedAt = Date.now();
  const named = await runLocalHelper({ ...TASK, seat: seat.id }, {});
  report.named_seat_turn = turnRecord(named, Date.now() - namedAt);

  // 2. The operator names the JOB and the product's own router picks the seat.
  const jobAt = Date.now();
  const routed = await runLocalHelper({ ...TASK, job: 'sidecar' }, {});
  report.job_routed_turn = turnRecord(routed, Date.now() - jobAt);

  // 3. An unknown seat is refused, and the seat that IS running is not used.
  const refusedAt = Date.now();
  const refused = await runLocalHelper({ ...TASK, seat: 'no-such-seat' }, {});
  report.refusal_turn = turnRecord(refused, Date.now() - refusedAt);

  // 4. The read-only route, exercised through the daemon's own operator API.
  try {
    const { createCovertOperatorApi } = await import('../src/server.mjs');
    const operatorApi = createCovertOperatorApi({ covertStatus: { getStatus: async () => ({}) } });
    const res = {
      statusCode: null,
      body: null,
      writeHead(code) { this.statusCode = code; },
      end(text) { this.body = text; },
    };
    await operatorApi({ method: 'GET' }, res, new URL('http://127.0.0.1/api/seats'));
    const parsed = res.body ? JSON.parse(res.body) : null;
    report.route_projection = {
      status: res.statusCode,
      schema: parsed?.schema ?? null,
      seat_count: Array.isArray(parsed?.seats) ? parsed.seats.length : null,
      cloud: parsed?.cloud ?? null,
      configured: Array.isArray(parsed?.seats)
        ? parsed.seats.filter((s) => s.endpoint?.configured === true).map((s) => s.id)
        : null,
      carries_digest: res.body ? /\b[a-f0-9]{64}\b/i.test(res.body) : null,
    };
  } catch (error) {
    report.route_projection = { error: redact(String(error && error.message ? error.message : error)).slice(0, 300) };
  }

  await stopSeat(entry);
  entry = null;
  await sleep(1500);
  report.port_table_after = listeners([...PRODUCTION_PORTS, PORT]);
  report.request_origins = requestOrigins.slice(0, 200);

  const before = report.port_table_before;
  const after = report.port_table_after;
  const productionRequests = requestOrigins.filter((target) => PRODUCTION_PORTS.some((port) => target.includes(':' + port)));
  report.checks = {
    seat_ready: Boolean(report.seat),
    identity_matches_pin: report.seat?.identity?.matches === true,
    named_seat_answered: report.named_seat_turn.ok === true && report.named_seat_turn.text_chars > 0,
    named_seat_attribution_is_independent: report.named_seat_turn.attribution?.independent_model === true
      && report.named_seat_turn.attribution?.seat === seat.id,
    named_seat_used_no_tools: Array.isArray(report.named_seat_turn.tool_calls) && report.named_seat_turn.tool_calls.length === 0,
    job_routed_to_the_same_seat: report.job_routed_turn.attribution?.seat === seat.id,
    unknown_seat_refused: report.refusal_turn.ok === false && report.refusal_turn.error === 'LOCAL_HELPER_SEAT_UNKNOWN',
    no_production_request: productionRequests.length === 0,
    production_pids_unchanged: before['8741'] === after['8741'] && before['8788'] === after['8788'],
    seat_port_closed_after: after[String(PORT)] === undefined,
  };
  report.failure = Object.entries(report.checks).filter(([, ok]) => !ok).map(([name]) => name);
  report.verdict = report.failure.length === 0 ? 'PASS_SEAT_DELEGATION' : 'FAIL_SEAT_DELEGATION';
} catch (error) {
  report.failure = redact(String(error && error.message ? error.message : error));
  report.verdict = 'FAIL_SEAT_DELEGATION';
} finally {
  try { await stopSeat(entry); } catch { /* best effort */ }
  await sleep(1000);
  try { report.port_table_after = listeners([...PRODUCTION_PORTS, PORT]); } catch { /* best effort */ }
  try { report.request_origins = requestOrigins.slice(0, 200); } catch { /* best effort */ }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
}

console.log('VERDICT=' + report.verdict);
console.log('FAILURE=' + JSON.stringify(report.failure));
console.log('SEAT=' + report.seat_id);
console.log('NAMED_TURN_OK=' + (report.named_seat_turn ? report.named_seat_turn.ok : 'none'));
console.log('NAMED_TURN_TEXT=' + (report.named_seat_turn ? JSON.stringify(report.named_seat_turn.text_head) : 'none'));
console.log('NAMED_TURN_SEAT=' + (report.named_seat_turn ? report.named_seat_turn.attribution?.seat : 'none'));
console.log('NAMED_TURN_WALL_MS=' + (report.named_seat_turn ? report.named_seat_turn.wall_ms : 'none'));
console.log('JOB_TURN_SEAT=' + (report.job_routed_turn ? report.job_routed_turn.attribution?.seat : 'none'));
console.log('REFUSAL=' + (report.refusal_turn ? report.refusal_turn.error : 'none'));
console.log('ROUTE=' + JSON.stringify(report.route_projection));
console.log('OUT=' + OUT);
