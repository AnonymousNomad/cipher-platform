# Phase 3 — owner-accepted resident dossier and live measured evidence

**Date:** 2026-12-13 · **Status: OWNER-ACCEPTED / VERIFIED / LIVE-VERIFIED.** This is evidence acceptance for the exact resident artifact, not a role qualification, product commit or production restart claim.

## Owner acceptance

- Nomad explicitly authorised revision `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d` with authority label `nomad` in questionnaire `ask_fda47462c1bb5545b2caa6d0`.
- The acceptance command used the real staged engine report and supplied evidence refs, and completed with `accepted: true`.
- `verify-promotion`: fully resolvable since genesis; five accepted evidence refs; history not rewritten; no fabricated evidence; current acceptance fully resolvable.
- `show`: receipt authority `nomad`, five evidence refs, zero role qualifications.

## Live evidence surfaces

- `/api/engine`: **MEASURED / matches_serving_model: true**, with the exact artifact digest and receipt authority.
- `/api/chat`: HTTP 200, answer “The capital of Portugal is Lisbon.”, evidence **MEASURED / matches_serving_model: true**.
- Live instrument checks: **6/6**. Engine hold 200; daemon/engine ports closed; no engine, daemon or owned process remains. MODEL lease released.
- Production launcher now binds `CIPHER_DOSSIER_BIN` and `CIPHER_DOSSIER_STORE` by path only. No production daemon was restarted by this instrument, so production-current configuration remains pending its next ordinary lifecycle.

## Builder honesty correction

- `builder.rs` now marks absent/null measurements `null / NOT_MEASURED` instead of `0 / MEASURED`. Present values retain their prior rounding and labels; checkpoint keys are preserved.
- Focused contract failed first on `kv_bytes: 0`; after the fix, absent KV/RSS/checkpoint fields stay null and real `reused_tokens: 0` remains measured.
- Full dossier crate **50/50 twice**; debug CLI rebuilt; product dossier contracts **14/14**; launcher and product dossier contracts combined **15/15**.

## Worker Mesh correction

- `cipher-platform` is registered in JSON and SQLite as the notes/evidence workspace of pc-manager, owned by minimax. Live mutation admission is `ALLOWED / ACTIVE_ASSIGNMENT_MATCH`.
- Receipt: `C:/NomadicLabs/WorkerHarness/mesh/operator-register-cipher-platform-2026-12-13T20-00-10-015Z.receipt.json`. Every unrelated assignment, project, worker and policy record was preserved.

## Limits and non-claims

- No role was promoted: `role_qualification_count` is zero.
- KV bytes remain `null / NOT_MEASURED`; `/v1/memory` exposes model bytes and RSS, not KV bytes. The exposure gap is in PARKING_LOT.md.
- Inspector `architecture_supported` and `tokenizer_supported` are false; its `status: accepted` is parsing success, not R7 runtime certification.
- Runtime template identity `0804bd22…` and raw GGUF template `781d1094…` remain distinct.
- Full product suite: **1,548 tests / 1,474 pass / 68 fail / 6 skipped**, with ZERO added, removed or cause-changed failures against the 1,547-test baseline. Product and engine repositories remain uncommitted.

## Evidence

- `E:/pc-manager/artifacts/dossier-resident-20261213/accepted-build.json`
- `E:/pc-manager/artifacts/dossier-resident-20261213/store/revisions/rev-0001-0ff07297c949.json`
- `evidence/phase-03-serving-measured-live.json`
- `evidence/phase-03-resident-staged-dossier.md`
- `evidence/phase-03-product-dossier-classification.json`
- `evidence/phase-03-acceptance-command-fixture.json` (disposable fixture only)
