# The terminals (slice 3) — operator sessions (YOURS) + the model's persistent PTY: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Spec: plans/2026-12-25-ui-theme-remaster-design.md section 8 item 3; decisions ask_d07095203b495e12726335a6 + ask_a8e58a249a19c1f91caeca5b: the operator opens their own sessions; the model NEVER reads them (operator choice "Never"); the model's terminal is a persistent PTY (DSH / Codex model); look: Parrot two-line prompt in the Cipher palette.

**Goal:** the TERMINAL panel gains a YOURS view where the operator starts real PTY sessions (NEW TERMINAL, list, type, resize, close) and the model gets a persistent PTY (open/send/read/signal/close/list). The operator's sessions are invisible to the model - no capability reads the session registry.

**Architecture:** Node has no PTY; a tiny C#/.NET 10 console helper (`tools/cipher-pty`) owns the Windows ConPTY and relays bytes as JSON lines over stdio. `src/terminal/pty-sessions.mjs` manages sessions in the daemon (buffer + monotonic chunk seq, caps, close). Operator routes `/api/terminals/*` (operator-only via the API wrapper) drive the YOURS tab (xterm with input enabled). Model capabilities `terminal_open/send/read/signal/close/list` live in `workstation/index.mjs` and touch only sessions they opened (`owner: 'model'`); operator sessions (`owner: 'operator'`) are filtered out of every model-facing call.

## Global Constraints
- No commit/push without the operator's explicit word (ask one short question after the gate).
- Zero npm dependencies; the helper uses only the shared framework (no NuGet packages); `dotnet build -c Release` with `NUGET_PACKAGES=C:\\Users\\Grey_\\.nuget\\packages-cipher` (the dead default junction).
- If the helper exe is missing: named refusal `PTY_HELPER_UNAVAILABLE` — never a silent fallback to one-shot.
- Operator sessions never enter the model's tools: filtering by owner inside the session manager; a test asserts the workstation capability map does not expose any operator-session function.
- Gate: `Set-Location 'E:\\pc-manager'; $env:CI='1'; npm test` with the daemon READY; quick gate: `node --test --import ./tests/isolation.mjs tests/pty-sessions.test.mjs`.

---

### Task 1: the ConPTY helper (`tools/cipher-pty/`)
**Files:** create `tools/cipher-pty/cipher-pty.csproj` (net10.0, OutputType Exe, AssemblyName cipher-pty), `tools/cipher-pty/Program.cs`, `tools/cipher-pty/README.md`.
**Protocol (JSON lines):**
- in: `{"type":"write","data":"<base64 utf8>"}`, `{"type":"resize","cols":N,"rows":M}`, `{"type":"close"}`
- out: `{"type":"output","data":"<base64>"}`, `{"type":"exit","code":N}`, `{"type":"error","message":"..."}`
- argv: `cipher-pty --cols 80 --rows 24 --cwd <dir> -- <program> [args...]`.

Program.cs core (official CreatePseudoConsole pattern):
- CreatePipe(inRead, inWrite) and CreatePipe(outRead, outWrite) with inherit handles; close the ends not owned.
- `CreatePseudoConsole(new COORD{ X = cols, Y = rows }, inRead, outWrite, 0, out hPC)`; close inRead and outWrite after creation.
- `STARTUPINFOEX` with `InitializeProcThreadAttributeList` + `UpdateProcThreadAttribute(PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE (0x00020016), hPC)`; `CreateProcessW(null, commandLine, ..., CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT (0x00080000), null, cwd, ref si, out pi)`.
- Thread A: read `outRead` pipe (FileStream) in 8192-byte chunks → `Emit(new { type = "output", data = Convert.ToBase64String(buf, 0, n) })`.
- Thread B: read stdin lines → parse JSON → write bytes to `inWrite` (write), `ResizePseudoConsole` (resize), close (break).
- Main: `WaitForSingleObject(pi.hProcess, INFINITE)`, `GetExitCodeProcess`, `Emit(new { type = "exit", code = (int)code })`, `ClosePseudoConsole(hPC)`, exit 0.
Build: `dotnet build tools/cipher-pty -c Release` → `tools/cipher-pty/bin/Release/net10.0/cipher-pty.exe`. Do not commit bin/obj (check .gitignore; add `tools/cipher-pty/bin/` + `obj/` if missing).

