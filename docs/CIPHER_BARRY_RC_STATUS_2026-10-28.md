# CIPHER — BARRY RC STATUS

**Date:** 2026-10-28
**Repository:** `E:\pc-manager`
**Checkpoints:** `5bc12fc` (assessment/EARS), `500495a` (model/Cyber SOP/first-run), `720c3f0` (pending-letter gate and RC package source)
**Release candidate source:** `720c3f0`; prior certified release preserved at `b7f632d`, artifact `646c6bfc…590c`
**Certified release preserved:** `b7f632d`, artifact SHA-256 `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c`
**Distribution:** `CIPHER_BARRY_RC1_NOT_CREATED` — no public release, no package, no delivery.

## Capability matrix

| Requirement | Status | Evidence |
|---|---|---|
| Evolving Collaborator Assessment | **PASS on operator acceptance host** | `5bc12fc`; unit/integration/UI 25/25; work-evidence-only policy; corrections/provenance; no personal traits or authority |
| Cipher's Ears | **PASS on operator acceptance host** | Local whisper.cpp; physical mic capture and cancel; Stereo Mix round trip into Resident; 12/12; performance ~298 MB peak, 2.5–3.7 s for 10 s audio |
| Personalized model configuration | **PASS on operator acceptance host; Barry hardware NOT_EVALUATED** | Per-collaborator manifest, license/resource/hash/fallback, explicit selection and boot activation; 24/24 core, 15/15 UI |
| Cyber SOP Harness integration | **INSPECTION-ONLY PASS; full Phase 3 PASS under clean user** | MIT source `e92e2ea`; Phase 2 10/10; Phase 3 23/23 under password-authenticated clean user. Grey_ CurrentUser DPAPI remains host-state blocked; adapter 17/17 + 13/13 UI, execute 403 |
| First-run orchestration | **PASS on isolated homes** | Empty workspace 20/20; real Git fixture → assessment → recommendations → exact gated synthetic letter fixture 13/13 |
| Edition identity separation | **PASS at source/test level** | Env or `edition.json` marker; installer `-Edition`; desktop setting; edition gates 5/5; invalid marker fails to operator |
| Private Nomad letter | **PENDING_OPERATOR_APPROVAL — NOT DISPLAYABLE/DELIVERABLE** | Manifest now marks `release_status: PENDING_OPERATOR_APPROVAL`, `approved: false`; byte-checked hash preserved; pending gate 5/5; reason `LETTER_PENDING_OPERATOR_APPROVAL` even with a complete assessment; display-path tests use a labelled synthetic fixture |
| Barry clean-machine acceptance | **NOT_EVALUATED** | Requires access to Barry's own Windows profile/hardware; cannot be substituted by operator tests |
| Barry RC1 package | **BLOCKED** | Operator signoff, Barry-machine acceptance, package rebuild/re-acceptance, and full Cyber SOP test decision remain |

## Verified this checkpoint

- `MODEL_PROFILE_ACCEPTED` — 24/24.
- `MODEL_UI_ACCEPTED` — 15/15, including explicit hash verification and restart-required selection.
- `CYBER_SOP_ADAPTER_ACCEPTED` — 17/17.
- `CYBER_SOP_UI_ACCEPTED` — 13/13; execute returns 403 even with approval/scope arguments.
- `FIRST_RUN_EMPTY_ACCEPTED` — 20/20; no projects → no assessment/letter/model invention.
- `FIRST_RUN_LETTER_ACCEPTED` — 13/13; a real Git fixture produced a complete assessment, three recommendations, and an exact gated **synthetic fixture**; the real letter is pending approval.
- Assessment/EARS regressions still pass: 25/25 UI, assessment/letter unit suites, EARS 12/12.
- Existing regressions remain green: resident projection 15/15, resident loop 61/61 (projection still fits 8k), assignment 35/35, desktop 14/14.
- Edition gates 5/5; desktop host build 0 warnings/errors.
- Real-letter pending test PASS: `LETTER_PENDING_OPERATOR_APPROVAL` with a complete Barry assessment; no content read or logged.

## Private release candidate artifact

### Current corrected candidate — RC3

