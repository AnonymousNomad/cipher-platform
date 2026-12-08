/**
 * Phase 2 measurement.
 *
 * Starts the certified engine through the product's OWN supervisor, measures what
 * the platform can and cannot see about a turn, stops the engine, and reports.
 *
 * The install token is never printed, logged or written: R7Client redacts it in
 * toString and toJSON, and it appears only in the Authorization header of a
 * loopback request.
 *
 * Ownership: the engine is started and stopped through startSupervisor and
 * stopSupervisor, so the supervisor's own rule - only ever terminate a process it
 * spawned, proven by a live child handle and an unchanged process identity - is
 * satisfied by construction. This script never kills a PID it did not start.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sup = await import(pathToFileURL('E:/pc-manager/src/engine/supervisor.mjs').href);
const { R7Client } = await import(pathToFileURL(path.join(root, 'src', 'r7-client.mjs')).href);

// The interim contract measured cold starts of 139,398 ms and 243,973 ms, so the
// readiness deadline is generous on purpose. A tight one would record a slow load
// as a failed start, which is exactly the error this phase exists to remove.
const READY_DEADLINE_MS = 420_000;
const POLL_MS = 4000;

const report = { at: new Date().toISOString(), engine: {}, checks: {}, stopped: null };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function summarise(label, r) {
  const b = r.body || {};
  const t = b.timings || {};
  const st = (b.engine && b.engine.state) || {};
  const u = b.usage || {};
  return {
    label,
    status: r.status,
    wall_ms: Math.round(r.wallMs),
    engine_ttft_ms: t.ttft_ms ?? null,
    engine_prompt_ms: t.prompt_ms ?? null,
    engine_decode_ms: t.decode_ms ?? null,
    engine_tokens_per_sec: t.tokens_per_sec ?? null,
    reused_tokens: st.reused_tokens ?? null,
    lookup: st.lookup ?? null,
    prompt_tokens: u.prompt_tokens ?? null,
    completion_tokens: u.completion_tokens ?? null,
  };
}

const startedAt = performance.now();
let startedOk = false;
let startError = null;
try {
  sup.startSupervisor();
  startedOk = true;
} catch (err) {
  startError = String(err && err.message ? err.message : err);
}

let ready = false;
let last = null;
if (startedOk) {
  while (performance.now() - startedAt < READY_DEADLINE_MS) {
    // supervisorState() is the LIVE accessor: it returns { ...state }.
    // engineState() is the module's state INITIALISER - a literal object whose
    // runtime fields are always false/null - so polling it can never observe
    // readiness. That mistake cost one engine session on 2026-12-08.
    try { last = sup.supervisorState(); } catch { last = null; }
    if (last && last.ready === true) { ready = true; break; }
    // No early break. A failed start is reported through reason and last_error,
    // and only readiness proves a start actually worked.
    await sleep(POLL_MS);
  }
}

report.engine = {
  start_supervisor_ok: startedOk,
  start_error: startError,
  ready,
  ready_after_ms: Math.round(performance.now() - startedAt),
  last_state: last,
};

const p1 = [{ role: 'user', content: 'Reply with exactly one word: READY' }];
const p2 = [{ role: 'user', content: 'Reply with exactly one word: GREEN' }];

// AN INDEPENDENT CHECK. If the supervisor never reported ready, ask the engine
// directly, so a wrong accessor can never again look like a dead engine.
if (!ready) {
  try {
    const c = new R7Client();
    const s = await c.system();
    const b = s.body || {};
    report.engine.independent_probe = {
      status: s.status,
      model_loaded: b.engine ? b.engine.model_loaded ?? null : null,
      session_phase: b.engine ? b.engine.session_phase ?? null : null,
      model: b.engine ? b.engine.model ?? null : null,
    };
    if (b.engine && b.engine.model_loaded === true && b.engine.session_phase === 'READY') {
      ready = true;
      report.engine.ready_source = 'independent engine probe, not the supervisor';
    }
  } catch (err) {
    report.engine.independent_probe = { error: String(err && err.message ? err.message : err) };
  }
}

if (ready) {
  const client = new R7Client();
  try {
    const s = await client.system();
    const b = s.body || {};
    report.checks.system = {
      status: s.status,
      ok: s.ok,
      model: b.engine && b.engine.model ? b.engine.model : null,
      model_loaded: b.engine ? b.engine.model_loaded ?? null : null,
      build_id: b.engine ? b.engine.build_id ?? null : null,
      backend_policy: b.execution && b.execution.device ? b.execution.device.backend_policy ?? null : null,
    };
  } catch (err) {
    report.checks.system = { error: String(err && err.message ? err.message : err) };
  }

  // THE PREFIX PROBE. Same prompt twice, then a different one, then the original
  // again. If the engine reused the prefix, the second and fourth turns are fast
  // and the third is slow - and the reused_tokens field tells us whether the
  // engine will admit it.
  const turns = [];
  for (const [label, prompt] of [['p1_first', p1], ['p1_repeat', p1], ['p2_novel', p2], ['p1_again', p1]]) {
    try {
      turns.push(summarise(label, await client.chat(prompt, { maxTokens: 16, stream: false })));
    } catch (err) {
      turns.push({ label, error: String(err && err.message ? err.message : err) });
    }
  }
  report.checks.prefix_probe = turns;

  // THE PLATFORM-SIDE FIGURE. firstChunkMs is measured from before the request to
  // the first byte of the response stream, so it includes connect, prefill and the
  // stream's arrival path. It is NOT the engine's ttft_ms, which is measured inside
  // the inference loop. Both are recorded; neither replaces the other.
  try {
    const r = await client.chat(p1, { maxTokens: 16, stream: true });
    const lastChunk = (r.events || []).filter((e) => e.type === 'chunk').map((e) => e.json).pop() || {};
    report.checks.streamed = {
      status: r.status,
      ok: r.ok,
      platform_first_chunk_ms: r.firstChunkMs === null ? null : Math.round(r.firstChunkMs),
      wall_ms: Math.round(r.wallMs),
      event_count: (r.events || []).length,
      engine_ttft_ms: lastChunk.timings ? lastChunk.timings.ttft_ms ?? null : null,
      reused_tokens: lastChunk.engine && lastChunk.engine.state ? lastChunk.engine.state.reused_tokens ?? null : null,
    };
  } catch (err) {
    report.checks.streamed = { error: String(err && err.message ? err.message : err) };
  }
} else {
  report.checks.skipped = 'engine never reported ready; no measurements taken';
}

// STOP. The supervisor only terminates what it spawned, so this is the safe path.
let stopError = null;
try { sup.stopSupervisor(); } catch (err) { stopError = String(err && err.message ? err.message : err); }
await sleep(4000);
report.stopped = {
  stop_called: true,
  stop_error: stopError,
  state_after: (() => { try { return sup.supervisorState(); } catch { return null; } })(),
};

await mkdir(path.join(root, 'evidence'), { recursive: true });
await writeFile(
  path.join(root, 'evidence', 'phase-02-measurement.json'),
  JSON.stringify(report, null, 2) + '\n',
  'utf8',
);

console.log('ENGINE_START_OK=' + startedOk + ' READY=' + ready + ' READY_AFTER_MS=' + report.engine.ready_after_ms);
console.log('SYSTEM=' + JSON.stringify(report.checks.system || null));
console.log('PREFIX_PROBE=' + JSON.stringify(report.checks.prefix_probe || null));
console.log('STREAMED=' + JSON.stringify(report.checks.streamed || null));
console.log('STOPPED=' + JSON.stringify(report.stopped));
console.log('WROTE evidence/phase-02-measurement.json');
process.exit(0);
