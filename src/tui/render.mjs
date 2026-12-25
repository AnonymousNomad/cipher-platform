// THE CIPHER TERMINAL - rendering.
//
// Layout is inspired by the Parrot OS two-line box prompt and by Cipher's own
// desktop face, then made our own: neon blue, pink and green on the charcoal plate,
// box-drawn frames, and a prompt that reads
//
//   ┌─[cipher/<model>]─[~/pc-manager]─────────────── ● READY
//   └──╼ $ message here
//
// Every function is pure (no I/O) and returns strings or arrays of strings,
// so the look is testable without a terminal.

import { PALETTE, WORDMARK, BANNER, BANNER_WIDTH, flowAt, fg, paint, strong } from './theme.mjs';

export const MIN_WIDTH = 40;
export const DEFAULT_WIDTH = 92;

// Terminal cell width of one code point: East Asian wide and emoji take two
// cells, combining marks take none, everything else one. The composer cursor
// arithmetic and the palette layout both measure DISPLAY columns, never
// UTF-16 code units.
export function cellWidth(cp) {
  const n = Number(cp) || 0;
  if (n < 0x20 || (n >= 0x7f && n < 0xa0)) return 0;
  if ((n >= 0x0300 && n <= 0x036f) || (n >= 0x1ab0 && n <= 0x1aff) || (n >= 0x1dc0 && n <= 0x1dff)
    || (n >= 0x20d0 && n <= 0x20ff) || (n >= 0xfe20 && n <= 0xfe2f) || (n >= 0xfe00 && n <= 0xfe0f)) return 0;
  if ((n >= 0x1100 && n <= 0x115f) || (n >= 0x2e80 && n <= 0x303e) || (n >= 0x3041 && n <= 0x33ff)
    || (n >= 0x3400 && n <= 0x4dbf) || (n >= 0x4e00 && n <= 0x9fff) || (n >= 0xa000 && n <= 0xa4cf)
    || (n >= 0xac00 && n <= 0xd7a3) || (n >= 0xf900 && n <= 0xfaff) || (n >= 0xfe10 && n <= 0xfe19)
    || (n >= 0xfe30 && n <= 0xfe6f) || (n >= 0xff00 && n <= 0xff60) || (n >= 0xffe0 && n <= 0xffe6)
    || (n >= 0x1f300 && n <= 0x1faff) || (n >= 0x20000 && n <= 0x3fffd)) return 2;
  return 1;
}

