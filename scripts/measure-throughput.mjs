/**
 * Phase 2 work item: throughput measured at the depth the platform actually uses.
 *
 * Research round 10 set the rule this script obeys: "no throughput claim is
 * accepted unless it was measured at the context depth the platform actually
 * uses, on the model actually served, on this card." A short benchmark inverts
 * its own conclusion at real length, so this measures real platform turns
 * through POST /api/chat at several depths and records the depth the engine
 * itself reports.
 *
 * Depth is MEASURED, not assumed: every turn's prompt_tokens comes from the
 * turn's own mark (src/mark.mjs), which is built from the engine's usage report.
 * The conversation history grows from turn to turn because the platform has no
 * history-reset endpoint, so the measured depth includes that growth - which is
 * exactly what the platform sends.
 *
 * The operator token is read from disk and used only in an Authorization header.
 */
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;
const PORT = Number(process.env.CIPHER_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const MAIN = 'E:/pc-manager/src/main.mjs';
const TOKEN_FILE = path.join(HOME, 'state', 'http-auth', 'operator.token');
const OUT = path.join(root, 'evidence', 'phase-02-throughput.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {
  at: new Date().toISOString(),
  home_is_scratch: true,
  port: PORT,
  rule: 'round 10: no throughput claim unless measured at the depth the platform uses, on the served model, on this card',
  steps: {},
};

function authHeaders(token) {
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
}

async function engineState(token) {
  const r = await fetch(BASE + '/api/engine', { headers: authHeaders(token), signal: AbortSignal.timeout(8000) });
  const body = await r.json().catch(() => null);
  const sup = (body && body.supervisor) || {};
  return {
    status: r.status,
    ready: body ? body.ready === true : false,
    supervisor: { phase: sup.phase ?? null, pid: sup.pid ?? null, ownership: sup.ownership ?? null, restarts: sup.restarts ?? null },
    raw_engine: {
      model: body?.model ?? null,
      build_id: body?.build_id ?? null,
      model_loaded: body?.model_loaded ?? null,
      ctx: body?.ctx ?? null,
    },
  };
}

async function waitForEngine(token, deadlineMs) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < deadlineMs) {
    try {
      last = await engineState(token);
      last.ms = Math.round(Date.now() - started);
      if (last.status === 200 && last.ready) return { ok: true, ...last };
    } catch (err) { last = { error: String(err && err.message ? err.message : err) }; }
    await sleep(4000);
  }
  return { ok: false, ...(last || {}) };
}

// Deterministic filler. 16 words, about 20 tokens per repetition.
const FILLER = 'The quick brown fox jumps over the lazy dog near the river bank at dawn. ';
function padTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  const reps = Math.max(1, Math.round(n / 20));
  return 'Background reading, not a question: ' + FILLER.repeat(reps);
}

async function runTurn(token, label, padTokensTarget) {
  const message = [
    'Write a 120-word paragraph explaining how a hash map stores and finds keys.',
    'Do not call any tools and do not ask any question.',
    padTokens(padTokensTarget),
  ].filter(Boolean).join('\n\n');

  const started = Date.now();
  let res = null;
  let body = null;
  let error = null;
  try {
    res = await fetch(BASE + '/api/chat', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(240000),
    });
    body = await res.json().catch(() => null);
  } catch (err) { error = String(err && err.message ? err.message : err); }
  const wallMs = Math.round(Date.now() - started);

  const mark = (body && body.mark) ? body.mark : null;
  const usage = (mark && mark.usage) || {};
  const et = (mark && mark.engine_timings) || {};
  const calls = (mark && Array.isArray(mark.calls)) ? mark.calls : [];

  return {
    label,
    requested_pad_tokens: padTokensTarget,
    http_status: res ? res.status : null,
    error,
    wall_ms: wallMs,
    state: body?.state ?? null,
    reply_chars: typeof body?.reply === 'string' ? body.reply.length : null,
    prompt_tokens: usage.prompt_tokens ?? null,
    completion_tokens: usage.completion_tokens ?? null,
    total_tokens: usage.total_tokens ?? null,
    engine_tokens_per_sec: et.tokens_per_sec ?? null,
    engine_ttft_ms: et.ttft_ms ?? null,
    engine_prompt_ms: et.prompt_ms ?? null,
    engine_decode_ms: et.decode_ms ?? null,
    model_calls: calls.length,
    calls: calls.map((c) => ({ step: c.step, ms: c.ms, prompt_tokens: c.prompt_tokens, completion_tokens: c.completion_tokens, available: c.available, reason: c.reason })),
    turn_total_ms: mark?.total_ms ?? null,
    mark_fingerprint: mark?.fingerprint ?? null,
    // Decode throughput recomputed from the engine's own window, so a rate can
    // always be traced to its source rather than to a wall clock.
    derived_decode_tps: (Number.isFinite(usage.completion_tokens) && Number.isFinite(et.decode_ms) && et.decode_ms > 0)
      ? Math.round((usage.completion_tokens / (et.decode_ms / 1000)) * 10) / 10 : null,
  };
}

