#!/usr/bin/env node
// THE CIPHER TERMINAL - entry point.
//
//   cipher-tui                 interactive: banner, box prompt, slash commands
//   cipher-tui /status         run one slash command and exit
//   cipher-tui -p "message"    one-shot: send a message, print the reply, exit
//   cipher-tui --help          usage
//
// DESIGN NOTES
// ------------
// * The look is ours: a neon blue/purple/pink CIPHER wordmark, box-drawn
//   frames and a two-line prompt shaped by the Parrot OS prompt recipe and
//   recoloured to the Cipher desktop palette (theme.mjs).
// * The client is THIN. A message goes to POST /api/chat; the reply printed is
//   the daemon's own reply and its mark (model, tok/s, tokens, ttft) when the
//   turn recorded one. When nothing was measured the footer says NOT MEASURED.
// * A turn can take minutes on a local model. While it runs, the prompt line
//   shows the live phase/tokens the daemon publishes on /api/events.
// * Non-interactive invocations are first-class so another agent (e.g. a
//   coding harness running in the same terminal) can call Cipher's models:
//     cipher-tui -p "task"        -> plain reply on stdout, exit 0/1
//     cipher-tui -p "task" --json -> full turn JSON on stdout
//     cipher-tui --check          -> reachability + engine reading, exit 0/1

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { CIPHER_HOME } from '../config.mjs';
import { detectColor, paint, strong, BANNER_WIDTH } from './theme.mjs';
import { box, hero, promptLines, wrap, kvLines, visibleLength, DEFAULT_WIDTH, renderPalette, movePalette, PALETTE_MAX_ROWS, composerLayout, eraseComposerFrame, renderComposerFrame, composerNeedsRedraw, paletteHistoryNav, resizeComposerPlan, ctrlPEnter, ctrlPEscape } from './render.mjs';
import { parseInput, runCommand, helpLines, COMMANDS, paletteFor } from './commands.mjs';
import { buildHelpManifest, buildRulebook, EXIT_CODES } from './contract.mjs';
import { createClient, openEvents, TURN_TIMEOUT_MS } from './client.mjs';
import { readSelection, cloudLabel, readTurnMode, writeTurnMode, cycleTurnMode } from './selection.mjs';
import { cloudTurnFromMission, evidenceLine, volumeLine, normaliseTurnEvidence, usageLine, delegationLine, guardRefusalsLine } from '../ui/desktop/reasoning.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERSION = readVersion();

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(HERE, '..', '..', 'package.json'), 'utf8'));
    return String(pkg.version || '0.0.0');
  } catch { return '0.0.0'; }
}

// ---- arguments ---------------------------------------------------------------

export function parseArgs(argv) {
  const out = { _: [], help: false, version: false, json: false, banner: false, check: false, noBanner: false, print: null, color: null, cmd: null, rulebook: false };
  const args = Array.from(argv || []);
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i]);
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--version' || a === '-V') out.version = true;
    else if (a === '--json') out.json = true;
    else if (a === '--banner') out.banner = true;
    else if (a === '--rulebook') out.rulebook = true;
    else if (a === '--check') out.check = true;
    else if (a === '--no-banner') out.noBanner = true;
    else if (a === '--no-color') out.color = 'none';
    else if (a.startsWith('--color=')) out.color = a.slice(8);
    else if (a === '--print' || a === '-p') { out.print = i + 1 < args.length ? String(args[++i]) : ''; }
    else if (a === '--cmd') { out.cmd = i + 1 < args.length ? String(args[++i]) : ''; }
    else if (a === '--') { out._.push(...args.slice(i + 1)); break; }
    else out._.push(a);
  }
  return out;
}

// The human rule-book: same derived data, prose rows. The machine form is
// `--rulebook --json`.
function rulebookLines(book, mode) {
  const lines = [
    paint(mode, 'pink', strong(mode, 'CIPHER RULE-BOOK (machine form: cipher-tui --rulebook --json)')) + paint(mode, 'mute', '  ' + book.schema_version),
    '',
    paint(mode, 'blue', '  MODES'),
  ];
  for (const m of book.modes) lines.push(paint(mode, 'ink', '  ' + m.mode.padEnd(8)) + paint(mode, 'mute', m.tools + ' · ' + m.approvals));
  lines.push('');
  lines.push(paint(mode, 'blue', '  AUTHORITY CLASSES'));
  for (const a of book.authority_classes) lines.push(paint(mode, 'ink', '  class ' + a.class + ' ' + String(a.name).padEnd(12)) + paint(mode, 'mute', a.approval + '  (' + a.count + ' tools)'));
  lines.push('');
  lines.push(paint(mode, 'blue', '  TOOL CALL FORMAT'));
  lines.push(paint(mode, 'mute', '  ' + book.tool_call_format));
  lines.push('');
  lines.push(paint(mode, 'blue', '  API ROUTES'));
  for (const r of book.api_routes) lines.push(paint(mode, 'ink', '  ' + (r.method + ' ' + r.path).padEnd(30)) + paint(mode, 'mute', r.meaning));
  lines.push('');
  lines.push(paint(mode, 'blue', '  EXIT CODES'));
  for (const e of book.exit_codes) lines.push(paint(mode, 'ink', '  ' + String(e.code).padEnd(4)) + paint(mode, 'mute', e.name + ' — ' + e.meaning));
  lines.push('');
  lines.push(paint(mode, 'mute', '  capabilities_source: ' + JSON.stringify(book.capabilities_source)));
  return lines;
}

function usage(mode) {
  const lines = [
    paint(mode, 'pink', strong(mode, 'CIPHER terminal client')) + paint(mode, 'mute', '  v' + VERSION),
    '',
    paint(mode, 'blue', '  cipher-tui') + paint(mode, 'ink', '                    interactive terminal'),
    paint(mode, 'blue', '  cipher-tui /status') + paint(mode, 'ink', '          run one slash command and exit'),
    paint(mode, 'blue', '  cipher-tui -p "message"') + paint(mode, 'ink', '     one-shot: print the reply and exit'),
    paint(mode, 'blue', '  cipher-tui -p "message" --json') + paint(mode, 'ink', '  the full turn object, for scripts'),
    paint(mode, 'blue', '  cipher-tui --check') + paint(mode, 'ink', '           reachability and engine reading, exit 0/1'),
    paint(mode, 'blue', '  cipher-tui --banner') + paint(mode, 'ink', '          print the wordmark and exit'),
    '',
    paint(mode, 'mute', '  options  --no-color | --color=truecolor|256|none | --no-banner | --json'),
    '',
    paint(mode, 'pink', strong(mode, '  COMMANDS')),
  ];
  for (const c of COMMANDS) lines.push(paint(mode, 'blue', ('  /' + c.name + (c.args ? ' ' + c.args : '')).padEnd(34)) + paint(mode, 'ink', c.summary));
  lines.push('');
  lines.push(paint(mode, 'mute', '  The daemon is reached on loopback with the operator token from CipherHome.'));
  return lines.join('\n');
}