// Display width of a string: strip ANSI SGR codes, then sum cell widths.
export function visibleLength(text) {
  const plain = String(text ?? '').replace(/\x1b\[[0-9;]*m/g, '');
  let w = 0;
  for (const ch of plain) w += cellWidth(ch.codePointAt(0));
  return w;
}

// Truncate by display width (never cuts an escape sequence or a surrogate pair
// in half). A clipped string ends with an ellipsis that fits inside max.
export function clipVisible(text, max) {
  const s = String(text ?? '');
  const limit = Math.max(0, Math.floor(Number(max) || 0));
  if (visibleLength(s) <= limit) return s;
  if (limit <= 0) return '';
  const budget = limit - 1;
  let out = ''; let shown = 0; let i = 0; let styled = false;
  while (i < s.length) {
    if (s[i] === '\x1b' && s[i + 1] === '[') {
      const end = s.indexOf('m', i);
      if (end !== -1) { out += s.slice(i, end + 1); styled = true; i = end + 1; continue; }
    }
    const cp = s.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    const w = cellWidth(cp);
    if (shown + w > budget) break;
    out += ch; shown += w; i += ch.length;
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
    lines.push(' ' + WORDMARK.split('').map((ch, i) => paint(mode, ['blue', 'pink', 'blue', 'pink', 'blue', 'pink'][i], strong(mode, ch))).join(paint(mode, 'dim', ' · ')));
  }
  lines.push('');
  const bits = [];
  if (version) bits.push(paint(mode, 'blue', 'v' + version));
  if (build) bits.push(paint(mode, 'mute', 'build ' + build));
  if (tier) bits.push(paint(mode, 'pink', tier));
  if (engine) bits.push(paint(mode, engine === 'READY' ? 'green' : 'pink', engine));
  if (bits.length) lines.push(' ' + bits.join(paint(mode, 'dim', '  ·  ')));
  return lines;
}

// THE IDENTITY LINE names the ACTOR and the MODEL, cipher/<model actually
// serving>. When the daemon has reported no model the line says so plainly
// instead of repeating the actor as cipher/cipher; a model record that merely
// repeats the actor is not a model identity either.
export const ACTOR = 'cipher';
export const MODEL_NOT_REPORTED = 'model NOT REPORTED';

export function modelText(model, actor = ACTOR) {
  const name = typeof model === 'string' ? model.trim() : '';
  if (!name || name.toLowerCase() === String(actor).toLowerCase()) return MODEL_NOT_REPORTED;
  return name;
}

export function identityLabel(model, actor = ACTOR) {
  return String(actor) + '/' + modelText(model, actor);
}

// The prompt: Parrot's two-line box shape, recoloured and restyled for Cipher.
//   ┌─[cipher/<model>]─[~/pc-manager]──────────── ● READY
//   └──╼ $ 
export function promptLines(mode, { cwd = '~', tier = '', engine = 'READY', width = DEFAULT_WIDTH, cloud = false, turnMode = '', model = '' } = {}) {
  const w = Math.max(MIN_WIDTH, Math.min(width, 160));
  const base = String(cwd || '~').replace(/\\/g, '/');
  const short = base.length > 34 ? '…' + base.slice(-33) : base;
  // A selected cloud model is what the prompt shows while it is chosen; the
  // local engine reading is not the model the next message goes to.
  const stateText = cloud ? ('CLOUD · ' + (tier || 'model')) : ((engine || 'OFFLINE') + (tier ? ' · ' + tier : ''));
  const stateColor = cloud ? 'pink' : (engine === 'READY' ? 'green' : (engine === 'OFFLINE' || engine === 'UNREACHABLE' ? 'bad' : 'pink'));
  const tag = String(turnMode || '').toUpperCase();
  const modeColor = turnMode === 'plan' ? 'pink' : 'blue';
  const state = paint(mode, stateColor, '● ' + stateText) + (tag ? paint(mode, 'dim', ' · ') + paint(mode, modeColor, tag) : '');
  // The right-hand tag keeps the row width; a long model name is clipped to
  // the room the identity label has left.
  const rightPlain = '● ' + stateText + (tag ? ' · ' + tag : '');
  let identity = identityLabel(model);
  const budget = w - 2 - 1 - visibleLength(rightPlain) - 8 - visibleLength(short);
  if (visibleLength(identity) > budget) {
    const prefix = ACTOR + '/';
    const nameBudget = budget - visibleLength(prefix);
    identity = nameBudget > 1 ? prefix + clipVisible(modelText(model), nameBudget) : clipVisible(identity, Math.max(0, budget));
  }
  const leftPlain = '┌─[' + identity + ']─[' + short + ']';
  const left = paint(mode, 'blue', '┌─') + paint(mode, 'green', '[' + identity + ']') + paint(mode, 'dim', '─') + paint(mode, 'blue', '[' + short + ']');
  const used = visibleLength(leftPlain) + 1 + visibleLength(rightPlain);
  const fill = Math.max(2, w - used);
  const top = left + paint(mode, 'dim', '─'.repeat(fill)) + ' ' + state;
  const bottom = paint(mode, 'blue', '└─') + paint(mode, 'blue', '─') + paint(mode, 'pink', '╼') + ' ' + paint(mode, 'pink', '$') + ' ';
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
    const cp = word.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    const cw = cellWidth(cp);
    if (len > 0 && len + cw > w) { chunks.push(cur + (styled ? '\x1b[0m' : '')); cur = ''; len = 0; }
    cur += ch; len += cw; i += ch.length;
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
  const termWidth = Math.max(1, Math.min(160, Math.floor(Number(width) || DEFAULT_WIDTH)));
  const { sel, off } = clampPalette(selected, offset, items.length, maxRows);
  const rows = Math.max(1, Math.min(maxRows, items.length));
  const end = Math.min(items.length, off + rows);
  const inner = Math.max(8, termWidth - 4);
  const nameW = Math.max(4, Math.min(34, Math.floor(inner * 0.42)));
  const tailW = Math.max(0, inner - nameW - 3);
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
    out.push(clipVisible(mark + name + pad + tail, termWidth));
  }
  const hints = [];
  if (items.length > rows) hints.push((off + 1) + '\u2013' + end + ' of ' + items.length + (off > 0 ? ' \u00b7 \u2191 more' : '') + (end < items.length ? ' \u00b7 \u2193 more' : ''));
  hints.push('\u2191\u2193 move \u00b7 Tab fill \u00b7 Enter run \u00b7 Esc close');
  out.push(clipVisible('  ' + paint(mode, 'mute', hints.join(' \u00b7 ')), termWidth));
  return out;
}

