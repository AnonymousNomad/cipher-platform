# UI theme slice 1 — palette and box-line linework: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One palette across the Cipher face and TUI — charcoal surfaces, neon pink / neon blue / neon green — with the speaker rule "the name tells you who, the other colour is their voice", Parrot's box-line structure kept and extended to the card headers; layout and behaviour unchanged.

**Architecture:** `src/tui/theme.mjs` PALETTE becomes the single colour source (blue #39c5e6, pink #ff4fb8, green #3dff8f + ink/mute/dim/bad/white). The face's `design-instrument.css` `:root` mirrors it and keeps the old names (--cyan, --violet, --copper, --mint, --ok, --warn) as CSS aliases so no rule breaks. The TUI drops purple/mint; the face retires its purple reasoning card for a blue one; transcript speaker colours go to the operator's scheme. A new test file asserts the two sources agree, no retired hex survives, and the contrast floor holds.

**Tech Stack:** Node 26 zero-dependency test runner (`node --test --import ./tests/isolation.mjs`), plain CSS variables, pure string rendering in `src/tui`.

## Global Constraints

- Spec: `E:\cipher-platform\plans\2026-12-25-ui-theme-remaster-design.md` (approved ask_f1734547de4b17dc90316d84).
- No commit and no push without the operator's explicit word. A "checkpoint" step means: run the gate command and report; do not run git commit/push.
- No layout change in slice 1: card rectangles, grid columns, and DOM structure stay as they are; only colours, aliases and CSS pseudo-element glyphs change.
- Face is edited from source, never rebuilt from a picture.
- Gate for the whole slice: `Set-Location 'E:\pc-manager'; $env:CI='1'; npm test` with the daemon READY (about 4.5 min). Per-task quick gate: `& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' --test --import ./tests/isolation.mjs tests/theme-palette.test.mjs tests/terminal-client.test.mjs`.
- Palette values (verbatim): blue #39c5e6, pink #ff4fb8, green #3dff8f, bad #ff5566, plate #101317, panel #15191e, panel2 #1a1f25, line #27303a, linesoft #1d2329, ink #b9c3cd, mute #7c8794, dim #4d5762, blue-soft #9fdcff.
- The speaker rule: operator name indicator pink + operator words green; cipher name indicator green + cipher words pink; reasoning trace blue (frame blue, text #9fdcff).
- Zero new npm dependencies.

---

### Task 1: TUI palette to three neons (theme.mjs + its callers)

**Files:**
- Modify: `src/tui/theme.mjs` (PALETTE, FLOW, header comment, line ~135 wordmark colour list)
- Modify: `src/tui/render.mjs` (lines 4, 115, 119, 154, 156, 169-174)
- Modify: `src/tui/commands.mjs` (lines 280, 418, 580, 599, 617-620, 636, 647, 658, 693)
- Modify: `src/tui/main.mjs` (lines 11, 342, 363)
- Test: `tests/terminal-client.test.mjs`

**Interfaces:**
- Produces: `PALETTE = { blue, pink, green, ink, mute, dim, bad, white }` (no `purple`, no `mint`, no `ok`, no `warn`); `FLOW = [PALETTE.blue, PALETTE.pink]`; `flowAt(t)` unchanged signature.

- [ ] **Step 1: Write the failing test** — in `tests/terminal-client.test.mjs` add after the wordmark test:

```js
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
```

- [ ] **Step 2: Run it and see it fail** — `& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' --test --import ./tests/isolation.mjs tests/terminal-client.test.mjs` → FAIL (no `green`; 'purple' in PALETTE).

- [ ] **Step 3: Implement** — `src/tui/theme.mjs`:

```js
export const PALETTE = Object.freeze({
  blue: '#39c5e6',   // neon blue  - structure and the machine's working: frames, prompt, paths, reasoning
  pink: '#ff4fb8',   // neon pink  - Cipher's voice and attention: the wordmark end, highlights, the prompt mark
  green: '#3dff8f',  // neon green - the operator's voice and OK: ready, success
  ink: '#b9c3cd',
  mute: '#78838f',
  dim: '#4d5762',
  bad: '#ff5566',
  white: '#e8f2f8',
});
const FLOW = [PALETTE.blue, PALETTE.pink];
```
Replace the wordmark colour list `['blue','purple','pink','blue','purple','pink']` (theme.mjs:135 and render.mjs:115) with `['blue','pink','blue','pink','blue','pink']`. In render.mjs: 119 `'purple'`→`'blue'`; 154 stateColor: cloud ? `'pink'` : READY `'green'` : OFFLINE/UNREACHABLE `'bad'` : `'pink'`; 156 modeColor: plan `'pink'`, talk `'blue'`, build `'blue'`; 169-174: identity `paint(mode,'green','['+identity+']')`, cwd `paint(mode,'blue','['+short+']')`. In commands.mjs every `accent: 'purple'`→`'pink'`, every `paint(mode,'purple'`→`paint(mode,'blue'`, and the reasoning text `paint(mode,'mint', l)`→`paint(mode,'blue', l)`. In main.mjs: 342 frame `'blue'` accent `'pink'`; 363 `'purple'`→`'blue'`; comment line 11 reworded to "neon blue/pink/green". Update the stale comments in theme.mjs/render.mjs. Any `'ok'`/`'warn'` paint call in the TUI becomes `'green'`/`'pink'` (grep: `Select-String -Path src\tui\*.mjs -Pattern "'ok'|'warn'|'purple'|'mint'"`).

- [ ] **Step 4: Run the test again** → PASS; also run the two quick-gate files.

- [ ] **Step 5: Checkpoint** — report the test output; no commit.

---

### Task 2: Face tokens, aliases, literal-hex audit, and the palette-parity test

**Files:**
- Modify: `src/ui/desktop/design-instrument.css` (:root block lines 1-6; literal palette hexes across the file)
- Modify: `src/ui/desktop/design-cloud-ui.css` (only if it carries palette hexes; it uses #0f1317/#141a1f — switch to var(--plate)/var(--panel))
- Test: create `tests/theme-palette.test.mjs`

**Interfaces:**
- Produces: tokens `--plate --panel --panel2 --line --linesoft --ink --mute --dim --pink --blue --green --blue-soft --bad`; aliases `--cyan:var(--blue); --violet:var(--pink); --copper:var(--pink); --mint:var(--blue); --ok:var(--green); --warn:var(--pink);`.

- [ ] **Step 1: Write the failing test** — create `tests/theme-palette.test.mjs`:

```js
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
  for (const hex of ['#8f6cf8', '#d49a52', '#3fd0b0', '#3fb950', '#d9a441', '#e5484d', '#c8d0d8', '#13171b', '#171c21', '#1b2127', '#252c34', '#1d2329']) {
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
```

- [ ] **Step 2: Run it** → FAIL (no `--blue`, no `--green`, old hexes present).

- [ ] **Step 3: Implement** — replace `:root` lines 1-6 of `design-instrument.css` with:

```css
:root{
  --plate:#101317; --panel:#15191e; --panel2:#1a1f25; --line:#27303a; --linesoft:#1d2329;
  --ink:#b9c3cd; --mute:#7c8794; --dim:#4d5762;
  /* THREE NEONS - the name tells you who, the other colour is their voice. */
  --pink:#ff4fb8; --blue:#39c5e6; --green:#3dff8f; --blue-soft:#9fdcff; --bad:#ff5566;
  /* old names stay as aliases so every existing rule keeps working */
  --cyan:var(--blue); --violet:var(--pink); --copper:var(--pink); --mint:var(--blue); --ok:var(--green); --warn:var(--pink);
  --label:"Bahnschrift","DIN Alternate","Segoe UI",system-ui,sans-serif;
  --mono:ui-monospace,"Cascadia Mono",Consolas,"Courier New",monospace;
}
```
Then audit the rest of the file: `Select-String -Path 'src\ui\desktop\design-instrument.css' -Pattern '#[0-9a-fA-F]{3,8}'`. Replace every literal that is a palette value with its token: #13171b/#0f1317→var(--plate); #171c21/#141a1f/#14191e→var(--panel); #1b2127/#191e24/#1b2229/#1b1b22→var(--panel2); #191e24/#14191e in `.card` gradient→var(--panel2),var(--panel); #c8d0d8→var(--ink); #78838f→var(--mute); #4d5762→var(--dim); #3fb950/#8ff0c0→var(--green); #e5484d→var(--bad); #8f6cf8/#d49a52/#d9a441→var(--pink); #39c5e6/#3fd0b0→var(--blue); lavender text colours (#a99cf0, #b9aef2, #b3a6f4, #cdbcff, #efe9ff, #f4efff, #e3b778, #7fd6ee) → the nearest token (ink, blue-soft, blue, pink) chosen by role. Leave rgba() shadows/gradients alone except the ones replaced in Task 4. Also `design-cloud-ui.css`: #0f1317→var(--plate), #141a1f→var(--panel).

- [ ] **Step 4: Run the test** → PASS for this file (Task 3-5 assertions not yet added).

- [ ] **Step 5: Checkpoint** — report; no commit.

---

### Task 3: Speaker colours in the face transcript

**Files:**
- Modify: `src/ui/desktop/design-instrument.css` lines 79-80
- Test: `tests/theme-palette.test.mjs` (add)

- [ ] **Step 1: Add the failing assertions:**

```js
test('the speaker rule: the name tells you who, the other colour is their voice', () => {
  assert.match(css, /\.tl\.op \.who\{[^}]*var\(--pink\)/);
  assert.match(css, /\.tl\.op \.say\{[^}]*var\(--green\)/);
  assert.match(css, /\.tl\.model \.who\{[^}]*var\(--green\)/);
  assert.match(css, /\.tl\.model \.say\{[^}]*var\(--pink\)/);
});
```

- [ ] **Step 2: Run it** → FAIL.

- [ ] **Step 3: Implement** — replace lines 79-80:

```css
.tl.op .who{color:var(--pink);white-space:pre}
.tl.model .who{color:var(--green);white-space:pre}
.tl.op .say{color:var(--green)}
.tl.model .say{color:var(--pink)}
.tl .say{white-space:pre-wrap;word-break:break-word}
```
(keep the existing `.tl .say{white-space:pre-wrap;word-break:break-word}` rule; delete the old `.tl .who{color:var(--ok);white-space:pre}` and `.tl.model .who{color:var(--cyan)}`.)

- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 4: Reasoning trace in blue

**Files:**
- Modify: `src/ui/desktop/design-instrument.css` line 95 (`.tl .reason`) and lines 117-137 (`.think*` block)
- Test: `tests/theme-palette.test.mjs` (add)

- [ ] **Step 1: Add the failing assertions:**

```js
test('the reasoning trace is blue, not purple and not green', () => {
  const think = css.slice(css.indexOf('.think{'), css.indexOf('.pulse-row'));
  assert.match(think, /var\(--blue\)/);
  assert.equal(/#6a4fd0|#a78bfa|#7df0b8|#6ff0b4|#b9aef2|#cdbcff|#efe9ff|#f4efff/.test(think.toLowerCase()), false);
  assert.match(css, /\.tl \.reason\{[^}]*var\(--blue-soft\)/);
});
```

- [ ] **Step 2: Run it** → FAIL.

- [ ] **Step 3: Implement** — replace `.tl .reason` with:

```css
.tl .reason{margin:6px 0 0 14px;padding:8px 10px;border-left:2px solid var(--blue);background:rgba(57,197,230,.08);color:var(--blue-soft);white-space:pre-wrap}
```
Replace the `.think` block (lines 117-137) with:

```css
/* THE THINKING PROCESS CARD: blue card, pale blue writing - the machine's working,
   visibly different from the reply so reasoning and answer are never confused. */
.think{margin:0 0 8px;border:1px solid var(--blue);border-left:3px solid var(--blue);border-radius:6px;background:linear-gradient(180deg,rgba(16,52,66,.42),rgba(10,34,44,.36));box-shadow:inset 0 0 0 1px rgba(57,197,230,.22)}
.think summary{cursor:pointer;padding:8px 11px;display:flex;align-items:center;flex-wrap:wrap;gap:10px;font:600 9px/1 var(--label);letter-spacing:.2em;color:#e6f7ff;list-style:none}
.think summary::-webkit-details-marker{display:none}
.think summary::before{content:'\25B8';font-size:10px;color:var(--blue)}
.think[open] summary::before{content:'\25BE'}
.think-title{color:#eaf8ff}
.think-flow{font-family:var(--mono);font-size:10px;letter-spacing:.04em;color:var(--blue)}
.think.live .think-flow{animation:think-pulse 1.1s ease-in-out infinite}
@keyframes think-pulse{0%,100%{opacity:.45}50%{opacity:1}}
.think-meta{font-family:var(--mono);font-size:9px;letter-spacing:.06em;color:var(--blue-soft)}
.think-info{margin-left:auto;font-family:var(--mono);font-size:9px;letter-spacing:.04em;color:var(--blue-soft)}
.think-text{margin:0 8px 8px 11px;padding:8px 10px;max-height:180px;overflow:auto;background:rgba(8,24,32,.55);border:1px solid rgba(57,197,230,.28);border-radius:4px;font-family:var(--mono);font-size:11px;line-height:1.55;color:var(--blue-soft);white-space:pre-wrap;word-break:break-word}
.think.expanded .think-text{max-height:none;overflow:visible}
.think-text.think-none{font-style:italic}
.think-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 8px 8px 11px}
.think-foot{font-family:var(--mono);font-size:9px;letter-spacing:.04em;color:var(--blue-soft)}
@media (prefers-reduced-motion: reduce){.think.live .think-flow{animation:none}}
```

- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 5: Card headers as box leads

**Files:**
- Modify: `src/ui/desktop/design-instrument.css` (the `.card h2` / `.edge-*` rules at lines 44-46)
- Test: `tests/theme-palette.test.mjs` (add)

- [ ] **Step 1: Add the failing assertions:**

```js
test('card headers carry the box lead', () => {
  assert.match(css, /\.card h2::before\{[^}]*content:"┌─\["/);
  assert.match(css, /\.card h2 span::after\{[^}]*content:"\]"/);
  assert.match(css, /\.card::after\{[^}]*content:"└─"/);
});
```

- [ ] **Step 2: Run it** → FAIL.

- [ ] **Step 3: Implement** — after the existing `.card h2` and `.card h2 code` rules add:

```css
.card h2::before{content:"┌─[";font-family:var(--mono);font-weight:400;letter-spacing:0;color:var(--blue);margin-right:6px}
.card h2 span::after{content:"]";font-family:var(--mono);font-weight:400;letter-spacing:0;color:var(--blue)}
.card h2 code::before{content:"──── ";font-family:var(--mono);letter-spacing:0;color:var(--line)}
.card::after{content:"└─";position:absolute;left:8px;bottom:1px;font-family:var(--mono);font-size:9px;line-height:1;color:var(--blue);opacity:.55;pointer-events:none}
```
Change `.edge-violet h2 span{...} .edge-cyan h2 span{...} .edge-copper h2 span{...}` to one rule `.card h2 span{color:var(--ink)}` (titles are chrome; the box glyphs carry the blue). Keep `.card h2 code` as is (dim).

- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 6: TUI prompt glyphs unified to the Parrot form

**Files:**
- Modify: `src/tui/render.mjs` `promptLines` lines 168-174
- Test: `tests/terminal-client.test.mjs` lines 94-98

**Interfaces:**
- Produces: `promptLines(mode, {...})` → top line starting `┌─[cipher/<model>]─[<cwd>]`, bottom line `└──╼ $ `.

- [ ] **Step 1: Update the pinning test** (lines 94-98) to:

```js
  const [top, bottom] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'LFM3-Omni 2B', engine: 'READY', width: 80, model: 'LFM3-Omni-2B.gguf' });
  assert.match(top, /^┌─\[cipher\/LFM3-Omni-2B\.gguf\]─\[E:\/pc-manager\]/);
  assert.match(top, /● READY/);
  assert.equal(bottom, '└──╼ $ ');
```

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement** — in render.mjs `promptLines` lines 168-174:

```js
  const leftPlain = '┌─[' + identity + ']─[' + short + ']';
  const left = paint(mode, 'blue', '┌─') + paint(mode, 'green', '[' + identity + ']') + paint(mode, 'dim', '─') + paint(mode, 'blue', '[' + short + ']');
  const used = visibleLength(leftPlain) + 1 + visibleLength(rightPlain);
  const fill = Math.max(2, w - used);
  const top = left + paint(mode, 'dim', '─'.repeat(fill)) + ' ' + state;
  const bottom = paint(mode, 'blue', '└─') + paint(mode, 'blue', '─') + paint(mode, 'pink', '╼') + ' ' + paint(mode, 'pink', '$') + ' ';
  return [top, bottom];
```
(bottom renders `└──╼ $` with the frame blue and the arrow/$ pink; the trailing space after $ is kept.)

- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 7: Rendered proof and the gate

**Files:**
- Create (scratch, not the repo): `E:\cipher-platform\scratch\capture-theme.mjs`
- Evidence: `E:\cipher-platform\evidence\face-20261225\theme-before.png`, `theme-after.png`, `tui-prompt-after.txt`
- Modify: `E:\cipher-platform\AGENT_NOTES.md` (append the checkpoint)

- [ ] **Step 1: BEFORE shot.** Take `theme-before.png` through headless Edge over CDP on the live daemon (reuse the pattern of `scratch\capture-operator-terminal.mjs`: launch Edge --headless=new --remote-debugging-port=9348, navigate `http://127.0.0.1:8741/desktop/index.html`, wait 6 s, `Page.captureScreenshot` 1656x1308, print console errors). Do this BEFORE editing (if edits already started, `git stash` is not available — the file is uncommitted; instead take the shot from a copy: run it first).
- [ ] **Step 2: AFTER shot.** Same script to `theme-after.png`; read both images and check: operator who pink / operator say green / cipher who green / cipher say pink; reasoning card blue; card headers show `┌─[ TITLE ]` and `└─`; no white speech text.
- [ ] **Step 3: TUI render.** `$env:FORCE_COLOR='1'; & 'E:/nodejs/node-v26.4.0-win-x64/node.exe' 'E:\pc-manager\src\tui\main.mjs' --check 2>&1 | Out-File -Encoding utf8 'E:\cipher-platform\evidence\face-20261225\tui-prompt-after.txt'` (or the TUI banner command used by the tests) and confirm the `┌─[cipher/...]─[...]` / `└──╼ $` glyphs and ANSI colours are present.
- [ ] **Step 4: Full gate.** `Set-Location 'E:\pc-manager'; $env:CI='1'; npm test` with the daemon READY → expect all tests pass (baseline 2,315). Record tests/pass/fail/duration.
- [ ] **Step 5: Notes.** Append the slice-1 checkpoint to `E:\cipher-platform\AGENT_NOTES.md` (append-only, UTF-8 no BOM): what changed, the tests added, the screenshots, the gate numbers; update the PARKING_LOT row for the theme remaster to "slice 1 DONE, slices 2-5 pending". No commit, no push.

## Self-review (done at write time)
- Spec coverage: palette table → Task 2; speaker rule → Task 3; reasoning blue → Task 4; box leads → Task 5; TUI glyph unification + TUI colours → Tasks 1 and 6; palette parity + contrast test → Task 2; before/after screenshots + gate → Task 7; literal-hex audit → Task 2 step 3.
- No placeholders: every step carries its code or its exact command.
- Names: `PALETTE.green`/`PALETTE.pink`/`PALETTE.blue` used consistently; tokens `--green --pink --blue --blue-soft` consistent across Tasks 2-5.
