// THE CIPHER TERMINAL - slash commands.
//
// Every command is a THIN BINDING to a route the daemon already serves, plus
// the same honesty the desktop face keeps: a refusal is printed as a refusal,
// an empty reading says NOT MEASURED / none, never a made-up value. Nothing
// here invents backend behaviour; when a route does not exist the command says
// so by name.
//
// parseInput() is pure and is the contract the tests exercise.

import { paint, strong } from './theme.mjs';
import { readSelection, writeSelection, clearSelection, parseModelTarget, cloudLabel, readTurnMode, writeTurnMode, TUI_MODES } from './selection.mjs';
import { box, kvLines, table, wrap, clipVisible, DEFAULT_WIDTH } from './render.mjs';
import { reasoningFromTurn, shortModel, thinkingText } from '../ui/desktop/reasoning.js';
import { receiptLines } from '../ui/desktop/live-receipt.js';
import { formatBytes } from '../modelscope/compatibility.mjs';

export const COMMAND_GROUPS = Object.freeze({
  core: 'CORE', model: 'MODELS & CLOUD', work: 'WORK & APPROVAL', data: 'MEMORY & EVIDENCE', terminal: 'TERMINAL',
});

// name -> specification. `args` is a usage hint; `runs` is false for commands
// handled entirely by the shell (they still appear in /help and the palette).
export const COMMANDS = [
  { name: 'help', group: 'core', args: '', summary: 'list the commands', shell: true },
  { name: 'status', group: 'core', args: '', summary: 'daemon status, identity and engine reading' },
  { name: 'engine', group: 'core', args: '', summary: 'engine health, serving model and dossier' },
  { name: 'voice', group: 'core', args: '', summary: 'voice LIVE status and the latest spoken-turn stage timings' },
  { name: 'banner', group: 'terminal', args: '', summary: 'redraw the wordmark', shell: true },
  { name: 'theme', group: 'terminal', args: '[truecolor|256|none]', summary: 'how much colour the terminal uses', shell: true },
  { name: 'clear', group: 'terminal', args: '', summary: 'clear the screen', shell: true },
  { name: 'models', group: 'model', args: '', summary: 'roster tiers, on-disk models and the active one' },
  { name: 'model', group: 'model', args: '<tier-id> | cloud:<provider>:<model>', summary: 'swap the live local tier, or select a cloud model for plain messages' },
  { name: 'cloud', group: 'model', args: '', summary: 'cloud provider slots, ceilings and catalogues' },
  { name: 'modelscope', group: 'model', args: '[<query> | show <owner>/<repo> | install <owner>/<repo> <quant> <E|L>]', summary: 'ModelScope GGUF browser and installer (installs UNCERTIFIED; cannot serve)' },
  { name: 'asset3d', group: 'model', args: '[generate <image> [--bake]]', summary: 'local 3D asset generator (TripoSR): readiness or generate a mesh from an image' },
  { name: 'thinking', group: 'model', args: '[on|off]', summary: 'read or set the thinking preference' },
  { name: 'mode', group: 'model', args: '[talk|plan|build]', summary: 'composer mode: talk (no tools) · plan (read-only) · build (tools + approvals)' },
  { name: 'advisor', group: 'model', args: '[on|off|status|regular|when-asked|timeout <seconds>]', summary: 'Delegation Mode: the advisor switch, review mode and consultation timeout' },
  { name: 'approvals', group: 'work', args: '', summary: 'pending approvals and questions' },
  { name: 'approve', group: 'work', args: '<id> [text]', summary: 'approve a pending record (and run it)' },
  { name: 'deny', group: 'work', args: '<id> [reason]', summary: 'deny a pending record' },
  { name: 'tasks', group: 'work', args: '', summary: 'subagent tasks and their states' },
  { name: 'task', group: 'work', args: '<explore|worker|verifier> <objective>', summary: 'spawn a background subagent' },
  { name: 'goals', group: 'work', args: '', summary: 'goal records' },
  { name: 'history', group: 'work', args: '[n]', summary: 'recent recorded chat turns' },
  { name: 'memory', group: 'data', args: '[query]', summary: 'search memory records' },
  { name: 'evidence', group: 'data', args: '[n]', summary: 'recent action receipts' },
  { name: 'plugins', group: 'data', args: '', summary: 'installed plugins and trust state' },
  { name: 'compact', group: 'work', args: '', summary: 'compact the conversation (archives older rounds)' },
  { name: 'fork', group: 'work', args: '', summary: 'fork the conversation into a child session' },
  { name: 'side', group: 'work', args: '<text>', summary: 'open a side chat beside the main conversation' },
  { name: 'steer', group: 'work', args: '<text>', summary: 'steer a turn that is running' },
  { name: 'queue', group: 'work', args: '<text>', summary: 'queue a message for after the running turn' },
  { name: 'stop', group: 'work', args: '', summary: 'cancel the turn that is running' },
  { name: 'exit', group: 'terminal', args: '', summary: 'leave the terminal', aliases: ['quit', 'q'], shell: true },
];

export function commandByName(name) {
  const n = String(name || '').toLowerCase();
  return COMMANDS.find((c) => c.name === n || (c.aliases || []).includes(n)) || null;
}

// '/models' -> command; anything else -> message; whitespace -> empty.
export function parseInput(line) {
  const raw = String(line ?? '');
  const text = raw.trim();
  if (!text) return { type: 'empty', raw };
  if (!text.startsWith('/')) return { type: 'message', text, raw };
  const m = /^\/([a-zA-Z][a-zA-Z0-9-]*)(?:\s+([\s\S]*))?$/.exec(text);
  if (!m) return { type: 'message', text, raw };
  const spec = commandByName(m[1]);
  return { type: 'command', name: (spec ? spec.name : m[1].toLowerCase()), known: !!spec, args: (m[2] || '').trim(), raw };
}