// ---- shared state -------------------------------------------------------------

export function createContext({ client, mode, width, stream = process.stdout }) {
  const ctx = {
    client, mode, width: width || DEFAULT_WIDTH, stream,
    turnMode: readTurnMode(),
    engine: { status: 'UNKNOWN', tier: '', model: '', ctx: '', ready: false },
  };
  return ctx;
}

// What Esc means in the composer: an open palette closes first and ONLY the
// palette; otherwise a live turn is cancelled; otherwise nothing.
export function escapeIntent({ paletteOpen = false, turnLive = false } = {}) {
  if (paletteOpen) return 'close-palette';
  if (turnLive) return 'cancel-turn';
  return 'none';
}

function columnsOf(stream) {
  const c = Number(stream && stream.columns);
  return Number.isFinite(c) && c >= 1 ? Math.max(1, Math.min(160, Math.floor(c))) : DEFAULT_WIDTH;
}
function widthOf(stream) { return columnsOf(stream); }

// A pasted block arrives as several 'line' events in one chunk. Buffer the
// synchronous batch and submit it as ONE message (joined with newlines) instead
// of tearing it into a first turn plus steer posts. A single Enter is one line
// and submits exactly as before.
export function createLineBuffer({ schedule = (fn) => queueMicrotask(fn), submit = () => {} } = {}) {
  let pending = [];
  let scheduled = false;
  const flush = () => {
    if (!pending.length) return;
    const lines = pending;
    pending = [];
    scheduled = false;
    submit(lines);
  };
  return {
    push(line) {
      pending.push(String(line ?? ''));
      if (!scheduled) {
        scheduled = true;
        schedule(() => {
          if (!scheduled || !pending.length) return;
          flush();
        });
      }
    },
    flush() { flush(); },
    pendingCount: () => pending.length,
  };
}

export function joinPastedLines(lines) {
  const list = Array.isArray(lines) ? lines : [lines];
  return list.map((l) => String(l ?? '')).join('\n');
}

// Refresh the status the prompt line shows: daemon reachable, engine READY,
// live tier and model. Never throws; an unreachable daemon is a state.
export async function refreshContext(ctx) {
  const { client } = ctx;
  try {
    const [en, mo] = await Promise.all([client.get('/api/engine', { timeoutMs: 8000 }), client.get('/api/models', { timeoutMs: 8000 })]);
    if (!en.ok || !en.data) {
      ctx.engine = { status: 'OFFLINE', tier: ctx.engine.tier || '', model: ctx.engine.model || '', servingModel: '', ctx: ctx.engine.ctx || '', ready: false, reason: en.error || ('HTTP ' + en.status) };
      return ctx.engine;
    }
    const e = en.data;
    const eng = (e.system && e.system.engine) || {};
    const cfg = (e.system && e.system.config) || {};
    const sel = readSelection();
    ctx.cloud = sel && sel.cloud && sel.cloud.model ? sel.cloud : null;
    const engineRow = mo.ok && mo.data
      ? ((mo.data.tiers || []).find((t) => t.id === mo.data.active_tier) || (mo.data.tiers || []).find((t) => t.id === mo.data.live_tier) || null)
      : null;
    const localTier = mo.ok && mo.data ? String(mo.data.live_tier || mo.data.active_tier || '') : '';
    const localLabel = mo.ok && mo.data ? String(mo.data.active_label || (engineRow && engineRow.label) || eng.model || '') : String(eng.model || '');
    // THE SERVING IDENTITY the identity line names: the model the daemon
    // reports as loaded and serving (the same model the turn receipt's mark
    // carries), never the tier label or a menu pick.
    const servingModel = (mo.ok && mo.data && typeof mo.data.live_model === 'string' && mo.data.live_model.trim())
      ? mo.data.live_model.trim()
      : String(eng.model || '').trim();
    if (mo.ok && mo.data) ctx.tiers = (mo.data.tiers || []).filter((t) => t.ready).map((t) => t.id);
    if (mo.ok && mo.data) ctx.tierList = (mo.data.tiers || []).filter((t) => t.ready).map((t) => ({ id: t.id, label: t.label || t.id }));
    // The local engine's reading and the selected model are separate facts:
    // `tier`/`model` describe the local engine (what /status and /models
    // report), and `cloud` is the model plain messages actually go to.
    ctx.engine = {
      status: e.ready ? 'READY' : (e.reachable === false ? 'OFFLINE' : 'NOT READY'),
      ready: e.ready === true,
      tier: localTier || localLabel,
      tierId: localTier,
      model: localLabel,
      servingModel,
      engineModel: eng.model || '',
      ctx: String(cfg.ctx_len ?? ''),
      lifecycle: eng.lifecycle || '',
      arch: eng.arch_family || '',
      reason: e.reason || null,
      cloud: ctx.cloud,
    };
  } catch (error) {
    ctx.engine = { ...ctx.engine, status: 'OFFLINE', ready: false, reason: String(error && error.message ? error.message : error) };
  }
  return ctx.engine;
}

// THE IDENTITY MODEL the prompt names as cipher/<model>: the cloud model when
// one is selected (the same cloud:provider/model label the turn receipt's mark
// carries), otherwise the local model the daemon reports serving. When the
// daemon has reported none this is empty and the prompt says NOT REPORTED.
export function promptModel(engine) {
  const e = engine && typeof engine === 'object' ? engine : {};
  const cloud = e.cloud && e.cloud.model ? e.cloud : null;
  if (cloud) return 'cloud:' + String(cloud.provider || '') + '/' + String(cloud.model);
  return typeof e.servingModel === 'string' ? e.servingModel.trim() : '';
}

// ---- one turn -----------------------------------------------------------------

function statusLine(mode, phase) {
  const bits = [];
  if (phase.phase) bits.push(phase.phase);
  if (phase.tokens != null) bits.push(String(phase.tokens) + ' tok');
  if (phase.tps != null) bits.push(Number(phase.tps).toFixed(1) + ' tok/s');
  if (phase.ttft_ms != null) bits.push('ttft ' + (Number(phase.ttft_ms) / 1000).toFixed(1) + 's');
  if (phase.reasoning) bits.push('thinking process ' + phase.reasoning + ' ch');
  const elapsed = ((Date.now() - phase.startedAt) / 1000).toFixed(1) + 's';
  return '  ' + paint(mode, 'pink', '◈ cipher is working') + paint(mode, 'mute', '  ' + elapsed + (bits.length ? '  ·  ' + bits.join(' · ') : ''));
}