// ---- composer frame math ----------------------------------------------------
// Pure geometry for the readline composer (main.mjs drawComposer). All widths
// are terminal DISPLAY cells. The frame is laid out from the top prompt row:
// row 0 is promptTop, row 1 begins with promptBottom followed by the input
// line, and the input wraps onto further rows at the terminal columns.

// How many rows the cursor has wrapped onto for a cell offset from column 0.
export function wrapRowFor(absoluteColumns, columns = DEFAULT_WIDTH) {
  const cols = Math.max(1, Math.floor(Number(columns) || DEFAULT_WIDTH));
  const w = Math.max(0, Math.floor(Number(absoluteColumns) || 0));
  if (w <= 0) return 0;
  return Math.max(0, Math.ceil(w / cols) - 1);
}

// The complete row/column reading for the current input line and cursor.
export function composerLayout({ line = '', cursor = 0, columns = DEFAULT_WIDTH, promptCol = 0 } = {}) {
  const cols = Math.max(1, Math.floor(Number(columns) || DEFAULT_WIDTH));
  const prompt = Math.max(0, Math.floor(Number(promptCol) || 0));
  const text = String(line ?? '');
  const cur = Math.max(0, Math.min(text.length, Math.floor(Number(cursor) || 0)));
  const before = visibleLength(text.slice(0, cur));
  const lineWidth = visibleLength(text);
  const cursorAbs = prompt + before;
  const endAbs = prompt + lineWidth;
  const cursorWrapRow = wrapRowFor(cursorAbs, cols);
  const endWrapRow = wrapRowFor(endAbs, cols);
  const cursorColIdx = cursorAbs - cursorWrapRow * cols;
  const cursorColumn = cursorColIdx >= cols ? cols : cursorColIdx + 1;
  const cursorRow = 1 + cursorWrapRow;
  const endRow = 1 + endWrapRow;
  return {
    columns: cols, promptCol: prompt,
    cursorTextWidth: before, lineWidth,
    cursorWrapRow, endWrapRow,
    cursorRow, endRow,
    blockHeight: endRow + 1,
    upToTop: cursorRow,
    cursorColumn,
  };
}

// Move up from the current cursor row to the top of the composer block and
// clear from there down (which also erases any menu rows below it).
export function eraseComposerFrame({ upRows = 0 } = {}) {
  const up = Math.max(0, Math.floor(Number(upRows) || 0));
  return (up > 0 ? '\x1b[' + up + 'A' : '') + '\r\x1b[J';
}

