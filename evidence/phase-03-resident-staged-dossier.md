# Phase 3 — real staged resident dossier evidence

**Date:** 2026-12-13 · **Status: STAGED / VERIFIED / NOT ACCEPTED. Serving status remains NOT_MEASURED until the owner performs the acceptance ceremony.**

## What is real

- Serving artifact digest: `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`.
- Embedded GGUF token-array digest: `a5a6b2886a2d1ccb33ba3c5ba62b32066be33c29c1d67fea478891721883e808`.
- Runtime template identity: `0804bd223716dd5a4477db2e93defc112630c8acb8b1e1c62322df40c0f3f432`; raw GGUF chat template digest `781d10940fbc44be40064b5d43a056fc486c84ceaa55538226368b57314132bf` is distinct and preserved.
- Staged revision: `E:\pc-manager\artifacts\dossier-resident-20261213\store\staging\stage-1-0ff07297c949.json`.
- Dossier revision id: `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d`.
- Artifact profile: `797fed830f2cab30de28a4bf36b3d98b7590ead0b8b0651506e9b7bc17928d78`.
- Environment key: `95d64c7dc3ff9c80245af3cceea7a608f87355ac2eb3699e674ae1bf266147a7`.
- Build `accepted: false`, `acceptance_receipt: null`, five resolved evidence refs and zero unresolved refs.

## Measurements and missing values

- Real live turn: prompt 20, completion 7; TTFT 229 ms, prefill 30 ms, decode 440 ms; peak process working set 6,155,247,616 bytes.
- `reused_tokens: 0` remains `MEASURED`: a real zero is not an absent measurement.
- `kv_bytes` is `null / NOT_MEASURED`. `/v1/memory` exposes model bytes and RSS, not KV bytes; `state_bytes_measured` is null. No estimate or zero was inserted.
- The inspector parsed the GGUF but reports `architecture_supported: false` and `tokenizer_supported: false`; its `status: accepted` is not runtime certification. R7 certification is a separate evidence input.

## Builder honesty fix

- `crates/covert-dossier/src/builder.rs` previously turned absent numbers into zero-valued rows labelled `MEASURED`. It now preserves present values with the original rounding and marks missing/null values `null / NOT_MEASURED`. Checkpoint keys are preserved.
- The new failing-first contract proves absent KV/RSS/checkpoint fields become null and a real `reused_tokens: 0` stays measured; the nullable revision passes stage validation.
- Full crate suite: **50/50 twice**. Debug CLI rebuilt. Product dossier contracts: **14/14**.
- The engine `/v1/memory` KV-exposure gap is in PARKING_LOT.md, not fixed in this lane.

## Worker Mesh correction

- `cipher-platform` is registered in JSON and SQLite as the notes/evidence workspace of pc-manager, owned by minimax. Live `assignment.check` now returns `ALLOWED / ACTIVE_ASSIGNMENT_MATCH`.
- Registration receipt: `C:/NomadicLabs/WorkerHarness/mesh/operator-register-cipher-platform-2026-12-13T20-00-10-015Z.receipt.json`. Every unrelated project, assignment, worker and policy record was preserved.

## Acceptance boundary

- The staged real revision has NOT been accepted and `describeServingModel` correctly returns `NOT_MEASURED / DOSSIER_STORE_HAS_NO_ACCEPTED_REVISION / matches_serving_model: false`.
- `DossierStore::accept` is explicitly an owner/operator ceremony. No self-issued acceptance was performed.
- A disposable fixture proved `build --accept` works with a pre-existing staged revision; it did not touch the real model store.
- At acceptance the receipt binds the supplied resolved refs. The live engine report itself is embedded through artifact_knowledge measurements, not included in `accepted_evidence`; that distinction must be reviewed rather than hidden.
- After acceptance, the daemon still needs `CIPHER_DOSSIER_BIN` and `CIPHER_DOSSIER_STORE` set for `/api/engine` and chat evidence to report MEASURED with a digest match. That wiring is not done here.

## Teardown

- `/api/engine/hold` returned 200; daemon and engine ports closed; no engine, daemon or owned process remains. MODEL leases are released or expired.

## Evidence

- `E:/pc-manager/artifacts/dossier-resident-20261213/receipt.json`
- `E:/pc-manager/artifacts/dossier-resident-20261213/build.json`
- `E:/pc-manager/artifacts/dossier-resident-20261213/store/staging/stage-1-0ff07297c949.json`
- `evidence/phase-03-resident-model-ir-20261213.json`
- `evidence/phase-03-dossier-tests-run1.log`, `phase-03-dossier-tests-run2.log`, `phase-03-dossier-build.log`
- `evidence/phase-03-product-dossier-classification.json`
- `evidence/phase-03-acceptance-command-fixture.json` (disposable fixture only)
