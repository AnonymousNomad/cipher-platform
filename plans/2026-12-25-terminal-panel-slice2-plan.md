# Terminal panel (slice 2) — AGENT feed with vendored xterm.js: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.
> Spec: `plans/2026-12-25-ui-theme-remaster-design.md` section 8 item 2. Choices approved (ask_d07095203b495e12726335a6): vendor xterm.js; right-rail tab; the operator's own terminals never readable by the model (slice 3).

**Goal:** the right rail gains a STATUS | TERMINAL tab strip; TERMINAL shows the model's terminal runs (command, cwd, layer, exit, ms, output) in a read-only xterm.js view fed from a durable run record. One composer stays; no new input box.

**Architecture:** every `terminal_execute` run is recorded by `src/workstation/v0/terminal-runs.mjs` (append-only `CIPHER_HOME/state/terminal/runs.jsonl`, full output to `state/terminal/logs/run-<id>.log`, bounded index). `GET /api/terminal/runs?after=<seq>` (operator-only by the API wrapper) returns new runs. `src/ui/desktop/terminal-panel.js` imports the vendored xterm 6.0.0 ESM build and writes each run as a box-lead block; the palette comes from the TUI palette (parity-tested).

## Global Constraints
- No commit and no push without the operator's explicit word. "keep on building verifying shipping debugging hardening" is not treated as settled permission: ask one short question before any git commit or push to origin.
- Zero npm dependencies: xterm.js is vendored as static files with a manifest (version 6.0.0, MIT, sha256 recorded).
- No repo edit during a gate run. Daemon restart after `server.mjs` changes.
- Gate: `Set-Location 'E:\pc-manager'; $env:CI='1'; npm test` with the daemon READY (~4.5 min). Quick gate per task: `node --test --import ./tests/isolation.mjs tests/terminal-panel.test.mjs` (+ `tests/theme-palette.test.mjs`).
- Evidence: `evidence\face-20261225\terminal-panel-after.png`, `tests\terminal-panel.test.mjs`, notes checkpoint.

---

### Task 1: the run record (`src/workstation/v0/terminal-runs.mjs`) and the recorder

**Files:** create `src/workstation/v0/terminal-runs.mjs`; modify `src/workstation/v0/terminal.mjs` (wrap `execute`); test `tests/terminal-panel.test.mjs`.

**Interfaces:**
- `TERMINAL_RUNS_SCHEMA = 'cipher-terminal-run/1'`; `MAX_RUN_LINES = 200`; `TAIL_CHARS = 4096`.
- `recordTerminalRun({ argv, env, cwd, layer, code, ms, timed_out, error, stdout, stderr }) → { id, seq, run } | null` (never throws to the caller).
- `listTerminalRuns({ after = 0, limit = 50 } = {}) → { schema:'cipher-terminal-runs/1', runs: [ { seq, id, at, argv, cwd, layer, code, ms, timed_out, error, out_tail, out_bytes, truncated, log } ], last_seq }`. `seq` is a MONOTONIC counter persisted inside each record (`last stored seq + 1`), never a line index: pruning keeps the kept records' seq values, so a client cursor stays valid across a prune. `last_seq` = the last RETURNED run's seq, or (when nothing is returned) the highest seq stored; the feed advances `after` only to the last returned run's seq.

