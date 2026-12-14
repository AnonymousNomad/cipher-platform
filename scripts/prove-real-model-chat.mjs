// REAL MODEL GATE - an isolated Cipher instance answering from a real local brain.
//
// WHAT THIS PROVES
//   A real local model answers real turns through the product's own CHAT
//   surface, in an isolated instance: its own home, its own ports, its own
//   engine token, its own model process.
// WHAT THIS DOES NOT PROVE
//   That production answers. 8741 and 8788 are never contacted, restarted,
//   read or written, and no production token file is ever opened.
// WHY THE SMALLER BRAIN
//   Production already holds the 5.3 GB resident model on a 6 GB card, so a
//   second copy cannot load. The isolated proof uses the certified, pinned
//   LFM3 Omni 2B, which fits beside it.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const REPO = fileURLToPath(new URL('../', import.meta.url));

// A FAULT RUN breaks the isolated engine on purpose, to see what the surface
// says when the brain dies in the middle of a turn. It is opt-in, it only ever
// touches the engine process this script spawned, and it can never report the
// normal gate verdict.
const FAULT = process.env.PROOF_FAULT || null;
if (FAULT && FAULT !== 'engine-kill') throw new Error('UNKNOWN_PROOF_FAULT ' + FAULT);

const home = path.join('L:/CipherScratch', 'real-model-' + stamp);
const outDir = path.join(REPO, 'artifacts', (FAULT === 'engine-kill' ? 'engine-kill-fault-' : 'real-model-chat-') + stamp);
const tokenFile = path.join(home, 'state', 'engine-token');
const ENGINE_PORT = '8790';
const CIPHER_PORT = '8797';
const ENGINE_EXE = 'E:\\covert-engine-r7\\covert-engine.exe';
const ENGINE_DLL = 'E:\\covert-engine-r7\\llama.dll';
const MODEL = process.env.PROOF_MODEL || 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf';

process.env.CIPHER_HOME = home;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.COVERT_PORT = ENGINE_PORT;
process.env.COVERT_TOKEN_FILE = tokenFile;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.mkdirSync(outDir, { recursive: true });
const output = path.join(outDir, 'report.json');
const shot = path.join(outDir, 'real-model-chat.png');

const redact = (text) => String(text || '').replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const { ensureEngineToken } = await import('../src/engine/supervisor.mjs');
const { health } = await import('../src/engine/covert-client.mjs');
const { verifyCertifiedEngine } = await import('../src/engine/certified-gate.mjs');
const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

const report = {
  schema: 'cipher-real-model-chat/1',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - a real local model answering real turns; production 8741/8788 never contacted',
  engine: { exe: ENGINE_EXE, model: MODEL, port: Number(ENGINE_PORT), token_file: tokenFile, token: null, argv: null, pid: null, ready: null, ready_after_ms: null, tail: [] },
  cipher: { home, port: Number(CIPHER_PORT) },
  turns: [],
  busy_samples: [],
  fault: null,
  checks: {},
  console: { errors: [], page_errors: [] },
  ports_after: null,
  failure: null,
  verdict: null,
};

// THE CERTIFICATION RECORD IS HOME-SCOPED. A fresh isolated home has none, so
// the certified gate refuses the model on its model-pin step even when the
// bytes are byte-exact with the pin. The record is EVIDENCE of a measurement
// already taken against these exact bytes on the certified binary; carrying it
// into the isolated home does not loosen the gate, because the gate still
// compares the LIVE digest reported by /v1/models.loaded against the pin.
// It is never invented here: if the source record or the tier is absent, the
// home stays empty and the gate refuses exactly as before.
const CERT_SOURCE = process.env.PROOF_CERTIFICATION_SOURCE || 'E:\\CipherHome\\state\\model-certifications.json';
const CERT_TIER = process.env.PROOF_CERTIFICATION_TIER || 'cipher-omni';
report.certification_seed = { source: CERT_SOURCE, tier: CERT_TIER, seeded: false, reason: null, entry: null };
try {
  const src = JSON.parse(fs.readFileSync(CERT_SOURCE, 'utf8').replace(/^\uFEFF/, ''));
  const entry = src?.tiers?.[CERT_TIER] ?? null;
  if (!entry) throw new Error('TIER_NOT_IN_SOURCE');
  if (entry.verdict !== 'CERTIFIED' || !entry.model_sha256) throw new Error('TIER_NOT_CERTIFIED');
  fs.writeFileSync(
    path.join(home, 'state', 'model-certifications.json'),
    JSON.stringify({ schema: 'cipher-model-certifications/1', tiers: { [CERT_TIER]: entry } }, null, 2),
    'utf8',
  );
  report.certification_seed = {
    source: CERT_SOURCE,
    tier: CERT_TIER,
    seeded: true,
    reason: 'MEASURED_RECORD_CARRIED_INTO_ISOLATED_HOME',
    entry: {
      tier_id: entry.tier_id,
      label: entry.label,
      model_sha256: entry.model_sha256,
      arch_family: entry.arch_family,
      quantization: entry.quantization,
      file_name: entry.file_name,
      certified_at: entry.certified_at,
      verdict: entry.verdict,
      probes: Array.isArray(entry.probes) ? entry.probes.map((p) => ({ id: p.id, pass: p.pass })) : null,
      notes: entry.notes ?? null,
    },
  };
} catch (error) {
  report.certification_seed.reason = String(error && error.message ? error.message : error);
}

