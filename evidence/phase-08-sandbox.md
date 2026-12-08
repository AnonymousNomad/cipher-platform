# Phase 8 — the sandbox: what was measured, and what is not established

**Date:** 2026-12-08 · **Status: IN PROGRESS — the kernel-level layer is NOT established, and nothing in the
product's terminal path is sandboxed**
**Evidence:** this file, `evidence/phase-08-profile-cleanup.json`
**Scripts:** `scripts/phase08-peek-exports.ps1`, `scripts/phase08-clean-profiles.ps1`
**Product, uncommitted:** `E:\pc-manager\src\sandbox\appcontainer-launcher.ps1`,
`src\sandbox\appcontainer.mjs`, `tests\appcontainer-sandbox.test.mjs` — the proof test FAILS, 3 of 3.

## The decision this phase starts with

No WSL2. The entry gate asks whether a phase has proven it needs Linux, and the plan forbids installing WSL2
without the owner's word. The goal's own wording is "a kernel-level layer under anything that executes
workspace code **where the host allows it**", so the layer chosen for this host is an AppContainer token:
enforced by the kernel, no network capability, filesystem confined to what the ACL grants, with no reboot and
no feature install.

## What was measured, not guessed

- The session is elevated (Administrator); Windows 11 Home Insider Preview 10.0.26220; `curl.exe` is in
  System32.
- The AppContainer profile APIs are exported by **UserEnv.dll** (`CreateAppContainerProfile`,
  `DeleteAppContainerProfile`, `DeriveAppContainerSidFromAppContainerName`), the attribute-list APIs by
  **kernel32.dll**, and `ConvertSidToStringSidW` by advapi32 — measured from the export tables by
  `scripts/phase08-peek-exports.ps1`, after three wrong DLLs from memory.
- `ProcThreadAttributeSecurityCapabilities = 9`, so the attribute number is `0x00020009` — read from
  `C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\um\WinBase.h:3525`, after a remembered
  `0x00020015` failed with ERROR_BAD_LENGTH.

## What the launcher does now, verified by the run reaching its last step

It creates a real AppContainer profile and reports its SID (`S-1-15-2-1889097956-…` was observed), grants
the work directory to that SID with icacls, initialises the process-thread attribute list, and updates it
with the security-capabilities attribute. Then `CreateProcess` fails with **win32 error 87
(ERROR_INVALID_PARAMETER)**.

## What is NOT established

- **No sandbox boundary.** No command has run inside a container, so nothing is proven about writes or
  network, and the three sandbox tests fail 3 of 3.
- **The product's terminal path is unchanged.** `terminal_execute` still runs as the daemon's own user.
- **The egress proof was not run.** A machine-wide capture cannot show "zero external connections" while
  this agent is itself making model calls, so the method must attribute connections to the daemon's process
  tree (ETW through `netsh trace`, read with `tracerpt`, filtered by process id). That is not built.

## The candidates for error 87, named and not resolved

1. the `STARTUPINFOEX` size or layout the marshaller produced differs from the native one;
2. the `SECURITY_CAPABILITIES` value size passed to `UpdateProcThreadAttribute`;
3. a creation-flag combination the attribute list rejects.

The SDK headers for both structures are on this machine, so the next step is to compare the marshalled layout
against `WinBase.h` and `processthreadsapi.h` — the same "measure, do not remember" method that found the
three DLLs and the attribute constant.

## What was left on the machine, and removed

Every failed run created an AppContainer profile named `cipher-sandbox-<pid>` and exited before deleting it.
`scripts/phase08-clean-profiles.ps1` enumerates the profiles this work created, deletes them through the
same API that made them, and records what it found, deleted and could not delete in
`evidence/phase-08-profile-cleanup.json`.
