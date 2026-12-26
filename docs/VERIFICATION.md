# Verification

This page states what has been verified, when, and what is not covered. It is a record of
specific runs, not a claim that every build is identical.

## Full suite (last run)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Platform | Windows |
| Node.js | 26 |
| How it ran | Locally, `npm test` (full suite with the daemon READY) |
| Result | **2,376 tests, 2,376 pass, 0 fail, 0 skipped** |

The run's gate log is `E:/cipher-platform/scratch/gate-last.txt` in the maintainers' private
planning workspace; it is not part of this repository and is not linked here.

## What CI covers

`.github/workflows/ci.yml` runs `npm run test:offline` on `windows-latest` with Node.js 26 on
every push and pull request. That runs the suite without a live daemon.

**What CI does not cover:** the four live-stack tests. They need a running Cipher daemon with
the engine READY, so `npm run test:offline` marks them **skipped** and prints the skipped
count. A skipped test is never counted as passed. The full-suite figure above (0 skipped)
comes from a machine with the live stack running, not from CI.

**CI status (2026-12-26): RED.** The last offline run on `windows-latest` (run 51853032538,
2026-12-25) reported 2,146 pass, 54 fail, 7 skipped. The failures are runner-environment
assumptions in the tests, not reproduced on this machine (where the full suite is green):
tests import the product through hard-coded `E:/pc-manager/...` paths, the Rust
`covert-dossier` binary and the sherpa-onnx runtime are absent on the runner, tests write
to `E:\\CipherScratch`, and a fresh runner home hits `globalEvents.filter is not a function`
in `src/workstation/v0/storage.mjs:100`. Repair is the next lane; see the planning
workspace's `PARKING_LOT.md`.

## Portable artifact

On 2026-12-24 the portable Windows ZIP was accepted from a clean unzip:

- the bundled engine passed its certification check;
- one real model reply was produced;
- the ports were closed after stop.

That is the limit of the acceptance recorded here; no other artifact result is claimed.