// Commands matching a partial word (for the palette): prefix match on name.
export function suggest(prefix) {
  const p = String(prefix || '').toLowerCase().replace(/^\//, '');
  return COMMANDS.filter((c) => c.name.startsWith(p)).map((c) => c.name);
}

// The values a command's first argument accepts, when the set is small and
// known. Each item is a complete line the composer can run.
export function argumentOptions(cmd, ctx = {}) {
  const name = String(cmd || '').toLowerCase();
  if (name === 'thinking') return [
    { arg: 'on', value: '/thinking on', label: 'on', summary: 'let the model emit its THINKING PROCESS summary' },
    { arg: 'off', value: '/thinking off', label: 'off', summary: 'answer without a reasoning pass' },
  ];
  if (name === 'theme') return [
    { arg: 'truecolor', value: '/theme truecolor', label: 'truecolor', summary: '24-bit colour' },
    { arg: '256', value: '/theme 256', label: '256', summary: 'xterm-256 palette' },
    { arg: 'none', value: '/theme none', label: 'none', summary: 'plain text, no escape codes' },
  ];
  if (name === 'task') return [
    { arg: 'explore', value: '/task explore ', label: 'explore', summary: 'spawn an explore subagent: <objective>' },
    { arg: 'worker', value: '/task worker ', label: 'worker', summary: 'spawn a worker subagent: <objective>' },
    { arg: 'verifier', value: '/task verifier ', label: 'verifier', summary: 'spawn a verifier subagent: <objective>' },
  ];
  if (name === 'mode') return [
    { arg: 'talk', value: '/mode talk', label: 'talk', summary: 'prose only: no tools, no reviewer' },
    { arg: 'plan', value: '/mode plan', label: 'plan', summary: 'read-only inspection; answers with a plan' },
    { arg: 'build', value: '/mode build', label: 'build', summary: 'tools + approval ledger (default)' },
  ];
  if (name === 'advisor') return [
    { arg: 'status', value: '/advisor status', label: 'status', summary: 'the switch, review mode, timeout and default advisor' },
    { arg: 'on', value: '/advisor on', label: 'on', summary: 'turn the global switch on (the whole conversation goes to the advisor)' },
    { arg: 'off', value: '/advisor off', label: 'off', summary: 'turn the global switch off' },
    { arg: 'regular', value: '/advisor regular', label: 'regular', summary: 'the advisor reviews at the four checkpoints' },
    { arg: 'when-asked', value: '/advisor when-asked', label: 'when-asked', summary: 'the advisor reviews only when the main model asks' },
    { arg: 'timeout', value: '/advisor timeout ', label: 'timeout <seconds>', summary: 'a consultation slower than this is skipped and the turn continues' },
  ];
  if (name === 'model') {
    const tiers = Array.isArray(ctx.tiers) ? ctx.tiers : [];
    const items = tiers.map((t) => (typeof t === 'string'
      ? { arg: t, value: '/model ' + t, label: t, summary: 'local roster tier' }
      : { arg: String(t.id), value: '/model ' + t.id, label: String(t.id), summary: (t.label || 'local roster tier') }));
    items.push({ arg: 'cloud', value: '/model cloud', label: 'cloud', summary: 'list the cloud provider catalogues' });
    return items;
  }
  return null;
}

// The palette: what the composer shows under the line being typed. '/' or
// '/mod' filters the command table; '/model ', '/thinking on' etc. filter the
// command's argument values. Pure: line + ctx -> null | palette object.
export function paletteFor(line, ctx = {}) {
  const text = String(line ?? '');
  if (!text.startsWith('/')) return null;
  const withArg = /^\/([a-zA-Z][a-zA-Z0-9-]*)\s+(\S*)$/.exec(text);
  if (withArg) {
    const cmd = withArg[1].toLowerCase();
    const q = String(withArg[2] || '').toLowerCase();
    const options = argumentOptions(cmd, ctx);
    if (!options) return null;
    const items = options.filter((o) => !q || String(o.arg).toLowerCase().startsWith(q));
    return items.length ? { kind: 'arg', command: cmd, query: q, items } : null;
  }
  if (/\s/.test(text)) return null;
  const q = text.slice(1).toLowerCase();
  if (!/^[a-z0-9-]*$/i.test(q)) return null;
  const items = [];
  for (const c of COMMANDS) {
    const hitAlias = (c.aliases || []).some((a) => a.startsWith(q));
    if (q && !c.name.startsWith(q) && !hitAlias) continue;
    items.push({
      arg: c.name,
      value: '/' + c.name + (c.args ? ' ' : ''),
      label: '/' + c.name,
      args: c.args || '',
      summary: c.summary,
      group: COMMAND_GROUPS[c.group] || c.group,
    });
  }
  return items.length ? { kind: 'command', query: q, items } : null;
}

function errLine(mode, text) { return paint(mode, 'bad', '  ✗ ' + text); }
function okLine(mode, text) { return paint(mode, 'ok', '  ✓ ' + text); }
function noteLine(mode, text) { return paint(mode, 'mute', '  · ' + text); }

function refusalText(res) {
  if (!res) return 'no response';
  if (res.error === 'UNREACHABLE') return 'the daemon is not reachable at ' + (res.baseUrl || '') + ' — is it running? (scripts\\cipher-service.cmd)';
  if (res.error === 'TIMEOUT') return 'the daemon did not answer in time';
  if (res.error === 'NO_TOKEN') return 'no operator token was found in CipherHome (state/http-auth/operator.token)';
  const d = res.data && typeof res.data === 'object' ? res.data : null;
  const detail = d && (d.detail || d.message);
  return String(res.error || 'HTTP ' + res.status) + (detail ? ' — ' + detail : '');
}

// Each handler returns { lines: string[], clear?: boolean, exit?: boolean }.
// 'mode' is the colour capability for this render.
export async function runCommand(parsed, { client, mode, ctx, width = DEFAULT_WIDTH } = {}) {
  const spec = COMMANDS.find((c) => c.name === parsed.name);
  if (!spec) {
    return { lines: [errLine(mode, 'unknown command /' + parsed.name + '. Type /help to see the commands.')] };
  }
  const args = parsed.args || '';
  const H = handlers[parsed.name];
  if (!H) return { lines: [errLine(mode, '/' + parsed.name + ' is not bound in this client.')] };
  try {
    return await H({ args, client, mode, ctx, width });
  } catch (error) {
    return { lines: [errLine(mode, '/' + parsed.name + ' failed: ' + String(error && error.message ? error.message : error))] };
  }
}

export function helpLines(mode, width = DEFAULT_WIDTH) {
  const lines = [];
  const groups = [...new Set(COMMANDS.map((c) => c.group))];
  for (const g of groups) {
    const items = COMMANDS.filter((c) => c.group === g);
    lines.push(paint(mode, 'pink', strong(mode, COMMAND_GROUPS[g] || g)));
    for (const c of items) {
      const usage = ('/' + c.name + (c.args ? ' ' + c.args : ''));
      lines.push(paint(mode, 'blue', '  ' + usage.padEnd(34)) + paint(mode, 'ink', c.summary));
    }
    lines.push('');
  }
  lines.push(paint(mode, 'mute', '  Plain text goes to the live model through POST /api/chat. While a turn is running,'));
  lines.push(paint(mode, 'mute', '  use /steer <text> or /queue <text>; the daemon refuses an unlabelled message.'));
  return lines;
}

// --- formatting helpers ------------------------------------------------------

export function formatUptime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return d + 'd ' + h + 'h ' + m + 'm';
  if (h) return h + 'h ' + m + 'm';
  if (m) return m + 'm ' + Math.floor(s % 60) + 's';
  return Math.floor(s) + 's';
}