let child = null;
let server = null;
let browser = null;

const portClosed = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port: Number(port) });
  const done = (value) => { try { socket.destroy(); } catch { /* already gone */ } resolve(value); };
  socket.setTimeout(1500);
  socket.on('connect', () => done(false));
  socket.on('error', () => done(true));
  socket.on('timeout', () => done(true));
});

const TURNS = [
  { id: 'KNOWLEDGE', prompt: 'What is the capital of France? Answer in one word.', expect: 'Paris' },
  { id: 'ARITHMETIC', prompt: 'What is 12 multiplied by 12? Answer with the number only.', expect: '144' },
];

// THE FAULT RUN - break the brain on purpose and watch what the surface says.
//
// It only ever kills the engine process this script spawned, in this isolated
// instance. The card refreshes on a 10 s cadence, so a route reading and a
// painted badge can legitimately differ for a few seconds; the expectations in
// the verdict are therefore evaluated after the card has had a full cycle.
async function runEngineKillFault(page) {
  const prompt = 'Write a detailed 500-word explanation of how a compiler turns source code into a running program. Use plain language and no bullet points.';
  const sentAt = Date.now();
  await page.fill('#message', prompt);
  await page.click('#send');

  let liveAt = null;
  while (Date.now() - sentAt < 30000) {
    const live = await page.evaluate(async () => {
      const response = await fetch('/api/turn', { credentials: 'same-origin' });
      const body = await response.json().catch(() => null);
      return body?.live === true;
    }).catch(() => false);
    if (live) { liveAt = Date.now(); break; }
    await sleep(150);
  }

  // A LIVE-TURN CAPTURE. The live state is the one the operator sees most and
  // the only one where the presence window holds a form, so it is taken from a
  // real turn in flight - never from a driven face.
  let liveShot = null;
  if (liveAt !== null) {
    // The presence form morphs in over 450 ms, so a frame taken the instant the
    // turn opens shows a half-faded heart. Settle first: this capture exists to
    // show the live state, not the transition into it.
    await sleep(700);
    liveShot = path.join(outDir, 'live-turn.png');
    await page.screenshot({ path: liveShot }).catch(() => { liveShot = null; });
  }

  const faultAt = Date.now();
  // A child terminated by kill() reports a SIGNAL, not an exit code, so
  // exitCode stays null. The honest evidence that the engine is gone is the
  // exit event itself; the codes are recorded beside it.
  const killed = {
    attempted: false,
    exited_event: false,
    exit_code_before: child ? child.exitCode : null,
    exit_code_after: null,
    signal_code: null,
  };
  if (child) {
    killed.attempted = true;
    const exited = new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) { killed.exited_event = true; resolve(); return; }
      child.once('exit', () => { killed.exited_event = true; resolve(); });
    });
    try { child.kill(); } catch { /* already gone */ }
    await Promise.race([exited, sleep(10000)]);
  }
  killed.exit_code_after = child ? child.exitCode : null;
  killed.signal_code = child ? child.signalCode : null;

  const samples = [];
  while (Date.now() - faultAt < 45000) {
    const sample = await page.evaluate(async () => {
      const response = await fetch('/api/engine', { credentials: 'same-origin' });
      const body = await response.json().catch(() => null);
      return {
        reachable: body?.reachable ?? null,
        probe_timeout: body?.probe_timeout ?? null,
        busy: body?.busy ?? null,
        evaluated: body?.evaluated ?? null,
        ready: body?.ready ?? null,
        reason: body?.reason ?? null,
        turn_live: body?.turns?.live ?? null,
        badge: document.getElementById('eng-text')?.textContent ?? null,
        model: document.getElementById('ec-model')?.textContent ?? null,
        detail: document.getElementById('ec-detail')?.textContent ?? null,
      };
    }).catch(() => null);
    if (sample) samples.push(Object.assign({ at_ms: Date.now() - faultAt }, sample));
    await sleep(700);
  }

  const receipt = await page.evaluate(async () => {
    const response = await fetch('/api/turn', { credentials: 'same-origin' });
    if (!response.ok) return { status: response.status };
    return await response.json();
  }).catch(() => ({ error: 'TURN_ROUTE_FAILED' }));

  report.fault = {
    kind: 'engine-kill',
    prompt,
    live_screenshot: liveShot,
    turn_live_observed: liveAt !== null,
    turn_live_after_ms: liveAt !== null ? liveAt - sentAt : null,
    killed,
    samples,
    settled_count: samples.filter((s) => s.at_ms >= 12000).length,
    first_unreachable_ms: (samples.find((s) => s.badge === 'UNREACHABLE') || { at_ms: null }).at_ms,
    receipt,
    chat_responses: report.chat_responses.slice(),
    column_after: redact(await page.locator('#col').innerText().catch(() => '')).slice(0, 2000),
    note: 'A kill makes the probe REFUSE, not time out, so the honest reading is an absent engine and never a busy one.',
  };
}

