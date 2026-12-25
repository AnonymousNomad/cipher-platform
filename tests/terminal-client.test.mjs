// THE CIPHER TERMINAL CLIENT - contracts.
//
// What is pinned here is the behaviour an operator (or another agent in a
// terminal) relies on: the neon wordmark exists and degrades honestly, the
// prompt is the two-line box shape, the slash grammar parses and refuses
// unknown names, a one-shot message goes through /api/chat with the operator
// token and prints the daemon's own reply, and a refusal is printed as one.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE, WORDMARK, BANNER, BANNER_WIDTH, flowAt, rgbTo256, detectColor, fg, strong, bannerLines, compactBanner } from '../src/tui/theme.mjs';
import { visibleLength, clipVisible, padVisible, box, hero, promptLines, wrap, table } from '../src/tui/render.mjs';
import { COMMANDS, parseInput, suggest, formatUptime, runCommand } from '../src/tui/commands.mjs';
import { parseArgs, renderTurn } from '../src/tui/main.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(SRC, 'src', 'tui', 'main.mjs');
const NODE = process.execPath;

// ---- theme -----------------------------------------------------------------

test('the wordmark spells CIPHER in six rows and the flow runs blue to pink', () => {
  assert.equal(WORDMARK, 'CIPHER');
  assert.equal(BANNER.length, 6);
  for (const row of BANNER) assert.equal(row.length, BANNER_WIDTH, 'every banner row is one fixed width');
  assert.equal(flowAt(0).toLowerCase(), PALETTE.blue);
  assert.equal(flowAt(1).toLowerCase(), PALETTE.pink);
  const red = (hex) => parseInt(hex.slice(1, 3), 16);
  assert.ok(red(flowAt(1)) > red(flowAt(0)), 'pink is redder than blue');
  assert.ok(rgbTo256('#39c5e6') >= 16 && rgbTo256('#39c5e6') <= 255);
});

test('the palette is three neons and no removed colour name survives in the TUI', () => {
  assert.equal(PALETTE.blue.toLowerCase(), '#39c5e6');
  assert.equal(PALETTE.pink.toLowerCase(), '#ff4fb8');
  assert.equal(PALETTE.green.toLowerCase(), '#3dff8f');
  assert.equal('purple' in PALETTE, false, 'purple retires');
  assert.equal('mint' in PALETTE, false, 'mint folds into blue');
  const dir = path.join(SRC, 'src', 'tui');
  for (const f of ['render.mjs', 'commands.mjs', 'main.mjs', 'theme.mjs']) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal(/'purple'|"purple"|'mint'|"mint"|'warn'|"warn"|'ok'|"ok"/.test(text), false, f + ' still names a removed palette key');
  }
});

test('colour capability is honest about a non-TTY and NO_COLOR', () => {
  assert.equal(detectColor({ stream: {}, env: {} }), 'none');
  assert.equal(detectColor({ stream: { isTTY: true }, env: {} }), '256');
  assert.equal(detectColor({ stream: { isTTY: true }, env: { COLORTERM: 'truecolor' } }), 'truecolor');
  assert.equal(detectColor({ stream: { isTTY: true }, env: { NO_COLOR: '1' } }), 'none');
  assert.equal(detectColor({ stream: { isTTY: true }, env: { FORCE_COLOR: '0' } }), 'none');
  assert.equal(detectColor({ stream: { isTTY: true }, env: {}, force: 'none' }), 'none');
  assert.equal(detectColor({ stream: {}, env: { FORCE_COLOR: '1' } }), 'truecolor', 'FORCE_COLOR carries colour to a pipe');
});

