# Phase 8 — a sandboxed process inherits the host's environment: measured, refused, carried

**Date:** 2026-12-08 · **Status: MEASURED FINDING. The sandbox is green — 16 of 16 tests pass (sandbox 7,
terminal 5, build 4). An environment override is refused by name, and the inheritance is a carried defect, not
a solved one.**
**Evidence:** this file, evidence/phase-08-env-probe.json
**Probe:** scripts/phase08-env-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\sandbox\appcontainer-launcher.ps1, src\sandbox\appcontainer.mjs

## What was measured

A probe planted a marker variable in the host process and ran cmd /c set inside the container:

- **sees_host_marker: true** — the variable the host process set is visible inside the container
- **83 environment variables** are visible
- the dump carries the host's own configuration: model directories, SDK roots, the scratch CIPHER_HOME

So a sandboxed process can read every variable the daemon holds, including any credential in it. This is an
INPUT leak, not an outside effect: the boundary proven so far is about what a sandboxed action can DO — no write
outside the grants, no network — and this says what it can READ.

## Three methods, all measured, all failed

1. **A custom block marshalled from a string** — CreateProcess failed with ERROR_ENVVAR_NOT_FOUND (203).
2. **A custom block built as bytes**, entries sorted, two terminating nulls — the same 203. Both failed with and
   without a caller override, and both broke every contained run.
3. **The launcher itself run with a minimal environment** (SystemRoot, a System32 PATH, LOCALAPPDATA, TEMP, TMP).
   This one **closed the leak** — the marker was no longer visible inside the container — and broke the sandbox
   anyway: 10 of 16 runs failed, and the toolchain stopped resolving, because a toolchain installed outside
   System32 is not on a minimal PATH.

After each failure the change was removed and the sandbox was verified green again. The wrapper now **refuses an
environment override by name** (ENVIRONMENT_NOT_SUPPORTED) rather than silently ignoring one.

## What that means now

- **A sandboxed build cannot redirect its toolchain home**, because that needs an environment override. The build
  evidence named that gap; it is still open.
- **The layer must not be treated as safe for code that may be steered** until the inheritance is closed. A
  process that can read the daemon's environment can read whatever the daemon was given.
- **No fourth attempt is planned.** Two methods failed at the same point and the third for a different reason;
  the next attempt needs a different idea, not another variation.

## What is NOT claimed

- No custom environment block works.
- The layer is not claimed safe for untrusted code.
- The read surface of a sandboxed process, measured earlier as the default packaged-app set plus whatever a run
  grants, now also includes the host's environment.
