# L3 Harness Sync — correction round 1 evidence

Date: 2026-12-15
Status: **CORRECTION TESTS PASS / INDEPENDENT VERDICT PENDING / NOT ACCEPTED**

## Prior review

The initial L3 implementation was rejected by independent review (D114): credential-shaped error persistence, asynchronous history tampering, stale-lock ownership race, broad refusal classification, non-measured identity retention, short-write durability risk, and an incomplete review diff.

## Corrections implemented

1. Canonical scrubSecretText is used for external text and the service observer catch path, before the 300-character bound.
2. History is reloaded and revalidated after asynchronous identity binding; replay/conflict derivation uses the fresh snapshot, with no later await before durable write.
3. Stale-lock ownership uses unique claim markers and atomic tombstone transitions instead of compare-then-unlink. A real two-OS-process contention test covers simultaneous recovery, append and close.
4. Refusal requires explicit evidence; operational errors without failed calls default to FAILED and mixed operational failures dominate.
5. Identity revision/artifact/env/digest fields are non-null only for MEASURED, with explicit reason retained for every non-measured state.
6. Durable writes complete before fsync; zero/invalid progress never reports a complete observation.

Complete six-file re-review diff: E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/review-round1-working-tree.diff

## Controller-independent test evidence

Run from E:/pc-manager after the correction:

- node --test tests/longitudinal.test.mjs: **15 pass / 0 fail**.
- node --test tests/longitudinal.test.mjs tests/harness-local-mission-route.test.mjs tests/cloud-real-mission.test.mjs tests/dossier-read-path.test.mjs tests/dossier-qualification.test.mjs: **39 pass / 0 fail**.
- node --test tests/kernel-mission-resume.test.mjs tests/mission-resume.test.mjs tests/dossier-permission-route.test.mjs: **11 pass / 0 fail**.
- Implementer contention stress: **5/5**, including the real two-OS-process barrier test.
- git diff --check: **PASS** (only pre-existing LF-to-CRLF notices).

An additional secret-handling suite was reported at 14/15 because src/ui/circuit/app.js is absent at the base revision. That pre-existing missing-file failure is not attributed to L3.

## Pending gate

The scoped independent re-review must mark every original finding ADDRESSED and both SPEC COMPLIANCE and TASK QUALITY must be PASS before L3 is accepted or the full TAP suite runs. The first re-review dispatch returned ROLE_MISMATCH because a Verifier could not write its requested report; a fresh read-only, final-text-only review was dispatched. No verdict has arrived at this checkpoint. No product commit, L3 acceptance, production restart, model change or full-suite verdict is claimed.