### Task 2: session manager `src/terminal/pty-sessions.mjs`
**Interfaces:**
- `ptyHelperPath()` → `tools/cipher-pty/bin/Release/net10.0/cipher-pty.exe` (repo-relative via import.meta.url); `ptyAvailable()`.
- `openSession({ owner, shell = 'pwsh', cwd, cols = 100, rows = 30, profile = null }) → { ok, id, shell, cwd, cols, rows } | { ok:false, error }` — owner 'operator' | 'model'; shells: pwsh / powershell / cmd (argv: pwsh `-NoLogo -NoExit -Command ". '<promptProfile>'"`; powershell `-NoLogo -NoExit -Command ". '<profile>'"`; cmd `/K`).
- `listSessions(owner) → [{ id, shell, cwd, alive, created_at, cols, rows }]` — filtered by owner.
- `readSession(id, { owner, after = 0, maxChars = 16384 }) → { ok, chunks: [{ seq, text }], cursor, alive, exit_code } | { ok:false, error:'SESSION_NOT_FOUND' }` — owner must match.
- `writeSession(id, { owner, data }) → { ok }`; `resizeSession(id, { owner, cols, rows })`; `signalSession(id, { owner, name:'ctrl-c' }) → write \x03`; `closeSession(id, { owner })`.
- Limits: MAX_SESSIONS 8 total; MAX_BUFFER_CHARS 262144 per session (oldest chunks dropped, the cursor stays monotonic); a session that exits stays readable with alive:false until closed.
- Every open/close is recorded to the evidence ledger by the CALLER (route / capability), not here.

### Task 3: operator routes (`server.mjs`, operator-only by the API wrapper)
- `GET /api/terminals` → listSessions('operator')
- `POST /api/terminals` { shell?, cwd } → openSession({ owner:'operator', ... }); cwd default: the daemon cwd; refuse via checkCwd-like validation (named refusals).
- `POST /api/terminals/:id/input` { data } → writeSession; `POST /api/terminals/:id/resize` { cols, rows }; `POST /api/terminals/:id/signal` { name }; `DELETE /api/terminals/:id` (or POST :id/close) → closeSession; `GET /api/terminals/:id/output?after=N` → readSession.
- All operator sessions: ledger record kind 'operator-terminal-session' { action, id, shell } on open/close.

### Task 4: YOURS tab in the terminal panel (`terminal-panel.js` + index.html)
- TERMINAL card gets a sub-tab: AGENT | YOURS. YOURS: `#yours-bar` with `#yours-new` (NEW TERMINAL), `#yours-list` (buttons per open session), `#yours-view` xterm (input enabled: `disableStdin:false`), focus → keystrokes `onData` → POST input (batch per keystroke or 16 ms debounce), poll output every 300 ms with the session cursor, ResizeObserver → POST resize. Close button per session.
- Parrot prompt profile for pwsh/powershell: `tools/cipher-pty/cipher-prompt.ps1` sets `function prompt { ... }` drawing `┌─[operator@cipher]─[<cwd>]` (blue frame, pink name, dim cwd) over `└──╼ $ ` (blue glyph, green $). Same file for both shells.
- AGENT view stays read-only; one composer rule unaffected (the terminal panel is a terminal, not a third chat).