// Draw the composer block from the top row (already cleared) and leave the
// cursor on the input cursor cell. When paletteLines are passed they are drawn
// below the input, clipped to the terminal, and the cursor is moved back up.
export function renderComposerFrame({
  promptTop = '', promptBottom = '', line = '', cursor = 0,
  columns = DEFAULT_WIDTH, paletteLines = [],
} = {}) {
  const cols = Math.max(1, Math.floor(Number(columns) || DEFAULT_WIDTH));
  const top = clipVisible(String(promptTop ?? ''), cols);
  const bottom = clipVisible(String(promptBottom ?? ''), cols);
  const promptCol = visibleLength(bottom);
  const text = String(line ?? '');
  const cur = Math.max(0, Math.min(text.length, Math.floor(Number(cursor) || 0)));
  const layout = composerLayout({ line: text, cursor: cur, columns: cols, promptCol });
  const menu = (Array.isArray(paletteLines) ? paletteLines : []).map((l) => clipVisible(String(l ?? ''), cols));
  let out = '\r' + top + '\n' + bottom + text;
  const upToCursor = layout.endRow - layout.cursorRow;
  if (upToCursor > 0) out += '\x1b[' + upToCursor + 'A';
  out += '\r';
  if (layout.cursorColumn > 1) out += '\x1b[' + (layout.cursorColumn - 1) + 'C';
  if (menu.length) {
    if (upToCursor > 0) out += '\x1b[' + upToCursor + 'B';
    out += '\r\n' + menu.join('\r\n');
    const back = layout.endRow + menu.length - layout.cursorRow;
    if (back > 0) out += '\x1b[' + back + 'A';
    out += '\r';
    if (layout.cursorColumn > 1) out += '\x1b[' + (layout.cursorColumn - 1) + 'C';
  }
  return {
    writes: out,
    layout,
    paletteRows: menu.length,
    blockHeight: layout.endRow + 1 + menu.length,
  };
}

// Count display rows a set of rendered lines occupies at a terminal width.
export function displayRows(lines, columns = DEFAULT_WIDTH) {
  const cols = Math.max(1, Math.floor(Number(columns) || DEFAULT_WIDTH));
  let rows = 0;
  for (const line of (Array.isArray(lines) ? lines : [])) rows += 1 + wrapRowFor(visibleLength(line), cols);
  return rows;
}

// Any key while the menu rows are on screen must repaint through the composer
// (readline's own cursor keys do not change the line, so line equality missed them).
export function composerNeedsRedraw({ paletteRows = 0, lineChanged = false, force = false } = {}) {
  return Boolean(force) || Number(paletteRows) > 0 || Boolean(lineChanged);
}

// Up/Down while the palette is open moves the selection and restores the
// snapshot line; readline has already recalled and painted the history entry,
// so the erase is anchored to the rows that recalled line actually wrapped to.
export function paletteHistoryNav({
  key = '', recalledLine = '', recalledCursor = 0,
  snapshotLine = '', snapshotCursor = 0,
  selected = 0, offset = 0, count = 0, maxRows = PALETTE_MAX_ROWS,
  columns = DEFAULT_WIDTH, promptCol = 0,
} = {}) {
  const recalled = composerLayout({ line: recalledLine, cursor: recalledCursor, columns, promptCol });
  const restored = composerLayout({ line: snapshotLine, cursor: snapshotCursor, columns, promptCol });
  const next = movePalette(selected, offset, key === 'down' ? 1 : -1, count, maxRows);
  return {
    line: snapshotLine,
    cursor: snapshotCursor,
    selected: next.sel,
    offset: next.off,
    eraseRows: Math.max(recalled.cursorRow, restored.cursorRow),
  };
}

// What a terminal resize does to the composer. A busy turn keeps the composer
// untouched; an idle composer is rebuilt at the new width without rl.prompt(true).
export function resizeComposerPlan({ busy = false, tty = true } = {}) {
  if (!tty) return { mode: 'none' };
  if (busy) return { mode: 'refresh' };
  return { mode: 'rebuild', erase: true, setPrompt: true, syncPalette: true, resetRows: true, forceDraw: true };
}

// Ctrl+P opens the palette on '/' and saves whatever was typed; Esc restores it.
export function ctrlPEnter({ line = '', cursor = 0, savedLine = null, savedCursor = 0 } = {}) {
  if (savedLine !== null && savedLine !== undefined) {
    return { line: '/', cursor: 1, savedLine, savedCursor };
  }
  return {
    line: '/', cursor: 1,
    savedLine: String(line ?? ''),
    savedCursor: Math.max(0, Math.floor(Number(cursor) || 0)),
  };
}

export function ctrlPEscape({ savedLine = null, savedCursor = 0, currentLine = '', currentCursor = 0 } = {}) {
  if (savedLine !== null && savedLine !== undefined) {
    return {
      restored: true,
      line: String(savedLine),
      cursor: Math.max(0, Math.floor(Number(savedCursor) || 0)),
      suppressedLine: null,
    };
  }
  return { restored: false, line: currentLine, cursor: currentCursor, suppressedLine: currentLine };
}