// Send one message through POST /api/chat and return the parsed body.
// While the request is in flight, the daemon's event lane drives a one-line
// status on the stream (TTY only). The printed reply is ALWAYS the body's own.
export async function sendTurn(ctx, text, { onStatus = null } = {}) {
  const { client, mode, stream } = ctx;
  const phase = { phase: null, tokens: null, tps: null, ttft_ms: null, startedAt: Date.now() };
  const reasoning = { summary: '' };
  let closed = false;
  let events = null;
  let ticker = null;
  const tty = !!(stream && stream.isTTY);
  const paintStatus = () => { if (tty && typeof stream.write === 'function') stream.write('\r\x1b[2K' + statusLine(mode, phase)); };
  // THE EVENT LANE is opened for every turn (not only TTY): it carries the
  // model's user-facing reasoning summary and the live phases. A failed lane
  // never breaks the turn - the response body is still the reply.
  if (client && client.token && client.baseUrl && typeof openEvents === 'function') {
    try {
      events = openEvents(client, (frame) => {
        if (frame && frame.type === 'turn') {
          if (frame.state === 'open') {
            if (frame.phase !== undefined) phase.phase = frame.phase;
            if (frame.tokens != null) phase.tokens = frame.tokens;
            if (frame.tps != null) phase.tps = frame.tps;
            if (frame.ttft_ms != null) phase.ttft_ms = frame.ttft_ms;
          } else if (frame.state === 'closed') { phase.phase = 'closed'; closed = true; }
        }
        if (frame && frame.type === 'model.delta' && typeof frame.text === 'string') { phase.phase = 'decode'; if (phase.tokens == null) phase.tokens = 0; }
        if (frame && frame.type === 'execution.trace' && frame.event && typeof frame.event === 'object') {
          const kind = String(frame.event.kind || '');
          const data = frame.event.data && typeof frame.event.data === 'object' ? frame.event.data : {};
          if (kind === 'model.reasoning_summary.delta' && typeof data.text === 'string' && data.text) { reasoning.summary += data.text; phase.phase = 'reasoning'; phase.reasoning = reasoning.summary.length; }
          if (kind === 'model.reasoning_summary.completed' && typeof data.text === 'string' && data.text) { reasoning.summary = data.text; phase.reasoning = reasoning.summary.length; }
        }
        paintStatus();
      });
    } catch { events = null; }
    if (tty) {
      paintStatus();
      ticker = setInterval(paintStatus, 1000);
      if (ticker.unref) ticker.unref();
    }
  }
  let res;
  const sel = (ctx && ctx.cloud) || readSelection().cloud || null;
  if (sel && sel.provider && sel.model) {
    res = await client.post('/api/cloud/mission', { provider: sel.provider, model: sel.model, objective: text, acceptance_criteria: ['the reply answers: ' + String(text).slice(0, 120)] }, { timeoutMs: TURN_TIMEOUT_MS });
    res = cloudMissionToTurn(res, sel);
  } else {
    // The composer mode travels with the message: talk / plan / build are
    // enforced by the daemon (src/chat-mode.mjs), not by this client.
    const modeNow = ctx && ctx.turnMode ? ctx.turnMode : readTurnMode();
    res = await client.post('/api/chat', { message: text, mode: modeNow }, { timeoutMs: TURN_TIMEOUT_MS });
  }
  // Give the event lane a moment to deliver its last frames (the reasoning
  // summary and the closed turn) before it is shut off. Bounded: a dead lane
  // cannot hang a turn.
  if (events && !closed) {
    const until = Date.now() + 400;
    while (!closed && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
  }
  if (ticker) clearInterval(ticker);
  if (events) events.close();
  if (tty && typeof stream.write === 'function') stream.write('\r\x1b[2K');
  if (typeof onStatus === 'function') onStatus(null);
  if (res && res.ok && res.data && typeof res.data === 'object' && reasoning.summary && !res.data.reasoning_summary) {
    res = { ...res, data: { ...res.data, reasoning_summary: reasoning.summary } };
  }
  // THE REASONING-VOLUME RECEIPT: /api/turn carries the last closed turn's
  // turn-budget receipt (ceiling). Read it for the footer; when it is absent
  // the footer says NOT MEASURED. A failed read never breaks the turn.
  if (res && res.ok && res.data && typeof res.data === 'object' && client && typeof client.get === 'function') {
    try {
      const snap = await client.get('/api/turn', { timeoutMs: 5000 });
      const ceiling = snap && snap.ok && snap.data && typeof snap.data === 'object' && snap.data.ceiling && typeof snap.data.ceiling === 'object'
        ? snap.data.ceiling
        : null;
      res = { ...res, data: { ...res.data, ceiling } };
    } catch { /* the receipt is an enhancement; the reply stands */ }
  }
  return res;
}

// A cloud mission response mapped to the chat turn body shape the renderer reads.
// Honest fields only: the reply is run.text when the provider answered; the mark
// carries the provider/model and elapsed time; NOT_A_MODEL_RESULT is shown as a
// failure, never as an empty success.
export function cloudMissionToTurn(res, sel) {
  const d = (res && res.data && typeof res.data === 'object') ? res.data : {};
  const body = cloudTurnFromMission(d, sel, { error: (res && res.error) || '' });
  return res && res.ok === false ? { ...res, data: body } : { ok: true, status: 200, data: body };
}

// The rendered reply panel for a turn body.
export function renderTurn(mode, body, width = DEFAULT_WIDTH) {
  const lines = [];
  if (!body || typeof body !== 'object') return [paint(mode, 'bad', '  ✗ the daemon returned no readable reply body.')];
  // ONE TURN-EVIDENCE OBJECT shared with the desktop face: a local turn body
  // and a cloud mission body render the same evidence fields.
  const norm = normaliseTurnEvidence(body);
  const reply = String(norm.reply ?? '');
  const mark = norm.mark && typeof norm.mark === 'object' ? norm.mark : null;
  const state = body.state || 'idle';
  const tone = norm.failure ? 'bad' : (state === 'concerned' ? 'warn' : 'blue');
  const title = 'CIPHER' + (mark && mark.model ? ' · ' + String(mark.model).replace(/\.gguf$/i, '') : '');
  const inner = width - 4;
  const wrapped = wrap(reply || '(the turn completed with no text)', inner);
  const panel = [...wrapped];
  if (norm.failure) {
    panel.push('');
    const f = norm.failure;
    panel.push(paint(mode, 'bad', 'failure: ' + String(f.kind || f.code || 'FAILED') + (f.headline ? ' — ' + f.headline : '')));
  }
  // THE REASONING SUMMARY the engine streams on its declared summary channel.
  // Readable above the answer, exactly like the desktop face's THINKING block.
  const thinking = typeof body.reasoning_summary === 'string' ? body.reasoning_summary.trim() : '';
  if (thinking) {
    lines.push(...box(mode, { title: 'THINKING PROCESS', lines: wrap(thinking, inner), width, frame: 'purple', accent: 'pink' }));
    lines.push('');
  }
  lines.push(...box(mode, { title, lines: panel, width, frame: tone, accent: tone === 'bad' ? 'bad' : 'pink' }));
  // The footer is the turn's own reading. Nothing is invented for a missing field.
  const foot = [];
  if (mark && mark.summary) foot.push(mark.summary);
  else foot.push('engine timings NOT MEASURED');
  const evLine = evidenceLine(norm.evidence);
  if (evLine) foot.push(evLine);
  if (state && state !== 'idle') foot.push('state ' + state);
  foot.push(usageLine(norm.usage));
  const delLine = delegationLine(norm.delegation);
  if (delLine) foot.push(delLine);
  const guardLine = guardRefusalsLine(norm.guard_refusals);
  if (guardLine) foot.push(guardLine);
  // THE REASONING VOLUME against its ceiling, from the turn-budget receipt
  // (sendTurn attaches /api/turn.ceiling); absent -> NOT MEASURED.
  foot.push(volumeLine(body.ceiling));
  lines.push('  ' + paint(mode, 'mute', foot.join('  ·  ')));
  if (body.delivery && (body.delivery.queued_delivered || (body.delivery.queued_turns || []).length)) {
    for (const qt of (body.delivery.queued_turns || [])) lines.push('  ' + paint(mode, 'purple', 'queued → ') + paint(mode, 'ink', String(qt.reply || qt.state || '').slice(0, width - 14)));
  }
  return lines;
}

// WAIT FOR A MODEL SWAP. The swap route answers at once and the engine reloads
// in the background; this polls the daemon's own reading until the new tier is
// loaded and READY (or the wait runs out) and reports progress while it does.
export async function awaitSwapReady(client, awaiting, { timeoutMs = 10 * 60 * 1000, intervalMs = 1000, onTick = null, now = () => Date.now() } = {}) {
  const started = now();
  const tierId = String((awaiting && awaiting.tierId) || '');
  const label = String((awaiting && awaiting.label) || tierId || 'tier');
  // Referenced timer: the caller is waiting for this probe loop to finish.
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let last = { phase: 'reloading', model: '', tierId, label };
  let probes = 0;
  while (now() - started <= timeoutMs) {
    const [en, mo] = await Promise.all([
      client.get('/api/engine', { timeoutMs: 8000 }),
      client.get('/api/models', { timeoutMs: 8000 }),
    ]);
    const e = en && en.ok && en.data ? en.data : null;
    const m = mo && mo.ok && mo.data ? mo.data : null;
    const eng = (e && e.system && e.system.engine) || {};
    const cfg = (e && e.system && e.system.config) || {};
    const row = m && Array.isArray(m.tiers) ? m.tiers.find((t) => t.id === tierId) : null;
    const wantBase = row && row.file ? String(row.file).replace(/^.*[\\/]/, '') : '';
    const loadedName = String(eng.model || '');
    const loadedPath = String(cfg.model_path || '');
    const activeTier = String((m && (m.live_tier || m.active_tier)) || '');
    const modelMatches = !wantBase || loadedName === wantBase || loadedPath.toLowerCase().endsWith(wantBase.toLowerCase());
    last = {
      tierId, label,
      phase: !e ? 'unreachable' : (e.ready === true ? 'READY' : String(eng.lifecycle || 'reloading')),
      model: loadedName,
      loadMs: Number.isFinite(eng.load_ms) ? eng.load_ms : null,
      elapsedMs: now() - started,
    };
    if (typeof onTick === 'function') onTick(last);
    if (e && e.ready === true && (!tierId || activeTier === tierId) && modelMatches) {
      return { ready: true, elapsedMs: now() - started, tierId, label, model: loadedName };
    }
    probes += 1;
    if (probes > 2000) break;
    await sleep(intervalMs);
  }
  return { ready: false, reason: 'SWAP_TIMEOUT', elapsedMs: now() - started, tierId, label, last };
}

// Print the swap wait on the terminal: a single live line while it runs (TTY),
// then the outcome. Never claims READY before the daemon reported it.
export async function reportSwap(ctx, awaiting, opts = {}) {
  const stream = (ctx && ctx.stream) || process.stdout;
  const mode = (ctx && ctx.mode) || 'none';
  const tty = !!(stream && stream.isTTY);
  const label = String((awaiting && awaiting.label) || (awaiting && awaiting.tierId) || 'tier');
  const res = await awaitSwapReady(ctx.client, awaiting, {
    ...opts,
    onTick: (t) => {
      if (!tty) return;
      const bits = ['  ◈ swapping → ' + label, (t.elapsedMs / 1000).toFixed(0) + 's', t.phase + (t.model ? ' · ' + t.model : '')];
      stream.write('\r\x1b[2K' + paint(mode, 'mute', bits.join('  ·  ')));
    },
  });
  if (tty) stream.write('\r\x1b[2K');
  if (res.ready) write(stream, paint(mode, 'ok', '  ✓ engine READY on ' + label + ' after ' + (res.elapsedMs / 1000).toFixed(1) + 's'));
  else write(stream, paint(mode, 'bad', '  ✗ the swap did not finish: ' + String(res.reason || 'timeout') + ' after ' + (res.elapsedMs / 1000).toFixed(0) + 's'));
  return res;
}

// ---- interactive terminal -------------------------------------------------------

const HISTORY_FILE = () => path.join(CIPHER_HOME, 'state', 'tui-history.txt');

function loadHistory(rl) {
  try {
    const raw = fs.readFileSync(HISTORY_FILE(), 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean).slice(-300);
    rl.history = lines.reverse();
  } catch { /* first run */ }
}

function saveHistory(rl) {
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE()), { recursive: true });
    fs.writeFileSync(HISTORY_FILE(), rl.history.slice(0, 300).reverse().join('\n') + '\n', 'utf8');
  } catch { /* history is a convenience */ }
}