Code (terminal-runs.mjs):
```js
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from '../../home.mjs';

export const TERMINAL_RUNS_SCHEMA = 'cipher-terminal-run/1';
export const MAX_RUN_LINES = 200;
export const TAIL_CHARS = 4096;
const dir = () => { const d = path.resolve(homePath('state', 'terminal')); fs.mkdirSync(path.join(d, 'logs'), { recursive: true }); return d; };
const file = () => path.join(dir(), 'runs.jsonl');
const readLines = () => { try { return fs.readFileSync(file(), 'utf8').split(/\r?\n/).filter(Boolean); } catch { return []; } };
const tail = (s, n) => (s.length <= n ? s : s.slice(s.length - n));

export function recordTerminalRun(entry = {}) {
  try {
    const d = dir();
    const id = 'run-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
    const out = String(entry.stdout ?? ''); const err = String(entry.stderr ?? '');
    const combined = out + (err ? (out ? '\n' : '') + '--- stderr ---\n' + err : '');
    let log = null;
    if (combined.length) { try { fs.writeFileSync(path.join(d, 'logs', id + '.log'), combined, 'utf8'); log = 'state/terminal/logs/' + id + '.log'; } catch { log = null; } }
    const run = { schema: TERMINAL_RUNS_SCHEMA, id, at: new Date().toISOString(), argv: Array.isArray(entry.argv) ? entry.argv.map(String) : [], env: entry.env || null,
      cwd: entry.cwd || null, layer: entry.layer || 'host', code: typeof entry.code === 'number' ? entry.code : null, ms: typeof entry.ms === 'number' ? entry.ms : null,
      timed_out: entry.timed_out === true, error: entry.error ? String(entry.error) : null, out_bytes: combined.length, out_tail: tail(combined, TAIL_CHARS), truncated: combined.length > TAIL_CHARS, log };
    const lines = readLines();
    let lastStored = 0; try { lastStored = Number(JSON.parse(lines[lines.length - 1] || '{}').seq) || 0; } catch { lastStored = 0; }
    run.seq = lastStored + 1;
    lines.push(JSON.stringify(run));
    let keep = lines;
    if (lines.length > MAX_RUN_LINES) {
      keep = lines.slice(lines.length - Math.floor(MAX_RUN_LINES / 2));
      const kept = new Set(keep.map((l) => { try { return JSON.parse(l).id; } catch { return null; } }));
      for (const f of fs.readdirSync(path.join(d, 'logs'))) { const rid = f.replace(/\.log$/, ''); if (!kept.has(rid)) { try { fs.unlinkSync(path.join(d, 'logs', f)); } catch {} } }
    }
    fs.writeFileSync(file(), keep.join('\n') + '\n', 'utf8');
    return { id, seq: run.seq, run };
  } catch { return null; }
}

export function listTerminalRuns({ after = 0, limit = 50 } = {}) {
  const lines = readLines(); const runs = []; let highest = 0;
  for (const line of lines) {
    let r; try { r = JSON.parse(line); } catch { continue; /* a torn line is skipped, never fatal */ }
    if (!r || !r.id || typeof r.seq !== 'number') continue;
    if (r.seq > highest) highest = r.seq;
    if (r.seq > after && runs.length < limit) runs.push({ ...r });
  }
  return { schema: 'cipher-terminal-runs/1', runs, last_seq: runs.length ? runs[runs.length - 1].seq : highest };
}
```

`terminal.mjs`: rename the existing exported `execute` to `executeUnrecorded` (internal) and export a wrapper:
```js
export async function execute(args = {}) {
  const r = await executeUnrecorded(args);
  if (r && r.spawned !== false) {
    try { recordTerminalRun({ argv: r.argv || args.argv || [], env: args.env, cwd: args.cwd, layer: r.layer, code: r.code, ms: r.ms, timed_out: r.timedOut === true, error: r.error || null, stdout: r.stdout || '', stderr: r.stderr || '' }); } catch { /* a ledger failure never changes the result */ }
  }
  return r;
}
```
(`import { recordTerminalRun } from './terminal-runs.mjs';` at the top.)

Unit test (in tests/terminal-panel.test.mjs):
```js
test('a real run is recorded, tailed, logged and served after a seq', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-runs-'));
  const r = await execute({ env: 'windows', argv: ['cmd.exe', '/d', '/c', 'echo TERM-REC-OK'], cwd: dir, timeoutMs: 20000 });
  assert.equal(r.code, 0, JSON.stringify(r));
  const first = listTerminalRuns({ after: 0 });
  const run = first.runs.at(-1);
  assert.equal(run.code, 0); assert.match(run.out_tail, /TERM-REC-OK/); assert.equal(run.layer, 'host'); assert.equal(run.truncated, false);
  assert.ok(run.log && fs.existsSync(path.join(process.env.CIPHER_HOME, run.log)), 'full output log exists');
  const next = listTerminalRuns({ after: first.last_seq });
  assert.equal(next.runs.length, 0, 'nothing new after the last returned seq');
  assert.equal(first.runs.every((x, i, a) => typeof x.seq === 'number' && (i === 0 || x.seq > a[i - 1].seq)), true, 'seq is monotonic');
  const big = await execute({ env: 'windows', argv: ['cmd.exe', '/d', '/c', 'for /L %i in (1,1,400) do @echo aaaaaaaaaaaaaaaaaaaaaaaaaaaa'], cwd: dir, timeoutMs: 20000 });
  const r2 = listTerminalRuns({ after: first.last_seq }).runs.at(-1);
  assert.equal(r2.truncated, true); assert.ok(r2.out_tail.length <= 4096); assert.ok(r2.out_bytes > 4096);
});
test('the index is bounded and old logs are pruned', () => {
  for (let i = 0; i < 230; i++) recordTerminalRun({ argv: ['cmd.exe'], stdout: 'x' + i });
  const lines = fs.readFileSync(path.join(process.env.CIPHER_HOME, 'state', 'terminal', 'runs.jsonl'), 'utf8').split('\n').filter(Boolean);
  assert.ok(lines.length <= 200, 'index bounded: ' + lines.length);
  const logs = fs.readdirSync(path.join(process.env.CIPHER_HOME, 'state', 'terminal', 'logs'));
  assert.ok(logs.length <= 200);
});
```