async function main() {
  const env = { ...process.env, CIPHER_HOME: HOME, CIPHER_PORT: String(PORT) };
  const { createWriteStream } = await import('node:fs');
  const log = createWriteStream('C:/Users/Grey_/AppData/Local/Temp/cipher-throughput-daemon.log', { flags: 'a' });
  const child = spawn(process.execPath, [MAIN], { env, windowsHide: true });
  child.stdout.on('data', (d) => log.write(d));
  child.stderr.on('data', (d) => log.write(d));
  report.steps.daemon_pid = child.pid;

  try {
    let token = null;
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline && !token) {
      if (existsSync(TOKEN_FILE)) {
        try { const raw = (await readFile(TOKEN_FILE, 'utf8')).trim(); if (/^[a-f0-9]{64}$/.test(raw)) token = raw; } catch { /* not ready */ }
      }
      if (!token) await sleep(2000);
    }
    if (!token) throw new Error('TOKEN_NEVER_APPEARED');

    report.steps.engine_ready = await waitForEngine(token, 300_000);
    if (!report.steps.engine_ready.ok) throw new Error('ENGINE_NEVER_READY');

    // 1. The platform's own depth: a short message, no padding at all.
    const baseline = await runTurn(token, 'baseline_no_padding', 0);
    report.steps.baseline = baseline;
    const baseDepth = Number.isFinite(baseline.prompt_tokens) ? baseline.prompt_tokens : null;

    // 2. Padded depths. The pad is computed against the measured baseline; the
    //    recorded depth is still whatever the engine reports.
    const targets = [2000, 4000, 6000];
    const turns = [];
    for (const target of targets) {
      const pad = baseDepth === null ? target : Math.max(0, target - baseDepth);
      const t = await runTurn(token, 'padded_' + target, pad);
      turns.push(t);
      await sleep(1500);
    }
    report.steps.depth_sweep = turns;

    // 3. A repeat of the deepest prompt, to see whether a repeated prefix is
    //    faster. The engine reports reused_tokens: 0 on every reply, so this
    //    compares measured prefill time instead of trusting that count.
    const deepest = turns[turns.length - 1];
    if (deepest && Number.isFinite(deepest.prompt_tokens)) {
      const repeat = await runTurn(token, 'repeat_deepest', Math.max(0, 6000 - (baseDepth ?? 0)));
      report.steps.repeat_probe = {
        repeat,
        note: 'the engine reports reused_tokens: 0 on every reply; this compares measured prefill time and does not trust that count',
      };
    }

    report.steps.engine_after = await engineState(token);
  } finally {
    const stopper = spawn(process.execPath, [MAIN, '--stop'], { env, windowsHide: true });
    await new Promise((resolve) => { stopper.on('exit', resolve); setTimeout(resolve, 60000); });
    await sleep(5000);
    let stillUp = null;
    try {
      const t = await readFile(TOKEN_FILE, 'utf8').then((s) => s.trim()).catch(() => null);
      await fetch(BASE + '/api/status', { headers: t ? { Authorization: 'Bearer ' + t } : {}, signal: AbortSignal.timeout(4000) });
      stillUp = true;
    } catch { stillUp = false; }
    report.steps.daemon_stopped = !stillUp;
  }

  await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  const rows = [report.steps.baseline, ...(report.steps.depth_sweep || [])];
  for (const t of rows) {
    if (!t) continue;
    console.log('TURN ' + t.label
      + ' prompt=' + t.prompt_tokens
      + ' completion=' + t.completion_tokens
      + ' engine_tps=' + t.engine_tokens_per_sec
      + ' derived_tps=' + t.derived_decode_tps
      + ' ttft=' + t.engine_ttft_ms
      + ' prompt_ms=' + t.engine_prompt_ms
      + ' decode_ms=' + t.engine_decode_ms
      + ' wall=' + t.wall_ms
      + ' calls=' + t.model_calls
      + ' state=' + t.state
      + (t.error ? ' error=' + t.error : ''));
  }
  if (report.steps.repeat_probe) {
    const r = report.steps.repeat_probe.repeat;
    console.log('REPEAT prompt=' + r.prompt_tokens + ' prompt_ms=' + r.engine_prompt_ms + ' ttft=' + r.engine_ttft_ms + ' derived_tps=' + r.derived_decode_tps);
  }
  console.log('ENGINE_READY_MS=' + report.steps.engine_ready?.ms);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  console.log('WROTE ' + OUT);
  process.exit(0);
}

main().catch(async (err) => {
  report.error = String(err && err.message ? err.message : err);
  try { await writeFile(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch { /* nothing more to do */ }
  console.log('THROUGHPUT_FAILED=' + report.error);
  console.log('DAEMON_STOPPED=' + report.steps.daemon_stopped);
  process.exit(1);
});
