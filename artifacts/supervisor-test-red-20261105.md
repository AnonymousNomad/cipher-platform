# Cipher helper slice — verification red receipt

Date: 2026-11-05
Repository: `E:\pc-manager`
Branch / HEAD: `main` / `3b01acf8bfcda60f93331a1b463f20e730646868`

## Full suite result

Command: `npm test`

- Total: 239
- Passed: 237
- Failed: 2
- Cancelled / skipped: 0 / 0
- Duration: 39.14 seconds

Failures were in `tests/supervisor-ownership.test.mjs`, unrelated to the helper files:

1. `SUPERVISOR OWNERSHIP: an engine this supervisor started IS cleaned up` — scenario returned no result.
2. `SUPERVISOR OWNERSHIP (BASELINE): the pre-fix supervisor DID kill an adopted engine` — fixture reported `spawn UNKNOWN` from `tests/_fixtures/supervisor-scenario.mjs` while starting its fake engine.

No test was weakened or skipped. The full-suite terminal output was not captured as a file; this receipt preserves the exact failure names and totals from that run.

## Isolation check

Command: `node --test tests/supervisor-ownership.test.mjs`

Result: 10/10 passed, 0 failed, 37.93 seconds. The suite's before/after safety hooks verified the existing live Cipher and engine listeners survived.

The isolated pass makes parallel process pressure a plausible explanation for the full-suite failures; exact cause remains UNKNOWN. No source change was made to the supervisor fixture or its assertions.
