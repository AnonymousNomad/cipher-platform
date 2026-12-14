// THE SEAT LAUNCHER PROOF - the product starts a seat, the seat serves a real
// turn, and the product stops it.
//
// WHAT THIS PROVES
//   That src/engine/seat-launcher.mjs is not a document: the product's own
//   launcher starts a sidecar seat from the seat table on the CERTIFIED engine,
//   the product's own delegation path answers a bounded tool-free turn through
//   it, and the product's own stop path terminates exactly the process it
//   started and leaves nothing behind.
//
// WHAT THIS NEVER TOUCHES
//   Production. Every fetch is wrapped, recorded and REFUSED if it names 8741 or
//   8788. The seat runs in a scratch home on L: with its own port and its own
//   token file; the certified artifact directory is never written, because the
//   engine's working directory is the seat's own state directory.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const SCRATCH_ROOT = fs.existsSync('L:/') ? 'L:/CipherScratch' : path.join(os.tmpdir(), 'cipher-scratch');
const HOME = path.join(SCRATCH_ROOT, 'seat-launcher-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'seat-launcher-' + STAMP);

const PRODUCTION_PORTS = [8741, 8788];
const SEAT_ID = process.env.SEAT_LAUNCHER_SEAT || 'distill-cpu';
const PORT = Number(process.env.SEAT_LAUNCHER_PORT || 8793);
const READY_TIMEOUT_MS = Number(process.env.SEAT_LAUNCHER_READY_TIMEOUT_MS || 420000);

// CIPHER_HOME MUST be scratch before any src import.
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const { startSeat, stopSeat, seatStatus, seatOwnerRecordFile } = await import('../src/engine/seat-launcher.mjs');
const { seatEntry, seatEndpoint } = await import('../src/models/seats.mjs');
const { runLocalHelper } = await import('../src/delegation/local-helper.mjs');

const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const clip = (text, max = 400) => redact(text).slice(0, max);

const requestOrigins = [];
const productionRequests = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  requestOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) {
      productionRequests.push(target);
      throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
    }
  }
  return realFetch(url, init);
};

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

function turnRecord(result, ms) {
  return {
    ok: result?.ok === true,
    error: result?.error ?? null,
    reason: result?.reason ?? null,
    ms,
    text: clip(result?.text),
    text_chars: String(result?.text ?? '').length,
    attribution: result?.attribution
      ? {
        seat: result.attribution.seat ?? null,
        seat_label: result.attribution.seat_label ?? null,
        registry_id: result.attribution.registry_id ?? null,
        independent_model: result.attribution.independent_model ?? null,
        shared_model: result.attribution.shared_model ?? null,
      }
      : null,
    tool_calls: Array.isArray(result?.tool_calls) ? result.tool_calls.length : null,
  };
}

const TASK = {
  id: 'child-11111111-2222-4333-8444-555555555555',
  specialist: { id: 'cipher-local-planner' },
  objective: 'State in one sentence what a Python list comprehension does. Do not write code.',
  context: '',
  acceptance_criteria: ['Exactly one sentence, no code block.'],
  constraints: ['No code.'],
};

const report = {
  schema: 'cipher-seat-launcher-proof/1',
  at: new Date().toISOString(),
  home: HOME,
  seat_id: SEAT_ID,
  port: PORT,
  port_table_before: null,
  start: null,
  status_after_start: null,
  turn: null,
  stop: null,
  status_after_stop: null,
  second_stop: null,
  resident_refusal: null,
  port_table_after: null,
  request_origins: null,
  checks: {},
  failure: null,
  verdict: null,
};

const seat = seatEntry(SEAT_ID);
const before = listeners([8741, 8788, PORT]);
report.port_table_before = before;

let started = null;
try {
  // Law 1, live: the resident is refused by the launcher itself.
  report.resident_refusal = await startSeat('resident', { port: PORT });

  started = await startSeat(SEAT_ID, { port: PORT, readyTimeoutMs: READY_TIMEOUT_MS });
  report.start = started;
  report.status_after_start = await seatStatus(SEAT_ID);

  if (started.started === true) {
    const at = Date.now();
    const turn = await runLocalHelper({ ...TASK, seat: seat.id }, {});
    report.turn = turnRecord(turn, Date.now() - at);

    const stopAt = Date.now();
    report.stop = await stopSeat(SEAT_ID);
    report.stop.ms = Date.now() - stopAt;
    report.status_after_stop = await seatStatus(SEAT_ID);
    report.second_stop = await stopSeat(SEAT_ID);
  }
} catch (err) {
  report.failure = String(err?.message || err);
} finally {
  // Never leave a seat running behind a failed proof.
  if (started?.started === true && report.stop?.stopped !== true) {
    try { report.stop = await stopSeat(SEAT_ID); } catch { /* reported below */ }
  }
}

const after = listeners([8741, 8788, PORT]);
report.port_table_after = after;
report.request_origins = Array.from(new Set(requestOrigins));

const endpointAfter = seatEndpoint(seat);
report.checks = {
  resident_refused: report.resident_refusal?.reason === 'SEAT_IS_NOT_SIDECAR',
  started: report.start?.started === true,
  identity_proven: report.start?.identity?.matches === true,
  record_written: fs.existsSync(seatOwnerRecordFile(SEAT_ID)) === true || report.status_after_start?.record_present === true,
  serving_after_start: report.status_after_start?.serving === true,
  turn_ok: report.turn?.ok === true,
  turn_is_independent_seat: report.turn?.attribution?.independent_model === true && report.turn?.attribution?.seat === SEAT_ID,
  turn_used_no_tools: report.turn?.tool_calls === 0,
  stopped: report.stop?.stopped === true,
  stop_targeted_the_record_pid: report.stop?.port_owner_was_record_pid === true,
  port_released: report.stop?.port_free === true && !Object.prototype.hasOwnProperty.call(after, String(PORT)),
  record_cleared: report.status_after_stop?.record_present === false,
  seat_no_longer_addressable: endpointAfter.configured === false,
  second_stop_refused: report.second_stop?.reason === 'NO_SEAT_OWNER_RECORD',
  no_production_request: productionRequests.length === 0,
  production_pids_unchanged: before['8741'] === after['8741'] && before['8788'] === after['8788'],
};

const failed = Object.entries(report.checks).filter(([, ok]) => ok !== true).map(([name]) => name);
report.verdict = failed.length === 0 && !report.failure ? 'PASS_SEAT_LAUNCHER' : 'FAIL_SEAT_LAUNCHER';
report.failed_checks = failed;

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

console.log(JSON.stringify({
  verdict: report.verdict,
  seat: SEAT_ID,
  port: PORT,
  ready_ms: report.start?.ready_ms ?? null,
  turn_ms: report.turn?.ms ?? null,
  turn_chars: report.turn?.text_chars ?? null,
  stop_ms: report.stop?.ms ?? null,
  failed_checks: failed,
  failure: report.failure,
  report: path.join(OUT, 'report.json'),
}, null, 2));

if (report.verdict !== 'PASS_SEAT_LAUNCHER') process.exitCode = 1;
