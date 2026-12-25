// THE TERMINAL PANEL - contracts (slice 2: the AGENT feed).
//
// The model's terminal runs are recorded, tailed and served; the panel renders
// them read-only in a vendored xterm.js view; the palette comes from one place;
// the face carries the right-rail tabs and the terminal view.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execute } from '../src/workstation/v0/terminal.mjs';
import { recordTerminalRun, listTerminalRuns, MAX_RUN_LINES, TAIL_CHARS } from '../src/workstation/v0/terminal-runs.mjs';
import { TERMINAL_THEME, xtermTheme, runBlock, createTerminalFeed } from '../src/ui/desktop/terminal-panel.js';
import { PALETTE } from '../src/tui/theme.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.CIPHER_HOME;

test('a real run is recorded, tailed, logged and served after a seq', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-runs-'));
  const r = await execute({ env: 'windows', argv: ['cmd.exe', '/d', '/c', 'echo TERM-REC-OK'], cwd: dir, timeoutMs: 20000 });
  assert.equal(r.code, 0, JSON.stringify(r));
  const first = listTerminalRuns({ after: 0 });
  const run = first.runs.at(-1);
  assert.equal(run.code, 0);
  assert.match(run.out_tail, /TERM-REC-OK/);
  assert.equal(run.layer, 'host');
  assert.equal(run.truncated, false);
  assert.ok(run.log && fs.existsSync(path.join(HOME, run.log)), 'full output log exists: ' + run.log);
  assert.equal(first.runs.every((x, i, a) => typeof x.seq === 'number' && (i === 0 || x.seq > a[i - 1].seq)), true, 'seq is monotonic');
  const next = listTerminalRuns({ after: first.last_seq });
  assert.equal(next.runs.length, 0, 'nothing new after the last returned seq');
  const big = await execute({ env: 'windows', argv: ['cmd.exe', '/d', '/c', 'for /L %i in (1,1,400) do @echo aaaaaaaaaaaaaaaaaaaaaaaaaaaa'], cwd: dir, timeoutMs: 20000 });
  assert.equal(big.code, 0, JSON.stringify(big));
  const r2 = listTerminalRuns({ after: first.last_seq }).runs.at(-1);
  assert.equal(r2.truncated, true);
  assert.ok(r2.out_tail.length <= TAIL_CHARS);
  assert.ok(r2.out_bytes > TAIL_CHARS);
});

