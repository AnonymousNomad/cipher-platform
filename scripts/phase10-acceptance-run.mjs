// PHASE 10 - the end-to-end acceptance run.
//
// It drives the REAL client in a REAL browser against the REAL daemon and the
// REAL resident model: the question is typed into the shipped composer and sent
// through the shipped form, so the whole loop is exercised the way an operator
// would use it - client -> harness -> model server -> streaming -> evidence ->
// client - and then it reloads the client and restarts the daemon to show the
// turn is observed longitudinally, not just painted.
//
// Everything it starts, it stops. Every process it owns is matched by its own
// profile and killed by that match.
//
// argv: [outPng] [daemonPort] [enginePort] [message] [outJson]

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { inspectAcceptanceProduct, certificationSource } from './phase10-installed-product.mjs';

const [outArg, portArg, enginePortArg, messageArg, outJsonArg] = process.argv.slice(2);
const out = outArg || 'E:/cipher-platform/evidence/phase-10-acceptance-client.png';
const outJson = outJsonArg || out.replace(/\.png$/, '.json');
let port = Number(portArg || 8764);
let enginePort = Number(enginePortArg || 8796);
const question = messageArg || 'In one sentence, what is the capital of Portugal?';
const PRODUCT = process.env.CIPHER_ACCEPTANCE_PRODUCT || 'E:/pc-manager';
const EXPECTED_PRODUCT_HASH = process.env.CIPHER_ACCEPTANCE_ARTIFACT_SHA256 || null;
const MODEL_CERTIFICATIONS = certificationSource(process.env);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DEBUG_PORT = 9700 + (process.pid % 150);
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-accept-home-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase10-accept-edge-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
};
// The certified gate consults this file. Without a COPY of it the gate refuses
// the model for an artefact of isolation; the copy is never authored.
try {
  const bytes = fs.readFileSync(MODEL_CERTIFICATIONS);
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'model-certifications.json'), bytes);
} catch { /* the gate says what it could not admit */ }

const record = { schema: 'cipher-phase10-acceptance-run/1', out, outJson, home, port, enginePort, question, model_certifications_source: MODEL_CERTIFICATIONS, started_at: new Date().toISOString() };
// A hash mismatch is refused BEFORE a daemon, engine or browser can start.
try {
  Object.assign(record, inspectAcceptanceProduct(PRODUCT, EXPECTED_PRODUCT_HASH));
} catch (error) {
  Object.assign(record, error.fields || {});
  record.error = String(error && error.message ? error.message : error);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outJson, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ error: record.error, product_root: record.product_root, expected_artifact_sha256: record.expected_artifact_sha256, product_tree_sha256: record.product_tree_sha256 }, null, 1));
  process.exit(1);
}

function portOpen(p) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: p });
    const done = (v) => { try { sock.destroy(); } catch { /* ignore */ } resolve(v); };
    sock.setTimeout(1500);
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
    sock.on('timeout', () => done(false));
  });
}
function edgeForProfile() {
  const cmd = "$p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' } | Select-Object -ExpandProperty ProcessId); if ($p.Count -gt 0) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }";
  try { spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true }); } catch { /* gone */ }
}
function countEdgeForProfile() {
  const cmd = "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*" + profile + "*' }).Count";
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  return parseInt(String(res.stdout || '').trim(), 10) || 0;
}

let daemon = null;
let daemonLog = '';
let edge = null;
let ws = null;
let seq = 0;
const pending = new Map();
let sid = null;

let base = 'http://127.0.0.1:' + port;

function startDaemon() {
  daemon = spawn(process.execPath, [PRODUCT + '/src/main.mjs'], { env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  daemon.stdout.on('data', (c) => { daemonLog += String(c); });
  daemon.stderr.on('data', (c) => { daemonLog += String(c); });
}
// The operator token is read by NAME and by VALUE only into this process; it is
// never printed, logged, hashed or written into the receipt.
let auth = null;
function readToken() {
  try { const t = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim(); if (t) auth = t; } catch { /* not written yet */ }
  return auth;
}
async function api(pathname) {
  const res = await fetch(base + pathname, { headers: auth ? { Authorization: 'Bearer ' + auth } : {}, signal: AbortSignal.timeout(60000) });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 300) }; }
  return { status: res.status, json };
}
async function waitHealth(limitMs) {
  const started = Date.now();
  while (Date.now() - started < limitMs) {
    try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) }); if (r.status === 200) return Date.now() - started; } catch { /* not up */ }
    await sleep(500);
  }
  return null;
}

