# Phase 8 — the product's terminal path carries an opt-in kernel layer

**Date:** 2026-12-08 · **Status: IMPLEMENTED and TESTED for `terminal_execute` — the product-level tests are
5 of 5, the sandbox module's are 7 of 7, and the 37 harness tests that touch the terminal path are unaffected.
Builds and tests are NOT under the layer, and that is measured, not assumed.**
**Evidence:** this file, `evidence/phase-08-terminal-sandbox.tap`, `evidence/phase-08-sandbox-tests.tap`
**Probe:** `scripts/phase08-terminal-network-probe.mjs`
**Product, uncommitted:** `E:\pc-manager\src\workstation\v0\terminal.mjs`,
`src\sandbox\appcontainer-launcher.ps1`, `src\sandbox\appcontainer.mjs`, `tests\terminal-sandbox.test.mjs`

## What is wired

`src/workstation/v0/terminal.mjs` is the ONE place Cipher runs shell commands, and the workstation bus exposes
it as `terminal_execute` (class 1, storage-preflighted). `execute()` now takes `sandbox: { read, write } | true`
and runs **the same argv vector** inside the AppContainer. No shell parses it; `cmd` is used only when the caller
named it.

Every result names the layer that ran — `host` or `appcontainer` — and a sandboxed result carries the container
SID, the capability count, the grants, what was revoked, and the working directory.

## The policy this wiring uses

1. **Opt-in.** A sandboxed command has no network and can touch only what the call grants, so turning the layer on
   for every terminal command would break the ones that need both. Whether it should be on by default is the
   operator's call, not a mechanical one.
2. **The working directory is read-granted by default.** A command that runs in a directory almost always has to
   read it; writing is the part that must be named.
3. **WSL is refused by name** inside the sandbox — never a silent fallback to the host.
4. **A working directory the run did not grant is refused before the process starts**, and the launcher now cleans
   up three failure paths that used to leave the AppContainer profile behind.

## The tests, through the product's own entry point

`tests/terminal-sandbox.test.mjs` — **5 tests, 5 pass**:

1. The host path is unchanged, and the result says which layer ran.
2. A sandboxed command runs inside the container, reads its granted working directory, and reports the layer, the
   SID and zero capabilities.
3. A sandboxed command cannot write where it was not granted.
4. A sandboxed command has no network — and the **host path reaches the same live listener**, so the refusal is the
   container's and not the environment's.
5. The WSL environment is refused by name inside the sandbox, and nothing is spawned.

## The teardown defect this found

The first run of test 4 hung for the full timeout. A probe with a watchdog named the step: the measurement was
fine — the sandboxed command exited 28 with no body and the host control got `ok` — and the hang was the test's
own teardown. `server.closeAllConnections()` left the host control's socket open (`getConnections` reported 1 at
close) and `server.close()` never completed; destroying the tracked sockets ends it immediately. The tests now
track and destroy their sockets explicitly.

## What is NOT under the layer

**`build_execute` and `test_execute` spawn through `src/workstation/v0/proc.mjs` directly** —
`build.mjs:73` and `build.mjs:101` call `exec(spec.file, args, { timeoutMs, cwd: repo })` — and the toolchain
probes in `toolchain.mjs` do the same. They are not covered by this wiring, and this evidence does not claim
they are.

Whether a build or a test should run sandboxed is a product decision: a build usually has to write the repository
and often needs the network, so the grant set and the network question are not the same as a terminal command's.
That decision is carried, not guessed.
