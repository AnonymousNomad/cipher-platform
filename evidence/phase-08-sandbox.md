# Phase 8 — the sandbox: the boundary is proven for writes and for the network

**Date:** 2026-12-08 · **Status: IN PROGRESS — a sandboxed action provably has no effect outside the
sandbox for WRITES and for the NETWORK, both by test with controls; the container's READ surface is
measured; the product's terminal path is unchanged and the mission egress proof was not run**
**Evidence:** this file, `evidence/phase-08-network-test.tap`, `evidence/phase-08-egress-probe.json`,
`evidence/phase-08-read-probe.json`, `evidence/phase-08-profile-cleanup.json`
**Scripts:** `scripts/phase08-peek-exports.ps1`, `scripts/phase08-layout-check.ps1`,
`scripts/phase08-launcher-direct.ps1`, `scripts/phase08-sandbox-probe.mjs`,
`scripts/phase08-egress-probe.mjs`, `scripts/phase08-read-probe.mjs`, `scripts/phase08-clean-profiles.ps1`
**Product, uncommitted:** `E:\pc-manager\src\sandbox\appcontainer-launcher.ps1`,
`src\sandbox\appcontainer.mjs`, `tests\appcontainer-sandbox.test.mjs` — **3 of 3 pass.**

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

## The instrument correction — what the earlier probe did NOT show

The earlier evidence said the network refusal was "observed": `curl.exe` started inside the container and
failed to reach a loopback listener with exit 28 and no body. **That instrument could not measure what it
claimed.** The runner was synchronous, so it held this process's event loop for the whole run, and the
listener lived in that same loop. The kernel still completes a handshake out of the listen backlog, so a
contained request measured that way ends in a timeout **whether or not the container had network**. Exit 28
with no body is exactly what a starved listener produces.

So the observation is withdrawn and replaced by a measurement that can fail:

- `src/sandbox/appcontainer.mjs` gained `runInAppContainerAsync`, which does not hold the loop. It is also
  the runner the daemon needs: a synchronous sandbox run would block the daemon's own event loop.
- The test's listener counts every connection it sees, and **a liveness control runs while the contained
  command is still in flight**. The run asserts that the contained run had NOT finished when that control was
  answered, so the window itself is measured rather than assumed.

## What is proven

`tests/appcontainer-sandbox.test.mjs` — **3 tests, 3 pass**, TAP in `evidence/phase-08-network-test.tap`.

1. **A command runs inside the container.** It writes where it was granted, reads it back, reports an
   AppContainer SID (`S-1-15-2-…`) and reports zero capabilities.
2. **A write outside the granted directory has no effect.** The command ran — its echo reached stdout — and
   the file does not exist afterwards. The control runs the same command outside the container and the file
   is created, so the refusal is the container's and not the environment's.
3. **Nothing from inside the container reaches the network.** Measured in that run: the contained curl exited
   **28** with no body and no stderr; the listener saw **exactly one** connection, `127.0.0.1:51031`, which
   was the liveness control's, answered with status 0 while the contained command was still running.

**External egress, one probe** (`evidence/phase-08-egress-probe.json`): the contained curl to
`https://example.com/` exited **6** with no output at all, while the control outside the container received
`HTTP/1.1 200 OK`. It is a probe and not a test on purpose — a test that needs the internet fails for
reasons that have nothing to do with the sandbox.

## The READ surface, measured

A read is not an effect, but the boundary statement has to say what the container can see. Seven runs, in
`evidence/phase-08-read-probe.json`:

| what the container tried | result |
|---|---|
| `type "E:\pc-manager\package.json"` | **Access is denied** |
| `dir C:\` | **Access is denied** |
| `dir "C:\Program Files\nodejs"` | **Access is denied** |
| `where node.exe` | not found |
| `"C:\Program Files\nodejs\node.exe" --version` | **path not found** |
| `dir "C:\Users\Grey_"` | **Access is denied** |
| `type C:\Windows\System32\drivers\etc\hosts` | **read succeeds** |

So the read surface is the default packaged-app set, not nothing: the container can read a world-readable
system file under System32, and it cannot read the workspace, the profile, or Program Files. **A sandboxed
command cannot see the workspace at all unless the workspace is granted to it.**

## What is NOT established

- **The product's terminal path is unchanged.** `terminal_execute` in the harness service is deliberately
  unbound, and `src/workstation/v0/terminal.mjs` — the one place Cipher runs shell commands — still runs
  as the daemon's own user. Nothing in the product calls this launcher yet.
- **The wiring has two measured constraints.** (1) `terminal.mjs` is argv-vector by law ("never a shell
  string"), while the launcher hands a command string to `cmd.exe`; a node trampoline inside the container is
  **not available**, because `node.exe` is not reachable there. So argv mode needs the launcher's own
  `CreateProcess` with `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` to inherit exactly the output handles and
  nothing else — the value must be read from the SDK header, not remembered. (2) The read probe shows a
  sandboxed command sees nothing of the workspace, so a useful sandboxed terminal run needs a **read grant on
  the workspace**, and the launcher currently grants `(OI)(CI)F` — full control, recursively — and **never
  revokes a caller-named grant**. Both must change before anything is wired: a read+execute grant for a read
  path, full control only for a scratch path, and a revoke after the run that is reported in the result.
- **The egress proof for a full mission was not run.** A machine-wide capture cannot show "zero external
  connections" while this agent is itself making model calls, so the method must attribute connections to the
  daemon's process tree (ETW through `netsh trace`, read with `tracerpt`, filtered by process id). The
  sandbox's own egress refusal above is **not** that proof: it covers a contained process, not a mission.

## What this proof covers, exactly

It covers **one process started by this launcher, with zero capabilities in its attribute list**, on this host
and this OS build. It covers writes to paths whose ACL does not name the package SID, network to a loopback
listener, and name resolution to an external host. It does not cover a run that grants a capability, a run
that grants a path, the daemon's own egress, or any process the launcher did not start.

## What was left on the machine, and removed

After the runs: **0 AppContainer profiles, 0 package folders**, no `curl`/`powershell`/`cmd` process started
in the last fifteen minutes, and no listener on 8741, 8742, 8788, 8792, 9333 or 9334.
