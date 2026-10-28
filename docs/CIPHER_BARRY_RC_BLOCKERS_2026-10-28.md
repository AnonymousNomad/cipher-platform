# CIPHER — BARRY RC REQUIREMENT AND BLOCKER STATUS

Date: 2026-10-28
Certified baseline: `b7f632d` (preserved)
Distribution status: **CIPHER_BARRY_RC1 NOT CREATED, NOT DISTRIBUTED**

> Progress update: this document records the baseline blockers that existed
> before the capability work. Current status is in
> `docs/CIPHER_BARRY_RC_STATUS_2026-10-28.md`; assessment, EARS, model
> onboarding and inspection-only Cyber SOP adapter work are implemented and
> tested on the operator acceptance host. Barry-machine acceptance and RC1
> packaging remain blocked. This baseline is preserved for provenance.

The separate clean-Windows-user first-run gate is green
(`docs/CIPHER_CLEAN_USER_ACCEPTANCE_2026-10-28.md`). Barry's edition is **not** ready,
because the broader product capabilities explicitly required for Barry remain incomplete.
These requirements are preserved; none has been dropped or silently replaced by the
desktop release.

## Requirement matrix

| Requirement | Status | Evidence / blocker |
|---|---|---|
| Separate clean Windows user/profile first-run | **PASS** | `CIPHER_CLEAN_USER_ACCEPTED`; identity `ba62e332…`, own home, 4 fixture projects, real Projects/Suggestions/chat |
| Model/runtime onboarding | **PASS for detection + actual local inference** | Installer detected LFM3/runtime; certified provider ready; clean-user chat returned `2 + 2 = 4`; weights remain external |
| Real Projects/Suggestions interaction | **PASS** | UI clicks: Projects, Refresh, Details, Suggestions; 7 evidence-backed proposals; no false local-only after ownership correction |
| Identity isolation | **PASS** | Clean identity/home/processes distinct; operator memories 0 in clean; no operator project paths |
| **Permanent Evolving Collaborator Assessment** | **BLOCKED — NOT IMPLEMENTED** | No implemented assessment subsystem, API, model, storage, evaluation battery, or acceptance record was found in `b7f632d`. `CIPHER_COLLABORATOR_SEED_CONTRACT.md` is a design-only seed/review contract, not the permanent evolving assessment. The requirement is preserved; it is not satisfied. |
| **Cipher's Ears** | **BLOCKED — NO STT RUNTIME** | `docs/CIPHER-ARCHITECTURE.md` marks Eyes/Ears S11 blocked; `src/capabilities/audio.mjs` is push-to-talk/status only; no STT model/runtime is installed; the UI honestly says “My ears aren't wired yet (no STT).” The requirement is preserved; not satisfied. |
| **Personalized model configuration** | **BLOCKED — GENERIC ONLY** | The installer supports one detected/selected model path and runtime (`-ModelPath`, `-LlamaServer`), not a Barry-specific or per-collaborator model configuration/profile. Barry's edition must choose its own model, context/resource profile, license, and provenance. |
| **Cyber SOP Harness integration where verified** | **BLOCKED — NOT INTEGRATED** | Harness source exists at `E:\cyber-sop-harness`, branch `main`, HEAD `e92e2ea` (README reports 33 tests). No Cipher adapter, route, capability, or acceptance integration exists in this baseline. External-target execution remains disabled; any adapter must be separately scoped, tested and approved. |
| **Nomad's letter after the assessment** | **BLOCKED — DEPENDENT** | No completed Evolving Collaborator Assessment exists, so the letter cannot be authored truthfully. No letter artifact is claimed. |
| Barry RC1 package | **NOT CREATED** | Do not create or distribute until the blocked capabilities and acceptance are complete. |

## Why these are not “desktop polish”

The accepted first-run/desktop milestone proves installation, isolation, discovery and
evidence-backed recommendations. It does not prove that Cipher can:
- assess a collaborator over time;
- hear the collaborator;
- carry a personalized Barry model configuration;
- integrate the Cyber SOP Harness under verified policy/evidence controls;
- or produce the assessment-dependent Nomad letter.

Adding generic placeholders or copying the operator's state would falsely suggest those
capabilities exist. They are release blockers for Barry's edition.

## Required order before Barry RC1

1. **Evolving Collaborator Assessment:** define/confirm the permanent requirement, implement
   the assessment data model and evaluation loop, add provenance/uncertainty/correction, and
   run a dedicated acceptance battery. Preserve the existing collaborator-seed contract as
   design input; do not conflate it with the assessment.
2. **Cipher's Ears:** select and verify a local or separately approved STT runtime; implement
   microphone/privacy modes and the visible recording indicator; prove transcription,
   cancellation, failure and recovery; do not claim cloud-free operation without evidence.
3. **Personalized model configuration:** add a per-edition/per-collaborator model manifest and
   first-run selection with license, hash, resource and fallback policy; no hardcoded operator
   model assumptions.
4. **Cyber SOP Harness integration:** build a bounded, typed adapter (identity/health,
   capability/SOP discovery, offline fixtures, evidence sanitization, truthful failures).
   External-target execution stays disabled by default; live security work requires separate
   authorization, scope, methods, rate limits, evidence controls and approval.
5. **Barry clean-machine acceptance:** repeat the clean-user test on Barry's own Windows
   profile/machine (different username/hostname, no operator model/project assumptions),
   including exact model/runtime provenance.
6. **Assessment output and Nomad letter:** only after the assessment is accepted.
7. **Barry RC1:** only after 1–6; package with a new identity and no operator data.

## Preserved boundaries

- `E:\CipherHome` (operator identity/memory/docs/journal) was preserved; no clean-user state
  was copied from it.
- `b7f632d` and the artifact `646c6bfc…590c` are preserved; this clean-user test did not
  rebuild or alter them.
- No Cyber SOP source, engine worktree, or game project was modified.
- No `CIPHER_BARRY_RC1` artifact was created.

## Verdict

`CIPHER_CLEAN_WINDOWS_USER_ACCEPTED`; **`CIPHER_BARRY_RC1_BLOCKED_CAPABILITIES`**.

The next-operation recommendation is to complete the four capability requirements above
before creating Barry's edition, not to relabel the clean desktop acceptance as Barry RC.
