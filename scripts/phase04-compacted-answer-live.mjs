// PHASE 4e - clean answer after a restored manual Compact.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT = 'E:/pc-manager';
const outFile = process.argv[2] || 'E:/cipher-platform/evidence/phase-04-compacted-answer-live.json';
const port = 8766;
const enginePort = 8786;
const base = 'http://127.0.0.1:' + port;
const message = 'Write one short sentence summarising our cipher project discussion.';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const { MODEL_REGISTRY } = await import(pathToFileURL(path.join(PRODUCT, 'src/models/registry.mjs')).href);
const RESIDENT_SHA256 = (MODEL_REGISTRY.find((row) => row.id === 'cipher') || {}).sha256 || null;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-compacted-answer-'));
const env = {
  ...process.env,
  CIPHER_HOME: home,
  CIPHER_PORT: String(port),
  COVERT_PORT: String(enginePort),
  COVERT_TOKEN_FILE: path.join(home, 'state', 'engine-token'),
  CIPHER_COMPACTION: '0',
  CIPHER_CONTEXT_WINDOW: '8191',
  CIPHER_LEAN_PROJECTION: '1',
};
const record = {
  schema: 'cipher-phase04-compacted-answer-live/1',
  at: new Date().toISOString(),
  home,
  message,
  reduction_evidence: 'evidence/phase-04-manual-compact-live-isolated.json',
  coverage_limits: {
    correction: 'INLINE_TOOL_INTENT is proved by the deterministic contract, not inferred from this live call count.',
    window: 'The /api/turn window receipt covers the LAST model call only; first-call trimming is not captured.',
    reduction_reproven: false,
    window_scope: 'This live clean-answer result is 8191-only; the shipped 6144 default is covered separately by contract.'
  },
  steps: {},
};
let auth = null;
let csrf = null;
let daemon = null;
let daemonExited = false;
let daemonLog = '';
let failure = null;

