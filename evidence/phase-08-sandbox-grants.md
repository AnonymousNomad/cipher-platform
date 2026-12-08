# Phase 8 — the sandbox grants: a read grant, a write grant that actually applied, and a revoke

**Date:** 2026-12-08 · **Status: IMPLEMENTED and TESTED — `tests/appcontainer-sandbox.test.mjs` is 5 of 5.**
**Evidence:** this file, `evidence/phase-08-read-grant-probe.json`, `evidence/phase-08-sandbox-tests.tap`
**Script:** `scripts/phase08-read-grant-probe.mjs`
**Product, uncommitted:** `E:\pc-manager\src\sandbox\appcontainer-launcher.ps1`, `src\sandbox\appcontainer.mjs`,
`tests\appcontainer-sandbox.test.mjs`

## The defect this round found: the caller's write grant had never been applied

The launcher held the package folder in a variable named `$workDir`, and the caller's directory arrives as the
parameter `-WorkDir`. **PowerShell variables are case-insensitive**, so the internal assignment overwrote the
parameter before any grant was made. Every earlier run that named a work directory reported a grant it had not
made, and the command inside could not reach the directory at all.

Measured, before and after:

| run | before the fix | after the fix |
|---|---|---|
| `type <file>` with `workDir` (full grant) | `granted_write` held only the package folder; **Access is denied** | `granted_write` holds the caller's directory; stdout `readable` |
| `type <file>` with `readDir` (read+execute) | stdout `readable` | stdout `readable` |

The earlier evidence said a caller "may name an extra directory to grant; it is granted only if the grant
succeeds, and the run reports what was granted". The report was real and the grant was not. The internal
variable is now `$packageWorkDir`, and test 5 fails if the write grant does not apply.

## What the launcher does now

1. **Two grant kinds.** `-WorkDir` is granted `(OI)(CI)F`; `-ReadDir` is granted `(OI)(CI)RX`, so a sandboxed
   command can read a directory without being able to change it.
2. **Every grant this run makes is revoked by the run**, and the result reports `revoked` and `revoke_failed`.
   An AppContainer SID is derived from the container name, so a grant left behind would accumulate one access
   entry per run on the caller's own directory.
3. **A named grant that fails stops the run** and reports `grant_failed` with icacls's own exit code and text.
   Continuing would run a command that silently cannot reach the directory the caller named.
4. **The redirections bind to the whole command chain.** cmd binds a trailing redirection to the LAST command
   in a chain, so before this change a command before an `&` wrote to an invalid handle and its output was
   lost. Measured: a chained `type` + `echo` returned only the echo; wrapped in parentheses it returns both.

## What the read grant does and does not allow, measured

Under `(OI)(CI)RX` on a directory: **reading a file inside it works**; **writing inside it is refused** (the
file does not exist afterwards, and the run's stderr carries `Access is denied.`); **listing the directory is
refused** — `dir` returns `Access is denied.` even under the read grant. That last line is reported as
measured; its cause is not established.

## The tests

`tests/appcontainer-sandbox.test.mjs` — **5 tests, 5 pass**, TAP in `evidence/phase-08-sandbox-tests.tap`:

1. A command runs inside the container, writes where it was granted, and reports its token and zero capabilities.
2. A write outside the granted directory has no effect, and the control outside the container creates the file.
   The instrument that the chain ran is now a **marker written before** the refused write: since the
   redirections bind to the whole chain, the refused echo no longer leaves its text in the capture.
3. Nothing from inside the container reaches a listener that is answering a live request while it runs.
4. A read grant reads, cannot write, and is gone when the run ends — no access entry for the SID remains.
5. A write grant writes inside the named directory, and is gone when the run ends.

## What is NOT done

- **The product's terminal path is still unwired.** `src/workstation/v0/terminal.mjs` runs as the daemon's own
  user; nothing in the product calls this launcher.
- **Argv mode does not exist.** `terminal.mjs` is argv-vector by law and the launcher hands a string to
  `cmd.exe`; `node.exe` is not reachable inside the container, so argv mode needs the launcher's own
  `CreateProcess` with `PROC_THREAD_ATTRIBUTE_HANDLE_LIST`, whose value must be read from the SDK header.
- **The output capture still goes through a shell.** The parenthised chain fixes the scope of the redirections;
  it does not remove cmd's parsing, and the handle-list work is what removes it.
