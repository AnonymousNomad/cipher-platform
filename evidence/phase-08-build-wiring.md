# Phase 8 — builds and tests take the same opt-in layer, and the toolchain's home is the obstacle

**Date:** 2026-12-08 · **Status: IMPLEMENTED and TESTED — the build tests are 4 of 4, the terminal and sandbox
tests 12 of 12, and 37 harness tests are unaffected. No sandboxed build is proven to succeed end to end, and
this file says why.**
**Evidence:** this file, evidence/phase-08-build-sandbox-probe.json, evidence/phase-08-build-sandbox.tap
**Probe:** scripts/phase08-build-sandbox-probe.mjs
**Product, uncommitted:** E:\pc-manager\src\workstation\v0\build.mjs, tests\build-sandbox.test.mjs

## What is wired

src/workstation/v0/build.mjs — the module behind build_execute and test_execute — takes
sandbox: { read, write } or true, and runs **the same argv vector** inside the AppContainer. One helper decides
which layer runs, and every result names it: host or appcontainer. The repository is read-granted by default and
a write directory must be named, because a build that cannot write its outputs is not a build.

## What the probe measured

Three runs of the same command, cargo --version:

| run | layer | ok | what happened |
|---|---|---|---|
| host | host | true | cargo 1.98.1 (797e8a9bc 2026-08-05) |
| sandbox, repository granted | appcontainer | **false** | cargo **started** inside the container and failed: could not create home directory C:\Users\Grey_\.rustup |
| sandbox, repository and toolchain directory granted | appcontainer | **false** | the same failure — the obstacle is not the binary |

So a sandboxed build's obstacle is the toolchain's **home**, not its executable: granting the binary's directory
changes nothing. This is measured, not assumed, and it corrects the guess I would otherwise have made.

## What that means for a sandboxed build

A build inside the layer needs its toolchain's home directories — CARGO_HOME, RUSTUP_HOME and their equivalents
— granted, or redirected into a granted directory. **The launcher has no environment parameter**, so a caller
cannot yet redirect them from the product's build path. That is the named next step.

The failure is honest while it stands: the run reports the layer, the grants and the toolchain's own message in
its tail, and it never reports a pass.

## A build system whose binary is a shell shim

npm on Windows is npm.cmd. The argv mode refuses a .cmd or .bat by name, because running one needs a shell and
the mode exists so that no shell parses the caller's arguments. A sandboxed npm build therefore reports
ARGV_EXECUTABLE_NOT_FOUND — a refusal by name, never a silent fallback to the host.

## The tests

tests/build-sandbox.test.mjs — **4 tests, 4 pass**:

1. The host path is unchanged and names its layer.
2. A sandboxed build runs the same command inside the container, reports the layer, the SID, zero capabilities
   and the grants — and does **not** report success while the toolchain's home is not granted, with the failure
   visible in the tail.
3. A build system whose binary is a shell shim is refused by name inside the sandbox.
4. Test execution takes the same layer and reports it.

## What is NOT claimed

- **No sandboxed build is proven to succeed end to end.** The measured run fails at the toolchain's home.
- **The launcher has no environment parameter**, so the redirect a sandboxed build needs cannot be expressed yet.
- **Whether builds should run sandboxed at all, and whether the layer should be on by default, are operator
  decisions.** They are carried, not guessed.