function digest(file) { return createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function portOpen(p) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: p });
    const done = (value) => { try { socket.destroy(); } catch { /* closed */ } resolve(value); };
    socket.setTimeout(1500);
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
  });
}
function ownedEngineProcesses() {
  const command = "$scratchPath = $env:CIPHER_PROBE_SCRATCH; @(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(covert-engine|node)(\.exe)?$' -and $_.CommandLine -and $_.CommandLine.Contains($scratchPath) } | Select-Object ProcessId,Name) | ConvertTo-Json -Compress";
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8', timeout: 20000, windowsHide: true,
    env: { ...process.env, CIPHER_PROBE_SCRATCH: home },
  });
  if (result.status !== 0) return { query_error: String(result.stderr || result.stdout || '').slice(0, 500), processes: [] };
  const text = String(result.stdout || '').trim();
  if (!text) return { processes: [] };
  try {
    const parsed = JSON.parse(text);
    return { processes: Array.isArray(parsed) ? parsed : [parsed] };
  } catch { return { query_error: 'UNPARSED_PROCESS_INVENTORY', processes: [] }; }
}
async function api(pathname, { method = 'GET', body, timeout = 300000 } = {}) {
  const response = await fetch(base + pathname, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      ...(csrf ? { 'x-cipher-csrf': csrf } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { unparsed: text.slice(0, 1200) }; }
  return { status: response.status, json };
}

try {
  if (await portOpen(port) || await portOpen(enginePort)) throw new Error('REQUESTED_PORT_ALREADY_OPEN');
  const state = path.join(home, 'state');
  fs.mkdirSync(state, { recursive: true });
  const topics = [
    ['enforce explicit authority for every mutation', 'Keep approvals bound to durable action records, never model intent.'],
    ['persist conversations across restarts', 'Use durable JSONL turns and restore them without resurrecting live work.'],
    ['add local voice capture', 'The microphone stays off until LIVE is enabled, then wake, transcribe and speak locally.'],
    ['compact long conversations', 'Archive older rounds losslessly and keep a readable receipt for the resident.'],
    ['keep the interface still', 'Motion is off on arrival and resumes only after an explicit operator action.'],
    ['protect the GTX 1060 budget', 'Measure free VRAM and Godot competition before engine or graphics tests.'],
  ];
  const elaboration = ' Keep the work local, observable and reversible, with evidence for each decision.';
  const rows = [];
  for (let i = 0; i < topics.length; i += 1) {
    rows.push({
      id: 'turn-' + i,
      ts: new Date(Date.parse('2026-12-12T08:00:00.000Z') + i * 1000).toISOString(),
      operator: 'cipher project: ' + topics[i][0] + '.' + elaboration.repeat(6),
      reply: 'cipher project: ' + topics[i][1] + elaboration.repeat(6),
      intent: 'model', state: 'observant', mark: null, execution_trace: null,
    });
  }
  const chatFile = path.join(state, 'chat-session.jsonl');
  fs.writeFileSync(chatFile, rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
  fs.copyFileSync('E:/CipherHome/state/model-certifications.json', path.join(state, 'model-certifications.json'));
  record.steps.durable_before = digest(chatFile);

  const moduleUrl = pathToFileURL(path.join(PRODUCT, 'src/harness/conversation-affordances.mjs')).href;
  const compactSource = "import { compactFor } from " + JSON.stringify(moduleUrl) + "; console.log(JSON.stringify(compactFor({ requestedBy: 'operator' })));";
  const compact = spawnSync(process.execPath, ['--input-type=module', '-e', compactSource], {
    cwd: PRODUCT,
    env: { ...process.env, CIPHER_HOME: home, CIPHER_COMPACTION: '0' },
    encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  record.steps.compact = {
    status: compact.status,
    stderr: String(compact.stderr || '').slice(0, 1000),
    result: compact.status === 0 ? JSON.parse(String(compact.stdout).trim()) : null,
  };
  if (compact.status !== 0) throw new Error('COMPACT_PROCESS_FAILED');
  record.steps.durable_after = digest(chatFile);
  const archivePath = record.steps.compact.result?.conversation_archived?.[0]?.path ?? null;
  const archive = archivePath && fs.existsSync(archivePath) ? JSON.parse(fs.readFileSync(archivePath, 'utf8')) : null;
  record.steps.archive = archive ? { path: archivePath, rounds: archive.rounds.length, source_ids: archive.rounds.map((round) => round.source_id) } : null;

  daemon = spawn(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs')], {
    env, cwd: PRODUCT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  record.steps.daemon_pid = daemon.pid;
  daemon.once('exit', () => { daemonExited = true; });
  daemon.stdout.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });
  daemon.stderr.on('data', (chunk) => { daemonLog = (daemonLog + String(chunk)).slice(-4000); });

  const healthStart = Date.now();
  let up = false;
  while (Date.now() - healthStart < 180000) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(3000) });
      if (response.status === 200) { up = true; break; }
    } catch { /* not up yet */ }
    await sleep(500);
  }
  if (!up) throw new Error('DAEMON_NEVER_ANSWERED_HEALTH');
  const tokenStart = Date.now();
  while (Date.now() - tokenStart < 60000 && !auth) {
    try {
      const value = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
      if (value) auth = value;
    } catch { /* not written yet */ }
    if (!auth) await sleep(500);
  }
  if (!auth) throw new Error('OPERATOR_TOKEN_NEVER_WRITTEN');
  const session = await api('/api/session');
  csrf = session.json?.csrf ?? session.json?.body?.csrf ?? null;
  record.steps.csrf_present = Boolean(csrf);

  const engineStart = Date.now();
  let engine = null;
  while (Date.now() - engineStart < 600000) {
    try {
      const response = await api('/api/engine', { timeout: 15000 });
      engine = response.json;
      if (engine?.supervisor?.ready === true && engine?.model_identity?.sha256_observed === RESIDENT_SHA256) break;
    } catch { /* keep waiting */ }
    await sleep(2000);
  }
  record.steps.engine = {
    ready: engine?.supervisor?.ready ?? null,
    matches_roster: engine?.model_identity?.sha256_observed === RESIDENT_SHA256,
    ctx: engine?.supervisor?.ctx ?? null,
  };
  if (!record.steps.engine.matches_roster) throw new Error('RESIDENT_NEVER_READY');

  const affordances = await api('/api/session/affordances');
  record.steps.affordances_before = affordances.json?.result ?? affordances.json;
  const turn = await api('/api/chat', { method: 'POST', body: { message }, timeout: 600000 });
  const body = turn.json?.result ?? turn.json ?? null;
  record.steps.chat = {
    status: turn.status,
    intent: body?.intent ?? null,
    reply: body?.reply ?? null,
    state: body?.state ?? null,
    failure: body?.failure ?? null,
    data_failure: body?.data?.failure ?? null,
    model_calls: body?.data?.timings?.model_calls ?? null,
    tool_calls: body?.data?.tool_calls ?? null,
    discarded_reply: body?.data?.discarded_reply ?? null,
    claim_rejection: body?.data?.claim_rejection ?? null,
  };
  const receipt = await api('/api/turn');
  const turnBody = receipt.json?.result ?? receipt.json ?? null;
  record.steps.turn_receipt = {
    outcome: turnBody?.outcome ?? null,
    reason: turnBody?.reason ?? null,
    window: turnBody?.ceiling?.window ?? null,
  };
  const durableRows = fs.readFileSync(chatFile, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  const last = durableRows.length ? JSON.parse(durableRows[durableRows.length - 1]) : null;
  record.steps.last_trace = (last?.execution_trace?.events || []).map((event) => ({
    kind: event.kind,
    stage: event.data?.stage ?? null,
    status: event.data?.status ?? null,
    reason: event.data?.reason ?? null,
    tool: event.data?.tool ?? null,
  }));

  const reply = String(record.steps.chat.reply || '');
  const toolCalls = record.steps.chat.tool_calls || [];
  const modelCalls = record.steps.chat.model_calls || [];
  const cleanProse = reply.trim().length > 0
    && !/"tool"\s*:\s*"/.test(reply)
    && !/<tool_call>/i.test(reply)
    && !new RegExp('^\\s*' + String.fromCharCode(96, 96, 96) + '(?:json)?', 'i').test(reply);
  const topicPatterns = [/authority|approval/i, /persist|restart|JSONL/i, /voice|microphone/i, /compact/i, /interface|motion/i, /GPU|VRAM|Godot/i];
  const topicMatches = topicPatterns.filter((pattern) => pattern.test(reply)).length;
  const compactResult = record.steps.compact.result;
  record.checks = {
    compact_ok: compactResult?.ok === true,
    one_archive: compactResult?.conversation_archived_count === 1,
    four_archived_rounds: record.steps.archive?.rounds === 4,
    durable_chat_unchanged: record.steps.durable_before === record.steps.durable_after,
    checkpoint_restored: record.steps.affordances_before?.checkpoint?.id === compactResult?.checkpoint?.id
      && record.steps.affordances_before?.items === 5,
    turn_completed: record.steps.chat.status === 200
      && record.steps.chat.failure === null
      && record.steps.chat.data_failure === null
      && record.steps.chat.state !== 'concerned',
    clean_prose: cleanProse,
    no_clarification_instead_of_answer: !/need to inspect|could you clarify|need more context|cannot write a summary|can not write a summary|cannot find any|if you can provide|start by creating/i.test(reply),
    substantive_summary: topicMatches >= 2,
    bounded_governed_turn: modelCalls.length >= 1 && modelCalls.length <= 8,
    every_tool_call_governed: toolCalls.every((call) => call && call.ok === true && typeof call.tool === 'string'),
    last_call_window_not_trimmed: record.steps.turn_receipt?.window?.trimmed_items === 0,
  };
  record.measurements = {
    model_call_count: modelCalls.length,
    governed_tool_calls: toolCalls.map((call) => ({ tool: call.tool, ok: call.ok })),
    clean_prose: cleanProse,
    topic_matches: topicMatches,
    first_call_window_trimming: 'NOT CAPTURED',
    reduction_reproven: false,
  };
} catch (error) {
  failure = String(error?.message ?? error);
  record.error = failure;
} finally {
  if (daemon) {
    const stop = spawnSync(process.execPath, [path.join(PRODUCT, 'src', 'main.mjs'), '--stop'], {
      env, cwd: PRODUCT, encoding: 'utf8', timeout: 90000, windowsHide: true,
    });
    record.steps.stop_command_exit = stop.status;
    const stopStart = Date.now();
    while (Date.now() - stopStart < 90000) {
      if (daemonExited && !(await portOpen(port)) && !(await portOpen(enginePort))) break;
      await sleep(1000);
    }
  }
  const ownedBefore = ownedEngineProcesses();
  if (ownedBefore.processes.length) {
    for (const processInfo of ownedBefore.processes) {
      try { process.kill(processInfo.ProcessId); } catch { /* already gone */ }
    }
    await sleep(500);
  }
  const ownedAfter = ownedEngineProcesses();
  record.steps.stop = {
    daemon_exited: daemonExited,
    daemon_port_open: await portOpen(port),
    engine_port_open: await portOpen(enginePort),
    owned_processes_before_final_kill: ownedBefore,
    owned_processes_after: ownedAfter,
  };
  if (record.checks) {
    record.checks.teardown_clean = daemonExited
      && record.steps.stop.daemon_port_open === false
      && record.steps.stop.engine_port_open === false
      && !ownedAfter.query_error
      && ownedAfter.processes.length === 0;
  }
  record.steps.daemon_log_tail = daemonLog.slice(-1200);
  record.passed = !failure && Boolean(record.checks) && Object.values(record.checks).every(Boolean);
  record.finished_at = new Date().toISOString();
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    error: failure,
    passed: record.passed,
    checks: record.checks ?? null,
    reply: record.steps.chat?.reply ?? null,
    model_calls: record.steps.chat?.model_calls ?? null,
    tool_calls: record.steps.chat?.tool_calls ?? null,
    stop: record.steps.stop,
  }, null, 2));
}
process.exit(failure || !record.passed ? 1 : 0);