function write(stream, text, end = '\n') {
  if (!stream || typeof stream.write !== 'function') return;
  stream.write(text + end);
}

export async function interactive({ client, mode: startMode, ctx }) {
  const stream = process.stdout;
  let mode = startMode;
  let width = widthOf(stream);
  let running = true;
  let busy = false;
  let turnMode = readTurnMode();
  ctx.turnMode = turnMode;

  const redraw = () => { width = widthOf(stream); ctx.width = width; ctx.mode = mode; };
  const onResize = () => {
    redraw();
    const plan = resizeComposerPlan({ busy, tty: !!process.stdin.isTTY });
    if (plan.mode !== 'rebuild') return;
    pal.rows = 0;
    setPrompt();
    syncPal();
    drawComposer(true);
  };
  if (stream.on) stream.on('resize', onResize);

  const rl = readline.createInterface({ input: process.stdin, output: stream, terminal: !!process.stdin.isTTY, historySize: 300, removeHistoryDuplicates: true });
  loadHistory(rl);

  // THE SLASH-COMMAND PALETTE (see skills-library aide/cipher-tui-composer).
  // Typing '/' opens a filtered, scrollable menu under the prompt line; the
  // menu is drawn below the input line and the cursor is moved back up to the
  // input so typing never stops. pal.rows is the number of menu rows currently
  // on screen (0 = none), so the next repaint knows what to erase.
  let bottomPromptVisible = 0;
  let promptTopText = '';
  let promptBottomText = '';
  const pal = { active: false, items: [], kind: null, query: '', sel: 0, off: 0, rows: 0, blockHeight: 0, cursorRow: 1, line: '', snapshotLine: '', snapshotCursor: 0, suppressedLine: null, savedLine: null, savedCursor: 0 };
  const palSig = (p) => p.kind + '|' + p.items.map((i) => i.value).join('\n');
  const hidePal = () => { pal.active = false; pal.items = []; pal.kind = null; pal.query = ''; };
  const syncPal = () => {
    const line = rl.line;
    const prevSig = pal.active ? palSig(pal) : '';
    pal.line = line; pal.snapshotLine = line; pal.snapshotCursor = rl.cursor;
    if (pal.suppressedLine !== null && pal.suppressedLine !== line) pal.suppressedLine = null;
    if (pal.suppressedLine === line) { hidePal(); return; }
    const p = paletteFor(line, { tiers: ctx.tierList || [] });
    if (!p || !p.items.length) { hidePal(); return; }
    pal.active = true; pal.items = p.items; pal.kind = p.kind; pal.query = p.query;
    if (prevSig !== palSig(p)) { pal.sel = 0; pal.off = 0; }
    const c = movePalette(pal.sel, pal.off, 0, p.items.length, PALETTE_MAX_ROWS);
    pal.sel = c.sel; pal.off = c.off;
  };
  // Repaint WITHOUT rl.prompt(true): the prompt string starts with a newline
  // ('\n' + top + '\n' + bottom), and re-emitting it would leave the old top
  // row behind and push the block down one row per keystroke. The row math
  // lives in render.mjs (composerLayout / renderComposerFrame): step up from
  // the cursor's current wrapped row to the top prompt row, clear from there
  // down (which also erases the menu rows), draw top / bottom / line / menu at
  // the terminal width, then put the cursor back on its display cell.
  const drawComposer = (force = false, eraseRowsOverride = null) => {
    if (!process.stdin.isTTY) return;
    const want = pal.active && pal.items.length > 0;
    if (!want && pal.rows === 0 && !force) return;
    const cols = columnsOf(stream);
    const layoutNow = composerLayout({ line: rl.line || '', cursor: rl.cursor || 0, columns: cols, promptCol: bottomPromptVisible });
    const upRows = Number.isFinite(eraseRowsOverride) ? eraseRowsOverride : layoutNow.cursorRow;
    stream.write(eraseComposerFrame({ upRows }));
    const paletteLines = want
      ? renderPalette(mode, { items: pal.items }, { selected: pal.sel, offset: pal.off, maxRows: PALETTE_MAX_ROWS, width: cols })
      : [];
    const frame = renderComposerFrame({
      promptTop: promptTopText, promptBottom: promptBottomText,
      line: rl.line || '', cursor: rl.cursor || 0,
      columns: cols, paletteLines,
    });
    stream.write(frame.writes);
    pal.rows = frame.paletteRows;
    pal.blockHeight = frame.blockHeight;
    pal.cursorRow = frame.layout.cursorRow;
  };
  // Erase the composer block from the cursor's row back to the prompt top and
  // clear everything below it (the menu included). Used before the Ctrl+C
  // farewell so the farewell never paints over menu rows.
  const clearComposer = () => {
    if (!process.stdin.isTTY) return;
    const cols = columnsOf(stream);
    const layoutNow = composerLayout({ line: rl.line || '', cursor: rl.cursor || 0, columns: cols, promptCol: bottomPromptVisible });
    stream.write(eraseComposerFrame({ upRows: layoutNow.cursorRow }));
    pal.rows = 0;
    pal.blockHeight = 0;
    pal.cursorRow = 1;
  };
  // ONE CANCEL POST AT A TIME: Esc and /stop both reach the same daemon route.
  let cancelling = false;
  const cancelLiveTurn = async () => {
    if (cancelling) return;
    cancelling = true;
    try {
      const r = await client.post('/api/chat/cancel', {});
      const data = r && r.data && typeof r.data === 'object' ? r.data : {};
      if (r && r.ok) {
        write(stream, paint(mode, 'warn', '  cancelling the live turn — it ends as CANCELLED.'));
      } else if ((r && r.status === 409) || data.error === 'NO_LIVE_TURN' || (r && r.error === 'NO_LIVE_TURN')) {
        write(stream, paint(mode, 'mute', '  no live turn to cancel.'));
      } else {
        write(stream, paint(mode, 'bad', '  ✕ cancel refused: ' + String((r && (r.error || data.detail)) || 'unknown')));
      }
    } catch (error) {
      write(stream, paint(mode, 'bad', '  ✕ cancel failed: ' + String(error && error.message ? error.message : error)));
    } finally {
      cancelling = false;
    }
  };
  // readline handles keypress BEFORE a listener added after createInterface.
  // So on Enter readline has already emitted 'line' (intercepted there); on
  // Up/Down it already moved history/cursor (we undo that and move the
  // highlight instead); on Tab its completer already ran (we override).
  const onKeypress = (_str, key) => {
    if (!process.stdin.isTTY) return;
    const name = key && key.name;
    if (name === 'escape') {
      // Esc closes an OPEN palette first and ONLY the palette; otherwise a
      // live turn is cancelled through the daemon route. A Ctrl+P draft is
      // restored instead of being discarded.
      const intent = escapeIntent({ paletteOpen: pal.active, turnLive: busy });
      if (intent === 'close-palette') {
        const restored = ctrlPEscape({
          savedLine: pal.savedLine, savedCursor: pal.savedCursor,
          currentLine: rl.line, currentCursor: rl.cursor,
        });
        pal.savedLine = null; pal.savedCursor = 0;
        if (restored.restored) {
          rl.line = restored.line; rl.cursor = restored.cursor;
          pal.suppressedLine = null;
        } else {
          pal.suppressedLine = restored.suppressedLine;
        }
        hidePal();
        drawComposer();
      } else if (intent === 'cancel-turn') cancelLiveTurn().catch(() => {});
      return;
    }
    if (busy) return;
    if (name === 'return' || name === 'enter') return;
    if (key && key.ctrl && name === 'p') {
      // Ctrl+P opens the command palette from anywhere in the composer (opencode),
      // saving the typed draft so Esc puts it back.
      const opened = ctrlPEnter({ line: rl.line, cursor: rl.cursor, savedLine: pal.savedLine, savedCursor: pal.savedCursor });
      pal.savedLine = opened.savedLine; pal.savedCursor = opened.savedCursor;
      pal.suppressedLine = null;
      rl.line = opened.line; rl.cursor = opened.cursor;
      syncPal();
      drawComposer();
      return;
    }
    if (name === 'tab' && key.shift) {
      // Shift+Tab cycles the composer mode (build -> plan -> talk), opencode's agent-cycle key.
      if (pal.active) { rl.line = pal.snapshotLine; rl.cursor = pal.snapshotCursor; }
      turnMode = cycleTurnMode(turnMode);
      writeTurnMode(turnMode);
      ctx.turnMode = turnMode;
      setPrompt();
      drawComposer(true);
      return;
    }
    if (name === 'tab') {
      if (pal.active && pal.items.length) {
        const item = pal.items[pal.sel] || pal.items[0];
        rl.line = String(item.value);
        rl.cursor = rl.line.length;
        pal.savedLine = null; pal.savedCursor = 0;
      }
      syncPal();
      drawComposer();
      return;
    }
    if (name === 'up' || name === 'down') {
      if (pal.active) {
        const step = paletteHistoryNav({
          key: name,
          recalledLine: rl.line || '', recalledCursor: rl.cursor || 0,
          snapshotLine: pal.snapshotLine, snapshotCursor: pal.snapshotCursor,
          selected: pal.sel, offset: pal.off, count: pal.items.length, maxRows: PALETTE_MAX_ROWS,
          columns: columnsOf(stream), promptCol: bottomPromptVisible,
        });
        rl.line = step.line; rl.cursor = step.cursor;
        pal.sel = step.selected; pal.off = step.offset;
        drawComposer(false, step.eraseRows);
        return;
      }
      syncPal();
      drawComposer();
      return;
    }
    // Edit keys (Left/Right/Home/End/Delete/Backspace) do not change rl.line;
    // while the menu rows are on screen any key must repaint through the
    // composer so readline's own refresh cannot desynchronise the geometry.
    if (composerNeedsRedraw({ paletteRows: pal.rows, lineChanged: rl.line !== pal.line })) {
      syncPal();
      drawComposer();
    }
  };
  process.stdin.on('keypress', onKeypress);

  // Tab completion: the composer's own keypress handler above fills the
  // palette selection and repaints. node:readline's legacy Interface calls
  // completer(line, callback) and keeps stdin paused until that callback runs;
  // a one-argument completer that only returns a value never calls it, so Tab
  // leaves stdin paused and the process exits when the event loop drains.
  // Return no hits (readline must not rewrite the line or refresh the prompt
  // under the palette) and always invoke the callback so readline resumes.
  rl.completer = (line, callback) => {
    const value = [[], String(line || '')];
    if (typeof callback === 'function') callback(null, value);
    return value;
  };

  const setPrompt = () => {
    const e = ctx.engine || {};
    const cloud = e.cloud && e.cloud.model ? e.cloud : null;
    const [top, bottom] = promptLines(mode, {
      cwd: process.cwd(),
      model: promptModel(e),
      tier: cloud ? (cloud.provider + '/' + cloud.model) : (e.tier || ''),
      engine: e.status || 'UNKNOWN', width: widthOf(stream),
      cloud: Boolean(cloud), turnMode,
    });
    bottomPromptVisible = visibleLength(bottom);
    promptTopText = top;
    promptBottomText = bottom;
    rl.setPrompt('\n' + top + '\n' + bottom);
  };

  const boot = async () => {
    write(stream, '');
    if (!process.env.CIPHER_TUI_NO_BANNER) {
      for (const l of hero(mode, { width, version: VERSION })) write(stream, l);
      write(stream, '');
    }
    await refreshContext(ctx);
    const e = ctx.engine;
    const cloud = e.cloud && e.cloud.model ? e.cloud : null;
    const lines = [
      (e.status === 'READY' ? paint(mode, 'ok', '  ● daemon online') : paint(mode, 'bad', '  ● daemon ' + (e.status || 'offline'))),
      (cloud
        ? paint(mode, 'mute', '    selected ') + paint(mode, 'pink', cloudLabel(cloud)) + paint(mode, 'mute', '  ·  local engine ' + (e.status === 'READY' ? 'serving ' : '') + (e.engineModel || e.model || '—') + (e.arch ? ' · ' + e.arch : '') + (e.ctx ? ' · ctx ' + e.ctx : ''))
        : (e.status === 'READY'
          ? paint(mode, 'mute', '    serving ') + paint(mode, 'pink', e.model || '—') + paint(mode, 'mute', (e.arch ? ' · ' + e.arch : '') + (e.ctx ? ' · ctx ' + e.ctx : '') + (e.lifecycle ? ' · ' + e.lifecycle : ''))
          : paint(mode, 'mute', '    ' + (e.reason === 'UNREACHABLE' ? 'start it with scripts\\cipher-service.cmd, or check the port.' : String(e.reason || 'no reading'))))),
      paint(mode, 'mute', '    ') + paint(mode, 'blue', '/') + paint(mode, 'mute', ' opens the command menu  ·  ') + paint(mode, 'blue', 'Tab') + paint(mode, 'mute', ' fills  ·  ') + paint(mode, 'blue', 'Esc') + paint(mode, 'mute', ' closes  ·  ') + paint(mode, 'blue', '/exit') + paint(mode, 'mute', ' leaves'),
    ];
    write(stream, lines.join('\n'));
    write(stream, '');
  };

  const handle = async (line) => {
    const parsed = parseInput(line);
    if (parsed.type === 'empty') return;
    if (parsed.type === 'command') {
      const name = parsed.name;
      if (name === 'exit') { running = false; rl.close(); return; }
      if (name === 'clear') { if (stream.isTTY) write(stream, '\x1b[2J\x1b[3J\x1b[H', ''); return; }
      if (name === 'banner') { redraw(); for (const l of hero(mode, { width, version: VERSION })) write(stream, l); return; }
      if (name === 'theme') {
        const want = String(parsed.args || '').trim();
        if (['truecolor', '256', 'none'].includes(want)) { mode = want; ctx.mode = mode; write(stream, paint(mode, 'ok', '  ✓ colour mode ' + mode)); }
        else write(stream, paint(mode, 'mute', '  colour mode ' + mode + '  ·  usage: /theme truecolor|256|none'));
        return;
      }
      if (!parsed.known) { write(stream, paint(mode, 'bad', '  ✗ unknown command /' + parsed.name + ' — type /help')); return; }
      const out = await runCommand(parsed, { client, mode, ctx, width });
      for (const l of out.lines) write(stream, l);
      if (out.awaiting) await reportSwap(ctx, out.awaiting);
      // A model switch changes what the prompt line must say: re-read the
      // daemon instead of leaving the previous model on screen.
      if (name === 'model' || name === 'thinking' || name === 'cloud') await refreshContext(ctx);
      if (name === 'mode') { turnMode = readTurnMode(); ctx.turnMode = turnMode; }
      return;
    }
    // A plain message goes to the running model.
    const res = await sendTurn(ctx, parsed.text);
    if (!res.ok) {
      const d = res.data && typeof res.data === 'object' ? res.data : {};
      write(stream, paint(mode, 'bad', '  ✗ the turn was refused: ' + (res.error || ('HTTP ' + res.status)) + (d.detail ? ' — ' + d.detail : '')));
      if (res.error === 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE' || d.error === 'DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE') write(stream, paint(mode, 'mute', '    a turn is live: use /steer <text> or /queue <text>.'));
      return;
    }
    write(stream, '');
    for (const l of renderTurn(mode, res.data, width)) write(stream, l);
    write(stream, '');
    write(stream, paint(mode, 'mute', '  ── ' + '─'.repeat(Math.max(10, Math.min(60, width - 12))) + ' ──'));
    // The turn just ended; the engine reading may have changed only if a tool did. Refresh cheaply.
  };

  redraw();
  await boot();
  setPrompt();

  return new Promise((resolve) => {
    if (process.stdin.isTTY) rl.prompt();
    // A pasted block arrives as several 'line' events in one synchronous chunk;
    // buffer them and submit ONE message (joined by newlines) instead of a
    // first turn plus steer posts. A normal Enter flushes one line.
    const processLines = async (lines) => {
      const multi = Array.isArray(lines) && lines.length > 1;
      let line = multi ? joinPastedLines(lines) : String((lines && lines[0]) || '');
      // The menu sat below the prompt line; clear it before anything prints.
      if (process.stdin.isTTY && pal.rows > 0) { stream.write('\x1b[J'); pal.rows = 0; pal.blockHeight = 0; pal.cursorRow = 1; }
      // Enter runs the highlighted palette item (readline emits 'line' before our keypress listener).
      if (!multi && pal.active && pal.items.length && !busy) {
        const item = pal.items[pal.sel] || pal.items[0];
        if (item) line = String(item.value);
      }
      hidePal();
      pal.suppressedLine = null; pal.line = ''; pal.snapshotLine = ''; pal.snapshotCursor = 0;
      pal.savedLine = null; pal.savedCursor = 0;
      if (busy) {
        // OPENCODE PATTERN while a turn is live: plain text STEERS the turn and
        // /queue <text> waits for after it; /steer <text> says it explicitly.
        // Other commands cannot run while the turn holds the composer.
        const parsedNow = parseInput(line);
        if (parsedNow.type === 'command' && parsedNow.name === 'stop') {
          const out = await runCommand(parsedNow, { client, mode, ctx, width });
          for (const l of out.lines) write(stream, l);
          return;
        }
        let delivery = null;
        let text = '';
        if (parsedNow.type === 'command' && parsedNow.name === 'steer') { delivery = 'steer'; text = parsedNow.args; }
        else if (parsedNow.type === 'command' && parsedNow.name === 'queue') { delivery = 'queued'; text = parsedNow.args; }
        else if (parsedNow.type === 'message') { delivery = 'steer'; text = parsedNow.text; }
        if (delivery && text) {
          const sent = await client.post('/api/chat', { message: text, delivery });
          if (sent && sent.ok) {
            write(stream, paint(mode, 'ok', '  ✓ ' + (delivery === 'steer' ? 'steering the live turn' : 'queued for after the turn') + ': ' + text.slice(0, 90)));
          } else {
            const why = String((sent && (sent.error || (sent.data && sent.data.detail))) || 'unknown');
            write(stream, paint(mode, 'bad', '  ✗ delivery refused: ' + why));
          }
        } else if (parsedNow.type !== 'empty') {
          write(stream, paint(mode, 'warn', '  still working — plain text or /steer <text> steers the live turn, /queue <text> waits for it.'));
        }
        return;
      }
      busy = true;
      try { await handle(line); } catch (error) { write(stream, paint(mode, 'bad', '  ✗ ' + String(error && error.message ? error.message : error))); }
      busy = false;
      if (running) { setPrompt(); rl.prompt(); }
    };
    const lineBuffer = createLineBuffer({
      submit: (lines) => {
        processLines(lines).catch((error) => {
          write(stream, paint(mode, 'bad', '  ✗ ' + String(error && error.message ? error.message : error)));
        });
      },
    });
    rl.on('line', (line) => { lineBuffer.push(line); });
    rl.on('SIGINT', () => {
      // Ctrl+C with the menu open: clear the composer block before the farewell
      // so the farewell never paints over the menu rows.
      if (process.stdin.isTTY && (pal.rows > 0 || pal.active)) clearComposer();
      if (busy) {
        write(stream, '');
        write(stream, paint(mode, 'warn', '  the daemon keeps working on the turn even if you leave; its reply will be in /history.'));
      }
      write(stream, '');
      running = false;
      rl.close();
    });
    rl.on('close', () => {
      saveHistory(rl);
      process.stdin.off('keypress', onKeypress);
      if (stream.off) stream.off('resize', onResize);
      write(stream, paint(mode, 'mute', '  cipher terminal closed. the daemon keeps running.'));
      resolve(0);
    });
  });
}

// D006 R3: THE STABLE EXIT FAMILIES. Usage keeps 2; unreachable/auth/turn
// families are distinct so a driving agent can react without parsing text.
// status 0 (or the client's typed transport errors) means the daemon did NOT
// answer -> 3. A non-2xx the daemon itself sent is a REFUSAL: 401/403 -> 4,
// everything else answered-but-refused -> 5.
function exitForHttp(status, error) {
  if (error === 'NO_TOKEN') return 3;
  if (status === 0 || error === 'UNREACHABLE' || error === 'TIMEOUT' || error === 'ABORTED') return 3;
  if (status === 401 || status === 403) return 4;
  return 5;
}

// ---- entry ---------------------------------------------------------------------

async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  // D006 R4 non-TTY hygiene: a piped stdout is machine-read by default. ANSI
  // codes off unless the operator forces a colour mode; --json output never
  // paints. The interactive look is untouched (TTY keeps every colour).
  const pipeClean = !process.stdout.isTTY && args.color === null;
  const colorMode = pipeClean ? 'none' : detectColor({ stream: process.stdout, env: process.env, force: args.color });
  const mode = pipeClean ? 'none' : (colorMode === 'truecolor' && !process.stdout.isTTY && !args.color ? 'truecolor' : colorMode);
  const width = widthOf(process.stdout);

  if (args.version) { write(process.stdout, 'cipher-tui ' + VERSION); return 0; }
  if (args.help && args.json) {
    // D006 R1: the machine-readable contract. Valid JSON only — no banner, no
    // colour, no gauges on this path, whatever the theme state is.
    write(process.stdout, JSON.stringify(buildHelpManifest(), null, 2));
    return 0;
  }
  if (args.help) { write(process.stdout, usage(mode)); return 0; }
  if (args.banner) {
    for (const l of hero(mode, { width: Math.max(width, BANNER_WIDTH + 8), version: VERSION })) write(process.stdout, l);
    return 0;
  }

  // The operator token is opaque: the client reads it from CipherHome and only
  // ever puts it in a header. A missing token is a state, not a crash.
  let client = null;
  try { client = createClient(); } catch { client = null; }
  if (!client || !client.token) client = { ...(client || { baseUrl: '', timeoutMs: 30000 }), token: null, get: async () => ({ ok: false, status: 0, data: null, error: 'NO_TOKEN' }), post: async () => ({ ok: false, status: 0, data: null, error: 'NO_TOKEN' }) };
  if (args.rulebook) {
    // D006 R1: the agent rule-book. Derived from the product's own registries;
    // the capabilities summary is read LIVE from the daemon when it answers
    // (first consumer of the orphan /api/capabilities contract route), and
    // named as not-live when it does not.
    const book = buildRulebook({ apiBase: client.baseUrl || null, fetchCapabilities: null });
    try {
      const caps = await client.get('/api/capabilities', { timeoutMs: 10000 });
      const rows = caps && caps.ok && caps.data && Array.isArray(caps.data.capabilities) ? caps.data.capabilities : null;
      if (rows) book.capabilities_source = { live: true, count: rows.length, rows: rows.map((c) => ({ name: c.name, class: c.class })) };
    } catch { /* live:false stays — absence is named, never guessed */ }
    if (args.json) { write(process.stdout, JSON.stringify(book, null, 2)); return 0; }
    for (const l of rulebookLines(book, mode)) write(process.stdout, l);
    return 0;
  }
  const ctx = createContext({ client, mode, width, stream: process.stdout });

  if (args.check) {
    await refreshContext(ctx);
    const e = ctx.engine;
    const cloud = e.cloud && e.cloud.model ? e.cloud : null;
    const modelText = cloud
      ? paint(mode, 'pink', cloudLabel(cloud)) + paint(mode, 'mute', ' (selected)  ·  local engine ' + (e.engineModel || e.model || 'no model'))
      : (e.model ? paint(mode, 'pink', e.model) : paint(mode, 'bad', 'no model'));
    write(process.stdout, paint(mode, 'blue', 'daemon ') + paint(mode, e.status === 'READY' ? 'ok' : 'warn', e.status || 'UNKNOWN') + paint(mode, 'mute', '  ·  ') + modelText + paint(mode, 'mute', (e.arch ? ' · ' + e.arch : '') + (e.ctx ? ' · ctx ' + e.ctx : '')));
    return e.ready ? 0 : 1;
  }

  // one-shot: /command or a message
  const oneShot = args.cmd || (args.print !== null ? args.print : (args._.length ? args._.join(' ') : null));
  if (oneShot !== null && oneShot !== undefined && String(oneShot).length) {
    const text = String(oneShot).trim();
    if (text.startsWith('/')) {
      const parsed = parseInput(text);
      if (parsed.type === 'command' && !parsed.known) { write(process.stderr, 'unknown command /' + parsed.name); return 2; }
      const out = await runCommand(parsed, { client, mode, ctx, width });
      for (const l of out.lines) write(process.stdout, l);
      if (out.awaiting) {
        const res = await reportSwap(ctx, out.awaiting);
        if (!res.ready) return 1;
      }
      return 0;
    }
    const res = await sendTurn(ctx, text, { onStatus: null });
    if (!res.ok) {
      const d = res.data && typeof res.data === 'object' ? res.data : {};
      const msg = String(res.error || ('HTTP ' + res.status)) + (d.detail ? ' — ' + d.detail : '');
      if (args.json) write(process.stdout, JSON.stringify({ ok: false, status: res.status, error: msg, data: res.data }, null, 2));
      else write(process.stderr, 'the turn was refused: ' + msg);
      return exitForHttp(res.status, res.error);
    }
    if (args.json) { write(process.stdout, JSON.stringify(res.data, null, 2)); return 0; }
    write(process.stdout, String((res.data && res.data.reply) || ''));
    return 0;
  }

  // interactive
  if (!process.stdin.isTTY) {
    // Piped input with no -p: the whole pipe is one message.
    const text = fs.readFileSync(0, 'utf8').trim();
    if (!text) { write(process.stdout, usage(mode)); return 0; }
    const parsed = parseInput(text);
    if (parsed.type === 'command') {
      const out = await runCommand(parsed, { client, mode, ctx, width });
      for (const l of out.lines) write(process.stdout, l);
      if (out.awaiting) {
        const res = await reportSwap(ctx, out.awaiting);
        if (!res.ready) return 1;
      }
      return 0;
    }
    const res = await sendTurn(ctx, text, { onStatus: null });
    if (!res.ok) { write(process.stderr, 'the turn was refused: ' + String(res.error || res.status)); return exitForHttp(res.status, res.error); }
    write(process.stdout, String((res.data && res.data.reply) || ''));
    return 0;
  }
  return interactive({ client, mode, ctx });
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write('cipher-tui failed: ' + String(error && error.message ? error.message : error) + '\n');
    process.exitCode = 1;
  });
}

export { main, usage, exitForHttp };
