# L3 Harness Sync — correction round 1 evidence

Date: 2026-12-15
Status: **INDEPENDENT REVIEW PASS / FULL TAP ZERO DELTA / LIVE OBSERVATION PENDING**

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

## Independent verdict and full-suite result

Scoped reviewer bg_9b4bf726-2040-4ca2-acda-cad46a49c612 returned **SPEC COMPLIANCE: PASS** and **TASK QUALITY: PASS**, with every original finding ADDRESSED and no new Critical/Important breakage. The verdict is preserved at E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/task-1-fix-review.md.

The direct TAP suite completed at **1,567 tests / 1,493 pass / 68 fail / 6 skipped**. Canonical comparison against D103 found **zero added, zero removed and zero cause-changed failures**, after a separate classifier regression proved absolute and relative Windows failure names are the same identity. Evidence: evidence/l3-full-suite-direct-classification.json and evidence/l3-full-suite-direct-delta.json.

One acceptance proof remains: an isolated real local mission must produce and verify an actual longitudinal observation on disk. L3 remains uncommitted and no production-written observation is claimed until that live proof passes.