try {
  // A STALE ENGINE FROM AN EARLIER RUN HOLDS THE ENGINE PORT, and a second
  // engine on the same card is what turns a boot into an unexplained failure.
  // The ports are checked first and a free pair is chosen, so a failure names
  // a cause instead of arriving as a bare fetch error.
  const requested = { daemon: port, engine: enginePort };
  if (await portOpen(port)) { port = 8700 + (process.pid % 90); while (await portOpen(port)) port += 1; }
  if (await portOpen(enginePort)) { enginePort = 8800 + (process.pid % 90); while (await portOpen(enginePort)) enginePort += 1; }
  base = 'http://127.0.0.1:' + port;
  env.CIPHER_PORT = String(port);
  env.COVERT_PORT = String(enginePort);
  env.COVERT_TOKEN_FILE = path.join(home, 'state', 'engine-token');
  record.ports = { requested, used: { daemon: port, engine: enginePort } };

  startDaemon();
  record.daemon_up_ms = await waitHealth(180000);
  if (record.daemon_up_ms === null) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');

  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !readToken()) await sleep(500);
  record.operator_token_present = Boolean(auth);
  const engineStart = Date.now();
  let engine = null;
  // A COLD ENGINE LOAD SATURATES THE MACHINE, and the daemon drops the
  // connection while it does. A dropped connection is a retry, not a verdict:
  // the render instrument has always retried here, and this probe did not,
  // so a transient reset ended the run instead of the load.
  let engineProbeFailures = 0;
  let engineProbeLastError = null;
  while (Date.now() - engineStart < 300000) {
    try {
      const e = await api('/api/engine');
      engine = e.json;
      engineProbeLastError = null;
      if (engine && engine.supervisor && engine.supervisor.ready === true) break;
    } catch (error) {
      engineProbeFailures += 1;
      engineProbeLastError = {
        message: String(error && error.message ? error.message : error),
        cause: error && error.cause ? String(error.cause.code || error.cause.message || error.cause) : null,
      };
    }
    await sleep(2000);
  }
  record.engine_probe_failures = engineProbeFailures;
  record.engine_probe_last_error = engineProbeLastError;
  record.engine_wait_ms = Date.now() - engineStart;
  record.daemon_log_tail = daemonLog.slice(-1200);
  record.engine = engine && engine.supervisor ? { ready: engine.supervisor.ready, phase: engine.supervisor.phase, model: engine.supervisor.model } : null;
  if (!record.engine || record.engine.ready !== true) throw new Error('ENGINE_NEVER_BECAME_READY');

  edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=' + DEBUG_PORT, '--remote-allow-origins=*',
    '--window-size=1440,900', 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  edge.unref();
  let version = null;
  const vStart = Date.now();
  while (Date.now() - vStart < 60000) {
    try { version = await (await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/version', { signal: AbortSignal.timeout(3000) })).json(); if (version && version.webSocketDebuggerUrl) break; } catch { /* not yet */ }
    await sleep(500);
  }
  if (!version || !version.webSocketDebuggerUrl) throw new Error('DEVTOOLS_ENDPOINT_NEVER_ANSWERED');
  ws = new WebSocket(version.webSocketDebuggerUrl);
  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.id && pending.has(m.id)) { const slot = pending.get(m.id); pending.delete(m.id); if (m.error) slot.reject(new Error(m.error.message)); else slot.resolve(m.result); }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = (seq += 1);
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  const created = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId: created.targetId, flatten: true });
  sid = attached.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
  await send('Page.navigate', { url: base + '/desktop/index.html' }, sid);
  const bootStart = Date.now();
  while (Date.now() - bootStart < 60000) {
    const st = await send('Runtime.evaluate', { expression: "document.readyState === 'complete' && Boolean(document.getElementById('chat-form'))", returnByValue: true }, sid);
    if (st.result && st.result.value === true) break;
    await sleep(300);
  }
  await sleep(2000);

  // The chat response is RECORDED, so a refusal is visible instead of inferred
  // from an empty transcript. The recorder wraps the page's own fetch and reads
  // a clone; the product is not changed.
  await send('Runtime.evaluate', {
    expression: "(() => { window.__cipherAccept = { calls: [] }; const orig = window.fetch; window.fetch = async function (...args) { const res = await orig.apply(this, args); try { const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || ''; if (String(url).indexOf('/api/chat') !== -1) { const clone = res.clone(); const body = await clone.text(); window.__cipherAccept.calls.push({ url: String(url), status: res.status, body: String(body).slice(0, 20000) }); } } catch (e) { /* the response was already consumed */ } return res; }; return 'recorder-installed'; })()",
    returnByValue: true,
  }, sid);

  // THE TURN IS TYPED INTO THE SHIPPED COMPOSER AND SENT THROUGH THE SHIPPED FORM.
  const typed = await send('Runtime.evaluate', {
    expression: "(() => { const i = document.getElementById('chat-input'); if (!i) return 'NO_INPUT'; i.focus(); i.value = " + JSON.stringify(question) + "; i.dispatchEvent(new Event('input', { bubbles: true })); return String(i.value || ''); })()",
    returnByValue: true,
  }, sid);
  record.typed_into_composer = typed.result ? typed.result.value : null;
  const sent = await send('Runtime.evaluate', { expression: "document.getElementById('chat-form').requestSubmit(); 'submitted'", returnByValue: true }, sid);
  record.form_submit = sent.result ? sent.result.value : null;

  const turnStart = Date.now();
  let turn = null;
  while (Date.now() - turnStart < 300000) {
    const st = await send('Runtime.evaluate', {
      expression: "(() => { const on = Array.from(document.querySelectorAll('.lx')).filter((n) => n.classList.contains('lx-on')).map((n) => n.id); const log = document.getElementById('chat-log'); const says = log ? Array.from(log.querySelectorAll('.tl .say')).map((n) => n.textContent) : []; return JSON.stringify({ rail: on, says: says, err: (document.getElementById('chat-log') || {}).textContent ? null : null }); })()",
      returnByValue: true,
    }, sid);
    turn = JSON.parse(st.result.value);
    if (turn.rail.includes('st-done') || turn.rail.includes('st-error')) break;
    await sleep(1000);
  }
  record.turn_wait_ms = Date.now() - turnStart;
  const chatCalls = await send('Runtime.evaluate', { expression: "JSON.stringify((window.__cipherAccept && window.__cipherAccept.calls) || [])", returnByValue: true }, sid);
  record.chat_calls = chatCalls.result ? JSON.parse(chatCalls.result.value) : [];
  const logText = await send('Runtime.evaluate', { expression: "(document.getElementById('chat-log') || {}).textContent || ''", returnByValue: true }, sid);
  record.transcript_text = logText.result ? String(logText.result.value || '') : '';
  record.rail_after_turn = turn.rail;
  record.transcript_lines = turn.says;
  record.answer = turn.says.length ? turn.says[turn.says.length - 1] : null;

  // WHAT THE PRODUCT WROTE, READ FROM THE PRODUCT'S OWN ROUTES IN THE PAGE.
  const readRoutes = async () => {
    const res = await send('Runtime.evaluate', {
      expression: "(async () => { const get = async (u) => { try { const r = await fetch(u); const t = await r.text(); try { return { status: r.status, body: JSON.parse(t) }; } catch { return { status: r.status, body: { unparsed: t.slice(0, 300) } }; } } catch (e) { return { status: 0, body: { error: String(e && e.message ? e.message : e) } }; } }; const turn = await get('/api/turn'); const history = await get('/api/chat/history'); const evidence = await get('/api/evidence?limit=10'); return JSON.stringify({ turn, history, evidence }); })()",
      awaitPromise: true, returnByValue: true,
    }, sid);
    return JSON.parse(res.result.value);
  };
  const routes = await readRoutes();
  record.turn_route = routes.turn;
  record.history_route = { status: routes.history.status, turn_count: Array.isArray(routes.history.body?.turns) ? routes.history.body.turns.length : null };
  const receipts = Array.isArray(routes.evidence.body?.receipts) ? routes.evidence.body.receipts : (Array.isArray(routes.evidence.body) ? routes.evidence.body : []);
  record.evidence_route = { status: routes.evidence.status, receipt_count: receipts.length, newest: receipts.length ? { keys: Object.keys(receipts[0]).sort(), kind: receipts[0].kind ?? null, id: receipts[0].id ?? null } : null };
  // The route /api/evidence serves mission and action receipts. A CHAT turn
  // writes its own record, so its receipt is read from the chat body itself.
  const chatBody = record.chat_calls && record.chat_calls[0] ? (() => { try { return JSON.parse(record.chat_calls[0].body); } catch { return null; } })() : null;
  record.chat_receipt = chatBody ? {
    keys: Object.keys(chatBody).sort(),
    intent: chatBody.intent ?? null,
    state: chatBody.state ?? null,
    reply: chatBody.reply ?? null,
    engine: chatBody.engine ? { run_id: chatBody.engine.run_id ?? null, build_id: chatBody.engine.build_id ?? null, model: chatBody.engine.model ?? null, provider: chatBody.engine.provider ?? null, usage: chatBody.engine.usage ?? null, timings: chatBody.engine.timings ?? null } : null,
    private_reasoning_observed: chatBody.private_reasoning_observed ?? null,
    data_keys: chatBody.data ? Object.keys(chatBody.data).sort() : null,
    data_timings: chatBody.data ? chatBody.data.timings ?? null : null,
    mark: chatBody.mark ? { fingerprint: chatBody.mark.fingerprint ?? null, summary: chatBody.mark.summary ?? null, model: chatBody.mark.model ?? null } : null,
  } : null;

  // THE PULSE POLLS /api/turn EVERY 5 s. Measure its natural settle instead
  // of capturing REPLYING after DONE and calling that a persistent state.
  const readPulse = async () => {
    const result = await send('Runtime.evaluate', {
      expression: "JSON.stringify({ word: document.getElementById('cc-act-word')?.textContent || null, line: document.getElementById('cc-status-line')?.textContent || null })",
      returnByValue: true,
    }, sid);
    return JSON.parse(result.result.value);
  };
  const pulseInitial = await readPulse();
  const pulseStart = Date.now();
  let pulseSettled = pulseInitial;
  while (Date.now() - pulseStart < 10000) {
    if (pulseSettled.word === 'IDLE' && pulseSettled.line === 'The engine is ready.') break;
    await sleep(250);
    pulseSettled = await readPulse();
  }
  record.engine_pulse = {
    initial: pulseInitial,
    settled: pulseSettled,
    settle_ms: Date.now() - pulseStart,
    settled_ready: pulseSettled.word === 'IDLE' && pulseSettled.line === 'The engine is ready.',
  };

  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1440, height: 900, scale: 1 } }, sid);
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  record.png_bytes = fs.statSync(out).size;

  // LONGITUDINAL OBSERVATION 1: the client is reloaded and the turn is still there.
  await send('Page.reload', {}, sid);
  const reloadStart = Date.now();
  while (Date.now() - reloadStart < 60000) {
    const st = await send('Runtime.evaluate', { expression: "document.readyState === 'complete' && Boolean(document.getElementById('chat-log'))", returnByValue: true }, sid);
    if (st.result && st.result.value === true) break;
    await sleep(300);
  }
  await sleep(3000);
  const afterReload = await send('Runtime.evaluate', {
    expression: "(() => { const log = document.getElementById('chat-log'); const says = log ? Array.from(log.querySelectorAll('.tl .say')).map((n) => n.textContent) : []; return JSON.stringify({ says: says }); })()",
    returnByValue: true,
  }, sid);
  const reloadJson = JSON.parse(afterReload.result.value);
  record.after_reload = { lines: reloadJson.says.length, answer_present: Boolean(record.answer) && reloadJson.says.some((s) => String(s).includes(String(record.answer).slice(0, 40))) };

  // LONGITUDINAL OBSERVATION 2: the daemon is restarted and the turn survives it.
  const stop = spawnSync(process.execPath, [PRODUCT + '/src/main.mjs', '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  record.first_stop = { exit_code: stop.status, stdout: String(stop.stdout || '').slice(-120) };
  const closeDeadline = Date.now() + 30000;
  while (Date.now() < closeDeadline) { if (!(await portOpen(port))) break; await sleep(500); }
  startDaemon();
  record.daemon_up_ms_after_restart = await waitHealth(120000);
  if (record.daemon_up_ms_after_restart === null) throw new Error('DAEMON_DID_NOT_COME_BACK');
  readToken();
  const historyAfter = await api('/api/chat/history');
  const turnsAfter = Array.isArray(historyAfter.json?.turns) ? historyAfter.json.turns : [];
  record.after_restart = { status: historyAfter.status, turn_count: turnsAfter.length, last_answer: turnsAfter.length ? (turnsAfter[turnsAfter.length - 1].reply ?? turnsAfter[turnsAfter.length - 1].text ?? null) : null };

  // THE ENGINE IS REAPED THROUGH THE PLATFORM'S OWN OWNERSHIP-CHECKED PATH.
  // The engine is detached by design and outlives the daemon, so a test that
  // starts it must hold it before the daemon is stopped. /api/engine/hold stops
  // the supervisor's OWN engine and nothing else.
  const sessionAnswer = await api('/api/session');
  const csrf = sessionAnswer.json?.csrf ?? sessionAnswer.json?.body?.csrf ?? null;
  const holdHeaders = { 'content-type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...(csrf ? { 'x-cipher-csrf': csrf } : {}) };
  let hold = null;
  try {
    const res = await fetch(base + '/api/engine/hold', { method: 'POST', headers: holdHeaders, body: '{}', signal: AbortSignal.timeout(60000) });
    hold = { status: res.status, csrf_present: Boolean(csrf) };
  } catch (error) {
    hold = { status: 0, error: String(error && error.message ? error.message : error) };
  }
  record.engine_hold = hold;
  const holdDeadline = Date.now() + 120000;
  while (Date.now() < holdDeadline) {
    const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    const live = String(tl.stdout || '').split(/\r?\n/).filter((l) => l.includes('covert-engine.exe'));
    if (live.length === 0) break;
    await sleep(2000);
  }

  await send('Target.closeTarget', { targetId: created.targetId });
} catch (error) {
  record.error = String(error && error.message ? error.message : error);
} finally {
  edgeForProfile();
  await sleep(2000);
  record.edge_after_owned = countEdgeForProfile();
  const stop = spawnSync(process.execPath, [PRODUCT + '/src/main.mjs', '--stop'], { env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  record.stop = { exit_code: stop.status, stdout: String(stop.stdout || '').slice(-120) };
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) { if (!(await portOpen(port)) && !(await portOpen(enginePort))) break; await sleep(1000); }
  record.stop.daemon_port_open = await portOpen(port);
  record.stop.engine_port_open = await portOpen(enginePort);
  // The engine exits on its own path, which can take longer than the daemon.
  // The receipt states the FINAL state, not the state at the first check.
  const engineDeadline = Date.now() + 60000;
  let engineSeen = '';
  while (Date.now() < engineDeadline) {
    const tl = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq covert-engine.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    const live = String(tl.stdout || '').split(/\r?\n/).filter((l) => l.includes('covert-engine.exe'));
    if (live.length === 0) break;
    engineSeen = live.join(' | ');
    await sleep(2000);
  }
  record.stop.covert_engine_processes = engineSeen || 'none';
  record.stop.covert_engine_gone = !engineSeen;
  record.finished_at = new Date().toISOString();
  record.daemon_log_tail = daemonLog.slice(-1200);
  fs.writeFileSync(outJson, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(record, null, 1));
  process.exit(0);
}