# Phase 3 — model artifact identity reconciliation (D103)

**Date:** 2026-12-14 · **Status: IMPLEMENTED / TESTED / INDEPENDENT REVIEW PASS.**
Scope: registry evidence correction only. No model was loaded, swapped, downloaded, served, role-qualified or dossier-accepted.

## Root cause and evidence

The registry mixed historical certification identity with current artifact identity. HauhauCS retained an interrupted-download record despite later completion evidence; lfm25-recovery's present file no longer matched its certified artifact; cipher-forge's historical certification did not say clearly enough that its declared artifact is currently absent.

Machine baseline before hashing: **5,875 MiB RAM free**, **5,258 MiB VRAM free**, **45,711,941,632 B free on E:**, no Godot process. The two full-file reads ran sequentially with no engine or parallel hash lane.

| record | historical identity | current full-file measurement | disposition |
|---|---|---|---|
| HauhauCS | stale interrupted record: 4,441,902,742 B / TRUNCATED_NEVER_USE | **7,381,381,760 B**, SHA-256 `59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134`, 87,348 ms | Current pin corrected; old record preserved under `superseded_record`; **PRESENT_UNVERIFIED**, never promoted |
| lfm25-recovery | certified 1,246,253,888 B / `f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a` | **453,693,440 B**, SHA-256 `b2dbaec379234366a605e2efb4813e16594ea55f01b6e712843f4ee2beae6c03`, 6,804 ms | Certified pin preserved; current file marked **OBSERVED_IDENTITY_CONFLICT_DO_NOT_USE** |
| cipher-forge | certified 3,013,027,808 B / `13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983` | Declared path absent at 2026-12-14T22:08:06Z | Historical 4/4 certification preserved; **DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE** |

The local full-file hash proves the measured bytes. It does **not** prove publisher provenance, licence clearance, runtime compatibility or role qualification. `publisher_sha256_verified` is false; HauhauCS licence terms remain unread in the cited session record.

## Test-first implementation

Product changes are limited to `src/models/registry.mjs` and `tests/model-registry.test.mjs`.

- RED: registry contract **4 pass / 3 fail**. HauhauCS failed on 4,441,902,742 versus 7,381,381,760; lfm25 and cipher-forge failed on the absent conflict/missing fields.
- GREEN: registry and adjacent identity/profile/serving/gate/cloud contracts **49/49**.
- Existing Qwen checks: **16 pass / 5 fail**, with the same missing-artifact causes; no test was weakened or hidden.
- Full suite from `E:\pc-manager` with a scratch `CIPHER_HOME`: **1,552 tests / 1,478 pass / 68 known fail / 6 skipped**. Three new regressions account for the increase from 1,549 tests and 1,475 passes.
- Both comparisons — against the TPS baseline and the canonical measured-dossier baseline — report **zero added, removed, cause-changed or per-file failures**.
- Final inventory: zero scratch-owned processes, zero test-related engine/ffmpeg/KWS processes and zero instrument listeners.

Receipts: `model-artifact-reconciliation-20261214.json`, `model-registry-after-reconciliation-20261214.json`, `full-suite-classification-after-model-artifact-reconciliation.json`, and the two `full-suite-delta-after-model-artifact-reconciliation-*.json` files. Raw TAP/stderr logs remain local and unmodified.

## Independent acceptance

Verifier `bg_bf78f1a2-ab73-4bdb-b7f7-b62019947bdc` returned **PASS**. It inspected the complete two-file diff, historical receipts, admission guard and suite deltas, and independently ran the static registry contract **7/7**. It confirmed that the recovery size check still fails closed before cache/hash activation and that no unrelated or secret-bearing file changed.

## Commits and publication

- Product commit: **9e421978aac5173b411c0a5a782b309c725e50a7**.
- Product tree: **d67f9d25b97d74ef7ce6fe2efe16c00f23b01fa7**.
- Public `main`: **9ce42a192b6808b90321d6e77d6a5e86c5aab866**, a no-parent snapshot whose tree exactly matches the tested product commit. The update used lease protection against the prior clean snapshot 54ccc204; legacy branches/tags remain local.

## Remaining boundaries

HauhauCS is now an identity-measured owner-approved candidate, **not a qualified model**. lfm25-recovery is not currently usable. cipher-forge still needs lawful artifact recovery before any serving attempt. Final lineup decisions, role/placement batteries, licence reading, dossier acceptance and the rest of the master goal remain open.
