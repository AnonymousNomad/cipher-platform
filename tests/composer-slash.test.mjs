// C-1 COMPOSER CORRECTION — research-backed (opencode / ZCode / Claude Code / MiniMax Code):
// MODE is one select, compaction is automatic + /compact slash (no COMPACT button),
// STEER/QUEUE/STOP are contextual controls, the slash palette is the grammar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const { parseSlash, slashCandidates, SLASH_COMMANDS } = await import('../src/ui/desktop/slash.js');

test('slash parser: commands parse, plain text and multi-line are not commands', () => {
  assert.equal(parseSlash(''), null);
  assert.equal(parseSlash('hello /compact'), null);
  assert.equal(parseSlash('/mode\nplan'), null);
  assert.deepEqual(parseSlash('/'), { name: '', args: [], raw: '/' });
  assert.deepEqual(parseSlash('/compact'), { name: 'compact', args: [], raw: '/compact' });
  assert.deepEqual(parseSlash('/mode plan'), { name: 'mode', args: ['plan'], raw: '/mode plan' });
  assert.deepEqual(parseSlash('/MODE Talk'), { name: 'mode', args: ['Talk'], raw: '/MODE Talk' });
});

test('slash palette lists commands while the name is typed and closes once args exist', () => {
  const all = slashCandidates('/');
  assert.equal(all.active, true);
  assert.equal(all.items.length, SLASH_COMMANDS.length);
  assert.deepEqual(slashCandidates('/mo').items.map((c) => c.name), ['mode', 'model']);
  assert.deepEqual(slashCandidates('/comp').items.map((c) => c.name), ['compact']);
  assert.equal(slashCandidates('/zzz').active, false);
  assert.equal(slashCandidates('/mode plan').active, false, 'arguments close the palette; Enter executes the line');
  assert.equal(slashCandidates('plain text').active, false);
});

test('the composer ships one MODE select, no mode buttons, no COMPACT button, a slash palette', () => {
  const html = read('src/ui/desktop/index.html');
  assert.match(html, /<select[^>]*id="chat-mode"/);
  for (const value of ['build', 'plan', 'talk']) assert.match(html, new RegExp('<option value="' + value + '"'));
  for (const id of ['mode-talk', 'mode-plan', 'mode-build', 'mode-hint', 'chat-compact']) {
    assert.equal(html.includes('id="' + id + '"'), false, id + ' must be gone from the composer');
  }
  assert.match(html, /<ul class="slash-menu" id="slash-menu"[^>]*hidden/);
  const menu = html.indexOf('id="cc-model-menu"');
  const think = html.indexOf('id="thinking-toggle"');
  const local = html.indexOf('id="cc-model-local"');
  assert.ok(menu > 0 && think > menu && think < local, 'THINKING lives inside the model menu as a switch');
  assert.match(html, /<span class="live-actions" id="chat-live-actions" hidden>/);
  assert.match(html, /id="chat-stop"[^>]*hidden/);
  assert.match(html, /id="cc-ctx-inline"/);
});

test('app.js wires the select, the slash palette and hides the removed COMPACT button', () => {
  const app = read('src/ui/desktop/app.js');
  assert.match(app, /import \{ parseSlash, slashCandidates, SLASH_COMMANDS \} from '\.\/slash\.js'/);
  assert.match(app, /\$\('chat-mode'\)/);
  assert.match(app, /function paintSlashMenu\(/);
  assert.match(app, /async function executeSlash\(/);
  assert.equal(app.includes("$('chat-compact')"), false, 'the COMPACT button binding is gone');
  assert.equal(app.includes("$('mode-' +"), false, 'the mode button loop is gone');
  const css = read('src/ui/desktop/design-instrument.css');
  for (const sel of ['.composer-bar{', '.slash-menu{', '.switch-btn{', '.live-actions[hidden]', '#chat-stop[hidden]']) {
    assert.ok(css.includes(sel), 'css has ' + sel);
  }
});
