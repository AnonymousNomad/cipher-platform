# Model qualification inventory — not one resident

Date: 2026-12-14. Status: **FIRST CORRECTION / QUALIFICATION WORK REMAINS. See `FULL_PROJECT_AUDIT_20261214.md` for the complete 37-entry registry reconciliation that supersedes the narrower inventory below.**

## Why this record exists

Nomad explicitly warned that the platform must not collapse to one model. He was right to do so. The
current operator-install manifest covers the **current resident configuration only**. It is not a model
qualification manifest and does not qualify the rest of the lineup. No new download, engine test,
architecture change or installed-turn run was started in response to this correction.

## Three models in the current certification roster

Read from `E:\CipherHome\state\model-certifications.json`:

| tier | model | roster evidence | what is NOT established by that row |
|---|---|---|---|
| `cipher` | Gemma-4 E4B ultra-uncensored-heretic Q4_K_M | CERTIFIED; TOOL/CODE/AGENT/REFUSE **4/4**, 2026-11-17 | D91 separately accepts measured serving evidence for this artifact, but its dossier has **role_qualification_count 0** |
| `cipher-forge` | Qwen3.5-4B Q4_K_M | CERTIFIED; TOOL/CODE/AGENT/REFUSE **4/4**, 2026-11-17 | Not the D91 measured resident; no current role-qualified dossier profile is established by this inventory |
| `cipher-omni` | LFM3-Omni-2B Q4_K_M | CERTIFIED; TOOL/CODE/AGENT/REFUSE **4/4**, 2026-11-20 | Not the D91 measured resident; current vision/audio role coverage was not re-evaluated here |

**Certification roster, accepted measured serving, and role qualification are different evidence classes.**
One must not be used to fabricate another.

## Explicit owner-approved candidates in the 2026-12-07 session record

| candidate / directive | current factual state | remaining gate |
|---|---|---|
| **DeepSeek-Coder-V2-Lite** — APPROVED | Not owned; its old model directory is empty. No download, digest, runtime/role battery or accepted dossier revision | Obtain lawfully, establish identity/licence, then measure real placement/throughput and role behaviour before qualification |
| **“the G”** — **RETIRED AS TALK-TO-TEXT ARTIFACT (D104)** | Nomad clarified on 2026-12-14 that this was not an intended model name or qualification candidate | **No qualification target exists under this label.** gpt-oss-20b remains proposed-not-approved Slot C; named Gemma candidates remain separate |
| **Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced** — APPROVED | **D103 measured full-file identity:** 7,381,381,760 B / SHA-256 `59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134`; still PRESENT_UNVERIFIED | Publisher/provenance and licence reading, runtime/placement and role measurements, then accepted dossier evidence |

D104's owner clarification is preserved in `model-lineup-clarification-20261214.md`. It supersedes only the
ambiguous label, not the historical session text or any real model record.

The E4B heretic is also an uncensored model already serving, but it does not erase the separately approved
12B uncensored candidate.

## Proposed, not owner-approved in that record

These remain candidates, not silently promoted choices:

- **yuxinlu1 Gemma-4-12B agentic** Slot A: Q3_K_M on disk; Q4_K_M was the proposed quality upgrade. Slot A
  versus Slot C was never measured.
- **gpt-oss-20b** Slot C and **LFM2.5-8B-A1B** as the small-MoE alternative: proposals only, with their own
  runtime/renderer and measurement gates. Unsloth as an implementation path remains out.
- **google Gemma-4-12B-it QAT q4_0**: on disk in the old audit, not promoted by this inventory.
- Dedicated **LFM3-VL / LFM2.5-VL / LFM3-Audio / Granite vision/speech** candidates and second-runtime
  Whisper/Kokoro possibilities: proposals with their own qualification and licence boundaries, not current
  accepted capabilities.

## Open research directives that must not disappear

- Assess **North Mini Code** under its RED gate; metadata only, weights never read.
- Find a **GLM** that fits; find any **MiniMax** variants; search newer/community **DeepSeek coder** variants.
- Re-evaluate **Qwen** against Nomad's conditional quality bar. The old blanket exclusion was lifted only
  conditionally. The existing Qwen3.5-4B roster certification is recorded above and is not a new selection.
- The wide architecture/lab re-sweep and final revised lineup remain unfinished. The first lineup was only
  partly approved; it is not a completed owner-approved roster.

## Required qualification shape for every selected model

1. Exact artifact identity, bytes and digest; do not confuse a directory name with an owned model.
2. Runtime admission and honest renderer/capability evidence, within the settled engine-cost boundary;
   no backend research lane is opened by this inventory.
3. Real placement and throughput at the context depth the platform uses, with fresh-process comparisons
   where the runtime has no context reset.
4. Task-role batteries and explicit role eligibility; a chat answer alone is not role qualification.
5. Owner-accepted measured dossier revision for the exact artifact/profile/environment.
6. Licence and provenance recorded before redistribution or commercial packaging.

## Current install-work boundary

The operator-install manifest generated before this correction validates **19 required dependencies** for
the current resident and voice stack. Its two manifest contracts and two certification-source contracts
pass. No orchestrated install run has yet been claimed. The next install record must link back to this
lineup inventory and must not describe the single-resident package as the whole model programme.
