# Parrot OS terminal look, and the terminal layout the reference apps use — research
_2026-12-25, Cipher Platform lane. Operator directive: the built-in terminal should look like Parrot OS's default terminal ("the deb parrot os terminal CLI"); the model's terminal should be a persistent PTY; the operator should be able to open their own terminal session beside it; the scratchpad is loaded by the harness at each step for small models. Research only — nothing built._

## 1. What Parrot OS's terminal actually is (primary sources)

- **Parrot 7 "Echo"** (24 Dec 2025) is Debian 13 with **KDE Plasma 6.3.6 on Wayland** as the default desktop; MATE was the default up to Parrot 6.4 (Parrot docs, "Upgrade to Parrot 7 Echo from Parrot 6 Lorykeet": https://www.parrotsec.org/docs/configuration/upgrade-from-lorykeet/).
- **Terminal profile shipped in Parrot's home skeleton** — GitLab `parrotsec/packages/parrot-skel`, raw files read 2026-12-25:
  - `root/.local/share/konsole/Profile 1.profile`: `[Appearance] ColorScheme=GreenOnBlack` (Konsole).
  - `root/.local/share/konsole/GreenOnBlack.colorscheme` (verbatim values):
    - Background 0,0,0; BackgroundFaint/Intense 0,0,0; **Foreground 24,240,24**; ForegroundFaint 18,200,18; ForegroundIntense 24,240,24.
    - Color0 0,0,0; Color1 (red) 250,75,75; Color2 (green) 24,178,24; Color3 (yellow) 178,104,24; Color4 (blue) 24,24,178; Color5 (magenta) 225,30,225; Color6 (cyan) 24,178,178; Color7 (white) 178,178,178.
    - Intense: red 255,84,84; green 84,255,84; yellow 255,255,84; blue 84,84,255; magenta 255,84,255; cyan 84,255,255; white 255,255,255; Color0Intense 104,104,104.
    - `[General] Blur=true Description=Green on Black Opacity=0.4`.
  - `skel/.zshrc` and `root/.zshrc` — the prompt, verbatim:
    `PROMPT="%F{red}┌[%f%F{cyan}%m%f%F{red}]─[%f%F{yellow}%D{%H:%M-%d/%m}%f%F{red}]─[%f%F{magenta}%d%f%F{red}]%f"$'\n'"%F{red}└╼%f%F{green}$USER%f%F{yellow}$%f"`
    → line 1: `┌[host]─[HH:MM-dd/mm]─[dir]`, line 2: `└╼user$`; red line glyphs, cyan host, yellow time and `$`, magenta directory, green user.
  - The same .zshrc sets: greeting `Welcome to Parrot OS`; window title `Parrot Terminal`; zsh-autocomplete (Parrot's own packaging) + zsh-autosuggestions + zsh-syntax-highlighting; colour aliases `ls/dir/vdir/grep`; `hex-encode`, `hex-decode`, `rot13`.
- **The Debian packages**: `parrot-zsh-config` is a meta package (Depends: zsh-syntax-highlighting, zsh-autocomplete, zsh-autosuggestions, parrot-skel) — `gitlab.com/parrotsec/packages/parrot-zsh-config`, `debian/control`; the files come from `parrot-skel`. Both are Linux packages (zsh, Konsole) and cannot be installed on Windows as they are.
- **Parrot's docs render the prompt** as a different two-line form: `┌─[user@parrot]─[~]` / `└──╼ $` (e.g. parrot-software-management, hash-and-key-verification docs pages). Both forms are Parrot's; the shipped .zshrc is the one above.
- **NOT verified**: which emulator Parrot 7 launches by default today (KDE's is Konsole; the skel ships Konsole profiles + the colour scheme + an xfce4 terminal config; no mate-terminal profile in the skel tree). Whether the owner means a specific .deb by name — the package that carries this look is parrot-skel + parrot-zsh-config.

## 2. How the reference apps lay out terminals (primary sources read)

- **MiniMax Code desktop**: right-side developer panels — Files / Changes / Terminal — in Coding mode, "so you can follow what the Agent is doing". Terminal: "Follow commands, tests, builds, and local server output." (https://agent.minimax.io/docs/code/desktop/panels.md, fetched 2026-12-25).
- **DSH (DeepSeek Harness)** — local docs (`capability-seams.md`, `tool-catalog.md`):
  - `ctx.terminals` = "Persistent PTY session registry"; `pkg_terminal_panel` serves the **Web sidebar terminals** the user controls; `user_terminal_list` / `user_terminal_read` "only read terminals the user controls" (`readUserTerminals:false` removes them).
  - The **model's own** terminal tools are opt-in: `terminal_open`, `terminal_read`, `terminal_send`, `terminal_signal`, `terminal_close`, `terminal_list`; plus **persistent bash/pwsh** (owner-isolated PTY; "State, including the current directory and exported environment variables, persists across calls for this agent") and **fresh one-shot** bash/pwsh per call.
  - **Background jobs**: `ctx.jobs` with `job_list`, `job_output`, `job_kill`; background bash commands and PTY sends are read/listed/killed through the same three tools.
  - **Long output**: "truncated to its tail; the full output is saved to a file whose path is reported when available" (tool-bash description).
  - **Sandbox**: `bash-sandbox` / `terminal-bash` both read the one `ctx.sandboxPolicy`.
- **Codex**: `exec_command` "Runs a shell command in a PTY; args cmd, workdir, tty, yield_time_ms (default 10s; 250-30000 Unix, 10000-30000 Windows), max_output_tokens, shell, login ...; returns output or a session ID"; `write_stdin` continues the session; background terminals with a max timeout. (OPENAI_CODEX_TEARDOWN_20261224.md:34, config keys.)
- **opencode**: `!` shell mode inside the single composer (COMPETITIVE_UX_20261224.md:20).
- The common shape: **one composer for the operator; the terminal is a panel; the model gets its own terminal; the user gets their own terminals; the two are separate.**

## 3. Throughput levers for small models that the references bake in

- fresh one-shot shell by default (cheap, no state) and a persistent PTY only when state must survive — DSH ships both as separate tools.
- background jobs so a long build/test/server does not hold the turn; the model polls `job_output` / `write_stdin`.
- tail-truncated output + full log file path — keeps the context small (tokens and prefill) without losing the output.
- the terminal panel is for the operator and costs the model zero tokens.

## 4. Cipher as it stands (read from source, 2026-12-25)

- `terminal_execute` (src/workstation/v0/terminal.mjs): one-shot argv vector, timeout, approval, opt-in AppContainer layer, storage admission; returns stdout/stderr/code. **No PTY, no session, no jobs.**
- The face has **no terminal panel**; tool lines render in the transcript.
- `scratchpad_list/read/write/append/clear` exist in the model's files profile (task-context.mjs:99-102) in `CipherHome\scratchpad`, which also holds the vision/voice/ADB captures. **Per-step prompt loading and post-compaction continuity are not wired.**
- The face carries the Parrot-style instrument aesthetic but the Cipher v6 palette (cyan/violet), not Parrot's GreenOnBlack.

## 5. What this research supports (design, for the operator's approval)

1. **TERMINAL panel** (right side, like MiniMax Code): tabs **AGENT** (follows the model's runs: command, cwd, shell, layer, exit code, duration, output) and **YOURS** (the operator's own sessions, NEW TERMINAL adds one; independent of the model; the model cannot read them unless allowed — DSH's opt-in `user_terminal_read` model).
2. **Parrot look**: GreenOnBlack palette (black background, 24,240,24 foreground, the ANSI values above, translucent) and Parrot's two-line zsh prompt rendered in the panel's prompt line; on Windows the shell underneath stays pwsh, its prompt function draws the Parrot-style prompt. The Debian packages themselves are Linux-only; the look is reproduced.
3. **The model's terminal**: keep one-shot `terminal_execute` as the default; add a persistent PTY session (ConPTY helper) with open/send/read/signal/close/list; add background jobs (list/output/kill); tail-truncate output and report the full log file path. Same approval/authority/AppContainer rules; every session recorded.
4. **Scratchpad**: harness loads a per-task note into the model's context at every step and after compaction; sub-agents get their own note; captures move to their own folder.

## Open questions for the operator
- Vendor xterm.js (MIT, one static file) for the terminal renderer, or write our own minimal ANSI renderer (zero-dep)?
- Where the panel lives: right-rail tab, bottom drawer, or its own window.
- May the model read the operator's own terminals (read-only, off by default)?
