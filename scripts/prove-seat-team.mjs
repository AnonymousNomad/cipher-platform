// THE SEAT TEAM PROOF - two engines alive at once, both answering, production untouched.
//
// WHAT THIS PROVES
//   That the seat table is not a document: two seats from it can be started, can
//   answer at the same time, and each answer names the model bytes that produced
//   it. It also measures the question the lineup could not answer - whether a CPU
//   sidecar working beside a GPU seat slows that seat down.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted, restarted, read or
//   written; the port table is read before and after and the owning PIDs must be
//   identical. Every seat runs in one scratch home on L: with its own port and its
//   own token file, and NO HTTP REQUEST IS MADE to a seat until that seat's port
//   is proven to be owned by this script's own child process.
//
// The seats come from src/models/seats.mjs, so the placement, the model file and
// the digest pin are the product's own - this script never restates them.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'seat-team-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'seat-team-' + STAMP);

const ENGINE_EXE = 'E:\\covert-engine-r7\\covert-engine.exe';
const ENGINE_DLL = 'E:\\covert-engine-r7\\llama.dll';
const NVIDIA_SMI = 'C:\\Windows\\System32\\nvidia-smi.exe';

const PORT_A = Number(process.env.SEAT_TEAM_PORT_A || 8790);
const PORT_B = Number(process.env.SEAT_TEAM_PORT_B || 8791);
const READY_TIMEOUT_MS = Number(process.env.SEAT_TEAM_READY_TIMEOUT_MS || 420000);
const TURN_TIMEOUT_MS = Number(process.env.SEAT_TEAM_TURN_TIMEOUT_MS || 300000);

// CIPHER_HOME MUST be scratch before any src import (master handoff item 9).
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const { ensureEngineToken } = await import('../src/engine/supervisor.mjs');
const { SEATS, seatEntry, seatEndpoint, seatEnvKey } = await import('../src/models/seats.mjs');
const { selectSeat } = await import('../src/models/seat-router.mjs');
const { seatChat, seatHealth } = await import('../src/engine/seat-client.mjs');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');

function ram() {
  return {
    total_gb: Number((os.totalmem() / 1073741824).toFixed(2)),
    free_gb: Number((os.freemem() / 1073741824).toFixed(2)),
  };
}

function vram() {
  try {
    const out = execFileSync(NVIDIA_SMI, ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', timeout: 8000, windowsHide: true });
    const parts = String(out).trim().split(',').map((piece) => Number(String(piece).trim()));
    return { used_mib: parts[0] ?? null, total_mib: parts[1] ?? null, util_pct: parts[2] ?? null };
  } catch (error) {
    return { error: String(error && error.message ? error.message : error) };
  }
}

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
  const map = listeners([port]);
  const value = map[String(port)];
  return Number.isFinite(value) ? value : null;
}

