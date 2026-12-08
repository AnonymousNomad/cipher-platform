# Phase 8 — exit gate: MET, with carried items named

**Date:** 2026-12-08 · **Verdict: the exit gate is MET. Four items are carried, and one of them is a defect
that gates how the layer may be described.**

## The gate

From the phase plan: **a sandboxed action provably has no effect outside the sandbox, and a full mission under
network capture shows zero external connections.**

## Half one — a sandboxed action has no effect outside the sandbox

Measured, each with a control:

- **Writes.** A write outside the granted directory does not happen; the same command outside the container
  creates the file. Grants are revoked when the run ends, and no access entry for the container SID remains.
- **Network, loopback.** A listener that is answering a live request while the contained command runs sees
  nothing from inside; the contained curl exits 28 with no body.
- **Network, external.** A contained request to example.com exits 6 with no output, while the control outside
  the container receives HTTP 200.
- **The read surface is measured too**, and it is not nothing: the container cannot read the workspace, the
  profile or Program Files, and can read a world-readable System32 file.

## Half two — a full mission under capture shows zero external connections

One real mission through POST /api/local/mission on the certified resident, captured and attributed to the
daemon's process tree by two instruments, each with its own control:

- **ETW capture** — 7,464 events, 2,337 in the watched set; the daemon's destinations were loopback only, the
  engine initiated none, and the head control's four external destinations were found.
- **Socket table** — 148 samples at 200 ms; the daemon's only established connections were loopback, the
  engine's were loopback plus its listener, and the hold control's external connection was seen nine times.
- **Verdict:** zero external destinations in the daemon's tree, both controls detected.

## The layer under workspace-code execution

The terminal, build and test paths all take the same opt-in layer and every result names the layer that ran:
16 tests pass (sandbox 7, terminal 5, build 4) and 37 harness tests that touch those paths are unaffected.

## Carried, with owners

1. **A sandboxed process inherits the host's environment** — measured: a marker planted in the host process was
   visible inside the container, with 83 variables readable. Three methods to close it were measured and all
   three failed; an override is refused by name, and no fourth attempt is planned. **Owner: the agent.** Until
   it is closed, the layer is not claimed safe for code that may be steered.
2. **No sandboxed build is proven to succeed end to end** — the toolchain's home cannot be redirected, which
   needs the environment override that does not work. **Owner: the agent**, blocked behind item 1.
3. **Whether the layer should be on by default for terminal commands** — it changes what every terminal
   command can reach. **Owner: the operator.**
4. **Whether a build or test should run sandboxed at all** — a build usually writes the repository and often
   needs the network. **Owner: the operator.**

## What this gate does not claim

It does not claim the sandbox is safe for untrusted code, it does not claim a sandboxed build works, and it
does not claim coverage of every connection attempt — only that a known external connection is seen by both
instruments, and that none was seen in the daemon's tree during this mission.
