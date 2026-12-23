// THE COMPOSER MODE in the terminal client: persisted choice, Shift+Tab cycle,
// prompt badge, and the /mode command with its palette sub-menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tui-mode-'));
process.env.CIPHER_HOME = home;

const sel = await import('../src/tui/selection.mjs');
const { promptLines, visibleLength } = await import('../src/tui/render.mjs');
const { paletteFor, COMMANDS } = await import('../src/tui/commands.mjs');

test('a fresh profile boots in build mode and the cycle is build -> plan -> talk', () => {
  assert.equal(sel.readTurnMode(), 'build');
  assert.deepEqual([...sel.TUI_MODES], ['build', 'plan', 'talk']);
  assert.equal(sel.cycleTurnMode('build'), 'plan');
  assert.equal(sel.cycleTurnMode('plan'), 'talk');
  assert.equal(sel.cycleTurnMode('talk'), 'build');
  assert.equal(sel.cycleTurnMode('talk', -1), 'plan');
});

test('writeTurnMode persists the choice and readTurnMode reads it back; junk falls back to build', () => {
  assert.equal(sel.writeTurnMode('plan'), 'plan');
  assert.equal(sel.readTurnMode(), 'plan');
  assert.equal(sel.writeTurnMode('yolo'), 'build');
  assert.equal(sel.readTurnMode(), 'build');
});

test('/mode is a command with a palette sub-menu of the three modes', () => {
  const spec = COMMANDS.find((c) => c.name === 'mode');
  assert.ok(spec, '/mode must be listed in COMMANDS');
  assert.deepEqual(paletteFor('/mode ', {}).items.map((i) => i.value), ['/mode talk', '/mode plan', '/mode build']);
  assert.deepEqual(paletteFor('/mode p', {}).items.map((i) => i.label), ['plan']);
});

test('the prompt shows the mode badge and still fits the width', () => {
  const [plain] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'Gemma 4 E4B Heretic', engine: 'READY', width: 110 });
  assert.ok(!plain.includes('BUILD'), 'no badge when no mode is passed');
  const [top] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'Gemma 4 E4B Heretic', engine: 'READY', width: 110, turnMode: 'plan' });
  assert.ok(top.includes('· PLAN'), 'the mode is visible in the prompt');
  assert.ok(visibleLength(top) <= 110, 'the prompt line still fits');
});
