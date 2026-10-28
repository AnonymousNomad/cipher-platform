# CIPHER — BARRY CHECKPOINT: MODEL ONBOARDING, CYBER SOP ADAPTER, FIRST RUN

**Date:** 2026-10-28
**Base checkpoint:** `5bc12fc` (assessment + EARS)
**Barry RC1:** NOT CREATED. No public release, no distribution, no letter delivery. The personal letter is `PENDING_OPERATOR_APPROVAL`; tests use a labelled synthetic fixture for display-path evidence.

## Model onboarding and personalized configuration

- `src/models/catalog.mjs` records known model/license facts with source links and a checked date. LFM3/LFM2.5 use the LFM Open License v1.0 (conditional commercial threshold); Qwen2.5-Coder-3B uses the Qwen Research License (non-commercial without a separate license); Apache-2.0 candidates are listed separately.
- `src/models/profile.mjs` builds a per-collaborator profile from detected local assets: hardware, resource fit, license evidence, pinned/recorded hashes, runtime/model/template/tokenizer paths, fallback policy, and external candidates. It never downloads, purchases, reads credential values, or probes external access.
- External tools/keys (Codex, Grok, Freebuff, OpenAI-compatible configuration) are `CANDIDATE_NOT_VERIFIED`; presence is not access and they cannot be activated.
- Selection is explicit, requires confirmation, requires license acknowledgement when restricted, persists locally, and is applied at the next backend launch by `src/models/boot-selection.mjs`. The provider gate still verifies at load. `CIPHER_IGNORE_MODEL_PROFILE=1` is an explicit escape hatch.
- Model routes are exposed in the UI, Resident projection, deterministic router and commissioning briefing. A configured fallback is labeled `CONFIGURED_NOT_LIVE_TESTED`, not "tested".
- Edition identity is explicit, never inferred from a person's name: `CIPHER_EDITION` or `CipherHome/state/edition.json`; the installer accepts `-Edition operator|barry`, writes the setting and marker, and the desktop host passes it. Invalid marker values fail to `operator`.

## Cyber SOP Harness adapter

- Verified source: `E:\cyber-sop-harness`, branch `main`, HEAD `e92e2ea`, MIT license, clean worktree. The harness source was not modified.
- Test evidence recorded locally:
  - Phase 2: 10/10 passed.
  - Phase 3: 14/23 passed before the host returned `CryptographicException: Access is denied` from Windows DPAPI in the secret-custody test; 9 tests were not executed.
  - Verdict: `PARTIAL_ENVIRONMENT_BLOCKED_DPAPI`. This is an environment blocker, not a claimed harness failure or pass.
- `src/integrations/cyber-sop.mjs` is **inspection-only**: it reads source/license/revision/inventory and recorded test evidence. It does not read harness `data/` or runtime secrets, execute a SOP, dispatch a tool, or contact a target.
- `POST /api/cyber-sop/execute` returns HTTP 403 `EXTERNAL_TARGET_EXECUTION_DISABLED` even when given approval/scope-like arguments.
- No cybersecurity certification or DoD readiness is claimed.

## First run and offline guide

- First-run briefing now includes the assessment, model recommendation/selection, Cyber SOP boundary, and an explicit **What is still missing** section.
- With an empty workspace, Cipher reports no projects, leaves the assessment `INSUFFICIENT_EVIDENCE`, keeps the letter hidden, invents no model route, and does not switch models.
- `desktop/OFFLINE_GUIDE.md` covers offline install, authorized first run, incomplete-assessment recovery, model/license safety, EARS privacy, Cyber SOP boundary, recovery, and uninstall. `Build-Package.ps1` now copies it into the package.
- `desktop/README.md` now states the model license cautions explicitly.

## Verification

| Check | Result |
|---|---|
| `node scripts/model-profile-tests.mjs` | MODEL_PROFILE_ACCEPTED — 24/24 |
| `node scripts/model-profile-ui-acceptance.mjs` | MODEL_UI_ACCEPTED — 15/15 |
| `node scripts/cyber-sop-adapter-tests.mjs` | CYBER_SOP_ADAPTER_ACCEPTED — 17/17 |
| `node scripts/cyber-sop-ui-acceptance.mjs` | CYBER_SOP_UI_ACCEPTED — 13/13 |
| `node scripts/first-run-empty-acceptance.mjs` | FIRST_RUN_EMPTY_ACCEPTED — 20/20 |
| `node scripts/first-run-letter-acceptance.mjs` | FIRST_RUN_LETTER_ACCEPTED — 13/13; real Git fixture → assessment → recommendations → exact gated synthetic letter fixture |
| `node scripts/edition-gate-tests.mjs` | EDITION_GATE_ACCEPTED — 5/5; marker/env precedence and invalid-marker fallback |
| `dotnet build desktop/CipherDesktop/CipherDesktop.csproj -c Release` | Build succeeded, 0 warnings/errors |
| `node scripts/letter-pending-acceptance.mjs` | Real letter correctly refused as `LETTER_PENDING_OPERATOR_APPROVAL` even with a complete assessment |
| `node scripts/resident-projection-tests.mjs` | 15 passed |
| `node scripts/resident-loop-tests.mjs` | 61 passed; live projection still fits the 8k context |
| `node scripts/stage3-assignment-tests.mjs` | 35 passed |
| `node scripts/desktop-tests.mjs` | 14 passed |
| `dotnet run --project tests/Phase2.Tests --configuration Release` | 10/10 passed |
| `dotnet run --project tests/Phase3.Tests --configuration Release` | 14 passed, then DPAPI environment denial; 9 not executed |

Model profile selection and boot activation were verified with a separate child process reading the saved profile and applying provider/model paths. The packaged desktop host has not yet been rebuilt with this checkpoint; no artifact claim is made for it.

Evidence JSON/screenshots: `artifacts/barry-capabilities-20261028/` and the private copy under `C:\NomadicLabs\control-plane\private\barry\evidence\20261028\`. The private letter is not included in any evidence, screenshot, log or repository file.

## Remaining gates

- Barry's own hardware, installed tools and model assets are unknown; the profile must be run there and its results recorded.
- The Cyber SOP Phase 3 suite needs an environment where DPAPI is available (or a separately approved custody mechanism) before any full test claim.
- The desktop package must be rebuilt and re-accepted after this checkpoint; the certified release artifact remains untouched.
- No Barry RC1, publication, distribution, model purchase or letter delivery until operator approval.