### Task 5: model capabilities (`workstation/index.mjs`, class 1)
- `terminal_open` { shell?, cwd, cols?, rows? } → openSession({ owner:'model' }) (approval as class 1); `terminal_send` { session_id, text, enter=true } → write + return readSession tail; `terminal_read`; `terminal_signal`; `terminal_close`; `terminal_list` (owner 'model' only). Hints in resident ARG_HINTS. Not added to the shown profile yet (opt-in; measure first).
- `canAccess(sessionId, owner)` rejects mismatches with SESSION_NOT_FOUND.

### Task 6: tests, live proof, gate, notes, ship
- `tests/pty-sessions.test.mjs`: helper availability; open cmd session → write 'echo PTY-OK' + '\r\n' → poll read → text contains PTY-OK; exit code after 'exit'; operator vs model isolation (a model read of an operator id → SESSION_NOT_FOUND; listSessions('model') excludes operator sessions); buffer cap; resize doesn't crash; close ends the process.
- Live: restart daemon; capture YOURS: click TERMINAL → YOURS → NEW TERMINAL, wait, type `echo YOUR-TERMINAL-OK\r`, poll until the xterm rows contain it, screenshot `evidence/face-20261225/yours-terminal-after.png`; zero console errors.
- Full gate; notes checkpoint; ask shipping; commit + push.


---

## As-built addendum (2026-12-25, evening)

Three items were added after the first full gate run (2,311 tests, 1 fail):

1. **Background jobs (Task 7)** - the agreed slice-3 queue included background jobs, and the first plan's Goal omitted them. Implemented:
   - NEW `src/terminal/jobs.mjs` (schema cipher-terminal-jobs/1): `startJob({argv,cwd,env:'windows',timeoutMs,approval})` spawns one argv vector (no shell string), streams stdout+stderr raw to `CipherHome/state/terminal/jobs/job-<id>.log` and text into a bounded ring (MAX_JOB_BUFFER_CHARS 262144, CHUNK 8192, MONOTONIC seq); `readJob/readJobText({after,maxChars})` answer `missed:true` + `log` when the cursor fell behind the ring; `statusJob`, `listJobs`, `stopJob` (taskkill /PID /T /F, or direct kill), optional timeout (max 3,600,000 ms), caps MAX_JOBS 16 / MAX_RUNNING_JOBS 6, named refusals EMPTY_ARGV / INVALID_CWD / UNKNOWN_ENV / STORAGE_RESTRICTED / TOO_MANY_JOBS / TOO_MANY_RUNNING_JOBS / JOB_NOT_FOUND. Completion records a terminal run (`recordTerminalRun` with explicit `log`/`out_bytes`/`truncated`) so the AGENT feed shows it; `terminal-runs.mjs` gained those optional overrides (defaults unchanged). `process.once('exit')` stops running job trees.
   - Capabilities in `workstation/index.mjs`: `job_start` (class 1), `job_stop` (class 1), `job_status`/`job_read`/`job_list` (class 0). Assignment gate TIERS: `job_start: ['mutation','dir']`; `job_start`/`terminal_open` added to STORAGE_APPROVED_CAPABILITIES so invokeOperatorApproved flows approval into the storage preflight.
   - Tests: `tests/jobs.test.mjs` (5) + 1 capability test in `tests/terminal-model-caps.test.mjs`.
2. **R1 WIRING fix** - `projection-r1.test.mjs` requires every capability in the universe to be reachable from some task profile. The six terminal_* and five job_* names were appended to the END of the `general` (catch-all) profile in `src/task-context.mjs`, NOT in the `code` primary surface (opt-in by name until measured live). ARG_HINTS gained the five job_* example shapes (not in hintNames).
3. **Storage admission on the model's PTY** - `modelTerminalOpen` now calls `storage.terminalPreflight({cwd, argv:[shellExe], env:'windows', approval:!!a.approval})` before opening; STORAGE_RESTRICTED is a named refusal. Operator YOURS sessions (operator route) are unaffected.

Live re-proof of the routes and YOURS UI was taken BEFORE these three additions (jobs do not alter the operator routes or the face). Helper README licence line corrected to the repository licence (Apache-2.0 per LICENSE/package.json).
