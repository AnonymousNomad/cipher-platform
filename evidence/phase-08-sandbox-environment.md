# Phase 8 — a sandboxed process inherits the host's environment: measured, refused, carried

**Date:** 2026-12-08 · **Status: MEASURED FINDING. The sandbox is restored and green — 16 of 16 tests pass
(sandbox 7, terminal 5, build 4). The environment override is refused by name, and the inheritance is a carried
defect, not a solved one.**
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

## What was attempted, and what it cost

To close it, the launcher was given an environment parameter and a minimal explicit block: SystemRoot, a System32
PATH, and TEMP, TMP, USERPROFILE and HOME pointed at the granted package folder, plus caller overrides. Two
attempts:

1. the block marshalled from a string — CreateProcess failed with **ERROR_ENVVAR_NOT_FOUND (203)**
2. the block built as bytes, entries sorted, two terminating nulls — the same **203**

Both failed with and without a caller override, and both broke every contained run. The block was removed
entirely, the sandbox was verified green again, and the launcher now **refuses an override by name**
(ENVIRONMENT_NOT_SUPPORTED) rather than silently ignoring one.

## What that means now

- **A sandboxed build cannot redirect its toolchain home**, because that needs the environment parameter. The
  build evidence named that gap; it is still open.
- **The layer must not be treated as safe for code that may be steered** until the inheritance is closed. A
  process that can read the daemon's environment can read whatever the daemon was given.
- The method for closing it is not yet chosen. The two attempts failed at the same point, so a third variation of
  the same approach is not the answer.

## What is NOT claimed

- No custom environment block works.
- The layer is not claimed safe for untrusted code.
- The read surface of a sandboxed process, measured earlier as the default packaged-app set plus whatever a run
  grants, now also includes the host's environment.
