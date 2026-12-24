# Verification

This page states what has been verified, when, and what is not covered. It is a record of
specific runs, not a claim that every build is identical.

## Full suite (last run)

| Field | Value |
|---|---|
| Date | 2026-12-24 |
| Platform | Windows |
| Node.js | 26 |
| How it ran | Through the pre-push gate (full suite) |
| Result | **2,094 tests, 2,094 pass, 0 fail, 0 skipped** |

The run's gate log is `evidence/push-gate-20261224e.log` in the maintainers' private planning
workspace; it is not part of this repository and is not linked here.

## What CI covers

`.github/workflows/ci.yml` runs `npm run test:offline` on `windows-latest` with Node.js 26 on
every push and pull request. That runs the suite without a live daemon.

**What CI does not cover:** the four live-stack tests. They need a running Cipher daemon with
the engine READY, so `npm run test:offline` marks them **skipped** and prints the skipped
count. A skipped test is never counted as passed. The full-suite figure above (0 skipped)
comes from a machine with the live stack running, not from CI.

## Portable artifact

On 2026-12-24 the portable Windows ZIP was accepted from a clean unzip:

- the bundled engine passed its certification check;
- one real model reply was produced;
- the ports were closed after stop.

That is the limit of the acceptance recorded here; no other artifact result is claimed.
