// THE COMPOSER PALETTE — the contract the terminal's slash-command menu is built on.
// Pure logic only: which items apply to a line, how the selection scrolls, how
// the menu rows render. The readline wiring in main.mjs is thin on purpose.

import test from 'node:test';
import assert from 'node:assert/strict';
import { paletteFor, COMMANDS } from '../src/tui/commands.mjs';
import { renderPalette, movePalette, clampPalette, PALETTE_MAX_ROWS, visibleLength } from '../src/tui/render.mjs';

const CTX = { tiers: [{ id: 'cipher', label: 'Gemma 4 E4B Heretic' }, { id: 'glm-4.7-flash-reap-23b-a3b', label: 'GLM 4.7 Flash REAP 23B A3B' }] };

test('typing / opens the command menu with every command and a summary', () => {
  const p = paletteFor('/', CTX);
  assert.ok(p && p.kind === 'command');
  assert.equal(p.items.length, COMMANDS.length);
  assert.equal(p.items[0].label, '/help');
  assert.ok(p.items.every((i) => typeof i.summary === 'string' && i.summary.length > 3), 'every item carries its purpose');
});

test('typing filters the command list by prefix', () => {
  const p = paletteFor('/mo', CTX);
  assert.ok(p && p.items.length >= 3);
  assert.deepEqual(p.items.map((i) => i.label), ['/models', '/model', '/modelscope', '/mode']);
  assert.equal(p.items[0].value, '/models', 'a command with no args fills without a trailing space');
  assert.equal(p.items[1].value, '/model ', 'a command with args fills with a trailing space so the arg menu opens');
  assert.equal(p.items[2].value, '/modelscope ', 'the ModelScope command opens its arg menu the same way');
  assert.equal(p.items[3].value, '/mode ', 'the mode command opens its arg menu the same way');
});

test('an alias matches its command and fills the canonical line', () => {
  const p = paletteFor('/qui', CTX);
  assert.equal(p.items.length, 1);
  assert.equal(p.items[0].value, '/exit');
});

test('a command with arguments that have no value menu closes the palette', () => {
  assert.equal(paletteFor('/memory hello', CTX), null);
  assert.equal(paletteFor('/status x', CTX), null);
});

test('/model opens an argument menu of the live tiers plus cloud', () => {
  const p = paletteFor('/model ', CTX);
  assert.ok(p && p.kind === 'arg' && p.command === 'model');
  assert.deepEqual(p.items.map((i) => i.value), ['/model cipher', '/model glm-4.7-flash-reap-23b-a3b', '/model cloud']);
  const f = paletteFor('/model gl', CTX);
  assert.deepEqual(f.items.map((i) => i.label), ['glm-4.7-flash-reap-23b-a3b']);
  const t = paletteFor('/model ci', CTX);
  assert.deepEqual(t.items.map((i) => i.value), ['/model cipher']);
});

test('/thinking and /theme and /task argument menus filter', () => {
  assert.deepEqual(paletteFor('/thinking ', CTX).items.map((i) => i.value), ['/thinking on', '/thinking off']);
  assert.deepEqual(paletteFor('/thinking on', CTX).items.map((i) => i.value), ['/thinking on']);
  assert.deepEqual(paletteFor('/thinking o', CTX).items.map((i) => i.value), ['/thinking on', '/thinking off']);
  assert.deepEqual(paletteFor('/theme n', CTX).items.map((i) => i.value), ['/theme none']);
  assert.deepEqual(paletteFor('/task ', CTX).items.map((i) => i.label), ['explore', 'worker', 'verifier']);
  assert.deepEqual(paletteFor('/task v', CTX).items.map((i) => i.label), ['verifier']);
});

test('plain text, empty input and unknown commands have no palette', () => {
  assert.equal(paletteFor('hello', CTX), null);
  assert.equal(paletteFor('', CTX), null);
  assert.equal(paletteFor(' /status', CTX), null);
  assert.equal(paletteFor('/zzz', CTX), null);
});

test('a query with no matching command yields no palette', () => {
  assert.equal(paletteFor('/xyz', CTX), null);
});

test('selection moves and scrolls through a window of PALETTE_MAX_ROWS', () => {
  const count = COMMANDS.length;
  assert.deepEqual(clampPalette(0, 0, count, PALETTE_MAX_ROWS), { sel: 0, off: 0 });
  let s = movePalette(9, 0, 1, count, PALETTE_MAX_ROWS);
  assert.deepEqual(s, { sel: 10, off: 1 }, 'moving past the window scrolls it by one');
  s = movePalette(10, 1, -1, count, PALETTE_MAX_ROWS);
  assert.deepEqual(s, { sel: 9, off: 1 }, 'moving inside the scrolled window keeps the offset');
  s = movePalette(1, 1, -1, count, PALETTE_MAX_ROWS);
  assert.deepEqual(s, { sel: 0, off: 0 }, 'leaving the window upward scrolls it back');
  s = movePalette(count - 1, 0, 1, count, PALETTE_MAX_ROWS);
  assert.deepEqual(s, { sel: count - 1, off: count - PALETTE_MAX_ROWS }, 'clamps at the end');
  s = movePalette(0, 0, -1, count, PALETTE_MAX_ROWS);
  assert.equal(s.sel, 0, 'clamps at the start');
});

test('renderPalette draws a visible selection, the scroll hint and the key hints (plain mode)', () => {
  const p = paletteFor('/', CTX);
  const lines = renderPalette('none', p, { selected: 0, offset: 0, maxRows: PALETTE_MAX_ROWS, width: 92 });
  assert.equal(lines.length, PALETTE_MAX_ROWS + 1, 'ten rows plus the hint footer');
  assert.ok(lines[0].startsWith('❯ '), 'the selected row carries the marker');
  assert.ok(lines[1].startsWith('  '), 'other rows do not');
  const foot = lines[lines.length - 1];
  assert.ok(foot.includes('1–10 of ' + COMMANDS.length));
  assert.ok(foot.includes('Enter run'));
  assert.ok(foot.includes('Esc close'));
  for (const l of lines) assert.ok(visibleLength(l) <= 92, 'every menu row fits the width');
});

test('renderPalette with an offset shows the scrolled window with both more hints', () => {
  const p = paletteFor('/', CTX);
  const lines = renderPalette('none', p, { selected: 15, offset: 10, maxRows: PALETTE_MAX_ROWS, width: 92 });
  const foot = lines[lines.length - 1];
  assert.ok(foot.includes('11–20 of ' + COMMANDS.length));
  assert.ok(foot.includes('↑ more'));
  assert.ok(foot.includes('↓ more'));
  assert.ok(lines[5].startsWith('❯ '), 'the selected item is row 5 of this window');
});

test('renderPalette returns no lines for an empty palette', () => {
  assert.deepEqual(renderPalette('none', { items: [] }), []);
  assert.deepEqual(renderPalette('none', null), []);
});