### Task 2: vendor xterm.js 6.0.0
**Files:** create `src/ui/desktop/vendor/xterm/xterm.mjs`, `xterm.css`, `LICENSE`, `VENDOR.md` (from `scratch/xterm-extract/package/`).
Manifest values (measured 2026-12-25): tarball sha256 `908e66e04af6c8dc6b00dd3b54de088e2e81e5ed866284fd6c2fb3c2d1c7a3f6`; xterm.mjs `b336ec65a086c056d4804b3d4c2347da5663d3f23c3f25be866467bd8857ad59` (344,970 B); xterm.css `854a7c0fb70e8b1a083c16797ab827299fb18744f5ad34f227b48337e33293c6` (7,112 B); LICENSE `b569f629d00f2626a8100df2a1798210535621e42164dfd426a6fe5aac7b0ccd`. Source `https://registry.npmjs.org/@xterm/xterm/-/xterm-6.0.0.tgz`, MIT, exports `Terminal`.
Test: files exist, sha256 matches VENDOR.md, licence is MIT.

### Task 3: route + panel module (pure parts)
`server.mjs`: `if (p === '/api/terminal/runs' && req.method === 'GET') return sendJson(res, 200, listTerminalRuns({ after: Number(q.get('after')) || 0, limit: Number(q.get('limit')) || 50 }));` + import.
`src/ui/desktop/terminal-panel.js` (no node imports):
- `export const TERMINAL_THEME = { background:'#101317', foreground:'#b9c3cd', cursor:'#ff4fb8', selectionBackground:'#27303a', blue:'#39c5e6', green:'#3dff8f', pink:'#ff4fb8', dim:'#4d5762', bad:'#ff5566', blueSoft:'#9fdcff' };`
- `export function xtermTheme()` → { background, foreground, cursor, cursorAccent:'#101317', selectionBackground:'#27303a', black:'#101317', red:'#ff5566', green:'#3dff8f', yellow:'#ff4fb8', blue:'#39c5e6', magenta:'#ff4fb8', cyan:'#9fdcff', white:'#b9c3cd', brightBlack:'#4d5762', brightRed:'#ff5566', brightGreen:'#3dff8f', brightYellow:'#ff4fb8', brightBlue:'#39c5e6', brightMagenta:'#ff4fb8', brightCyan:'#9fdcff', brightWhite:'#b9c3cd' }.
- `export function runBlock(run)` → ANSI string: header `┌─[terminal]─[<cwd>]── exit <code|not recorded> · <ms> ms · <layer>` with SGR truecolor (blue frame, green name, dim glyphs); output body from `out_tail`; error line in bad; truncation note; `└─` closing; blank line after.
- `export function createTerminalFeed({ fetchImpl = fetch, TerminalCtor, root, storage = globalThis.localStorage }) → { open, close, refresh, state }` (poll 1200 ms while open; `after` cursor; full reload on open).
Tests: runBlock fields; xtermTheme parity (every hex ∈ PALETTE values of theme.mjs + plate/panel tokens); face ids.

### Task 4: face wiring
index.html: in `<aside class="col right">`: tab strip `<div class="rail-tabs"><button type="button" class="rail-tab-btn on" id="rail-tab-status" aria-pressed="true">STATUS</button><button type="button" class="rail-tab-btn" id="rail-tab-terminal" aria-pressed="false">TERMINAL</button></div>`; wrap the six existing sections in `<div id="rail-status">`; add `<section class="card edge-cyan" id="rail-terminal" hidden><h2><span>TERMINAL</span><code>/api/terminal/runs</code></h2><p class="note" id="term-note">The model's terminal runs, newest last. One composer stays: this panel follows, it does not type.</p><div class="term-view" id="term-view"></div></section>`; head: `<link rel="stylesheet" href="/desktop/vendor/xterm/xterm.css">`; body end: `<script type="module" src="/desktop/terminal-panel.js"></script>`.
CSS (design-instrument.css): `.rail-tabs{display:flex;gap:4px}`, `.rail-tab-btn{font:600 9px/1 var(--label);letter-spacing:.2em;color:var(--mute);background:transparent;border:1px solid var(--linesoft);border-radius:2px;padding:6px 8px;cursor:pointer}`, `.rail-tab-btn.on{color:var(--ink);border-color:var(--pink)}`, `#rail-status{display:flex;flex-direction:column;gap:10px}`, `.term-view{height:560px;background:var(--plate);border:1px solid var(--linesoft);border-radius:3px;overflow:hidden}`, `.term-view .xterm{padding:6px}`.
Test: html ids/script/link present; CSS classes present.

### Task 5: live proof, gate, notes, commit, push
1. Restart daemon (server.mjs changed). 2. Run a real recorded command in the live home (scratch script importing v0 terminal execute). 3. Headless-Edge capture: open face, click `#rail-tab-terminal`, wait, assert `#rail-terminal` visible and xterm rows contain the run, screenshot `terminal-panel-after.png`, read it. 4. Full gate (`npm test`); then notes checkpoint; then commit + push through the pre-push hook (the operator's "keep on … shipping").
