// THE CIPHER TERMINAL - rendering.
//
// Layout is inspired by the Parrot OS two-line box prompt and by Cipher's own
// desktop face, then made our own: neon blue/purple/pink on the dark plate,
// box-drawn frames, and a prompt that reads
//
//   ┌──[operator@cipher]-[~/pc-manager]────────────── ● READY
//   └─$ message here
//
// Every function is pure (no I/O) and returns strings or arrays of strings,
// so the look is testable without a terminal.

import { PALETTE, WORDMARK, BANNER, BANNER_WIDTH, flowAt, fg, paint, strong } from './theme.mjs';

export const MIN_WIDTH = 40;
export const DEFAULT_WIDTH = 92;

// Visible length of a string: strip ANSI SGR codes before measuring.
export function visibleLength(text) {
  return String(text ?? '').replace(/\x1b\[[0-9;]*m/g, '').length;
}

// Truncate by visible length (never cuts an escape sequence in half by
// counting only printable characters).
export function clipVisible(text, max) {
  const s = String(text ?? '');
  if (visibleLength(s) <= max) return s;
  let out = ''; let shown = 0; let i = 0; let styled = false;
  while (i < s.length && shown < max - 1) {
    if (s[i] === '\x1b' && s[i + 1] === '[') {
      const end = s.indexOf('m', i);
      if (end !== -1) { out += s.slice(i, end + 1); styled = true; i = end + 1; continue; }
    }
    out += s[i]; shown += 1; i += 1;
  }
  return out + '…' + (styled ? '\x1b[0m' : '');
}

// Pad a (possibly coloured) string with spaces to a visible width.
export function padVisible(text, width) {
  const len = visibleLength(text);
  return len >= width ? text : text + ' '.repeat(width - len);
}

// A box-drawn panel. Corners in the frame colour, the title in the accent.
export function box(mode, { title = '', lines = [], width = DEFAULT_WIDTH, frame = 'blue', accent = 'pink' } = {}) {
  const w = Math.max(MIN_WIDTH, Math.min(width, 160));
  const inner = w - 4;
  const frameInner = w - 2;
  const h = '─';
  const top = (t) => {
    if (!t) return paint(mode, frame, '╭' + h.repeat(frameInner) + '╮');
    const labelLen = Math.min(frameInner, visibleLength(String(t)) + 2);
    const left = Math.max(1, Math.floor((frameInner - labelLen) / 2));
    const right = Math.max(0, frameInner - labelLen - left);
    const titleStr = paint(mode, accent, ' ' + String(t) + ' ');
    return paint(mode, frame, '╭' + h.repeat(left)) + titleStr + paint(mode, frame, h.repeat(right) + '╮');
  };
  const bottom = paint(mode, frame, '╰' + h.repeat(w - 2) + '╯');
  const out = [top(title)];
  for (const raw of lines) {
    const parts = String(raw ?? '').split(/\r?\n/);
    for (const part of parts) {
      const body = clipVisible(part, inner);
      out.push(paint(mode, frame, '│ ') + padVisible(body, inner) + paint(mode, frame, ' │'));
    }
  }
  out.push(bottom);
  return out;
}

// The wordmark. Wide terminals get the six-row block letters; narrow ones get
// the compact single-line wordmark.
export function hero(mode, { width = DEFAULT_WIDTH, version = '', build = '', tier = '', engine = '' } = {}) {
  const lines = [];
  if (width >= BANNER_WIDTH + 8) {
    const rows = BANNER.map((row, r) => {
      if (mode === 'none') return row.trimEnd();
      let out = '';
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        out += ch === ' ' ? ' ' : fg(mode, flowAt((x / (BANNER_WIDTH - 1)) * 0.92 + r * 0.013), ch);
      }
      return out;
    });
    lines.push(...rows);
  } else {
    lines.push(' ' + WORDMARK.split('').map((ch, i) => paint(mode, ['blue', 'purple', 'pink', 'blue', 'purple', 'pink'][i], strong(mode, ch))).join(paint(mode, 'dim', ' · ')));
  }
  lines.push('');
  const bits = [];
  if (version) bits.push(paint(mode, 'purple', 'v' + version));
  if (build) bits.push(paint(mode, 'mute', 'build ' + build));
  if (tier) bits.push(paint(mode, 'pink', tier));
  if (engine) bits.push(paint(mode, engine === 'READY' ? 'mint' : 'warn', engine));
  if (bits.length) lines.push(' ' + bits.join(paint(mode, 'dim', '  ·  ')));
  return lines;
}