try {
  const token = ensureEngineToken();
  report.engine.token = { ok: token.ok, created: token.created, reason: token.reason };
  if (!token.ok) throw new Error('ENGINE_TOKEN_UNAVAILABLE ' + token.reason);

  const argv = [
    'serve', '--bind', '127.0.0.1', '--port', ENGINE_PORT, '--model', MODEL,
    '--ctx', '4096', '--threads', '8', '--batch', '128', '--ubatch', '64',
    '--device', 'vulkan', '--n-gpu-layers', '99',
    '--token-file', tokenFile, '--llama-dll', ENGINE_DLL,
  ];
  report.engine.argv = argv;
  const tail = [];
  const push = (chunk) => { tail.push(redact(String(chunk))); if (tail.length > 40) tail.shift(); };
  const startedAt = Date.now();
  child = spawn(ENGINE_EXE, argv, { cwd: path.dirname(ENGINE_EXE), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', push);
  child.stderr.on('data', push);
  report.engine.pid = child.pid;

  let ready = null;
  while (Date.now() - startedAt < 240000) {
    const h = await health();
    const body = h && h.system ? h.system : null;
    const engine = body && body.engine ? body.engine : null;
    if (h && h.reachable && engine && engine.model_loaded === true && engine.session_phase === 'READY') { ready = body; break; }
    if (child.exitCode !== null) throw new Error('ENGINE_EXITED ' + child.exitCode + ' tail ' + tail.slice(-6).join(' | '));
    await sleep(2000);
  }
  report.engine.tail = tail.slice(-12);
  report.engine.ready = ready ? redact(JSON.stringify(ready)).slice(0, 2000) : null;
  report.engine.ready_after_ms = ready ? Date.now() - startedAt : null;
  if (!ready) throw new Error('ENGINE_NOT_READY tail ' + tail.slice(-6).join(' | '));

  // The gate verdict is recorded BEFORE any turn, so the evidence names the
  // exact admission reason instead of leaving it to be inferred from a reply.
  const gateVerdict = await verifyCertifiedEngine();
  report.gate = {
    certified: gateVerdict.certified,
    reason: gateVerdict.reason,
    build_id_expected: gateVerdict.build_id_expected,
    build_id_observed: gateVerdict.build_id_observed ?? null,
    binary_sha256_expected: gateVerdict.binary_sha256_expected,
    binary_sha256_observed: gateVerdict.binary_sha256_observed ?? null,
    artifact_path_matches_certified: gateVerdict.artifact_path_matches_certified ?? null,
    listener_pid: gateVerdict.listener_pid ?? null,
    listener_path: gateVerdict.listener_path ?? null,
    model_file_name: gateVerdict.model_file_name ?? null,
    model_sha256_observed: gateVerdict.model_sha256_observed ?? null,
    model_tie: gateVerdict.model_tie ?? null,
    session_phase: gateVerdict.session_phase ?? null,
    device_canonicality: gateVerdict.device_canonicality ?? null,
  };

  ({ server } = await startServer());
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (message) => { if (message.type() === 'error') report.console.errors.push(redact(message.text())); });
  page.on('pageerror', (error) => report.console.page_errors.push(redact(String(error && error.stack ? error.stack : error))));
  await page.goto('http://127.0.0.1:' + CIPHER_PORT + '/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('#message', { timeout: 90000 });
  report.chat_responses = [];
  page.on('response', async (response) => {
    if (!response.url().includes('/api/chat')) return;
    try {
      const body = await response.json();
      report.chat_responses.push({
        status: response.status(),
        intent: body?.intent ?? null,
        engine_gate: body?.engine_gate ?? null,
        failure_kind: body?.failure?.kind ?? null,
        failure_cause: body?.failure?.cause ?? null,
        reply_head: redact(String(body?.reply ?? '')).slice(0, 400),
      });
    } catch {
      // A non-JSON response is not a chat turn; it is not recorded as one.
    }
  });
  const columnBefore = await page.locator('#col').innerText().catch(() => '');

  for (const turn of (FAULT === 'engine-kill' ? [] : TURNS)) {
    const sentAt = Date.now();
    await page.fill('#message', turn.prompt);
    await page.click('#send');
    let columnText = '';
    let seen = false;
    while (Date.now() - sentAt < 300000) {
      columnText = await page.locator('#col').innerText().catch(() => '');
      if (columnText.indexOf(turn.expect) >= 0) { seen = true; break; }
      // Sample the route AND the card while the turn is in flight. This is the
      // only moment a busy verdict can be observed, and the picture alone
      // cannot say what the route returned.
      const sample = await page.evaluate(async () => {
        const response = await fetch('/api/engine', { credentials: 'same-origin' });
        const body = await response.json().catch(() => null);
        return {
          reachable: body?.reachable ?? null,
          probe_timeout: body?.probe_timeout ?? null,
          busy: body?.busy ?? null,
          evaluated: body?.evaluated ?? null,
          ready: body?.ready ?? null,
          reason: body?.reason ?? null,
          stale_age_ms: body?.stale_age_ms ?? null,
          turn_live: body?.turns?.live ?? null,
          badge: document.getElementById('eng-text')?.textContent ?? null,
          model: document.getElementById('ec-model')?.textContent ?? null,
          detail: document.getElementById('ec-detail')?.textContent ?? null,
        };
      }).catch(() => null);
      if (sample) report.busy_samples.push(sample);
      await sleep(700);
    }
    const receipt = await page.evaluate(async () => {
      const response = await fetch('/api/turn', { credentials: 'same-origin' });
      if (!response.ok) return { status: response.status };
      return await response.json();
    });
    report.turns.push({
      id: turn.id,
      prompt: turn.prompt,
      expect: turn.expect,
      answer_seen_in_dom: seen,
      answered_after_ms: seen ? Date.now() - sentAt : null,
      column_text: redact(columnText).slice(0, 4000),
      receipt,
    });
  }

  if (FAULT === 'engine-kill') await runEngineKillFault(page);

  // THE ROUTE THE CARD READS, AND WHAT THE CARD ACTUALLY DREW. The detail
  // line is overwritten by the turn mark after every turn, so the picture
  // alone cannot say what /api/engine returned.
  try {
    const route = await page.evaluate(async () => {
      const response = await fetch('/api/engine', { credentials: 'same-origin' });
      const body = await response.json().catch(() => null);
      return { status: response.status, body };
    });
    const b = route.body || {};
    const sys = b.system || {};
    const eng = sys.engine || {};
    const cfg = sys.config || {};
    report.engine_route = {
      status: route.status,
      reachable: b.reachable ?? null,
      ready: b.ready ?? null,
      certified: b.certified ?? null,
      reason: b.reason ?? null,
      build_id_observed: b.build_id_observed ?? null,
      build_id_expected: b.build_id_expected ?? null,
      model_identity_status: b.model_identity ? b.model_identity.status ?? null : null,
      model_identity_label: b.model_identity ? b.model_identity.label ?? null : null,
      engine_keys: Object.keys(eng),
      engine_model: eng.model ?? null,
      engine_model_loaded: eng.model_loaded ?? null,
      engine_session_phase: eng.session_phase ?? null,
      config_keys: Object.keys(cfg),
      config_model_path: cfg.model_path ?? null,
    };
  } catch (error) {
    report.engine_route = { error: String(error && error.message ? error.message : error) };
  }
  report.card_dom = {
    badge: await page.locator('#eng-text').innerText().catch(() => null),
    model: await page.locator('#ec-model').innerText().catch(() => null),
    detail: await page.locator('#ec-detail').innerText().catch(() => null),
  };

  await page.screenshot({ path: shot });
  report.screenshot = shot;
  report.column_before = redact(columnBefore).slice(0, 1000);
} catch (error) {
  report.failure = redact(String(error && error.message ? error.message : error));
} finally {
  if (browser) { try { await browser.close(); } catch { /* best effort */ } }
  if (server) { try { await new Promise((resolve) => server.close(resolve)); } catch { /* best effort */ } }
  if (child && child.exitCode === null) { try { child.kill(); } catch { /* best effort */ } }
  let engineClosed = false;
  let cipherClosed = false;
  for (let attempt = 0; attempt < 15; attempt += 1) {
    engineClosed = await portClosed(ENGINE_PORT);
    cipherClosed = await portClosed(CIPHER_PORT);
    if (engineClosed && cipherClosed) break;
    await sleep(1000);
  }
  report.ports_after = { engine: engineClosed, cipher: cipherClosed };
  const answered = report.turns.filter((turn) => turn.answer_seen_in_dom).length;
  const lastReceipt = report.turns.length ? report.turns[report.turns.length - 1].receipt : null;
  // A turn receipt carries outcome/closed_at/model_calls. It has no \`state\`
  // field, so a check written against one could never pass.
  const receiptOk = Boolean(lastReceipt)
    && lastReceipt.outcome === 'ok'
    && Boolean(lastReceipt.closed_at)
    && Number(lastReceipt.model_calls) >= 1;
  report.checks = {
    engine_ready: Boolean(report.engine.ready),
    gate_certified_before_turns: Boolean(report.gate) && report.gate.certified === true,
    every_turn_answered_in_dom: report.turns.length === TURNS.length && answered === TURNS.length,
    last_turn_receipt_closed_ok: receiptOk,
    no_page_errors: report.console.page_errors.length === 0,
    engine_port_closed: engineClosed === true,
    cipher_port_closed: cipherClosed === true,
  };
  report.verdict = !report.failure && Object.keys(report.checks).every((key) => report.checks[key] === true)
    ? 'PASS_REAL_MODEL_CHAT'
    : 'FAIL_REAL_MODEL_CHAT';
  // THE FAULT VERDICT OVERRIDES THE NORMAL ONE. A fault run has no turns to
  // answer, so the normal checks would always fail; they are replaced, never
  // merged, so a fault run can never be read as a passing chat gate.
  if (FAULT === 'engine-kill') {
    const f = report.fault || { samples: [] };
    const samples = f.samples || [];
    const settled = samples.filter((s) => s.at_ms >= 12000);
    const absentSettled = settled.filter((s) => s.reachable === false);
    report.checks = {
      engine_was_killed: Boolean(f.killed && f.killed.attempted && f.killed.exited_event === true),
      turn_was_live_when_killed: f.turn_live_observed === true,
      route_reported_absent_after_fault: samples.some((s) => s.reachable === false && s.probe_timeout === false),
      card_painted_unreachable_after_fault: samples.some((s) => s.badge === 'UNREACHABLE'),
      card_reported_absence_within_5s_of_fault: Number.isFinite(f.first_unreachable_ms) && f.first_unreachable_ms <= 5000,
      no_ready_claim_while_absent_after_settle: absentSettled.length > 0
        && absentSettled.every((s) => s.badge !== 'READY' && s.badge !== 'NOT READY'),
      no_page_errors: report.console.page_errors.length === 0,
      engine_port_closed: engineClosed === true,
      cipher_port_closed: cipherClosed === true,
    };
    report.verdict = !report.failure && Object.keys(report.checks).every((key) => report.checks[key] === true)
      ? 'PASS_ENGINE_KILL_FAULT'
      : 'FAIL_ENGINE_KILL_FAULT';
  }
  fs.writeFileSync(output, JSON.stringify(report, null, 2), 'utf8');
}

console.log(JSON.stringify({
  verdict: report.verdict,
  output,
  failure: report.failure,
  checks: report.checks,
  engine: { ready: Boolean(report.engine.ready), ready_after_ms: report.engine.ready_after_ms, tail: report.engine.tail.slice(-3) },
  gate: report.gate,
  engine_route: report.engine_route,
  card_dom: report.card_dom,
  certification_seed: report.certification_seed,
  chat_responses: report.chat_responses,
  turns: report.turns.map((turn) => ({ id: turn.id, seen: turn.answer_seen_in_dom, after_ms: turn.answered_after_ms, receipt: turn.receipt })),
  console: report.console,
  ports_after: report.ports_after,
  fault: report.fault ? {
    kind: report.fault.kind,
    turn_live_observed: report.fault.turn_live_observed,
    killed: report.fault.killed,
    receipt: report.fault.receipt,
    samples: report.fault.samples.length,
    settled_count: report.fault.settled_count,
    first_unreachable_ms: report.fault.first_unreachable_ms,
    chat_responses: report.fault.chat_responses,
    column_after: report.fault.column_after,
  } : null,
}, null, 2));
process.exit(String(report.verdict || '').startsWith('PASS_') ? 0 : 1);
