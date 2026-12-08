# Phase 8 — the sandbox: the boundary is established for writes; the network refusal is observed

**Date:** 2026-12-08 · **Status: IN PROGRESS — a sandboxed action provably has no effect outside the sandbox
for WRITES; the NETWORK refusal is observed in a probe but its test is not yet reliable; the product's
terminal path is unchanged and the mission egress proof was not run**
**Evidence:** this file, `evidence/phase-08-profile-cleanup.json`
**Scripts:** `scripts/phase08-peek-exports.ps1`, `scripts/phase08-layout-check.ps1`,
`scripts/phase08-launcher-direct.ps1`, `scripts/phase08-sandbox-probe.mjs`,
`scripts/phase08-clean-profiles.ps1`
**Product, uncommitted:** `E:\pc-manager\src\sandbox\appcontainer-launcher.ps1`,
`src\sandbox\appcontainer.mjs`, `tests\appcontainer-sandbox.test.mjs` — **2 of 3 pass; the third hangs.**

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
  `ConvertSidToStringSidW` by advapi32 — measured from the export tables, after three wrong DLLs from memory.
- `ProcThreadAttributeSecurityCapabilities = 9`, so the attribute is `0x00020009` — read from
  `WinBase.h:3525`, after a remembered `0x00020015` failed.
- The marshalled structures match the header (24 / 104 / 112 bytes, attribute list at offset 104).
- **A nested field assignment on a struct does not stick in PowerShell.** `STARTUPINFOEX.cb` read back 0, and
  `CreateProcess` refused with ERROR_INVALID_PARAMETER. Building the inner structure first fixed it.
- **`Get-Content` attaches PowerShell's path note-properties to the string it returns**, and
  `ConvertTo-Json` then serialised the whole drive provider and every type in System.Management.Automation:
  one 46 MB line the wrapper could not parse, which read as a hang. The readings are cast to plain strings.
- An AppContainer token cannot traverse the user's profile into a temp directory, so the process runs in
  `%LOCALAPPDATA%\Packages\<name>\AC` with the shell named by absolute path.

## What is proven

`tests/appcontainer-sandbox.test.mjs`, tests 1 and 2, both with a control:

1. **A command runs inside the container.** It writes where it was granted, reads it back, reports an
   AppContainer SID (`S-1-15-2-…`) and reports zero capabilities.
2. **A write outside the granted directory has no effect.** The command ran — its echo reached stdout — and
   the file does not exist afterwards. The control runs the same command outside the container and the file
   is created, so the refusal is the container's and not the environment's.

## What is observed, and not yet proven by a test

**The network refusal.** `scripts/phase08-sandbox-probe.mjs` shows `curl.exe` starting inside the container
(its version banner, exit 0) and then failing to reach a listener on loopback: exit 28, no body. That is the
refusal a container with no network capability must produce.

**Its test hangs.** Two instruments were wrong before this one: a synchronous control blocks the event loop
that owns the listener, and `server.close()` waits on the half-open connection the contained curl leaves
behind. The next step is to close connections explicitly before closing the server and to give the control a
hard deadline; it is not fixed here, because the test has now been reshaped three times.

## What is NOT established

- **The product's terminal path is unchanged.** `terminal_execute` runs as the daemon's own user; nothing in
  the product calls this launcher yet.
- **The egress proof for a full mission was not run.** A machine-wide capture cannot show "zero external
  connections" while this agent is itself making model calls, so the method must attribute connections to the
  daemon's process tree (ETW through `netsh trace`, read with `tracerpt`, filtered by process id).
- **The sandbox's boundary is proven for writes only**, by a test. The network half is observed.

## What was left on the machine, and removed

Every failed run created an AppContainer profile and exited before deleting it; the launcher now removes the
directory and the profile it created on a failed launch as well. After the last run: **0 profiles and 0
package folders remain**, and the processes the timed-out test run started were stopped.
