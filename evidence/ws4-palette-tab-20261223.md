# WS-4 palette Tab defect — cause, fix, evidence (2026-12-23)

## Cause

Pressing Tab in the composer made the terminal client exit cleanly with code 0.

`node:readline` (Node v26.4.0) returns the legacy `Interface` from `node:readline`
(`readline.js:101`, `createInterface` at `readline.js:211`). That class overrides
`_tabComplete` (`readline.js:435-450`) to call the completer callback-style:

```js
this.pause();
this.completer(string, (err, value) => {
  this.resume();
  ...
  this[kTabCompleter](lastKeypressWasTab, value);
});
```

The constructor only wraps a completer passed at construction time when its
arity is not 2 (`readline.js:106-113`). `src/tui/main.mjs` assigned
`rl.completer = (line) => [hits, text]` after `createInterface`, so no wrapper
was applied. On Tab readline paused stdin, called the one-argument completer,
ignored its return value, and waited forever for a callback that never ran.
`this.resume()` therefore never executed; with stdin paused and no other
handle referenced, the event loop drained and the process exited 0 without
emitting readline `close` (matching the parent's `EXIT 0`, no `CLOSE`, empty
stderr).

## Fix

- `E:\pc-manager\src\tui\main.mjs:657-668` — `rl.completer` is now
  `(line, callback) => ...`; it always invokes the callback synchronously and
  returns `[[], line]`. The callback resumes stdin; empty completions make
  readline's `kTabCompleter` return before rewriting the line or refreshing
  the prompt, leaving Tab's fill and repaint to the existing palette keypress
  handler (`onKeypress`, main.mjs:617-628).
- `E:\pc-manager\src\tui\main.mjs:32` — removed the now-unused `suggest`
  import.
- `E:\pc-manager\tests\ws4-palette-tab.test.mjs` — new fake-TTY boundary test
  (PassThrough input + capture output with `isTTY` set) driving the real
  exported `interactive()`; it opens the palette with `/mo`, presses Tab,
  asserts the composer shows `└─$ /models`, stdin is still flowing
  (`readableFlowing === true`), and a subsequent `z` key reaches the composer
  (`└─$ /modelsz`). No real console is needed; `render.mjs` was not changed.

## Fail-before / pass-after

Node: `E:\nodejs\node-v26.4.0-win-x64\node.exe` (v26.4.0), cwd `E:\pc-manager`,
command `node --test --import ./tests/isolation.mjs tests/ws4-palette-tab.test.mjs`.

- Before fix: tests 1, pass 0, fail 1 — `AssertionError: stdin must be flowing
  after Tab (readline paused it for completion)` (`false !== true`,
  `ws4-palette-tab.test.mjs:87`).
- After fix: tests 1, pass 1, fail 0.

## Regression set

Command: `node --test --import ./tests/isolation.mjs tests/ws4-palette-tab.test.mjs
tests/terminal-client.test.mjs tests/terminal-palette.test.mjs
tests/ws4-palette-repaint.test.mjs tests/tui-mode.test.mjs
tests/terminal-cloud-selection.test.mjs tests/turn-cancel-terminal.test.mjs
tests/ws4-identity-label.test.mjs tests/ws4-terminal-receipt.test.mjs`

Result: tests 84, pass 84, fail 0, skipped 0 (3.4 s).

## Real-console proof (worktree, once)

Applied the same completer fix to the disposable worktree
`E:\cipher-platform\scratch\tui-proof-tree\src\tui\main.mjs` and ran
`scratch\palette-console-proof.ps1` once. All 10 steps captured (01-baseline
through 10-narrow-closed); `aborted=false`. Recorded stderr log shows:

- `KEY tab line="/mo" pal=true` followed by `KEY escape line="/model " pal=true`
  and all later keystrokes (narrow-window steps, `/exit` typing, Enter) — the
  client stayed alive after Tab.
- `05-tab-fill.png` visually shows composer `└─$ /model ` and the argument
  palette open, matching "Tab fill".
- The script exited 1 only because its final `/exit{ENTER}` was appended to
  the still-filled composer line (`/model /thinking/exit` -> handled as
  `/model` refusal), so its title-filtered taskkill did not close the window.
  Cleanup was performed manually: node process 21152 (`tui-proof-tree`) and
  WindowsTerminal window 14812 (`CIPHER-TUI-PROOF`) were stopped; both
  `Get-CimInstance ... '*tui/main.mjs*'` and window-title checks then returned
  nothing.

## What is NOT verified

- The full test suite (parent runs it through the pre-push gate).
- Real-console proof was run against the disposable commit-2d7579a worktree
  (with the same completer fix applied), not against the real repository's
  current `main.mjs`. Real repo behaviour is covered only by the fake-TTY
  boundary test plus the 84-test terminal regression set.
- Did not commit anything (parent commits).
