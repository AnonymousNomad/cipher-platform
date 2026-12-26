# WS-4 item 4 (ceiling receipt) and item 8 (terminal palette repaint) — 2026-12-23

Lane: E:\pc-manager (working tree; not committed — parent verifies and commits).
No git operation, daemon start/stop, model load, download, deletion, CipherHome write, or credential read was performed. The full suite was NOT run; targeted sets only.

## What changed

### Item 4 — reasoning-volume / output-ceiling receipt
Current tree already contained the base receipt rendering (reasoning.js `volumeLine`, main.mjs `sendTurn` reading `/api/turn` + `renderTurn` footer, app.js `appendTurn` turnvol node + `applyTurn` update). It was verified with the existing tests (below). One live-flow gap was found and fixed:

- `src/ui/desktop/app.js:834` — new `refreshTurnReceipt()`: reads `/api/turn`, and when the turn is closed and the body carries `ceiling`, updates the latest turn's `.turnvol` node with `volumeLine(ceiling)` without changing turn state. Absent ceiling -> "thinking NOT MEASURED", never a zero.
- `src/ui/desktop/app.js:980` — called after a local turn closes (`settleTurnReasoning`), so the face shows "thinking N tok of ceiling M (output O)" immediately instead of waiting for the 5 s poll. Cloud and poll paths untouched.
- Existing rendering (unchanged, verified): `src/tui/main.mjs:237-245,303` (sendTurn attaches `/api/turn.ceiling`; renderTurn footer prints `volumeLine(body.ceiling)`), `src/ui/desktop/app.js:718-719,787-789`, `src/ui/desktop/reasoning.js` `volumeLine`. No daemon field was added; only `thinking_tokens` / `ceiling_tokens` / `output_tokens` from `accountTurn` are printed.

### Item 8 — palette repaint fixes a–i
Pure row/width math and paint-plan helpers added to `src/tui/render.mjs`, wired into `src/tui/main.mjs`:

- `src/tui/render.mjs:22` `cellWidth`, `:36` `visibleLength` (display columns: CJK/emoji = 2, combining = 0, ANSI stripped), `:45` `clipVisible` (width-aware, never splits an escape or surrogate pair), `softBreakToken`/`wrap` now width-aware.
- `src/tui/render.mjs:252` `renderPalette`: adapts name/tail widths and clips every row and the hint footer to the terminal width.
- `src/tui/render.mjs:288-428`: `wrapRowFor`, `composerLayout` (a, g), `eraseComposerFrame` (c, f), `renderComposerFrame` (a, b, d, e, g), `displayRows` (b), `composerNeedsRedraw` (e), `paletteHistoryNav` (c), `resizeComposerPlan` (d), `ctrlPEnter` / `ctrlPEscape` (i).
- `src/tui/main.mjs:110` `columnsOf` / `:114` `widthOf`: actual terminal columns clamped 1..160 (was floored at 40); `:120` `createLineBuffer` / `:146` `joinPastedLines` (h).
- `src/tui/main.mjs:449` `onResize`: uses `resizeComposerPlan`; erases/rebuilds prompt + palette via `setPrompt()` + `drawComposer(true)` instead of `rl.prompt(true)` (d).
- `src/tui/main.mjs:494` `drawComposer`: anchored erase from the cursor's wrapped row, display-width cursor column, clipped palette, tracks `pal.rows`/`blockHeight`/`cursorRow` (a, b, g).
- `src/tui/main.mjs:518` `clearComposer`: erases the composer block from the top down (f).
- `src/tui/main.mjs:552` `onKeypress`: Esc restores the Ctrl+P draft via `ctrlPEscape`; Ctrl+P saves the draft via `ctrlPEnter` (i); Up/Down with palette open use `paletteHistoryNav` anchored to the recalled line's rows (c); any key while `pal.rows > 0` redraws via `composerNeedsRedraw` (e).
- `src/tui/main.mjs:740` `processLines` + `:786` `lineBuffer`: lines from one synchronous chunk submit as ONE newline-joined message (h); palette substitution only for a single line.
- `src/tui/main.mjs:796` SIGINT: clears the composer block before the farewell when the menu is open (f).

New tests (all in `E:\pc-manager\tests\`):
- `ws4-palette-repaint.test.mjs` — one scenario per sub-item a–i plus row/width math unit tests.
- `ws4-ceiling-live.test.mjs` — item 4 terminal `sendTurn` receipt attach + NOT MEASURED, and desktop live-turn receipt refresh + NOT MEASURED.
No existing test file was modified.

## Validation actually run

From `E:\pc-manager` using `E:\nodejs\node-v26.4.0-win-x64\node.exe`:

- Baseline (existing 6 relevant tests: terminal-palette, tui-mode, desktop-chat-contract, stage1-reasoning, ws4-terminal-receipt, ws4-client-receipt): **47 pass, 0 fail**.
- Fail-before (new tests against unmodified code): **16 tests, 3 pass, 13 fail**. Failing: desktop live-turn ceiling refresh; a (x2), b (x2), c, d, e, f, g (x2), h, i. The two terminal item 4 tests already passed (base feature pre-existed).
- Pass-after (same new tests): **16 pass, 0 fail**.
- Regression set 1 (terminal-client, terminal-palette, tui-mode, desktop-chat-contract, stage1-reasoning, ws4-terminal-receipt, ws4-client-receipt, terminal-cloud-selection): **85 pass, 0 fail**.
- Regression set 2 (18 test files that import `src/ui/desktop/app.js`): **75 pass, 0 fail**.
- `node --check` on `src/tui/main.mjs`, `src/tui/render.mjs`, `src/ui/desktop/app.js`, `src/ui/desktop/reasoning.js`: exit 0.

## What is NOT verified

- **The TTY paint path remains unverified in a real console.** There is no PTY harness on this machine (the audit records winpty exit 3; no real TTY capture was taken). The item 8 fixes are covered by unit tests of the pure row/width math, paint-plan helpers, and control-sequence strings ONLY. No claim is made that the palette has been seen painting correctly in a real terminal.
- The full test suite was not run (parent runs the pre-push gate with the daemon up).
- No desktop browser/screenshot capture or live daemon interaction was performed in this lane.

## Out-of-lane findings (one line each)

- The desktop `/api/turn` ceiling belongs to the last closed local turn; cloud missions open no turnState (WS-5 item 5), so a cloud turn does not get its own ceiling receipt.
- Item 4's original terminal/face rendering and its tests (`ws4-terminal-receipt`, `ws4-client-receipt`) were already present in the working tree before this lane; only the live-close desktop refresh was missing.
- The item 8 helpers keep `promptLines`/`box` MIN_WIDTH=40 for boxed content; the composer frame now clips prompt rows to actual terminal columns, but boxed replies at <40 columns still render 40 wide (out of this item's palette repaint scope).