// The prompt: Parrot's two-line box shape, recoloured and restyled for Cipher.
//   ┌──[operator@cipher]-[~/pc-manager]──────────── ● READY
//   └─$ 
export function promptLines(mode, { cwd = '~', user = 'operator', host = 'cipher', tier = '', engine = 'READY', width = DEFAULT_WIDTH, cloud = false, turnMode = '' } = {}) {
  const w = Math.max(MIN_WIDTH, Math.min(width, 160));
  const base = String(cwd || '~').replace(/\\/g, '/');
  const short = base.length > 34 ? '…' + base.slice(-33) : base;
  const leftPlain = '┌──[' + user + '@' + host + ']-[' + short + ']';
  const left = paint(mode, 'blue', '┌──') + paint(mode, 'pink', '[' + user + '@' + host + ']') + paint(mode, 'dim', '-') + paint(mode, 'purple', '[' + short + ']');
  // A selected cloud model is what the prompt shows while it is chosen; the
  // local engine reading is not the model the next message goes to.
  const stateText = cloud ? ('CLOUD · ' + (tier || 'model')) : ((engine || 'OFFLINE') + (tier ? ' · ' + tier : ''));
  const stateColor = cloud ? 'purple' : (engine === 'READY' ? 'mint' : (engine === 'OFFLINE' || engine === 'UNREACHABLE' ? 'bad' : 'warn'));
  const tag = String(turnMode || '').toUpperCase();
  const modeColor = turnMode === 'plan' ? 'warn' : (turnMode === 'talk' ? 'purple' : 'blue');
  const state = paint(mode, stateColor, '● ' + stateText) + (tag ? paint(mode, 'dim', ' · ') + paint(mode, modeColor, tag) : '');
  const used = visibleLength(leftPlain) + 1 + visibleLength('● ' + stateText) + (tag ? 3 + tag.length : 0);
  const fill = Math.max(2, w - used);
  const top = left + paint(mode, 'dim', '─'.repeat(fill)) + ' ' + state;
  const bottom = paint(mode, 'blue', '└─') + paint(mode, 'pink', '$') + ' ';
  return [top, bottom];
}

// A token wider than the column is soft-broken into chunks that fit, so a long
// path, URL or reasoning token is carried to the next line instead of being
// clipped by the caller's box. ANSI SGR sequences are carried with the chunk
// and count as zero width.
function softBreakToken(word, width) {
  const w = Math.max(1, width);
  const chunks = [];
  let cur = ''; let len = 0; let i = 0; let styled = false;
  while (i < word.length) {
    if (word[i] === '\x1b' && word[i + 1] === '[') {
      const end = word.indexOf('m', i);
      if (end !== -1) { cur += word.slice(i, end + 1); styled = true; i = end + 1; continue; }
    }
    if (len >= w) { chunks.push(cur + (styled ? '\x1b[0m' : '')); cur = ''; len = 0; }
    cur += word[i]; len += 1; i += 1;
  }
  if (cur || chunks.length === 0) chunks.push(cur + (styled ? '\x1b[0m' : ''));
  return chunks;
}

// Wrap plain text to a visible column width without breaking words when it
// can be helped; a single token longer than the column is soft-broken across
// lines. ANSI codes are treated as zero-width.
export function wrap(text, width = DEFAULT_WIDTH - 4) {
  const col = Math.max(1, Number(width) || DEFAULT_WIDTH - 4);
  const out = [];
  for (const para of String(text ?? '').split(/\r?\n/)) {
    if (!para.trim()) { out.push(''); continue; }
    let line = ''; let lineLen = 0;
    for (const word of para.split(' ')) {
      const wl = visibleLength(word);
      if (lineLen === 0) {
        if (wl <= col) { line = word; lineLen = wl; continue; }
        const chunks = softBreakToken(word, col);
        for (let i = 0; i < chunks.length - 1; i++) out.push(chunks[i]);
        line = chunks[chunks.length - 1];
        lineLen = visibleLength(line);
        continue;
      }
      if (lineLen + 1 + wl <= col) { line += ' ' + word; lineLen += 1 + wl; continue; }
      out.push(line);
      if (wl <= col) { line = word; lineLen = wl; continue; }
      const chunks = softBreakToken(word, col);
      for (let i = 0; i < chunks.length - 1; i++) out.push(chunks[i]);
      line = chunks[chunks.length - 1];
      lineLen = visibleLength(line);
    }
    out.push(line);
  }
  return out;
}

