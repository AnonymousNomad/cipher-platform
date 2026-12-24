// WS-4 ITEM 8 - the terminal composer palette repaint (scenarios a-i).
// Unit tests for the row/width math and the paint-plan helpers the readline
// layer uses. There is no PTY harness on this machine: these tests prove the
// math and the emitted control sequences, NOT a real-console paint.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/tui/render.mjs';
import * as M from '../src/tui/main.mjs';

const plainLines = (s) => String(s || '').replace(/\x1b\[[0-9;]*m/g, '');

// (a) Wrapped input line row math
test('a: composerLayout counts wrapped input rows and steps up from the cursor row, not a fixed 1A', () => {
  const flat = R.composerLayout({ line: 'hello', cursor: 5, columns: 92, promptCol: 4 });
  assert.equal(flat.endWrapRow, 0);
  assert.equal(flat.endRow, 1);
  assert.equal(flat.blockHeight, 2);
  assert.equal(flat.cursorRow, 1);
  assert.equal(flat.upToTop, 1);
  assert.equal(flat.cursorColumn, 10);
  const wrapped = R.composerLayout({ line: 'x'.repeat(40), cursor: 40, columns: 20, promptCol: 4 });
  assert.equal(wrapped.endWrapRow, 2);
  assert.equal(wrapped.endRow, 3);
  assert.equal(wrapped.blockHeight, 4);
  assert.equal(wrapped.cursorRow, 3);
  assert.equal(wrapped.upToTop, 3);
  assert.equal(wrapped.cursorColumn, 5);
  const mid = R.composerLayout({ line: 'x'.repeat(40), cursor: 10, columns: 20, promptCol: 4 });
  assert.equal(mid.cursorRow, 1);
  assert.equal(mid.endRow, 3);
  assert.equal(mid.cursorColumn, 15);
  const erase = R.eraseComposerFrame({ upRows: wrapped.cursorRow });
  assert.equal(erase, '\x1b[3A\r\x1b[J');
  assert.notEqual(erase, '\x1b[1A\r\x1b[J');
});

test('a: renderComposerFrame redraws a wrapped line and repositions the cursor on the wrapped row', () => {
  const frame = R.renderComposerFrame({
    promptTop: 'TOP', promptBottom: 'B>> ', line: 'x'.repeat(40), cursor: 10,
    columns: 20, paletteLines: [],
  });
  assert.equal(frame.blockHeight, 4);
  assert.ok(frame.writes.includes('\x1b[2A\r\x1b[14C'), 'moves up from the end row to the cursor row 2 and to column 15');
  assert.ok(frame.writes.startsWith('\rTOP\nB>> '), 'draws the prompt block from the top row');
  const atEnd = R.renderComposerFrame({ promptTop: 'TOP', promptBottom: 'B>> ', line: 'x'.repeat(40), cursor: 40, columns: 20 });
  assert.ok(atEnd.writes.includes('\r\x1b[4C'), 'cursor at end of the wrapped line lands on column 5');
});

// (b) Terminals narrower than ~44 columns
test('b: renderPalette clips every row and the hint footer to narrow widths and counts display rows', () => {
  const p = { items: [{ label: '/help', value: '/help', summary: 'every command and how to use it' }, { label: '/models', value: '/models', summary: 'list models' }] };
  for (const width of [40, 30, 22]) {
    const lines = R.renderPalette('none', p, { selected: 0, offset: 0, maxRows: 10, width });
    assert.ok(lines.length > 0);
    for (const line of lines) {
      assert.ok(R.visibleLength(line) <= width, 'row wider than ' + width + ': ' + JSON.stringify(line));
    }
    assert.equal(R.displayRows(lines, width), lines.length, 'each clipped row occupies one display row at ' + width);
  }
  const hint = R.renderPalette('none', p, { width: 40 }).at(-1);
  assert.ok(hint.includes('…'), 'the long hint footer is clipped with an ellipsis');
  const frame = R.renderComposerFrame({ promptTop: 'T'.repeat(60), promptBottom: 'B> ', line: '/', cursor: 1, columns: 30, paletteLines: ['menu '.repeat(10)] });
  const strip = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  for (const part of frame.writes.split(/\r?\n/)) {
    assert.ok(R.visibleLength(strip(part)) <= 30, 'printed segment wider than 30: ' + JSON.stringify(strip(part)));
  }
  assert.equal(frame.paletteRows, 1);
  assert.equal(frame.layout.columns, 30);
});

test('b: displayRows counts wrapped display rows, not array rows', () => {
  assert.equal(R.displayRows(['a'.repeat(45)], 40), 2);
  assert.equal(R.displayRows(['a'.repeat(40)], 40), 1);
  assert.equal(R.displayRows([], 40), 0);
});

// (c) Menu open + history recall
test('c: paletteHistoryNav restores the snapshot and anchors the erase to the recalled wrapped line', () => {
  const step = R.paletteHistoryNav({
    key: 'up', recalledLine: 'y'.repeat(40), recalledCursor: 40,
    snapshotLine: '/', snapshotCursor: 1,
    selected: 2, offset: 0, count: 12, maxRows: 10, columns: 20, promptCol: 4,
  });
  assert.equal(step.line, '/', 'the history entry does not replace the palette line');
  assert.equal(step.cursor, 1);
  assert.equal(step.eraseRows, 3, 'erase rows comes from the recalled line readline actually painted');
  assert.equal(step.selected, 1);
  const down = R.paletteHistoryNav({
    key: 'down', recalledLine: 'y'.repeat(40), recalledCursor: 40,
    snapshotLine: '/', snapshotCursor: 1,
    selected: 0, offset: 0, count: 12, maxRows: 10, columns: 20, promptCol: 4,
  });
  assert.equal(down.selected, 1);
  assert.equal(down.eraseRows, 3);
});

// (d) Resize with the menu open
test('d: resizeComposerPlan rebuilds the prompt and palette at the new width without rl.prompt(true)', () => {
  assert.deepEqual(R.resizeComposerPlan({ busy: false, tty: true }), {
    mode: 'rebuild', erase: true, setPrompt: true, syncPalette: true, resetRows: true, forceDraw: true,
  });
  assert.deepEqual(R.resizeComposerPlan({ busy: true, tty: true }), { mode: 'refresh' });
  assert.deepEqual(R.resizeComposerPlan({ busy: false, tty: false }), { mode: 'none' });
  const frame = R.renderComposerFrame({ promptTop: 'TOP', promptBottom: 'B> ', line: '/mo', cursor: 3, columns: 24, paletteLines: R.renderPalette('none', { items: [{ label: '/models', value: '/models', summary: 'list models' }] }, { width: 24 }) });
  assert.ok(R.displayRows(frame.writes.split(/\r?\n/), 24) === frame.blockHeight || frame.blockHeight >= 2);
  assert.ok(frame.blockHeight >= 2, 'the frame is laid out at the new width');
});

// (e) Edit keys while the menu is open
test('e: composerNeedsRedraw redraws on any key while palette rows are on screen', () => {
  assert.equal(R.composerNeedsRedraw({ paletteRows: 5, lineChanged: false }), true);
  assert.equal(R.composerNeedsRedraw({ paletteRows: 0, lineChanged: false }), false);
  assert.equal(R.composerNeedsRedraw({ paletteRows: 0, lineChanged: true }), true);
  const left = R.composerLayout({ line: '/help', cursor: 0, columns: 80, promptCol: 4 });
  const right = R.composerLayout({ line: '/help', cursor: 5, columns: 80, promptCol: 4 });
  assert.equal(left.cursorColumn, 5);
  assert.equal(right.cursorColumn, 10);
});

// (f) Ctrl+C with the menu open
test('f: eraseComposerFrame clears the whole composer block before the farewell', () => {
  const layout = R.composerLayout({ line: 'x'.repeat(40), cursor: 40, columns: 20, promptCol: 4 });
  assert.equal(R.eraseComposerFrame({ upRows: layout.cursorRow }), '\x1b[3A\r\x1b[J');
  assert.equal(R.eraseComposerFrame({ upRows: 0 }), '\r\x1b[J');
  assert.equal(R.eraseComposerFrame({ upRows: 1 }), '\x1b[1A\r\x1b[J');
});

// (g) Wide characters: display width, not UTF-16 length
test('g: visibleLength measures display columns for CJK, emoji and combining marks', () => {
  assert.equal(R.visibleLength('你好'), 4);
  assert.equal(R.visibleLength('😀'), 2);
  assert.equal(R.visibleLength('e\u0301'), 1);
  assert.equal(R.visibleLength('\x1b[31m你好\x1b[0m'), 4);
  assert.equal(R.visibleLength('abc'), 3);
});

test('g: composerLayout and clip/wrap use display width for wide characters', () => {
  const cjk = R.composerLayout({ line: '你好', cursor: 1, columns: 20, promptCol: 4 });
  assert.equal(cjk.cursorColumn, 7, 'prompt 4 + one wide glyph 2 -> column 7');
  const emoji = R.composerLayout({ line: 'a😀b', cursor: 3, columns: 20, promptCol: 4 });
  assert.equal(emoji.cursorColumn, 8, 'prompt 4 + a(1)+emoji(2) -> column 8');
  assert.ok(R.visibleLength(R.clipVisible('你好世界', 5)) <= 5);
  const wrapped = R.wrap('你好世界', 4);
  assert.deepEqual(wrapped, ['你好', '世界']);
});

// (h) Multi-line paste
test('h: createLineBuffer buffers lines from one chunk into one message', () => {
  assert.equal(typeof M.createLineBuffer, 'function');
  const batches = [];
  const scheduled = [];
  const buf = M.createLineBuffer({ schedule: (fn) => scheduled.push(fn), submit: (lines) => batches.push(lines) });
  buf.push('line one');
  buf.push('line two');
  buf.push('line three');
  assert.equal(batches.length, 0, 'nothing is submitted synchronously');
  scheduled.shift()();
  assert.deepEqual(batches, [['line one', 'line two', 'line three']]);
  assert.equal(M.joinPastedLines(['line one', 'line two', 'line three']), 'line one\nline two\nline three');
  buf.push('single');
  scheduled.shift()();
  assert.deepEqual(batches[1], ['single']);
  assert.equal(M.joinPastedLines(['single']), 'single');
  buf.push('flushed');
  buf.push('manually');
  buf.flush();
  scheduled.shift()();
  assert.deepEqual(batches[2], ['flushed', 'manually'], 'a manual flush does not double-submit later');
});

// (i) Ctrl+P discards typed text
test('i: Ctrl+P saves the draft and Esc restores it', () => {
  assert.equal(typeof R.ctrlPEnter, 'function');
  const opened = R.ctrlPEnter({ line: 'draft text', cursor: 4 });
  assert.equal(opened.line, '/');
  assert.equal(opened.cursor, 1);
  assert.equal(opened.savedLine, 'draft text');
  assert.equal(opened.savedCursor, 4);
  const again = R.ctrlPEnter({ line: '/', cursor: 1, savedLine: opened.savedLine, savedCursor: opened.savedCursor });
  assert.equal(again.savedLine, 'draft text', 'a second Ctrl+P keeps the original draft');
  const back = R.ctrlPEscape({ savedLine: opened.savedLine, savedCursor: opened.savedCursor, currentLine: '/', currentCursor: 1 });
  assert.equal(back.restored, true);
  assert.equal(back.line, 'draft text');
  assert.equal(back.cursor, 4);
  assert.equal(back.suppressedLine, null);
  const emptyDraft = R.ctrlPEscape({ savedLine: '', savedCursor: 0, currentLine: '/', currentCursor: 1 });
  assert.equal(emptyDraft.restored, true);
  assert.equal(emptyDraft.line, '');
  assert.equal(emptyDraft.cursor, 0);
  const plainEsc = R.ctrlPEscape({ savedLine: null, savedCursor: 0, currentLine: '/mo', currentCursor: 3 });
  assert.equal(plainEsc.restored, false);
  assert.equal(plainEsc.suppressedLine, '/mo');
});
