# Contributing to Cipher Platform

Cipher Platform is a public, Apache-2.0 repository. Small, focused changes with evidence are
welcome. Please read the honesty rules below before opening a pull request.

## Requirements

- Windows (the product is Windows-first).
- Node.js 22.5 or newer (`package.json` declares `>=22.5`); CI runs Node.js 26 on
  `windows-latest`.
- No `npm install`: the repository has zero runtime dependencies and ships no `node_modules`.

## Running the tests

Two test entry points exist, and they are not interchangeable:

| Command | What it does |
|---|---|
| `npm test` | Runs the full suite with `tests/isolation.mjs`. The four live-stack tests need a running Cipher daemon with the engine **READY**; without it, those four fail rather than skip. |
| `npm run test:offline` | Runs the same suite with `CIPHER_TEST_OFFLINE=1`. The four live-stack tests report as **SKIPPED** (never as passed) and the runner prints the skipped count. This is what CI runs. |

The four live-stack tests live in `tests/delegation-turn.test.mjs`,
`tests/l3-goal-recovery.test.mjs` and `tests/runtime-identity.test.mjs` (two tests). Do not
delete them, mark them skipped by hand, or change their skip condition to get a green run.

## Before you push

Every push goes through the pre-push gate, which runs the whole suite and refuses the push if
it exits non-zero. Run `npm test` against a READY daemon before pushing, or
`npm run test:offline` when working on something that does not need the live stack; CI runs
`npm run test:offline` on every push and pull request.

A pull request should state what changed and how it was checked. Keep it honest: a result you
did not run is "not verified", not "passes".

## Honesty rules

- **Separate the four states when you report:** implemented, tested, verified, not verified.
  Saying a test passed means you ran it and saw it pass.
- **Never weaken a check to manufacture a pass.** No deleting or skipping tests, no loosening
  an assertion, no `continue-on-error`, no catching an error only to silence it.
- **Never read, print, hash or log a credential value.** Credentials are read from
  environment variables by name and stay in memory; a log line, receipt or screenshot must
  not contain one. If you find a credential value in output, treat it as a security bug and
  report it privately (see `SECURITY.md`).

## Pull requests

Fork, branch, make the smallest coherent change, run the relevant tests, and open a pull
request. Avoid unrelated refactors in the same change. Contributions are accepted under the
Apache License 2.0 (see `LICENSE`); by opening a pull request you agree your contribution is
licensed under those terms.