// A labelled key/value block inside a panel.
export function kvLines(mode, pairs = [], { keyColor = 'mute', valueColor = 'ink' } = {}) {
  const pad = Math.max(0, ...pairs.map(([k]) => visibleLength(String(k))));
  return pairs.map(([k, v]) => paint(mode, keyColor, String(k).padEnd(pad)) + paint(mode, 'dim', '  ') + paint(mode, valueColor, String(v ?? '—')));
}

// A simple table: header row, dim rules, columns padded to the widest cell.
export function table(mode, { headers = [], rows = [], colors = [] } = {}) {
  const widths = headers.map((h, i) => Math.max(visibleLength(h), ...rows.map((r) => visibleLength(String(r[i] ?? '')))));
  const line = (cells, color) => cells.map((c, i) => {
    const s = String(c ?? '');
    const cell = s + ' '.repeat(Math.max(0, widths[i] - visibleLength(s)));
    return color ? paint(mode, color, cell) : cell;
  }).join('  ').trimEnd();
  const out = [paint(mode, 'blue', line(headers))];
  out.push(paint(mode, 'dim', widths.map((w) => '─'.repeat(w)).join('  ')));
  for (const r of rows) out.push(line(r, colors[rows.indexOf(r) % Math.max(1, colors.length)] || null));
  return out;
}

export { PALETTE };

// ---- composer palette ---------------------------------------------------------
// The menu under the prompt while a slash command (or its argument) is being
// typed. Pure functions: the readline layer only paints what these return.

export const PALETTE_MAX_ROWS = 10;

// Clamp the selected index and scroll offset into a window of maxRows.
export function clampPalette(selected, offset, count, maxRows = PALETTE_MAX_ROWS) {
  const n = Math.max(0, Number(count) || 0);
  if (!n) return { sel: 0, off: 0 };
  const rows = Math.max(1, Math.min(maxRows, n));
  let sel = Math.max(0, Math.min(n - 1, Number.isFinite(selected) ? selected : 0));
  let off = Math.max(0, Math.min(n - rows, Number.isFinite(offset) ? offset : 0));
  if (sel < off) off = sel;
  if (sel >= off + rows) off = sel - rows + 1;
  return { sel, off };
}

export function movePalette(selected, offset, delta, count, maxRows = PALETTE_MAX_ROWS) {
  const n = Math.max(0, Number(count) || 0);
  if (!n) return { sel: 0, off: 0 };
  const next = Math.max(0, Math.min(n - 1, (Number.isFinite(selected) ? selected : 0) + (Number(delta) || 0)));
  return clampPalette(next, offset, n, maxRows);
}

export function renderPalette(mode, palette, { selected = 0, offset = 0, maxRows = PALETTE_MAX_ROWS, width = DEFAULT_WIDTH } = {}) {
  const items = palette && Array.isArray(palette.items) ? palette.items : [];
  if (!items.length) return [];
  const { sel, off } = clampPalette(selected, offset, items.length, maxRows);
  const rows = Math.max(1, Math.min(maxRows, items.length));
  const end = Math.min(items.length, off + rows);
  const inner = Math.max(24, Math.min(Number(width) || DEFAULT_WIDTH, 160) - 4);
  const nameW = Math.max(14, Math.min(34, Math.floor(inner * 0.42)));
  const tailW = Math.max(8, inner - nameW - 3);
  const out = [];
  for (let i = off; i < end; i++) {
    const it = items[i];
    const on = i === sel;
    const mark = on ? paint(mode, 'pink', strong(mode, '❯ ')) : paint(mode, 'mute', '  ');
    const rawLabel = (it.label || it.value || '') + (it.args ? ' ' + it.args : '');
    const label = clipVisible(rawLabel, nameW);
    const name = on ? paint(mode, 'white', strong(mode, label)) : paint(mode, 'blue', label);
    const pad = ' '.repeat(Math.max(1, nameW - visibleLength(label) + 1));
    const tail = it.summary ? clipVisible(paint(mode, 'mute', it.summary), tailW) : '';
    out.push(mark + name + pad + tail);
  }
  const hints = [];
  if (items.length > rows) hints.push((off + 1) + '\u2013' + end + ' of ' + items.length + (off > 0 ? ' \u00b7 \u2191 more' : '') + (end < items.length ? ' \u00b7 \u2193 more' : ''));
  hints.push('\u2191\u2193 move \u00b7 Tab fill \u00b7 Enter run \u00b7 Esc close');
  out.push('  ' + paint(mode, 'mute', hints.join(' \u00b7 ')));
  return out;
}
