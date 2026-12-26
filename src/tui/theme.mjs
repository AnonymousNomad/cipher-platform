// THE CIPHER TERMINAL - theme.
//
// Inspired by the Parrot OS two-line box prompt (a green frame, a bold-blue
// user/host, `┌──(user@host)-[dir]` over `└─$`) and by Cipher's own desktop
// palette (neon cyan, violet and pink on a dark plate). The palette and the
// letterforms are Cipher's own; nothing is copied from another terminal's
// config.
//
// Colour is a capability, not an assumption: truecolor where the terminal
// advertises it, 256-colour otherwise, and NO escape sequences at all when
// the output is not a TTY, NO_COLOR is set, or the caller forces none.

export const PALETTE = Object.freeze({
  blue: '#39c5e6',   // neon blue  - structure: frames, borders, the prompt arrow
  pink: '#ff4fb8',   // neon pink  - identity: the wordmark, cipher, highlights
  purple: '#8f6cf8', // neon purple - paths, rails, metadata
  mint: '#3fd0b0',
  ink: '#98a2ac',
  mute: '#78838f',
  dim: '#4d5762',
  ok: '#3fb950',
  warn: '#d9a441',
  bad: '#e5484d',
  white: '#e8f2f8',
});

// The gradient flow across the wordmark: neon blue -> neon purple -> neon pink.
const FLOW = [PALETTE.blue, PALETTE.purple, PALETTE.pink];

export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  if (!Number.isFinite(n) || h.length !== 6) return { r: 200, g: 208, b: 216 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function mixHex(a, b, t) {
  const A = hexToRgb(a); const B = hexToRgb(b);
  const k = Math.min(1, Math.max(0, Number(t) || 0));
  const c = (x, y) => Math.round(x + (y - x) * k);
  return '#' + [c(A.r, B.r), c(A.g, B.g), c(A.b, B.b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// t in [0,1] -> a colour on the blue -> purple -> pink flow.
export function flowAt(t) {
  const k = Math.min(1, Math.max(0, Number(t) || 0)) * (FLOW.length - 1);
  const i = Math.min(FLOW.length - 2, Math.floor(k));
  return mixHex(FLOW[i], FLOW[i + 1], k - i);
}

// The nearest xterm-256 index for a hex colour (6x6x6 cube).
export function rgbTo256(hex) {
  const { r, g, b } = hexToRgb(hex);
  const levels = [0, 95, 135, 175, 215, 255];
  const near = (v) => { let best = 0; for (let i = 1; i < levels.length; i++) if (Math.abs(levels[i] - v) < Math.abs(levels[best] - v)) best = i; return best; };
  return 16 + 36 * near(r) + 6 * near(g) + near(b);
}

// Decide how much colour this output is allowed to carry.
export function detectColor({ stream = process.stdout, env = process.env, force = null } = {}) {
  if (force === 'none' || force === false) return 'none';
  if (force === 'truecolor' || force === '256') return force;
  if (force === true) return 'truecolor';
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return 'none';
  if (env.FORCE_COLOR === '0') return 'none';
  if (env.CIPHER_TUI_COLOR === 'none' || env.CIPHER_TUI_COLOR === '0') return 'none';
  if (env.CIPHER_TUI_COLOR === 'truecolor' || env.CIPHER_TUI_COLOR === '256') return env.CIPHER_TUI_COLOR;
  if (stream && stream.isTTY === true) {
    if (env.COLORTERM === 'truecolor' || env.COLORTERM === '24bit' || env.WT_SESSION || env.TERM_PROGRAM === 'vscode') return 'truecolor';
    return '256';
  }
  if (env.FORCE_COLOR && env.FORCE_COLOR !== '0') return 'truecolor';
  return 'none';
}

// Colour one run of text. mode 'none' returns the text untouched.
export function fg(mode, hex, text) {
  const s = String(text ?? '');
  if (mode === 'none' || !s) return s;
  if (mode === '256') return `\x1b[38;5;${rgbTo256(hex)}m${s}\x1b[39m`;
  const { r, g, b } = hexToRgb(hex);
  return `\x1b[38;2;${r};${g};${b}m${s}\x1b[39m`;
}

export function paint(mode, colorName, text) {
  const hex = PALETTE[colorName] || colorName;
  return fg(mode, hex, text);
}

export function bold(text) {
  return `\x1b[1m${text}\x1b[22m`;
}

// Bold that respects the colour capability: no escape when colour is off.
export function strong(mode, text) {
  return mode === 'none' ? String(text ?? '') : bold(String(text ?? ''));
}

export function reverse(text) {
  return `\x1b[7m${text}\x1b[27m`;
}

// The wordmark, drawn as six block letters. Each letter is padded to a fixed
// width so the six rows line up; the gradient is painted per column.
const GLYPHS = {
  C: [' ██████╗', '██╔════╝', '██║     ', '██║     ', '╚██████╗', ' ╚═════╝'],
  I: ['██╗', '██║', '██║', '██║', '██║', '╚═╝'],
  P: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔═══╝ ', '██║     ', '╚═╝     '],
  H: ['██╗  ██╗', '██║  ██║', '███████║', '██╔══██║', '██║  ██║', '╚═╝  ╚═╝'],
  E: ['███████╗', '██╔════╝', '█████╗  ', '██╔══╝  ', '███████╗', '╚══════╝'],
  R: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔══██╗', '██║  ██║', '╚═╝  ╚═╝'],
};

export const WORDMARK = 'CIPHER';
export const BANNER_WIDTH = 48;
export const BANNER = Array.from({ length: 6 }, (_, row) => WORDMARK.split('').map((ch) => GLYPHS[ch][row]).join(' '));

// Six rows of block letters in the neon flow. Spaces stay unstyled so the
// terminal's own background shows through (Parrot's terminal is transparent).
export function bannerLines(mode = 'truecolor') {
  if (mode === 'none') return BANNER.slice();
  return BANNER.map((row, r) => {
    let out = '';
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ' ') { out += ' '; continue; }
      out += fg(mode, flowAt((x / (BANNER_WIDTH - 1)) * 0.92 + r * 0.013), ch);
    }
    return out;
  });
}

// Narrow-terminal fallback: the letters on one line, each in a flow colour.
export function compactBanner(mode = 'truecolor') {
  const colors = ['blue', 'purple', 'pink', 'blue', 'purple', 'pink'];
  return WORDMARK.split('').map((ch, i) => paint(mode, colors[i], strong(mode, ch))).join(paint(mode, 'dim', ' · '));
}