test('fg emits truecolor or 256 codes, and nothing at all when colour is off', () => {
  assert.equal(fg('none', PALETTE.pink, 'x'), 'x');
  assert.match(fg('truecolor', PALETTE.pink, 'x'), /^\x1b\[38;2;\d+;\d+;\d+mx\x1b\[39m$/);
  assert.match(fg('256', PALETTE.blue, 'x'), /^\x1b\[38;5;\d+mx\x1b\[39m$/);
  assert.equal(strong('none', 'x'), 'x');
  assert.match(strong('truecolor', 'x'), /\x1b\[1m/);
});

test('the banner paints glyphs only, leaves spaces plain, and degrades to raw rows', () => {
  const painted = bannerLines('truecolor');
  assert.equal(painted.length, 6);
  assert.ok(painted.every((l) => l.includes('\x1b[38;2;')));
  assert.ok(painted.every((l) => !/\x1b\[38;[0-9;]*m\s+\x1b\[39m/.test(l)), 'spaces are not wrapped in colour');
  assert.deepEqual(bannerLines('none'), BANNER);
  assert.equal(visibleLength(compactBanner('none')), 6 + 5 * 3, 'C · I · P · H · E · R on one line');
});

// ---- render ----------------------------------------------------------------

test('visible length ignores escapes and clipping never cuts a code in half', () => {
  const coloured = fg('truecolor', PALETTE.blue, 'hello');
  assert.equal(visibleLength(coloured), 5);
  const cut = clipVisible(coloured + ' world', 8);
  assert.ok(visibleLength(cut) <= 8);
  assert.match(cut, /…/);
  assert.equal(clipVisible('plain', 3), 'pl…', 'no stray escape when the input had none');
  assert.equal(padVisible('ab', 4), 'ab  ');
});

test('the box has corners on every line and keeps content inside', () => {
  const lines = box('none', { title: 'T', lines: ['a'.repeat(200)], width: 48 });
  assert.equal(visibleLength(lines[0]), 48);
  assert.equal(visibleLength(lines.at(-1)), 48);
  assert.ok(lines[0].includes(' T '));
  const plain = box('none', { lines: ['x'], width: 40 });
  assert.equal(visibleLength(plain[0]), 40);
  assert.equal(visibleLength(plain[1]), 40);
  const tiny = box('none', { lines: ['x'], width: 10 });
  assert.equal(visibleLength(tiny[0]), 40, 'a box never narrows below the minimum readable width');
  for (const l of lines.slice(1, -1)) assert.equal(visibleLength(l), 48);
});

test('the prompt is the two-line box shape: frame line with state, then the dollar line', () => {
  // WS4 (2026-12-23): the identity line reads ACTOR / MODEL, cipher/<serving
  // model>, not operator@cipher; the state tag shape is unchanged.
  const [top, bottom] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'LFM3-Omni 2B', engine: 'READY', width: 80, model: 'LFM3-Omni-2B.gguf' });
  assert.match(top, /^┌─\[cipher\/LFM3-Omni-2B\.gguf\]─\[E:\/pc-manager\]/);
  assert.ok(top.includes('● READY · LFM3-Omni 2B'));
  assert.equal(visibleLength(top), 80);
  assert.equal(bottom, '└──╼ $ ');
});

test('the hero is six wordmark rows plus a build line on wide terminals, compact on narrow', () => {
  const lines = hero('none', { width: 92, version: '0.1.0', tier: 'LFM3-Omni 2B', engine: 'READY' });
  assert.ok(lines.length >= 8);
  assert.equal(lines[0], BANNER[0].trimEnd());
  assert.ok(lines.some((l) => l.includes('v0.1.0')));
  const narrow = hero('none', { width: 44 });
  assert.ok(narrow[0].includes('C') && visibleLength(narrow[0]) < 30, 'narrow terminals get the compact wordmark');
});

test('wrap keeps words whole and respects the column', () => {
  const out = wrap('one two three four five six seven eight nine ten', 12);
  for (const l of out) assert.ok(l.length <= 12);
  assert.equal(out.join(' '), 'one two three four five six seven eight nine ten');
});

test('a table pads columns to the widest cell', () => {
  const rows = table('none', { headers: ['a', 'bb'], rows: [['x', 'yyyy'], ['zzz', 'w']] });
  assert.equal(rows.length, 4);
  assert.match(rows[0], /^a\s+bb/);
});

// ---- slash grammar -----------------------------------------------------------

test('parseInput: a slash word is a command, plain text is a message, blank is empty', () => {
  assert.deepEqual(parseInput('   '), { type: 'empty', raw: '   ' });
  const m = parseInput('hello there');
  assert.equal(m.type, 'message'); assert.equal(m.text, 'hello there');
  const c = parseInput('/status');
  assert.deepEqual([c.type, c.name, c.known, c.args], ['command', 'status', true, '']);
  const a = parseInput('/model cipher');
  assert.deepEqual([a.name, a.known, a.args], ['model', true, 'cipher']);
  const u = parseInput('/nope');
  assert.deepEqual([u.type, u.known], ['command', false]);
  assert.equal(parseInput('/quit').name, 'exit', 'alias resolves to the canonical name');
  assert.equal(parseInput('/ hello').type, 'message');
});

test('every command is unique, grouped and has a summary; suggestions are prefix matches', () => {
  const names = COMMANDS.map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
  for (const c of COMMANDS) {
    assert.ok(c.summary && c.summary.length > 4, c.name + ' has a summary');
    assert.ok(['core', 'model', 'work', 'data', 'terminal'].includes(c.group), c.name + ' group');
  }
  assert.deepEqual(suggest('mo'), ['models', 'model', 'modelscope', 'mode']);
  // /stop joined the commands on 2026-12-23 (turn cancellation), so the prefix
  // match for 'st' now carries it too.
  assert.deepEqual(suggest('st'), ['status', 'steer', 'stop']);
  assert.deepEqual(suggest('/stat'), ['status']);
});

test('an unknown command is refused by name, never run', async () => {
  const out = await runCommand({ type: 'command', name: 'bogus', known: false, args: '' }, { client: {}, mode: 'none', ctx: {} });
  assert.match(out.lines.join('\n'), /unknown command \/bogus/);
});

test('formatUptime reads seconds as d/h/m/s', () => {
  assert.equal(formatUptime(45), '45s');
  assert.equal(formatUptime(125), '2m 5s');
  assert.equal(formatUptime(7200), '2h 0m');
  assert.equal(formatUptime(90000), '1d 1h 0m');
});

// ---- command handlers against a fake daemon ---------------------------------

function fakeClient(handler) {
  const calls = [];
  const call = (method) => async (pathName, body, opts = {}) => {
    calls.push({ method, pathName, body, opts });
    return handler({ method, pathName, body, opts });
  };
  return { calls, get: call('GET'), post: call('POST') };
}

test('/status prints the daemon reading and says NOT READABLE when engine is down', async () => {
  const ok = fakeClient(({ pathName }) => {
    if (pathName === '/api/status') return { ok: true, status: 200, data: { name: 'Cipher', version: '0.1.0', build: 'abc', uptime_s: 125, home: 'H', identity: { id: 'id-1', born: '2026-10-19T00:00:00Z' }, actor: { identity: 'cipher', production: true }, memory: { self: 1, operator: 2, working: 3, device: 4 }, open_tasks: 0 } };
    if (pathName === '/api/engine') return { ok: true, status: 200, data: { ready: true, system: { engine: { model: 'M.gguf', arch_family: 'lfm3', lifecycle: 'READY' }, config: { ctx_len: 8192 } }, dossier: { status: 'MEASURED', matches_serving_model: true } } };
    return { ok: false, status: 404, data: null, error: 'NOT_FOUND' };
  });
  const out = await runCommand({ type: 'command', name: 'status', args: '' }, { client: ok, mode: 'none', ctx: {}, width: 90 });
  const text = out.lines.join('\n');
  assert.match(text, /Cipher/); assert.match(text, /2m 5s/); assert.match(text, /READY · M\.gguf · lfm3 · ctx 8192/);
  const down = fakeClient(({ pathName }) => pathName === '/api/status' ? { ok: true, status: 200, data: { name: 'Cipher' } } : { ok: false, status: 0, data: null, error: 'UNREACHABLE' });
  const out2 = await runCommand({ type: 'command', name: 'status', args: '' }, { client: down, mode: 'none', ctx: {}, width: 90 });
  assert.match(out2.lines.join('\n'), /NOT READABLE/);
});

test('/model requires an id and a swap calls the swap route with tier_id only', async () => {
  const c = fakeClient(() => ({ ok: true, status: 200, data: { tiers: [{ id: 'cipher', ready: true }, { id: 'cipher-omni', ready: true }] } }));
  const out = await runCommand({ type: 'command', name: 'model', args: '' }, { client: c, mode: 'none', ctx: {} });
  assert.match(out.lines.join('\n'), /usage: \/model/);
  assert.equal(c.calls.some((x) => x.pathName === '/api/models/swap'), false);
  const ok = fakeClient(({ pathName }) => pathName === '/api/models/swap' ? { ok: true, status: 202, data: { tier: { id: 'cipher', label: 'Gemma' }, note: 'reloading' } } : { ok: false });
  const swapped = await runCommand({ type: 'command', name: 'model', args: 'cipher' }, { client: ok, mode: 'none', ctx: {} });
  assert.match(swapped.lines.join('\n'), /swapping to cipher/);
  assert.deepEqual(ok.calls[0].body, { tier_id: 'cipher' });
});

test('/approvals lists pending records; /approve decides then executes through the record own route', async () => {
  const list = fakeClient(() => ({ ok: true, status: 200, data: { pending: [{ id: 'p_1', kind: 'approval', question: 'Approve workspace_write?', capability: 'workspace_write', args_summary: 'path=a' }] } }));
  const out = await runCommand({ type: 'command', name: 'approvals', args: '' }, { client: list, mode: 'none', ctx: {}, width: 90 });
  assert.match(out.lines.join('\n'), /Approve workspace_write\?/);
  const flow = fakeClient(({ pathName }) => {
    if (pathName === '/api/pending/decide') return { ok: true, status: 200, data: { pending: { id: 'p_1', kind: 'approval', capability: 'workspace_write' } } };
    if (pathName === '/api/pending/execute') return { ok: true, status: 200, data: { ok: true, result: { ok: true } } };
    return { ok: false, status: 404, data: null, error: 'NOT_FOUND' };
  });
  const approved = await runCommand({ type: 'command', name: 'approve', args: 'p_1' }, { client: flow, mode: 'none', ctx: {} });
  assert.match(approved.lines.join('\n'), /approved and executed workspace_write/);
  assert.deepEqual(flow.calls.map((c) => c.pathName), ['/api/pending/decide', '/api/pending/execute']);
  assert.equal(flow.calls[0].body.decision, 'approved');
});

test('/steer and /queue label the delivery mode explicitly and never post a bare message', async () => {
  const c = fakeClient(() => ({ ok: true, status: 202, data: { ok: true, delivery: 'steer', detail: 'The message steers the running turn.' } }));
  const out = await runCommand({ type: 'command', name: 'steer', args: 'go left' }, { client: c, mode: 'none', ctx: {} });
  assert.deepEqual(c.calls[0].body, { message: 'go left', delivery: 'steer' });
  assert.match(out.lines.join('\n'), /steers the running turn/);
  const empty = await runCommand({ type: 'command', name: 'queue', args: '' }, { client: c, mode: 'none', ctx: {} });
  assert.match(empty.lines.join('\n'), /usage: \/queue/);
  assert.equal(c.calls.length, 1, 'an empty delivery posts nothing');
});

// ---- main: arguments and turn rendering --------------------------------------

test('parseArgs reads -p (one token), --json, --check, --color', () => {
  const a = parseArgs(['-p', 'hello world', '--json']);
  assert.equal(a.print, 'hello world'); assert.equal(a.json, true);
  const b = parseArgs(['--color=256', '/status']);
  assert.equal(b.color, '256'); assert.deepEqual(b._, ['/status']);
  assert.equal(parseArgs(['--check']).check, true);
  const d = parseArgs(['--print', 'one', '--no-color']);
  assert.equal(d.print, 'one'); assert.equal(d.color, 'none');
});

test('renderTurn prints the reply inside a panel with the turn mark as its footer', () => {
  const lines = renderTurn('none', { reply: 'pong', state: 'idle', mark: { summary: '8.7 tok/s · 2290→2 tok · ttft 3.85s · turn 4.1s', model: 'LFM3-Omni-2B-Q4_K_M.gguf' }, evidence: { status: 'MEASURED', matches_serving_model: true } }, 90);
  const text = lines.join('\n');
  assert.ok(text.includes('pong'));
  assert.ok(text.includes('CIPHER · LFM3-Omni-2B-Q4_K_M'));
  assert.ok(text.includes('8.7 tok/s'));
  assert.ok(text.includes('serving evidence MATCHES'));
});

test('renderTurn prints the model reasoning summary as a THINKING block above the answer', () => {
  const lines = renderTurn('none', { reply: 'pong', state: 'idle', reasoning_summary: 'First I considered the question, then answered.', mark: { summary: '9.0 tok/s' } }, 90);
  const text = lines.join('\n');
  assert.match(text, /THINKING PROCESS/);
  assert.match(text, /First I considered the question, then answered\./);
  assert.ok(text.indexOf('THINKING') < text.indexOf('CIPHER'), 'the thinking block sits above the answer');
  const plain = renderTurn('none', { reply: 'pong', state: 'idle', mark: { summary: '9.0 tok/s' } }, 90).join('\n');
  assert.equal(plain.includes('THINKING'), false, 'no summary -> no block');
});

test('renderTurn says NOT MEASURED when the turn carried no mark, and shows a failure', () => {
  const lines = renderTurn('none', { reply: 'no', failure: { kind: 'ENGINE_UNAVAILABLE', headline: 'engine did not answer' } }, 90);
  const text = lines.join('\n');
  assert.ok(text.includes('NOT MEASURED'));
  assert.ok(text.includes('ENGINE_UNAVAILABLE'));
});

// ---- CLI process contract -----------------------------------------------------

test('the CLI answers --version and --help without a daemon and without colour on a pipe', () => {
  const v = spawnSync(NODE, [CLI, '--version'], { encoding: 'utf8', timeout: 30000 });
  assert.equal(v.status, 0); assert.match(v.stdout, /cipher-tui \d+\.\d+\.\d+/);
  const h = spawnSync(NODE, [CLI, '--help'], { encoding: 'utf8', timeout: 30000 });
  assert.equal(h.status, 0);
  assert.match(h.stdout, /\/status/); assert.match(h.stdout, /\/approvals/);
  assert.equal(h.stdout.includes('\x1b'), false, 'a pipe gets no escape codes');
});

test('the CLI refuses an unknown command with a named error and a non-zero exit', () => {
  const r = spawnSync(NODE, [CLI, '/bogus'], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown command \/bogus/);
});

test('the CLI --no-color banner prints the block wordmark with no escapes', () => {
  const r = spawnSync(NODE, [CLI, '--banner', '--no-color'], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.includes('\x1b'), false);
  assert.ok(r.stdout.split('\n').length >= 6);
});

test('the CLI reaches a daemon it cannot see and says so honestly', () => {
  // A port with nothing on it: the client must report the refusal, not crash.
  const dead = spawnSync(NODE, [CLI, '--check', '--color=none'], { encoding: 'utf8', timeout: 30000, env: { ...process.env, CIPHER_PORT: '9', CIPHER_HOST: '127.0.0.1', CIPHER_HOME: path.join(os.tmpdir(), 'cipher-tui-no-home-' + process.pid) } });
  assert.equal(dead.status, 1);
  assert.match(dead.stdout, /daemon (OFFLINE|NOT READY|UNKNOWN)/);
});

test('a one-shot -p message goes to POST /api/chat with the operator token and prints the daemon reply', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tui-live-'));
  const token = 'b'.repeat(64);
  fs.mkdirSync(path.join(home, 'state', 'http-auth'), { recursive: true });
  fs.writeFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), token, 'utf8');
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization || null, body });
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/api/chat' && req.method === 'POST') {
        res.end(JSON.stringify({ intent: 'model', state: 'idle', reply: 'pong', mark: { summary: '9.0 tok/s · 10→1 tok', model: 'Fixture-Model.gguf' } }));
        return;
      }
      if (req.url === '/api/engine' && req.method === 'GET') {
        res.end(JSON.stringify({ ready: true, system: { engine: { model: 'Fixture.gguf', arch_family: 'lfm3', lifecycle: 'READY' }, config: { ctx_len: 1024 } } }));
        return;
      }
      if (req.url === '/api/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end(); return; }
      res.statusCode = 404; res.end('{"error":"NOT_FOUND"}');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    const run = await new Promise((resolve) => {
      const child = spawn(NODE, [CLI, '-p', 'say pong', '--json'], { env: { ...process.env, CIPHER_HOME: home, CIPHER_PORT: String(port), CIPHER_HOST: '127.0.0.1', CIPHER_TUI_COLOR: 'none' }, windowsHide: true });
      let out = ''; let err = '';
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('close', (code) => resolve({ code, out, err }));
    });
    assert.equal(run.code, 0, run.err);
    const chat = seen.find((s) => s.url === '/api/chat');
    assert.ok(chat, 'the CLI called POST /api/chat');
    assert.equal(chat.auth, 'Bearer ' + token, 'the operator token rode in the Authorization header');
    // A one-shot turn carries the composer mode too (fresh profile = build).
    assert.deepEqual(JSON.parse(chat.body), { message: 'say pong', mode: 'build' });
    const parsed = JSON.parse(run.out);
    assert.equal(parsed.reply, 'pong');
    assert.equal(parsed.mark.summary, '9.0 tok/s · 10→1 tok');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(home, { recursive: true, force: true });
  }
});
