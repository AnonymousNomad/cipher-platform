# CIPHER — BARRY RC STATUS

**Date:** 2026-10-28
**Repository:** `E:\pc-manager`
**Checkpoints:** `5bc12fc` (assessment/EARS), `500495a` (model/Cyber SOP/first-run)
**Certified release preserved:** `b7f632d`, artifact SHA-256 `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c`
**Distribution:** `CIPHER_BARRY_RC1_NOT_CREATED` — no public release, no package, no delivery.

## Capability matrix

| Requirement | Status | Evidence |
|---|---|---|
| Evolving Collaborator Assessment | **PASS on operator acceptance host** | `5bc12fc`; unit/integration/UI 25/25; work-evidence-only policy; corrections/provenance; no personal traits or authority |
| Cipher's Ears | **PASS on operator acceptance host** | Local whisper.cpp; physical mic capture and cancel; Stereo Mix round trip into Resident; 12/12; performance ~298 MB peak, 2.5–3.7 s for 10 s audio |
| Personalized model configuration | **PASS on operator acceptance host; Barry hardware NOT_EVALUATED** | Per-collaborator manifest, license/resource/hash/fallback, explicit selection and boot activation; 24/24 core, 15/15 UI |
| Cyber SOP Harness integration | **INSPECTION-ONLY PASS; full harness runtime NOT_ACCEPTED** | MIT source `e92e2ea`; Phase 2 10/10; Phase 3 14/23 then DPAPI access denied; adapter 403-disabled, 17/17 + 13/13 UI |
| First-run orchestration | **PASS on isolated homes** | Empty workspace 20/20; real Git fixture → assessment → recommendations → exact gated letter 13/13 |
| Edition identity separation | **PASS at source/test level** | Env or `edition.json` marker; installer `-Edition`; desktop setting; edition gates 5/5; invalid marker fails to operator |
| Private Nomad letter after assessment | **PASS as a gate; not delivered** | Byte hash `b4570345…f233f9a`; exact display only after complete Barry assessment; no content in repo/log/screenshots/chat |
| Barry clean-machine acceptance | **NOT_EVALUATED** | Requires access to Barry's own Windows profile/hardware; cannot be substituted by operator tests |
| Barry RC1 package | **BLOCKED** | Operator signoff, Barry-machine acceptance, package rebuild/re-acceptance, and full Cyber SOP test decision remain |

## Verified this checkpoint

- `MODEL_PROFILE_ACCEPTED` — 24/24.
- `MODEL_UI_ACCEPTED` — 15/15, including explicit hash verification and restart-required selection.
- `CYBER_SOP_ADAPTER_ACCEPTED` — 17/17.
- `CYBER_SOP_UI_ACCEPTED` — 13/13; execute returns 403 even with approval/scope arguments.
- `FIRST_RUN_EMPTY_ACCEPTED` — 20/20; no projects → no assessment/letter/model invention.
- `FIRST_RUN_LETTER_ACCEPTED` — 13/13; a real Git fixture produced a complete assessment, three recommendations, and the exact letter only behind the gate.
- Assessment/EARS regressions still pass: 25/25 UI, assessment/letter unit suites, EARS 12/12.
- Existing regressions remain green: resident projection 15/15, resident loop 61/61 (projection still fits 8k), assignment 35/35, desktop 14/14.

## Truthful limitations

- Barry's hardware, installed tools, model assets and license context are unknown; the operator results are not a Barry-machine acceptance.
- Windows DPAPI is denied in this host context, so the Cyber SOP Phase 3 secret-custody test and the following 9 tests could not execute. The harness source was not modified to bypass this; no full harness pass is claimed.
- The desktop package has not been rebuilt after `5bc12fc`/`500495a`. The certified artifact remains the old accepted release; the new capabilities are source-verified only.
- Model selection is applied at the next backend launch by the backend boot module. The packaged desktop host has not yet been rebuilt/re-accepted with that path.
- License summaries are evidence pointers, not legal advice. LFM3/LFM2.5 commercial use is conditional; Qwen2.5-Coder-3B is research-only without a separate license.
- No cybersecurity certification, DoD readiness, or permission to test external targets is claimed.

## Required operator decisions

1. Approve or reject a package rebuild and the exact private distribution channel.
2. Provide a Barry-machine acceptance window (or explicitly defer Barry RC1).
3. Decide whether the Cyber SOP Harness should receive a separate authorized integration and, if so, how DPAPI/custody will be made available on the target machine.
4. Approve the license position for any commercial/R&K/DoD use of LFM or Qwen routes.

Evidence: `artifacts/barry-capabilities-20261028/` and
`C:\NomadicLabs\control-plane\private\barry\evidence\20261028\`.
