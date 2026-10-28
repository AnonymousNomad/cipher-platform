# CIPHER — INDEPENDENT PRODUCT IMPROVEMENT ASSESSMENT

**Date:** 2026-10-28
**Reviewer stance:** independent product review after the functional audit. This is assessment only; none of these items were implemented during release closure.
**Basis:** live operator app (`2.0.0-barry-rc1`/`720c3f0`, operator edition), clean-user RC acceptance runs, UI surface smoke, EARS/model/Cyber SOP behavior, installer/uninstall behavior, and the functional acceptance matrix.

## 1. Overall product read

Cipher’s strongest property is that it is **honest about what it is**: local-only, permission-gated, evidence-backed, and explicit about absences. That is rare and valuable. Its second strength is that the deterministic layer (discovery, projects, suggestions, assessment, memory, tasks) works even when the model is offline.

Its main product risk is **discoverability and feedback**: the app has many real capabilities behind a footer of small buttons and a deck that first-time users may never open. The voice-input failure was not a missing feature but a stale build; the product needs to make the active build/capability truth obvious to the user, not only to the operator.

## 2. Perspective-based findings

### First-time user
- First-run briefing is genuinely useful and does not overclaim.
- “Recommended setup” is clear, but after commissioning the app gives little guidance about what to try next beyond six quick chips.
- Voice input failure mode was a silent-feeling dead end; the new near-silence feedback helps, but the user still has no obvious “test my microphone” path.

### Experienced developer
- The assessment/model/Cyber SOP surfaces are strong and unusual.
- The deck’s HANDS/SHIELD sections are exactly what a developer wants, but they are hidden behind an unlabeled deck button.
- There is no visible build/commit/edition identity in the main UI; only the tray About dialog shows BUILD info, and that can currently disagree with the active edition.

### Local/offline AI user
- The local model experience is good: certified provider, explicit route selection, hash verification, honest fallback.
- There is no visible “model ready / loading / failed” progress inside the chat surface; the status bar in the native shell helps, but the web UI could be clearer.
- Model verification is buried in the Model surface; a first-run “verify once” action would build trust.

### Collaborator receiving a personalized edition
- Identity separation and assessment are real differentiators.
- The letter gate is privacy-correct, but the pending-approval state is invisible to the user (by design). That is correct, but it means the user may not understand why no letter exists.
- There is no simple “what is different about my edition?” explanation for a non-technical collaborator.

### Limited-hardware user
- Resource admission is respected, but the UI does not show when a heavy action was deferred.
- STT and model both load locally; on a 16 GB machine they coexist, but there is no visible memory budget or warning when both are active.

## 3. Ranked recommendations

### Essential
| ID | Recommendation | Problem it solves | Benefit | Complexity | Risks | Evidence |
|---|---|---|---|---|---|---|
| E1 | Show active build/commit/edition and EARS/model status in the main UI (e.g. small status line in Context pane or header) | Users cannot tell which build/capabilities they are actually running | Prevents “feature exists in source but not in my app” confusion | Low | None | Operator voice failure was a stale build; BUILD.json/edition mismatch found |
| E2 | Add a “Test microphone” helper in the voice area that records 3 s and reports level/silence/device | Users cannot distinguish mic problems from STT problems | Turns the current BLOCKED physical-mic case into a self-service check | Medium | Must not persist audio | Physical mic is unmuted but untestable without speech; silence feedback already implemented |
| E3 | Surface “capability truth” for the current install in first-run briefing (what is installed, what is absent) | New users do not know what exists | Aligns expectations with reality | Low | None | Deck has the truth; briefing already lists model/Cyber SOP |
| E4 | Make the About dialog show the **installed** edition and active EARS/model state, not just package BUILD.json | Edition mismatch in About could mislead | Truthful identity at a glance | Low | None | `BUILD.json` showed `barry` while settings said `operator` |

### High-value
| ID | Recommendation | Problem | Benefit | Complexity | Risks | Evidence |
|---|---|---|---|---|---|---|
| H1 | Move the most useful surfaces (Projects, Assessment, Model) into the deck or a visible tab row with labels | Footer buttons are unlabeled icons/text and easy to miss | Better discoverability without new features | Medium | UI churn | Functional matrix shows most value lives behind footer buttons |
| H2 | Show resource-admission deferrals in the UI when a heavy action waits | Users do not know why something is slow | Reduces “is it broken?” confusion | Medium | None | Admission is real but invisible |
| H3 | Add per-project “what changed since last look” digest on open | Users must open Projects to learn changes | Faster orientation | Medium | None | Registry already tracks changes |
| H4 | Give the assessment surface a short plain-language summary at the top | Current R/Y/G rows are dense | Better collaborator comprehension | Low | None | Assessment has 17+ items on a small fixture |
| H5 | Persist and show last EARS transcript with a “copy” action | Users cannot recover a transcript | Practical usability | Low | Privacy: keep local, bounded | Transcript currently only lives in chat |

### Optional
| ID | Recommendation | Benefit | Notes |
|---|---|---|---|
| O1 | Optional wake-word/continuous mode behind explicit consent | Convenience | Deliberately out of scope now; keep refused by default |
| O2 | Export assessment/model profile as a local report | Collaboration/sharing | Must exclude private evidence |
| O3 | Theme/density options | Comfort | Cosmetic |
| O4 | Per-worker/per-project tool scoping UI | Governance clarity | Underlying gates already exist |

### Avoid
- Cloud inference or cloud STT “just to make voice work”: breaks the privacy contract.
- Auto-granting Authority to unblock features: violates the security model.
- Hiding the honest “not built/not supported” states to look more polished.
- Adding more footer icons instead of restructuring discoverability.
- Building a second chat surface or duplicating the deck.

## 4. Bottom line

The product is functionally sound and unusually honest. The P1 voice failure was a stale deployment, not an architectural flaw, and the corrected build is now running on the operator machine. The highest-value next work is not more features; it is making the app’s real capabilities and identity visible to the user, and giving the user a self-service microphone test so the remaining BLOCKED physical-speech case can be closed without operator guesswork.