// The two seats this proof runs, chosen by the product's own router rather than
// by hand, so the preference order is exercised and not merely declared.
const report = {
  schema: 'cipher-seat-team/1',
  at: new Date().toISOString(),
  home: HOME,
  ports: { seat_a: PORT_A, seat_b: PORT_B },
  seats: null,
  tokens: null,
  port_table_before: null,
  host_before: null,
  seat_a: null,
  seat_b: null,
  solo_turn: null,
  concurrent: null,
  product_path_turn: null,
  host_at_ready_both: null,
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

// A seat is not addressable until it is configured, and the router refuses an
// unconfigured seat. So the two seats this proof intends to run are configured
// FIRST, and the router then chooses among the configured seats. The seats it
// sets aside, and why, are recorded in the report.
function preconfigure(seat, port) {
  const tokenFile = path.join(HOME, 'state', 'seat-' + seat.id + '.token');
  const token = ensureEngineToken(tokenFile);
  if (!token.ok) throw new Error('SEAT_TOKEN_UNAVAILABLE ' + token.reason);
  const key = seatEnvKey(seat.id);
  process.env[key + '_PORT'] = String(port);
  process.env[key + '_TOKEN_FILE'] = tokenFile;
  return tokenFile;
}

async function startSeat(seat, port) {
  const endpoint = seatEndpoint(seat);
  if (!endpoint.configured) throw new Error('SEAT_NOT_CONFIGURED ' + endpoint.reason);
  const tokenFile = endpoint.token_file;

  if (await portAccepts(port)) {
    throw new Error('SEAT_PORT_ALREADY_LISTENING port=' + port);
  }

  const tail = [];
  const push = (chunk) => { tail.push(redact(String(chunk))); if (tail.length > 60) tail.shift(); };
  const argv = argvFor(seat, port, tokenFile);
  const startedAt = Date.now();
  const child = spawn(ENGINE_EXE, argv, { cwd: path.dirname(ENGINE_EXE), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', push);
  child.stderr.on('data', push);
  children.push(child);

  // No HTTP until this port is proven to be MINE.
  let owned = false;
  while (Date.now() - startedAt < READY_TIMEOUT_MS) {
    if (child.exitCode !== null) throw new Error('SEAT_ENGINE_EXITED code=' + child.exitCode + ' tail=' + tail.slice(-4).join(' | '));
    if (await portAccepts(port)) {
      const owner = portOwner(port);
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
    port,
    pid: child.pid,
    token_file: tokenFile,
    ready_after_ms: Date.now() - startedAt,
    endpoint: seatEndpoint(seat),
    identity: health.identity,
    child,
  };
}

async function stopSeat(entry) {
  if (!entry || !entry.child) return;
  try { entry.child.kill(); } catch { /* already gone */ }
  for (let i = 0; i < 20; i += 1) {
    if (!(await portAccepts(entry.port))) return;
    await sleep(500);
  }
  try { execFileSync('taskkill', ['/PID', String(entry.pid), '/T', '/F'], { windowsHide: true, timeout: 15000 }); } catch { /* best effort */ }
}

const SYSTEM = 'You are a precise assistant. Answer directly.';
const CODE_PROMPT = 'Write a Godot 4 GDScript enemy spawner that uses a Timer, a typed array, removes enemies on death and enforces a wave budget. Reply with code only.';
const PRODUCT_PROMPT = 'What is the capital of France? Answer in one word.';

const turnRecord = (result) => ({
  seat: result.seat ?? null,
  available: result.available === true,
  reason: result.reason ?? null,
  error: result.error ? redact(String(result.error)).slice(0, 400) : null,
  reply_chars: typeof result.reply === 'string' ? result.reply.length : null,
  reply_head: typeof result.reply === 'string' ? redact(result.reply).slice(0, 200) : null,
  usage: result.usage ?? null,
  engine_tps: result.timings?.tokens_per_sec ?? null,
  engine_ttft_ms: result.timings?.ttft_ms ?? null,
  engine_decode_ms: result.timings?.decode_ms ?? null,
  streamed: result.streamed === true,
  parity: result.parity ?? null,
  provider: result.provider ?? null,
  engine_build_id: result.engine_build_id ?? null,
});

let entryA = null;
let entryB = null;

try {
  report.port_table_before = listeners([8741, 8788, PORT_A, PORT_B]);
  report.host_before = { ram: ram(), vram: vram() };

  // The two seats this proof runs are configured first; the router then chooses.
  const seatA = seatEntry('omni-gpu');
  const seatB = seatEntry('distill-cpu');
  if (!seatA || !seatB) throw new Error('SEAT_MISSING_FROM_TABLE');
  preconfigure(seatA, PORT_A);
  preconfigure(seatB, PORT_B);

  // The router chooses the seats. A sidecar lane, never production.
  const pickedA = selectSeat({ job: 'assistant', lane: 'sidecar' });
  if (!pickedA.ok) throw new Error('ROUTER_REFUSED_A ' + pickedA.error + ' ' + pickedA.detail);
  if (pickedA.seat.id !== seatA.id) throw new Error('ROUTER_PICKED_UNEXPECTED_SEAT_A ' + pickedA.seat.id);
  // The CPU sidecar is the second seat: it costs essentially no card, which is
  // what makes it the one that can work WHILE the GPU seat answers.
  const pickedB = selectSeat({ job: 'sidecar', lane: 'sidecar' });
  if (!pickedB.ok) throw new Error('ROUTER_REFUSED_B ' + pickedB.error + ' ' + pickedB.detail);
  if (pickedB.seat.id !== seatB.id) throw new Error('ROUTER_PICKED_UNEXPECTED_SEAT_B ' + pickedB.seat.id);
  if (seatA.id === seatB.id) throw new Error('ROUTER_PICKED_ONE_SEAT_TWICE ' + seatA.id);
  report.seats = {
    a: { id: seatA.id, label: seatA.label, placement: seatA.placement, registry_id: seatA.registry_id },
    b: { id: seatB.id, label: seatB.label, placement: seatB.placement, registry_id: seatB.registry_id },
    considered_a: pickedA.considered,
    considered_b: pickedB.considered,
  };

  entryA = await startSeat(seatA, PORT_A);
  report.seat_a = { ...entryA, child: undefined };
  entryB = await startSeat(seatB, PORT_B);
  report.seat_b = { ...entryB, child: undefined };
  report.host_at_ready_both = { ram: ram(), vram: vram() };

  // 1. The GPU seat alone, so the concurrent number has something to be compared
  //    with on the SAME run rather than against last night's series.
  const solo = await seatChat(seatA, {
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: CODE_PROMPT }],
    maxTokens: 220,
    timeoutMs: TURN_TIMEOUT_MS,
  });
  report.solo_turn = turnRecord(solo);

  // 2. Both seats at once. This is the claim the lineup could not make.
  const startedConcurrently = Date.now();
  const [conA, conB] = await Promise.all([
    seatChat(seatA, {
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: CODE_PROMPT }],
      maxTokens: 220,
      timeoutMs: TURN_TIMEOUT_MS,
    }),
    seatChat(seatB, {
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: CODE_PROMPT }],
      maxTokens: 220,
      timeoutMs: TURN_TIMEOUT_MS,
    }),
  ]);
  report.concurrent = {
    wall_ms: Date.now() - startedConcurrently,
    a: turnRecord(conA),
    b: turnRecord(conB),
    host_after: { ram: ram(), vram: vram() },
  };

  // 3. The product's OWN path: no system message, so the client injects Cipher's
  //    personality contract exactly as it does for a resident turn.
  const product = await seatChat(seatA, {
    messages: [{ role: 'user', content: PRODUCT_PROMPT }],
    maxTokens: 32,
    timeoutMs: TURN_TIMEOUT_MS,
  });
  report.product_path_turn = turnRecord(product);

  await stopSeat(entryB);
  await stopSeat(entryA);
  entryA = null;
  entryB = null;
  await sleep(1500);
  report.port_table_after = listeners([8741, 8788, PORT_A, PORT_B]);

  const before = report.port_table_before;
  const after = report.port_table_after;
  const soloTps = report.solo_turn.engine_tps;
  const conTps = report.concurrent.a.engine_tps;
  report.checks = {
    both_seats_ready: Boolean(report.seat_a && report.seat_b),
    router_chose_two_different_seats: report.seats.a.id !== report.seats.b.id,
    identity_matches_pin_a: report.seat_a.identity.matches === true,
    identity_matches_pin_b: report.seat_b.identity.matches === true,
    solo_turn_answered: report.solo_turn.available === true && report.solo_turn.reply_chars > 0,
    concurrent_both_answered: report.concurrent.a.available === true && report.concurrent.a.reply_chars > 0
      && report.concurrent.b.available === true && report.concurrent.b.reply_chars > 0,
    product_path_turn_answered: report.product_path_turn.available === true && report.product_path_turn.reply_chars > 0,
    production_pids_unchanged: before['8741'] === after['8741'] && before['8788'] === after['8788'],
    seat_ports_closed_after: after[String(PORT_A)] === undefined && after[String(PORT_B)] === undefined,
  };
  report.contention = {
    solo_tps: soloTps,
    concurrent_tps: conTps,
    ratio: soloTps && conTps ? Number((conTps / soloTps).toFixed(3)) : null,
    note: 'A ratio near 1.0 means the CPU sidecar did not slow the GPU seat. This is one run on one machine, not a distribution.',
  };
  report.failure = Object.entries(report.checks).filter(([, ok]) => !ok).map(([name]) => name);
  report.verdict = report.failure.length === 0 ? 'PASS_SEAT_TEAM' : 'FAIL_SEAT_TEAM';
} catch (error) {
  report.failure = String(error && error.message ? error.message : error);
  report.verdict = 'FAIL_SEAT_TEAM';
} finally {
  try { await stopSeat(entryB); } catch { /* best effort */ }
  try { await stopSeat(entryA); } catch { /* best effort */ }
  await sleep(1000);
  try { report.port_table_after = listeners([8741, 8788, PORT_A, PORT_B]); } catch { /* best effort */ }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
}

console.log('VERDICT=' + report.verdict);
console.log('FAILURE=' + JSON.stringify(report.failure));
console.log('SEATS=' + (report.seats ? report.seats.a.id + ',' + report.seats.b.id : 'none'));
console.log('OUT=' + OUT);
