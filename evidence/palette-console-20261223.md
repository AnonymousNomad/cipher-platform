# Real-console palette proof (plan F5) - 2026-12-23, operator asleep, desktop approved

**Why this exists.** F5 has been open all project: "the slash palette works in a real
console", and the audit could only read the code because there is no PTY harness on this
box. The operator's desktop was unlocked, so a real console window plus a screen capture
could finally show the paint path. The operator approved using the desktop for this proof.

**What was run.** A pristine `git worktree` of commit `2d7579a`
(`E:\cipher-platform\scratch\tui-proof-tree`) launched in a REAL Windows Terminal window
(ConPTY, so the client owns a real console and `process.stdin.isTTY` is true), driven by
`WScript.Shell.SendKeys` after `SetForegroundWindow`, with the window captured after each
step. Nothing was piped. Driver: `scratch/palette-console-proof.ps1`.

## What the frames show (read by eye)

Frames `palette-console-20261223-201208-03-filtered.png` and `-04-arrow.png` were read by
eye (the `-01` and `-02` frames of the same run were captured but not read):

- The wordmark, `v0.1.0`, `daemon online`, `serving Gemma 4 E4B Heretic · gemma4 · ctx 8192
  · READY` and the hint line paint correctly.
- The two-line prompt `[operator@cipher]─[…]` with the `● READY · cipher · BUILD` tag is
  intact, and the composer shows the typed text `/mo`.
- The palette is open and FILTERED: `/models`, `/model <tier-id> | cloud:<provide…`,
  `/mode [talk|plan|build]`, each with its summary, and the footer
  `↑↓ move · Tab fill · Enter run · Esc close`.
- After `{DOWN}` the selection marker moved from `/models` to `/model` - one row, no
  duplicate rows, no torn frame, no leftover line under the menu.

So **open, filter and arrow are proven in a real console, and the repaint leaves nothing
behind.**

## The defect this proof found

The next key, `{TAB}`, is the last one the client receives: the process then exits with
code 0. Instrumented runs on a clean single instance logged:

```
KEY undefined line="/" pal=false
KEY m line="/m" pal=true
KEY o line="/mo" pal=true
KEY down line="/mo" pal=true
KEY tab line="/mo" pal=true
EXIT 0
```

No submitted line reached the command handler and readline never emitted `close`, and
stderr is otherwise empty - so this is not an exception and not an `/exit`. **Tab in the
palette ends the terminal client.** The unit tests could not see it because the keypress
path returns early unless `process.stdin.isTTY`. It is being fixed as its own slice; the
frames above are the before-state.

## What is NOT proven

F5 stays PARTIAL. Because the session cannot be driven past Tab, these are unproven in a
real console: Esc closing with no leftover rows, resize with the menu open, a narrow
window, a wrapped input line, a multi-line paste, wide characters and Ctrl+P draft
restore. Each is covered by unit tests of the row and width maths only.

## One mistake, and the guard that now prevents it

The first driver kept sending keystrokes after the console window had gone, which would
have typed into whatever window had focus. The desktop was checked immediately afterwards:
the composer was empty and no stray message had been sent. The driver now refuses to send
any keystroke when the window is absent (`NO_WINDOW_KEYS_WITHHELD`) and aborts the run, and
every run ends by closing the window and confirming no `tui/main.mjs` process is left.
No proof window is open now.

## The fix, and the run that completed (20:26)

The Tab defect is fixed (commit `5ce860c`). Cause: Node 26.4's legacy readline
`_tabComplete` calls `completer(line, callback)` and IGNORES the return value, so the
one-argument completer never ran its callback, readline never resumed stdin, and the event
loop drained - a clean exit with code 0, no line submitted, no close event.

A second approved real-console run, on the disposable worktree carrying that fix,
completed ALL TEN steps (`palette-console-20261223-202650-*.png`). Read by eye:

- `-06-closed`: Tab filled the composer with `/model ` and Esc closed the palette with NO
  row left behind - the area under the prompt is empty and the banner, daemon line and
  prompt are intact.
- `-09-narrow-filter`: in a narrowed window the banner, daemon line and prompt render
  without tearing. Two honest observations: the prompt line wraps and splits the
  `● READY · cipher · BUILD` tag mid-word (cosmetic, not a repaint defect), and the palette
  was empty for that query, so the narrow-window palette CLIPPING is still not proven by a
  frame.

**F5 status.** Met in a real console: open, filter, arrow, Tab fill, Esc close with no
leftover rows, and a resize without tearing. Still unproven: a multi-line paste, wide
characters, Ctrl+P draft restore, and the narrow-window palette clipping. F5 remains
PARTIAL, and the record says so.

