# CIPHER TERMINAL CLIENT — upgrade plan to coding-agent TUI standard (2026-12-23)

Research basis: skill `cipher-tui-composer` (C:\Users\Grey_\.agents\skills-library\aide\cipher-tui-composer, with
references/RESEARCH_20261223.md) — primary docs from opencode (opencode.ai/docs/cli/tui, /docs/cli/keybinds) and
Codex CLI (learn.chatgpt.com/docs/cli/slash-commands), read 2026-12-23. MiniMax CLI `mmx` is an API CLI, not a
composer reference.

## Gap analysis (measured against the reference clients)

| Area | Reference (opencode / Codex) | Cipher before 2026-12-23 | Status |
|---|---|---|---|
| Slash palette | `/` opens list, typing filters, ↑↓ select, Enter runs | none (Tab completer only; typing `/` showed nothing) | **built this round** (pure logic tested; TTY paint needs a real-console check) |
| Argument menus | model picker, reasoning picker | only /model via Tab completer | **built**: /model, /thinking, /theme, /task sub-menus |
| Modes (plan/build/daily) | opencode Shift+Tab cycles agents (Build/Plan); Codex /plan mode | terminal: none; desktop TALK/PLAN/BUILD buttons were COSMETIC (state.mode never sent; found 2026-12-23) | **built (D215)**: daemon `mode` on /api/chat (chat-mode.mjs: talk = no tools + no reviewer; plan = class-0 tools only + plan instruction; build = default), router/resident enforcement, TUI /mode + Shift+Tab + prompt badge, face buttons send mode |
| Busy-state keys | Enter steers; queue modifier; Esc interrupts | composer refused every line while busy | **built (D215)**: while a turn is live, plain text (or /steer) steers the turn and /queue waits for it; other commands wait. Esc-interrupt NOT built: the daemon has no interrupt route |
| Pickers/quick switch | Ctrl+P palette, F2 cycle recents, /models dialog | /model <id> only | **Ctrl+P opens the palette (built, D215)**; F2 recents + full model dialog pending |
| @ file mention / ! shell | @ files, ! shell mode | none | slice 4 |
| Help/discoverability | every command has purpose line | /help table + boot hint (now mentions '/' menu) | done for palette |

## Slice 1 (this round) — slash palette + argument sub-menus
- `src/tui/commands.mjs`: `argumentOptions(cmd, ctx)` + `paletteFor(line, ctx)` (pure).
- `src/tui/render.mjs`: `clampPalette`, `movePalette`, `renderPalette`, `PALETTE_MAX_ROWS=10` (pure).
- `src/tui/main.mjs` interactive(): palette state, keypress listener (attached after createInterface so readline
  handled the key first), `line` interception (Enter runs the highlighted item), manual repaint of the prompt
  block (top/bottom/line) instead of rl.prompt(true) (leading-newline prompt would shift rows), menu drawn under
  the input row with cursor moved back; boot hint updated.
- Tests: tests/terminal-palette.test.mjs (13 tests) — PASS; terminal suite 55/55.
- Known unverified: the TTY paint path itself (no PTY harness on this box; winpty -Xallow-non-tty did not drive it).
  Verification requires a real console: type '/', filter, ↑↓, Tab, Enter, Esc, confirm no leftover rows.

## Slice 2 — REAL modes (Talk / Plan / Build)
1. Daemon: accept `mode` on POST /api/chat; define behaviour honestly:
   - talk: reply only (no tool calls / no delegation reviewer).
   - plan: the model answers with a plan; no write/execute capabilities (read-only).
   - build: today's default agentic behaviour with the approval ledger.
   (Inspect router/residentTurn capability gating; mode must change what tools are offered, not just the prompt.)
2. TUI: empty-prompt Tab or Shift+Tab cycles the mode (opencode uses Shift+Tab so Tab stays free for completion),
   prompt line shows the mode; /mode <talk|plan|build> command + palette arg menu.
3. Desktop face: wire mode-talk/plan/build to the same request field (or remove them until wired).
4. Tests: mode reaches the daemon and changes the offered capabilities; prompt shows it; face buttons persisted.

## Slice 3 — busy composer keys + Ctrl+P palette + quick model cycle
- While a turn is live: Enter steers (/steer route exists), Ctrl+Q (or Tab per Codex) queues (/queue exists),
  Esc interrupts once a route is verified.
- Ctrl+P opens the same palette in "all commands" mode; F2 cycles recent local tiers (read persisted history).

## Slice 4 — @ file mention, ! shell mode, /help per-command pages.

## Verification gate for every slice
Pure logic tests + readline wiring in a real console capture + full suite with the daemon up (`node --test`).
No cosmetic controls: every palette item maps to a route, persisted state or local shell action.
