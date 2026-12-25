// THEME CONTRACT - the face CSS and the TUI palette are one palette.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE } from '../src/tui/theme.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'design-instrument.css'), 'utf8');
const root = /:root\{([\s\S]*?)\}/.exec(css)[1];
const token = (name) => { const m = new RegExp('--' + name + ':\\s*([^;]+);').exec(root); return m ? m[1].trim().toLowerCase() : null; };

test('the face tokens equal the TUI palette', () => {
  assert.equal(token('blue'), PALETTE.blue.toLowerCase());
  assert.equal(token('pink'), PALETTE.pink.toLowerCase());
  assert.equal(token('green'), PALETTE.green.toLowerCase());
  assert.equal(token('ink'), PALETTE.ink.toLowerCase());
  assert.equal(token('mute'), PALETTE.mute.toLowerCase());
  assert.equal(token('dim'), PALETTE.dim.toLowerCase());
  assert.equal(token('bad'), PALETTE.bad.toLowerCase());
});

test('the old accent names survive only as aliases', () => {
  assert.equal(token('cyan'), 'var(--blue)');
  assert.equal(token('violet'), 'var(--pink)');
  assert.equal(token('copper'), 'var(--pink)');
  assert.equal(token('mint'), 'var(--blue)');
  assert.equal(token('ok'), 'var(--green)');
  assert.equal(token('warn'), 'var(--pink)');
});

test('no retired palette value survives in the face CSS', () => {
  for (const hex of ['#8f6cf8', '#d49a52', '#3fd0b0', '#3fb950', '#d9a441', '#e5484d', '#c8d0d8', '#13171b', '#171c21', '#1b2127', '#252c34']) {
    assert.equal(css.toLowerCase().includes(hex), false, hex + ' is retired and must come from a token');
  }
});

// WCAG 2.x relative luminance contrast.
function lum(hex) { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function ratio(a, b) { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
test('speech colours clear the 4.5:1 floor on the panel and the log plate', () => {
  for (const [name, hex] of [['ink', PALETTE.ink], ['blue', PALETTE.blue], ['pink', PALETTE.pink], ['green', PALETTE.green]]) {
    assert.ok(ratio(hex, '#15191e') >= 4.5, name + ' on panel ' + ratio(hex, '#15191e').toFixed(2));
    assert.ok(ratio(hex, '#0f1317') >= 4.5, name + ' on log ' + ratio(hex, '#0f1317').toFixed(2));
  }
  assert.ok(ratio('#9fdcff', '#0f1317') >= 7, 'reasoning text on the log plate');
});

test('the speaker rule: the name tells you who, the other colour is their voice', () => {
  assert.match(css, /\.tl\.op \.who\{[^}]*var\(--pink\)/);
  assert.match(css, /\.tl\.op \.say\{[^}]*var\(--green\)/);
  assert.match(css, /\.tl\.model \.who\{[^}]*var\(--green\)/);
  assert.match(css, /\.tl\.model \.say\{[^}]*var\(--pink\)/);
});

test('the reasoning trace is blue, not purple and not green', () => {
  const think = css.slice(css.indexOf('.think{'), css.indexOf('.pulse-row'));
  assert.match(think, /var\(--blue\)/);
  assert.equal(/#6a4fd0|#a78bfa|#7df0b8|#6ff0b4|#b9aef2|#cdbcff|#efe9ff|#f4efff/.test(think.toLowerCase()), false);
  assert.match(css, /\.tl \.reason\{[^}]*var\(--blue-soft\)/);
});

test('card headers carry the box lead', () => {
  assert.match(css, /\.card h2::before\{[^}]*content:"┌─\["/);
  assert.match(css, /\.card h2 span::after\{[^}]*content:"\] ─/);
  assert.match(css, /\.card::after\{[^}]*content:"└─"/);
});