test('the index is bounded and old logs are pruned', () => {
  for (let i = 0; i < 230; i++) recordTerminalRun({ argv: ['cmd.exe'], stdout: 'x' + i });
  const lines = fs.readFileSync(path.join(HOME, 'state', 'terminal', 'runs.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean);
  assert.ok(lines.length <= MAX_RUN_LINES, 'index bounded: ' + lines.length);
  const logs = fs.readdirSync(path.join(HOME, 'state', 'terminal', 'logs'));
  assert.ok(logs.length <= MAX_RUN_LINES, 'logs bounded: ' + logs.length);
});

test('runBlock renders a box-lead header with exit, duration, layer, argv and output', () => {
  const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const ok = strip(runBlock({ argv: ['cmd.exe', '/c', 'echo hi'], cwd: 'E:/proj', layer: 'appcontainer', code: 0, ms: 12, out_tail: 'hi\n', truncated: false }));
  assert.match(ok, /^┌─\[terminal\]─\[E:\/proj\]── exit 0 · 12 ms · appcontainer/);
  assert.match(ok, /│ cmd\.exe \/c echo hi/);
  assert.match(ok, /│ hi/);
  assert.match(ok, /└─/);
  const failed = strip(runBlock({ argv: ['x'], cwd: 'E:/p', code: 2, ms: 5, timed_out: false, error: 'boom', out_tail: '' }));
  assert.match(failed, /exit 2 · 5 ms · host/);
  assert.match(failed, /│ error boom/);
  const timed = strip(runBlock({ argv: ['x'], cwd: 'E:/p', code: null, ms: 30000, timed_out: true, out_tail: '' }));
  assert.match(timed, /TIMED OUT · 30000 ms/);
  const cut = strip(runBlock({ argv: ['x'], cwd: 'E:/p', code: 0, ms: 1, out_tail: 'tail', out_bytes: 9000, truncated: true, log: 'state/terminal/logs/run-1.log' }));
  assert.match(cut, /\[tail shown: 9000 bytes total · full log state\/terminal\/logs\/run-1\.log\]/);
  const raw = runBlock({ argv: ['x'], cwd: 'E:/p', code: 1, ms: 1, out_tail: '' });
  assert.match(raw, /\x1b\[38;2;57;197;230m┌─\[/);
  assert.match(raw, /\x1b\[38;2;61;255;143mterminal/);
  assert.match(raw, /\x1b\[38;2;255;85;102mexit 1/);
});

test('the terminal theme comes from the one palette and the face tokens', () => {
  const css = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'design-instrument.css'), 'utf8');
  const root = /:root\{([\s\S]*?)\}/.exec(css)[1];
  const token = (name) => { const m = new RegExp('--' + name + ':\\s*([^;]+);').exec(root); return m ? m[1].trim().toLowerCase() : null; };
  const palette = new Map(Object.entries(PALETTE).map(([k, v]) => [v.toLowerCase(), k]));
  assert.equal(TERMINAL_THEME.plate, token('plate'));
  assert.equal(TERMINAL_THEME.plate, '#101317');
  assert.equal(TERMINAL_THEME.line, token('line'));
  assert.equal(TERMINAL_THEME.blueSoft, token('blue-soft'));
  assert.equal(TERMINAL_THEME.blue, token('blue'));
  assert.equal(TERMINAL_THEME.pink, token('pink'));
  assert.equal(TERMINAL_THEME.green, token('green'));
  assert.equal(TERMINAL_THEME.ink, token('ink'));
  assert.equal(TERMINAL_THEME.dim, token('dim'));
  assert.equal(TERMINAL_THEME.bad, token('bad'));
  for (const [k, v] of Object.entries(TERMINAL_THEME)) assert.equal(palette.has(v.toLowerCase()) || [token('plate'), token('line'), token('blue-soft')].includes(v), true, k + ' ' + v + ' must come from the shared palette or a face token');
  const t = xtermTheme();
  assert.equal(t.background, '#101317');
  assert.equal(t.foreground, PALETTE.ink);
  assert.equal(t.green, PALETTE.green);
  assert.equal(t.red, PALETTE.bad);
});

test('the feed appends only new runs, advances after to the last returned seq, and resets on open', async () => {
  const written = [];
  class FakeTerminal { constructor(opts) { this.opts = opts; } open() {} clear() { written.push('CLEAR'); } reset() {} write(s) { written.push(s); } resize() {} }
  const pages = [
    { runs: [{ seq: 3, argv: ['a'], cwd: 'x', code: 0, ms: 1, out_tail: '3' }, { seq: 4, argv: ['b'], cwd: 'x', code: 0, ms: 1, out_tail: '4' }], last_seq: 4 },
    { runs: [{ seq: 5, argv: ['c'], cwd: 'x', code: 0, ms: 1, out_tail: '5' }], last_seq: 5 },
    { runs: [], last_seq: 5 },
  ];
  const urls = [];
  const fetchImpl = async (url) => { urls.push(String(url)); const page = pages.shift() || { runs: [], last_seq: 5 }; return { status: 200, json: async () => page }; };
  const feed = createTerminalFeed({ fetchImpl, TerminalCtor: FakeTerminal, root: { clientWidth: 330 }, setTimer: () => 1, clearTimer: () => {} });
  feed.open();
  await new Promise((r) => setImmediate(r));
  assert.equal(feed.state.runs, 2);
  assert.match(urls[0], /after=0/);
  assert.equal(feed.terminal().opts.disableStdin, true, 'read-only: stdin is disabled');
  assert.equal(typeof feed.terminal().opts.linkHandler.activate, 'function', 'OSC 8 links are overridden');
  assert.equal(feed.terminal().opts.linkHandler.activate(), undefined, 'and the override opens nothing');
  await feed.refresh();
  await feed.refresh();
  assert.match(urls[1], /after=4/);
  assert.match(urls[2], /after=5/);
  assert.equal(feed.state.runs, 3);
  assert.ok(written.includes('CLEAR'), 'open resets the view');
  feed.close();
  assert.equal(feed.state.open, false);
});

test('the vendored xterm.js is pinned by hash and licence', () => {
  const dir = path.join(REPO, 'src', 'ui', 'desktop', 'vendor', 'xterm');
  const manifest = fs.readFileSync(path.join(dir, 'VENDOR.md'), 'utf8');
  for (const f of ['xterm.mjs', 'xterm.css', 'LICENSE']) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
    assert.ok(manifest.includes(hash), f + ' hash is recorded in VENDOR.md');
  }
  assert.match(manifest, /@xterm\/xterm/);
  assert.match(manifest, /6\.0\.0/);
  assert.match(manifest, /MIT/);
  assert.match(fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8'), /Permission is hereby granted/);
  assert.match(fs.readFileSync(path.join(dir, 'xterm.mjs'), 'utf8').slice(-200), /as Terminal\}/);
});

test('the face carries the right-rail tabs, the terminal view, xterm css and the panel module', () => {
  const html = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'index.html'), 'utf8');
  for (const id of ['rail-tab-status', 'rail-tab-terminal', 'rail-status', 'rail-terminal', 'term-view']) assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /href="\/desktop\/vendor\/xterm\/xterm\.css"/);
  assert.match(html, /src="\/desktop\/terminal-panel\.js"/);
  const css = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'design-instrument.css'), 'utf8');
  assert.match(css, /\.rail-tabs\{/);
  assert.match(css, /\.term-view\{/);
});
