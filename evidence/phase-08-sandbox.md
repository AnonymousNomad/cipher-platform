# Phase 8 — the sandbox: what was measured, and what is not established

**Date:** 2026-12-08 · **Status: IN PROGRESS — no sandbox boundary is established, and nothing in the
product's terminal path is sandboxed**
**Evidence:** this file, `evidence/phase-08-profile-cleanup.json`
**Scripts:** `scripts/phase08-peek-exports.ps1`, `scripts/phase08-layout-check.ps1`,
`scripts/phase08-clean-profiles.ps1`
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
- The AppContainer profile APIs are exported by **UserEnv.dll**, the attribute-list APIs by **kernel32.dll**,
  and `ConvertSidToStringSidW` by advapi32 — measured from the export tables by
  `scripts/phase08-peek-exports.ps1`, after three wrong DLLs from memory.
- `ProcThreadAttributeSecurityCapabilities = 9`, so the attribute number is `0x00020009` — read from
  `C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\um\WinBase.h:3525`, after a remembered
  `0x00020015` failed with ERROR_BAD_LENGTH.
- The marshalled structures match the header: `SECURITY_CAPABILITIES` 24 bytes, `STARTUPINFO` 104,
  `STARTUPINFOEX` 112, the attribute list at offset 104 (`scripts/phase08-layout-check.ps1`).
- **A nested field assignment on a struct does not stick in PowerShell.** The layout check printed
  `cb = 0` after `$si.StartupInfo.cb = 112`, and `CreateProcess` refused with ERROR_INVALID_PARAMETER.
  Building the inner structure first and assigning it whole fixed that: the error moved to **3
  (ERROR_PATH_NOT_FOUND)**.
- An AppContainer token cannot traverse the user's profile into a temp directory. The process was therefore
  moved to the folder packaged apps are designed to own, `%LOCALAPPDATA%\Packages\<name>\AC`, and the
  shell is named by absolute path.

## Where it stands

The launcher creates a real profile, reports its SID, grants the directory and builds the attribute list.
After the last change it **does not fail fast**: it runs until the wrapper's timeout kills it, and it emits
no result line, so the wrapper reports `LAUNCHER_DID_NOT_ANSWER` and all three proof tests fail.

**Two variables were changed together** in that last step - the working directory and the shell path - so if
it had worked the next session would still have to isolate which mattered. It did not work.

## What is NOT established

- **No sandbox boundary.** No command has been observed running inside a container, so nothing is proven
  about writes or network.
- **The product's terminal path is unchanged.** `terminal_execute` runs as the daemon's own user.
- **The egress proof was not run.** A machine-wide capture cannot show "zero external connections" while
  this agent is itself making model calls, so the method must attribute connections to the daemon's process
  tree (ETW through `netsh trace`, read with `tracerpt`, filtered by process id). That is not built.

## The next step, named

Run the launcher directly - not through the test - with a short timeout, and capture its complete output, to
see where it stops. The output it produced before the kill was a list of .NET type names, which is a
PowerShell error being written rather than a hang with no cause.

## What was left on the machine, and removed

Every failed run created an AppContainer profile named `cipher-sandbox-<pid>` and exited before deleting it.
`scripts/phase08-clean-profiles.ps1` deletes them through the same API that made them and records what it
found in `evidence/phase-08-profile-cleanup.json`. The launcher now also removes the directory and the
profile it created on a failed launch. After the last run: **0 profiles remaining, 0 package folders
remaining.**