// --- handlers ----------------------------------------------------------------

const handlers = {
  help({ mode, width }) { return { lines: helpLines(mode, width) }; },

  async status({ client, mode, width }) {
    const [st, en] = await Promise.all([client.get('/api/status'), client.get('/api/engine')]);
    if (!st.ok) return { lines: [errLine(mode, 'status could not be read: ' + refusalText(st))] };
    const s = st.data || {};
    const identity = s.identity || {};
    const memory = s.memory || {};
    const pairs = [
      ['name', s.name || '—'],
      ['version', s.version || '—'],
      ['build', s.build || '—'],
      ['uptime', formatUptime(s.uptime_s)],
      ['home', s.home || '—'],
      ['identity', (identity.id || '—') + (identity.born ? '  born ' + String(identity.born).slice(0, 10) : '')],
      ['actor', (s.actor && (s.actor.identity + (s.actor.production ? ' · production' : ''))) || '—'],
      ['memory', `self ${memory.self ?? 0} · operator ${memory.operator ?? 0} · working ${memory.working ?? 0} · device ${memory.device ?? 0}`],
      ['open tasks', String(s.open_tasks ?? 0)],
    ];
    const sel = readSelection();
    if (sel.cloud) pairs.push(['selected', cloudLabel(sel.cloud) + '  (cloud model)']);
    if (en.ok && en.data) {
      const e = en.data;
      const eng = (e.system && e.system.engine) || {};
      const cfg = (e.system && e.system.config) || {};
      pairs.push(['engine', (e.ready ? 'READY' : (e.reason || 'NOT READY')) + ' · ' + (eng.model || '—') + ' · ' + (eng.arch_family || '—') + ' · ctx ' + (cfg.ctx_len ?? '—')]);
      pairs.push(['dossier', ((e.dossier && e.dossier.status) || '—') + (e.dossier && e.dossier.matches_serving_model ? ' · matches serving model' : (e.dossier && e.dossier.reason ? ' · ' + e.dossier.reason : ''))]);
    } else {
      pairs.push(['engine', 'NOT READABLE — ' + refusalText(en)]);
    }
    return { lines: [...box(mode, { title: 'STATUS', lines: kvLines(mode, pairs), width, frame: 'blue', accent: 'pink' })] };
  },

  async engine({ client, mode, width }) {
    const en = await client.get('/api/engine');
    if (!en.ok) return { lines: [errLine(mode, 'engine could not be read: ' + refusalText(en))] };
    const e = en.data || {};
    const sys = e.system || {};
    const eng = sys.engine || {};
    const cfg = sys.config || {};
    const dossier = e.dossier || {};
    const pairs = [
      ['provider', e.provider || '—'],
      ['reachable', String(e.reachable)],
      ['ready', String(e.ready) + (e.reason ? ' (' + e.reason + ')' : '')],
      ['lifecycle', eng.lifecycle || '—'],
      ['model', eng.model || '—'],
      ['architecture', eng.arch_family || '—'],
      ['context', String(cfg.ctx_len ?? '—')],
      ['gpu layers', String(cfg.n_gpu_layers ?? '—')],
      ['threads', String(cfg.threads ?? '—')],
      ['build', eng.build_id || '—'],
      ['load ms', String(eng.load_ms ?? '—')],
      ['server build', sys.daemon_version || '—'],
      ['certified', String(e.certified)],
      ['dossier', (dossier.status || '—') + (dossier.matches_serving_model === true ? ' · matches' : (dossier.reason ? ' · ' + dossier.reason : ''))],
      ['turns', (e.turns && (e.turns.live ? 'live' + (e.turns.phase ? ' · ' + e.turns.phase : '') : 'idle')) || '—'],
    ];
    return { lines: [...box(mode, { title: 'ENGINE', lines: kvLines(mode, pairs), width, frame: 'blue', accent: 'purple' })] };
  },

  async advisor({ args, client, mode, width }) {
    const raw = String(args || '').trim().toLowerCase();
    if (!raw || raw === 'status') {
      const r = await client.get('/api/delegation/settings', { timeoutMs: 30000 });
      if (!r.ok) return { lines: [errLine(mode, 'delegation settings could not be read: ' + refusalText(r))] };
      const d = r.data || {};
      const pairs = [
        ['switch', d.enabled ? 'ON' : 'OFF'],
        ['source', d.source || '—'],
        ['review mode', d.review_mode || '—'],
        ['timeout', d.timeout_ms ? Math.round(d.timeout_ms / 1000) + ' s — a slower consultation is skipped' : '—'],
        ['default advisor', (d.default_slot || 'none named') + (d.default_model ? ' · ' + d.default_model : '')],
        ['effort', d.effort || 'NOT_SET'],
        ['context', d.context || 'NOT_SET'],
      ];
      const lines = [...box(mode, { title: 'DELEGATION MODE', lines: kvLines(mode, pairs), width, frame: 'blue', accent: 'pink' })];
      if (d.enabled) lines.push('', noteLine(mode, d.notice || ''));
      return { lines };
    }
    let body = null;
    if (raw === 'on' || raw === 'off') body = { enabled: raw === 'on' };
    else if (raw === 'regular' || raw === 'when-asked') body = { review_mode: raw === 'when-asked' ? 'when_asked' : 'regular' };
    else if (raw.startsWith('timeout')) {
      const seconds = Number(raw.slice('timeout'.length).trim());
      if (!Number.isFinite(seconds) || seconds <= 0) return { lines: [errLine(mode, 'usage: /advisor timeout <seconds>')] };
      body = { timeout_ms: Math.round(seconds * 1000) };
    } else {
      return { lines: [errLine(mode, 'usage: /advisor [on|off|status|regular|when-asked|timeout <seconds>]')] };
    }
    const r = await client.post('/api/delegation/settings', body, { timeoutMs: 30000 });
    if (!r.ok) return { lines: [errLine(mode, 'the setting was refused: ' + refusalText(r))] };
    const d = r.data || {};
    const lines = [okLine(mode, 'delegation mode: ' + (d.enabled ? 'ON' : 'OFF') + ' · ' + (d.review_mode || '—') + ' · timeout ' + Math.round((d.timeout_ms || 0) / 1000) + ' s')];
    if (d.enabled) lines.push(noteLine(mode, d.notice || ''));
    return { lines };
  },

  async models({ client, mode, width }) {
    const r = await client.get('/api/models');
    if (!r.ok) return { lines: [errLine(mode, 'models could not be read: ' + refusalText(r))] };
    const m = r.data || {};
    const tiers = Array.isArray(m.tiers) ? m.tiers : [];
    const rows = tiers.map((t) => [
      (t.active ? '● ' : '  ') + t.id,
      String(t.label || ''),
      String(t.arch || ''),
      t.ready ? 'READY' : (t.identity_state || 'NOT READY'),
      String(t.verification || ''),
      String(t.battery || '—'),
    ]);
    const sel = readSelection();
    const head = sel.cloud
      ? [paint(mode, 'pink', strong(mode, '  ▶ SELECTED MODEL  ' + cloudLabel(sel.cloud))) + paint(mode, 'mute', '  (cloud · plain messages go to the cloud)  ·  local engine: ' + (m.live_tier || m.active_tier || '—')), '']
      : [];
    const lines = [
      ...head,
      ...box(mode, { title: 'ROSTER TIERS', lines: table(mode, { headers: ['tier', 'label', 'arch', 'state', 'verification', 'battery'], rows, colors: tiers.map((t) => (t.active ? 'pink' : null)) }), width, frame: 'blue', accent: 'pink' }),
      '',
      noteLine(mode, 'active: ' + (m.active_tier || '—') + ' (' + (m.active_label || '—') + ')  ·  live: ' + (m.live_tier || '—') + ' · ' + (m.live_model || '—') + ' · ctx ' + (m.live_ctx || '—')),
      noteLine(mode, (m.considered ? m.considered.length : 0) + ' further models are on record but are not roster tiers. /models lists the swappable tiers; /model cloud:<provider> lists cloud models.'),
    ];
    return { lines };
  },

  async model({ args, client, mode, width }) {
    const raw = String(args || '').trim();
    if (!raw) {
      const r = await client.get('/api/models');
      if (!r.ok) return { lines: [errLine(mode, 'models could not be read: ' + refusalText(r))] };
      const ready = (r.data.tiers || []).filter((t) => t.ready).map((t) => t.id);
      const sel = readSelection();
      const cur = sel.cloud ? ('cloud model ' + cloudLabel(sel.cloud)) : ('local tier: ' + (r.data.active_tier || '—'));
      return { lines: [noteLine(mode, 'usage: /model <tier-id>  |  /model cloud:<provider>:<model>  |  /model cloud:<provider>'), noteLine(mode, 'swappable tiers now: ' + (ready.join(', ') || 'none')), noteLine(mode, 'now using: ' + cur)] };
    }
    const target = parseModelTarget(raw);
    if (target.kind === 'cloud-list') {
      const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
      if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
      const lines = [];
      for (const d of (r.data.discovery || [])) {
        lines.push(paint(mode, 'pink', strong(mode, '  ' + d.provider + ' (' + (d.count ?? (d.models || []).length) + ')')));
        for (const m of (d.models || [])) lines.push(paint(mode, 'blue', '    /model cloud:' + d.provider + ':' + m));
      }
      if (!lines.length) lines.push(noteLine(mode, 'no cloud catalogue has been discovered yet - run /cloud or POST /api/cloud/discover {slot}'));
      return { lines };
    }
    if (target.kind === 'cloud') {
      if (!target.model) {
        const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
        if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
        const d = (r.data.discovery || []).find((x) => x.provider === target.provider);
        if (!d) return { lines: [errLine(mode, 'no discovered catalogue for provider ' + target.provider), noteLine(mode, 'providers with catalogues: ' + ((r.data.discovery || []).map((x) => x.provider).join(', ') || 'none'))] };
        const lines = [paint(mode, 'pink', strong(mode, '  ' + d.provider + ' models (' + (d.count ?? (d.models || []).length) + ')'))];
        for (const m of (d.models || [])) lines.push(paint(mode, 'blue', '    /model cloud:' + d.provider + ':' + m));
        return { lines };
      }
      const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
      if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
      const prov = (r.data.providers || []).find((x) => x.id === target.provider);
      if (!prov) return { lines: [errLine(mode, 'unknown cloud provider ' + target.provider), noteLine(mode, 'slots: ' + ((r.data.providers || []).map((x) => x.id).join(', ') || 'none'))] };
      if (!prov.enabled) return { lines: [errLine(mode, 'provider ' + target.provider + ' is off - enable it with /cloud or POST /api/cloud/provider')] };
      const d = (r.data.discovery || []).find((x) => x.provider === target.provider);
      if (!d || !(d.models || []).includes(target.model)) {
        return { lines: [errLine(mode, 'model ' + target.model + ' is not in the discovered catalogue for ' + target.provider), noteLine(mode, 'run /model cloud:' + target.provider + ' to list what is')] };
      }
      writeSelection({ cloud: { provider: target.provider, model: target.model } });
      return { lines: [okLine(mode, 'using cloud model ' + cloudLabel(target)), noteLine(mode, 'plain messages now go to POST /api/cloud/mission · /model <tier-id> returns to the local engine')] };
    }
    const id = target.id;
    const r = await client.post('/api/models/swap', { tier_id: id }, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'swap refused: ' + refusalText(r))] };
    clearSelection();
    const t = (r.data && r.data.tier) || {};
    return {
      lines: [okLine(mode, 'swapping to ' + (t.id || id) + ' (' + (t.label || '') + ') — the engine is reloading; the daemon stays up.'), noteLine(mode, String((r.data && r.data.note) || ''))],
      // The caller waits for the new model to be READY and shows progress.
      awaiting: { tierId: t.id || id, label: t.label || t.id || id },
    };
  },
  async cloud({ client, mode, width }) {
    const r = await client.get('/api/cloud/state', { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'cloud state could not be read: ' + refusalText(r))] };
    const c = r.data || {};
    const providers = Array.isArray(c.providers) ? c.providers : [];
    const ceilingText = (c) => {
      if (c === null || c === undefined) return '—';
      if (typeof c === 'number') return String(c);
      if (typeof c === 'object') { const v = c.tokens ?? c.token_ceiling ?? c.limit ?? null; return v === null || v === undefined ? '—' : String(v); }
      return String(c);
    };
    const rows = providers.map((p) => [String(p.id), p.enabled ? 'enabled' : 'off', (p.credential && p.credential.present) ? 'present' : 'absent', ceilingText(p.ceiling), String(p.billing_unit || '')]);
    // Billing units are long; keep the table inside the box by shortening the billing column only.
    const slim = rows.map((r) => [r[0], r[1], r[2], r[3], String(r[4]).replace(/_/g, ' ')]);
    const disc = Array.isArray(c.discovery) ? c.discovery : [];
    const lines = [
      ...box(mode, { title: 'CLOUD SLOTS', lines: table(mode, { headers: ['slot', 'on', 'key', 'ceiling', 'billing'], rows: slim }), width, frame: 'blue', accent: 'purple' }),
      '',
    ];
    for (const d of disc) lines.push(noteLine(mode, (d.provider || '?') + ': ' + (d.count ?? (d.models || []).length) + ' models · ' + (d.state || '—') + (d.at ? ' · ' + String(d.at).slice(0, 16).replace('T', ' ') : '')));
    if (c.honesty) {
      // D005 R3: the cache reading joins the honesty line; absence is named
      // (NOT_RUN / NOT_REPORTED), never rendered as a zero.
      const cacheTxt = c.honesty.cached_state
        ? ' · cache ' + (typeof c.honesty.cached_tokens === 'number' ? c.honesty.cached_tokens + ' tok ' : '') + c.honesty.cached_state
        : '';
      lines.push(noteLine(mode, 'latest: ' + (c.honesty.provider || '—') + ' · ' + (c.honesty.model_result || '—') + ' · cost ' + (c.honesty.cost_state || '—') + cacheTxt));
    }
    return { lines };
  },

  async modelscope({ args, client, mode, width }) {
    const raw = String(args || '').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    const sub = (parts[0] || '').toLowerCase();
    if (sub === 'show') {
      const ref = parts[1] || '';
      const [owner, ...rest] = ref.split('/');
      const repo = rest.join('/');
      if (!owner || !repo) return { lines: [errLine(mode, 'usage: /modelscope show <owner>/<repo>')] };
      const r = await client.get('/api/modelscope/model?owner=' + encodeURIComponent(owner) + '&repo=' + encodeURIComponent(repo), { timeoutMs: 60000 });
      if (!r.ok) return { lines: [errLine(mode, 'ModelScope model could not be read: ' + refusalText(r))] };
      const d = r.data || {};
      if (d.ok === false) return { lines: [errLine(mode, 'ModelScope refused: ' + String(d.error || 'unknown') + (d.detail ? ' — ' + d.detail : ''))] };
      const m = d.model || {};
      const lines = [];
      lines.push(paint(mode, 'pink', strong(mode, '  ' + (m.id || ref))) + paint(mode, 'mute', '  ·  ' + (m.license || 'licence not stated') + '  ·  ' + String(m.downloads ?? 0) + ' downloads  ·  arch hint ' + (m.model_type || 'none')));
      if (m.description) for (const l of wrap(String(m.description), Math.max(40, (width || 84) - 8))) lines.push(paint(mode, 'ink', '  ' + l));
      if (d.listing && d.listing.truncated) lines.push(errLine(mode, 'listing truncated at 3000 entries — no quant can be built from a partial tree'));
      for (const q of (d.quants || [])) {
        lines.push('');
        lines.push(paint(mode, 'blue', String(q.key)) + paint(mode, 'mute', '  ' + formatBytes(q.total_bytes) + '  ' + String(q.kind || '') + (q.shards ? ' (' + q.shards + ' shards)' : '')));
        lines.push(paint(mode, q.verdict === 'FITS' ? 'ok' : 'bad', '  ' + String(q.verdict_line || q.verdict || '')));
        lines.push(noteLine(mode, 'install: /modelscope install ' + (m.id || ref) + ' ' + q.key + ' E'));
      }
      if (!(d.quants || []).length && !(d.listing && d.listing.truncated)) lines.push(noteLine(mode, 'no GGUF quants listed'));
      return { lines };
    }
    if (sub === 'install') {
      const ref = parts[1] || '';
      const quant = parts[2] || '';
      const drive = parts[3] || '';
      const [owner, ...rest] = ref.split('/');
      const repo = rest.join('/');
      if (!owner || !repo || !quant || !drive) return { lines: [errLine(mode, 'usage: /modelscope install <owner>/<repo> <quant> <E|L>')] };
      const r = await client.post('/api/modelscope/install', { owner, repo, quant, drive }, { timeoutMs: 3600000 });
      if (!r.ok) return { lines: [errLine(mode, 'install refused: ' + refusalText(r))] };
      const d = r.data || {};
      if (d.ok === false) return { lines: [errLine(mode, 'install refused: ' + String(d.error || 'unknown') + (d.verdict_line ? ' — ' + d.verdict_line : (d.detail ? ' — ' + d.detail : '')))] };
      const inst = d.installed || {};
      return { lines: [
        okLine(mode, 'installed ' + (inst.id || (ref + ' ' + quant)) + ' to ' + (inst.directory || '—')),
        noteLine(mode, 'registered UNCERTIFIED — cannot serve until the certification battery passes (servable: ' + String(inst.servable === true) + ')'),
      ] };
    }
    const query = raw;
    const r = await client.get('/api/modelscope/search?q=' + encodeURIComponent(query), { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'ModelScope search failed: ' + refusalText(r))] };
    const d = r.data || {};
    if (d.ok === false) return { lines: [errLine(mode, 'ModelScope search refused: ' + String(d.error || 'unknown') + (d.detail ? ' — ' + d.detail : ''))] };
    const models = Array.isArray(d.models) ? d.models : [];
    if (!models.length) return { lines: [noteLine(mode, 'no ModelScope GGUF models matched ' + (query ? JSON.stringify(query) : '(empty query)'))] };
    const lines = [];
    for (const m of models.slice(0, 12)) {
      const mark = m.recommended ? '★ ' : '  ';
      lines.push(paint(mode, m.recommended ? 'pink' : 'blue', mark + String(m.id || '?')) + paint(mode, m.verdict === 'FITS' ? 'ok' : 'bad', '  ' + String(m.verdict || '—')) + paint(mode, 'mute', '  ·  ' + String(m.downloads ?? 0) + ' downloads'));
      lines.push(paint(mode, 'mute', '     ' + String(m.verdict_line || '') + (m.recommendation_reason ? '  ·  ' + m.recommendation_reason : '')));
    }
    lines.push('', noteLine(mode, '/modelscope show <owner>/<repo> to inspect quants  ·  /modelscope install <owner>/<repo> <quant> <E|L>'));
    return { lines };
  },

  async thinking({ args, client, mode }) {
    const want = String(args || '').trim().toLowerCase();
    if (want === 'on' || want === 'off') {
      const r = await client.post('/api/thinking', { enabled: want === 'on' });
      if (!r.ok) return { lines: [errLine(mode, 'thinking could not be set: ' + refusalText(r))] };
      return { lines: [okLine(mode, 'thinking ' + (r.data.enabled ? 'on' : 'off') + ' · available: ' + String(r.data.available))] };
    }
    const r = await client.get('/api/thinking');
    if (!r.ok) return { lines: [errLine(mode, 'thinking could not be read: ' + refusalText(r))] };
    return { lines: [noteLine(mode, 'thinking ' + (r.data.enabled ? 'on' : 'off') + ' · available: ' + String(r.data.available))] };
  },

  async voice({ client, mode, width }) {
    const r = await client.get('/api/voice/live');
    if (!r.ok) return { lines: [errLine(mode, 'voice status could not be read: ' + refusalText(r))] };
    const envelope = r.data && typeof r.data === 'object' ? r.data : {};
    const status = envelope.result && typeof envelope.result === 'object' ? envelope.result : null;
    if (!status || envelope.ok === false) return { lines: [errLine(mode, 'voice status was refused: ' + refusalText(r))] };
    const head = noteLine(mode, 'LIVE ' + (status.on === true ? 'ON' : 'OFF')
      + ' · qualified ' + String(status.qualified === true)
      + (Array.isArray(status.missing) && status.missing.length ? ' · missing: ' + status.missing.join('; ') : ''));
    const receipt = status.latest_turn;
    if (!receipt || !Array.isArray(receipt.stages)) {
      return { lines: [head, noteLine(mode, 'no voice turn receipt has been recorded yet.')] };
    }
    return {
      lines: [
        ...box(mode, { title: 'VOICE TURN RECEIPT', lines: receiptLines(receipt), width, frame: 'blue', accent: 'pink' }),
        head,
      ],
    };
  },

  async approvals({ client, mode, width }) {
    const r = await client.get('/api/pending');
    if (!r.ok) return { lines: [errLine(mode, 'pending could not be read: ' + refusalText(r))] };
    const list = (r.data && Array.isArray(r.data.pending)) ? r.data.pending : [];
    if (!list.length) return { lines: [noteLine(mode, 'nothing is waiting for a decision.')] };
    const lines = [];
    for (const p of list) {
      const head = paint(mode, 'pink', strong(mode, p.kind === 'approval' ? (p.question || 'Approve ' + p.capability + '?') : (p.question || p.kind || 'record')));
      lines.push('  ' + head + paint(mode, 'dim', '  [' + p.id + ']'));
      const bits = [];
      if (p.capability) bits.push('capability ' + p.capability);
      if (p.args_summary) bits.push('carries: ' + p.args_summary);
      if (p.reason) bits.push('reason ' + p.reason);
      if (bits.length) lines.push(paint(mode, 'mute', '    ' + bits.join(' · ')));
    }
    lines.push('');
    lines.push(noteLine(mode, 'decide with /approve <id> or /deny <id>; an approved approval runs through its own execute route.'));
    return { lines: [...box(mode, { title: 'PENDING (' + list.length + ')', lines, width, frame: 'blue', accent: 'pink' })] };
  },

  async approve({ args, client, mode }) {
    const parts = String(args || '').trim().split(/\s+/);
    const id = parts[0];
    const extra = parts.slice(1).join(' ');
    if (!id) return { lines: [errLine(mode, 'usage: /approve <id>')] };
    const dec = await client.post('/api/pending/decide', { id, decision: 'approved' });
    if (!dec.ok) return { lines: [errLine(mode, 'the decision was refused: ' + refusalText(dec))] };
    const rec = (dec.data && dec.data.pending) || {};
    if (rec.kind === 'approval' && rec.capability) {
      const seam = !!(rec.context && typeof rec.context === 'object' && rec.context.tier);
      const route = seam ? '/api/harness/pending/execute' : '/api/pending/execute';
      const run = await client.post(route, { id }, { timeoutMs: 120000 });
      if (!run.ok) return { lines: [okLine(mode, 'approved ' + id), errLine(mode, 'but ' + rec.capability + ' did not run: ' + refusalText(run))] };
      const body = run.data || {};
      const ran = body.ok === true || !!(body.result && body.result.ok === true);
      return { lines: [okLine(mode, 'approved and executed ' + rec.capability + (ran ? '' : ' (reported not ok)'))] };
    }
    if (rec.kind === 'question') {
      const answer = extra || 'answered';
      const ans = await client.post('/api/pending/decide', { id, decision: 'answered', answer });
      if (!ans.ok) return { lines: [errLine(mode, 'answer refused: ' + refusalText(ans))] };
      return { lines: [okLine(mode, 'answered ' + id + ': ' + answer)] };
    }
    return { lines: [okLine(mode, 'recorded approved on ' + id + ' (' + (rec.kind || 'record') + ')')] };
  },

  async deny({ args, client, mode }) {
    const [id, ...rest] = String(args || '').trim().split(/\s+/);
    if (!id) return { lines: [errLine(mode, 'usage: /deny <id> [reason]')] };
    const r = await client.post('/api/pending/decide', { id, decision: 'denied', reason: rest.join(' ') || null });
    if (!r.ok) return { lines: [errLine(mode, 'the decision was refused: ' + refusalText(r))] };
    return { lines: [okLine(mode, 'denied ' + id)] };
  },

  async tasks({ client, mode, width }) {
    const r = await client.get('/api/subagents');
    if (!r.ok) return { lines: [errLine(mode, 'subagents could not be read: ' + refusalText(r))] };
    const tasks = (r.data && Array.isArray(r.data.tasks)) ? r.data.tasks : [];
    if (!tasks.length) return { lines: [noteLine(mode, 'no subagent tasks are on record.')] };
    const rows = tasks.slice(-15).map((t) => [String(t.id || '').slice(0, 18), String(t.role || ''), String(t.status || ''), String(t.objective || '').slice(0, 44)]);
    return { lines: [...box(mode, { title: 'SUBAGENT TASKS', lines: table(mode, { headers: ['id', 'role', 'status', 'objective'], rows }), width, frame: 'blue', accent: 'purple' }), '', noteLine(mode, 'concurrency ' + (r.data.concurrency ?? '—') + ' · recovered ' + (r.data.recovered ?? '—'))] };
  },

  async task({ args, client, mode }) {
    const m = /^(explore|worker|verifier)\s+([\s\S]+)$/.exec(String(args || '').trim());
    if (!m) return { lines: [errLine(mode, 'usage: /task <explore|worker|verifier> <objective>')] };
    const [, role, objective] = m;
    const r = await client.post('/api/subagents/spawn', { role, objective, acceptance_criteria: ['reports a result for: ' + objective.slice(0, 120)] });
    if (!r.ok) return { lines: [errLine(mode, 'spawn refused: ' + refusalText(r))] };
    const t = (r.data && (r.data.task || r.data)) || {};
    return { lines: [okLine(mode, 'spawned ' + role + ' ' + (t.id || '')) + paint(mode, 'mute', '  status ' + (t.status || '—'))] };
  },

  async goals({ client, mode, width }) {
    const r = await client.get('/api/goals');
    if (!r.ok) return { lines: [errLine(mode, 'goals could not be read: ' + refusalText(r))] };
    const goals = (r.data && Array.isArray(r.data.goals)) ? r.data.goals : [];
    if (!goals.length) return { lines: [noteLine(mode, 'no goals are on record.')] };
    const rows = goals.slice(-12).map((g) => [String(g.id || '').slice(0, 16), String(g.status || g.state || '—'), String(g.title || g.objective || '').slice(0, 56)]);
    return { lines: [...box(mode, { title: 'GOALS (' + (r.data.count ?? goals.length) + ')', lines: table(mode, { headers: ['id', 'state', 'title'], rows }), width, frame: 'blue', accent: 'purple' })] };
  },

  async history({ args, client, mode, width }) {
    const n = Math.max(1, Math.min(30, Number(args) || 6));
    const r = await client.get('/api/chat/history?limit=' + n);
    if (!r.ok) return { lines: [errLine(mode, 'history could not be read: ' + refusalText(r))] };
    const turns = (r.data && Array.isArray(r.data.turns)) ? r.data.turns : [];
    if (!turns.length) return { lines: [noteLine(mode, 'no turn has been recorded yet.')] };
    const lines = [];
    for (const t of turns) {
      lines.push(paint(mode, 'pink', '  operator  ') + paint(mode, 'ink', String(t.operator || '').slice(0, width - 14)));
      // THE REASONING for this turn, from the same turn record the desktop
      // face renders (execution_trace -> model.reasoning_summary.completed).
      // A turn with none says so in one honest line instead of printing nothing.
      const reasoning = reasoningFromTurn(t);
      if (reasoning.text) {
        const head = (shortModel(reasoning.model || '') || 'model NOT REPORTED') + ' · ' + reasoning.chars + ' ch · ' + thinkingText(reasoning.thinking);
        lines.push(paint(mode, 'purple', '  thinking  ') + paint(mode, 'dim', clipVisible(head, width - 12)));
        for (const l of wrap(reasoning.text, width - 14)) lines.push(paint(mode, 'purple', '  thinking  ') + paint(mode, 'mint', l));
      } else {
        lines.push(paint(mode, 'purple', '  thinking  ') + paint(mode, 'mute', 'no reasoning summary recorded'));
      }
      for (const l of wrap(String(t.reply || '(no reply)'), width - 8)) lines.push(paint(mode, 'mute', '  cipher    ') + l);
      if (t.mark && t.mark.summary) lines.push(paint(mode, 'dim', clipVisible('            ' + t.mark.summary, width)));
      lines.push('');
    }
    return { lines };
  },

  async memory({ args, client, mode, width }) {
    const q = String(args || '').trim();
    const r = await client.get('/api/memory' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (!r.ok) return { lines: [errLine(mode, 'memory could not be read: ' + refusalText(r))] };
    const recs = (r.data && Array.isArray(r.data.records)) ? r.data.records : [];
    if (!recs.length) return { lines: [noteLine(mode, q ? 'no memory matches "' + q + '".' : 'no memory records.')] };
    const rows = recs.slice(0, 12).map((x) => [String(x.namespace || '—'), String(x.type || '—'), String(x.content || '').replace(/\s+/g, ' ').slice(0, Math.max(24, width - 44))]);
    return { lines: [...box(mode, { title: 'MEMORY' + (q ? ' · ' + q : '') + ' (' + (r.data.count ?? recs.length) + ' of ' + (r.data.count ?? recs.length) + ')', lines: table(mode, { headers: ['namespace', 'type', 'content'], rows }), width, frame: 'blue', accent: 'purple' })] };
  },

  async evidence({ args, client, mode, width }) {
    const n = Math.max(1, Math.min(30, Number(args) || 10));
    const r = await client.get('/api/evidence');
    if (!r.ok) return { lines: [errLine(mode, 'evidence could not be read: ' + refusalText(r))] };
    const recs = (r.data && Array.isArray(r.data.receipts)) ? r.data.receipts : [];
    if (!recs.length) return { lines: [noteLine(mode, 'no receipts are on record.')] };
    // /api/evidence returns its receipts newest-first; the newest n are the head.
    const rows = recs.slice(0, n).map((x) => [String(x.at || '').slice(0, 19).replace('T', ' '), String(x.verdict || '—'), String(x.capability || x.mission || '—'), String(x.receipt_id || x.id || '').slice(0, 12)]);
    return { lines: [...box(mode, { title: 'RECEIPTS (latest ' + rows.length + ')', lines: table(mode, { headers: ['at', 'verdict', 'capability', 'receipt'], rows }), width, frame: 'blue', accent: 'purple' })] };
  },

  async plugins({ client, mode, width }) {
    const r = await client.get('/api/plugins');
    if (!r.ok) return { lines: [errLine(mode, 'plugins could not be read: ' + refusalText(r))] };
    const list = (r.data && Array.isArray(r.data.plugins)) ? r.data.plugins : [];
    const policy = (r.data && typeof r.data.policy === 'string') ? r.data.policy : null;
    const policyLine = policy ? [noteLine(mode, policy)] : [];
    if (!list.length) return { lines: [noteLine(mode, 'no plugins are installed.'), ...policyLine] };
    const rows = list.map((p) => [String(p.id || ''), String(p.status || (p.enabled ? 'enabled' : 'off')), p.trusted ? 'trusted' : 'untrusted', String(p.capabilities || '')]);
    return { lines: [...box(mode, { title: 'PLUGINS', lines: table(mode, { headers: ['id', 'status', 'trust', 'capabilities'], rows }), width, frame: 'blue', accent: 'purple' }), ...policyLine] };
  },

  async mode({ args, client, mode, ctx }) {
    const want = String(args || '').trim().toLowerCase();
    const cur = ctx && ctx.turnMode ? ctx.turnMode : readTurnMode();
    if (!want) {
      return { lines: [
        okLine(mode, 'mode ' + cur + '  ·  usage: /mode talk|plan|build  ·  Shift+Tab cycles'),
        noteLine(mode, 'talk: prose only, no tools  ·  plan: read-only inspection, answers with a plan  ·  build: tools + approvals (default)'),
        noteLine(mode, 'the daemon enforces it: the router narrows the legal tools and the resident adds the mode instruction'),
      ] };
    }
    if (!TUI_MODES.includes(want)) return { lines: [errLine(mode, 'unknown mode "' + want + '" — usage: /mode talk|plan|build')] };
    writeTurnMode(want);
    return { lines: [okLine(mode, 'mode ' + want + ' — the next message is sent with mode ' + want)] };
  },

  async asset3d({ args, client, mode, width }) {
    const text = String(args || '').trim();
    if (!text) {
      const r = await client.get('/api/assets3d/state', { timeoutMs: 90000 });
      if (!r.ok) return { lines: [errLine(mode, 'asset3d state could not be read: ' + refusalText(r))] };
      const s = r.data || {};
      const c = s.components || {};
      const rows = (s.models || []).map((m) => [m.id, m.task, m.output || '', 'mc ' + m.default_mc_resolution + ' / chunk ' + m.default_chunk_size]);
      const pairs = [
        ['ready', String(s.ready === true)],
        ['repo', (c.repo && c.repo.present) ? 'present' : 'MISSING'],
        ['weights', (c.weights && c.weights.present) ? 'present' : 'MISSING'],
        ['python', (c.python && c.python.present) ? ('present' + (c.python.torch ? ' · torch ' + c.python.torch : '')) : 'MISSING'],
        ['gpu', (c.gpu && c.gpu.available) ? (c.gpu.name + ' · ' + c.gpu.vram_mb + ' MB') : ('NOT AVAILABLE' + (c.gpu && c.gpu.error ? ' (' + c.gpu.error + ')' : ''))],
      ];
      const lines = [
        ...box(mode, { title: 'LOCAL 3D GENERATOR', lines: kvLines(mode, pairs), width, frame: 'blue', accent: 'pink' }),
        ...box(mode, { title: 'MODELS', lines: table(mode, { headers: ['id', 'task', 'output', 'measured placement'], rows }), width, frame: 'blue', accent: 'purple' }),
        noteLine(mode, 'generate: /asset3d generate <image-path> [--bake] [--res 128]'),
        noteLine(mode, 'separate Python/PyTorch runtime on E:/asset3d — not the Covert Engine text tier.'),
      ];
      return { lines };
    }
    const parts = text.split(/\s+/);
    if (parts[0] !== 'generate') return { lines: [errLine(mode, 'usage: /asset3d  or  /asset3d generate <image-path> [--bake] [--res 128]')] };
    const image = parts[1];
    if (!image) return { lines: [errLine(mode, 'image path required: /asset3d generate <image-path>')] };
    const body = { image };
    for (let i = 2; i < parts.length; i++) {
      if (parts[i] === '--bake') body.bake_texture = true;
      else if (parts[i] === '--res' && parts[i + 1]) { body.mc_resolution = Number(parts[i + 1]); i++; }
      else if (parts[i] === '--chunk' && parts[i + 1]) { body.chunk_size = Number(parts[i + 1]); i++; }
      else if (parts[i] === '--name' && parts[i + 1]) { body.output_name = parts[i + 1]; i++; }
    }
    const r = await client.post('/api/assets3d/generate', body, { timeoutMs: 900000 });
    if (!r.ok) return { lines: [errLine(mode, 'generation refused: ' + refusalText(r))] };
    const d = r.data || {};
    if (d.ok !== true) return { lines: [errLine(mode, 'generation failed: ' + String(d.error || 'unknown') + (d.log ? ' · ' + String(d.log).slice(-200) : ''))] };
    const m = d.mesh || {};
    return { lines: [okLine(mode, 'mesh ' + m.path + ' (' + m.bytes + ' bytes, ' + m.format + ') in ' + Math.round((d.elapsed_ms || 0) / 1000) + ' s'), noteLine(mode, 'receipt ' + (d.receipt_id || '—'))] };
  },

  async compact({ client, mode }) {
    const r = await client.post('/api/session/compact', { requestedBy: 'operator' }, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'compact refused: ' + refusalText(r))] };
    const res = (r.data && r.data.result) || {};
    if (res.ok === false) return { lines: [errLine(mode, 'compact refused: ' + (res.reason || 'unknown'))] };
    return { lines: [okLine(mode, 'compacted · archived ' + (res.archived ?? 0) + ' items · checkpoint ' + (res.checkpoint && res.checkpoint.id ? res.checkpoint.id : '—'))] };
  },

  async fork({ client, mode }) {
    const r = await client.post('/api/session/fork', {}, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'fork refused: ' + refusalText(r))] };
    const res = (r.data && r.data.result) || {};
    return { lines: [okLine(mode, 'forked into ' + ((res.child && res.child.id) || '—') + ' (' + ((res.child && res.child.items && res.child.items.length) || 0) + ' items) · parent unchanged: ' + String(res.parent_unchanged === true))] };
  },

  async side({ args, client, mode }) {
    const text = String(args || '').trim();
    if (!text) return { lines: [errLine(mode, 'usage: /side <text>')] };
    const r = await client.post('/api/session/side-chat', { text }, { timeoutMs: 60000 });
    if (!r.ok) return { lines: [errLine(mode, 'side chat refused: ' + refusalText(r))] };
    const res = (r.data && r.data.result) || {};
    return { lines: [okLine(mode, 'side chat ' + ((res.side && res.side.id) || '—') + ' opened · main unchanged: ' + String(res.main_unchanged === true))] };
  },

  async steer({ args, client, mode }) { return sendDelivery(args, 'steer', client, mode); },
  async queue({ args, client, mode }) { return sendDelivery(args, 'queued', client, mode); },

  async stop({ client, mode }) {
    const r = await client.post('/api/chat/cancel', {});
    const data = r && r.data && typeof r.data === 'object' ? r.data : {};
    if (r && r.ok) {
      return { lines: [okLine(mode, 'cancel requested' + (data.token ? ' for ' + data.token : '') + ' — the turn ends as CANCELLED')] };
    }
    if ((r && r.status === 409) || data.error === 'NO_LIVE_TURN' || (r && r.error === 'NO_LIVE_TURN')) {
      return { lines: [noteLine(mode, 'no live turn to cancel')] };
    }
    return { lines: [errLine(mode, 'cancel refused: ' + refusalText(r))] };
  },
};

// A message during a live turn must say whether it STEERS that turn or is
// QUEUED for after it: the daemon refuses an unlabelled one (409). The CLI
// never chooses for the operator; /steer and /queue are the two explicit words.
async function sendDelivery(args, delivery, client, mode) {
  const text = String(args || '').trim();
  if (!text) return { lines: [errLine(mode, 'usage: /' + (delivery === 'steer' ? 'steer' : 'queue') + ' <text>')] };
  const r = await client.post('/api/chat', { message: text, delivery });
  if (!r.ok) return { lines: [errLine(mode, 'delivery refused: ' + refusalText(r))] };
  const d = r.data || {};
  if (r.status === 202) return { lines: [okLine(mode, String(d.detail || ('the message is ' + delivery + '.')))] };
  // No turn was live: the message started an ordinary turn and ran to completion.
  const reply = String(d.reply || '');
  const lines = [noteLine(mode, 'no turn was live — the message ran as a normal turn.'), ''];
  for (const l of wrap(reply || '(empty reply)', 84)) lines.push(paint(mode, 'ink', '  ' + l));
  if (d.mark && d.mark.summary) lines.push('', paint(mode, 'dim', '  ' + d.mark.summary));
  return { lines };
}

export { handlers as commandHandlers };