- Path: `C:\NomadicLabs\control-plane\private\barry\rc3-dist\Cipher-2.0.2-barry-rc1-win-x64.zip`
- SHA-256: `8dc20c5c9185c7e8efc942edd1153cd8a1c72fc560149baae81d190871d68dd6`
- Bytes: `89,340,247`
- Built from source `4e4fd10` (`main`), tracked worktree clean; 22 untracked operator evidence files present but not included.
- Host payload mode: `PREBUILT_RESOURCE_ADMITTED_PAYLOAD` (existing compiled WinForms/WebView2 host; backend/UI source current). This avoided competing with the active Godot process under Resource Admission.
- `BUILD.json` edition `barry`; release status `PRIVATE_RELEASE_CANDIDATE_PENDING_ACCEPTANCE`; distribution `NOT_APPROVED`; letter `PENDING_OPERATOR_APPROVAL`.
- Package inspection: no `.gguf`/weights, no private letter asset, no CipherHome, no credentials or operator project data.
- Operator install refreshed to this candidate with `-Edition operator`; verified version `2.0.2-barry-rc1`, `installed_edition: operator`, LFM3 provider ready/certified, EARS `whisper.cpp-cli`, runtime label `LFM3 · llama.cpp runtime (certified)`.
- **Packaged clean-user full acceptance has been run on RC1 (`2.0.0-barry-rc1`, commit `720c3f0`), not yet rerun on RC3.** RC3 source/install/operator smoke is verified; a clean-user RC3 **package smoke** (separate identity, install, backend, EARS backend, runtime label, Cyber SOP absent) passed; full RC3 model/EARS/clean-user journey remains.

### Previous RC1 candidate (preserved)

- Path: `C:\NomadicLabs\control-plane\private\barry\rc1-dist\Cipher-2.0.0-barry-rc1-win-x64.zip`
- SHA-256: `52013397ae63378530a5ea6bc586a407eef66723ef9a44f966aafec4f95ff33a`
- Full clean-user install→UI 28/28 (including EARS/model/Cyber SOP)→restart→upgrade→uninstall PASS.
- Retained for provenance; not the current corrected candidate.

## DPAPI diagnosis (2026-10-28)

The Phase 3 DPAPI denial is **not a Cyber SOP Harness defect** and is not caused by a ZCode sandbox token:

- Current user `Grey_`: `ProtectedData.Protect(CurrentUser)` → `Access is denied`; `LocalMachine` → PASS; SecureString → PASS.
- A fresh Task Scheduler interactive token for `Grey_` (AuthType `CloudAP`) reproduces the same CurrentUser failure, so it is not specific to the ZCode process chain.
- `Grey_` profile is loaded, high-integrity, not AppContainer, and has no restricted SIDs; the Protect store and preferred master-key file are readable, but the preferred key cannot be used by this logon context.
- A disposable password-authenticated local user (`CipherCleanTest`) completed CurrentUser **and** LocalMachine DPAPI round trips successfully.
- Clean-user full Phase 3 execution from a source copy of the MIT harness: **23/23 passed**, including persistent secret custody, provenance key custody/rotation, bootstrapper and external-provider consent/evidence paths.

Correction required for Grey_-context testing: use a normal password-authenticated user profile (as the clean-user acceptance does) or repair/rotate the affected user's DPAPI master keys with operator involvement. No master key, credential ownership, encryption, or system security setting was changed; the harness was not modified.

## Truthful limitations

- Barry's hardware, installed tools, model assets and license context are unknown; the operator results are not a Barry-machine acceptance.
- Grey_'s CurrentUser DPAPI store is unusable in this host context; the harness is not defective. Full Phase 3 passed 23/23 under a password-authenticated clean profile; Grey_ context still requires an operator-approved DPAPI key repair or a normal password-authenticated profile. No harness source was modified.
- The personal letter is `PENDING_OPERATOR_APPROVAL`; it is not displayable, deliverable, published, or represented as approved. A completed assessment cannot substitute for operator approval.
- The desktop package has not been rebuilt after `5bc12fc`/`500495a`. The certified artifact remains the old accepted release; the new capabilities are source-verified only.
- Model selection is applied at the next backend launch by the backend boot module. The packaged desktop host has not yet been rebuilt/re-accepted with that path.
- License summaries are evidence pointers, not legal advice. LFM3/LFM2.5 commercial use is conditional; Qwen2.5-Coder-3B is research-only without a separate license. No R&K/DoD rights are granted.
- No cybersecurity certification, DoD readiness, or permission to test external targets is claimed.

## Required operator decisions

1. Approve or reject the package/RC build and the exact private distribution channel.
2. Review and approve the personal letter's final wording, or return it for correction. Until then it remains `PENDING_OPERATOR_APPROVAL`.
3. Provide a Barry-machine acceptance window (or explicitly defer Barry RC1).
4. Decide whether the Cyber SOP Harness should receive a separate authorized integration and how DPAPI/custody will be made available on the target machine.
5. Approve the license position for any commercial/R&K/DoD use of LFM or Qwen routes.

Evidence: `artifacts/barry-capabilities-20261028/` and
`C:\NomadicLabs\control-plane\private\barry\evidence\20261028\`.
