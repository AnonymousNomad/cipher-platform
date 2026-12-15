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
| **DeepSeek-Coder-V2-Lite** — APPROVED | Not owned; its old model directory is empty. **D105 read the full model licence** and the new V4.1 sweep did not replace it as the practical local coding candidate | Obtain lawfully, establish identity, carry licence obligations, build the runtime bridge, then measure real placement/throughput and role behaviour before qualification |
| **“the G”** — **RETIRED AS TALK-TO-TEXT ARTIFACT (D104)** | Nomad clarified on 2026-12-14 that this was not an intended model name or qualification candidate | **No qualification target exists under this label.** gpt-oss-20b remains proposed-not-approved Slot C; named Gemma candidates remain separate |
| **Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced** — APPROVED | **D103 identity + D108 measured hybrid-10 baseline:** 7,381,381,760 B / SHA-256 `59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134`; exact identity matched at runtime; **NOT_ROLE_QUALIFIED / NOT_OPERATIONALLY_ACCEPTED** | Licence/provenance, executable role verification and accepted dossier evidence remain; free RAM below 1 GiB and capped AGENT output block resident recommendation |

D104's owner clarification is preserved in `model-lineup-clarification-20261214.md`. It supersedes only the
ambiguous label, not the historical session text or any real model record.

The E4B heretic is also an uncensored model already serving, but it does not erase the separately approved
12B uncensored candidate.

## DeepSeek release sweep and engine-bridge directive — D105

The 2026-12-14 sweep found **no practical local V4.1-Flash-1214 variant**: the smallest complete GGUF set found is **215.841 GiB**. A future small official distillation was not found. DeepSeek-Coder-V2-Lite remains the realistic owner-approved DeepSeek coding target.

**DeepSeek-OCR-2** is added as a **proposed, not approved** OCR/document-understanding candidate: 3.389B BF16 parameters / 6.313 GiB, Apache-2.0, with runtime compatibility and GTX 1060 performance NOT_MEASURED. It is not a coding or general-planning replacement.

Nomad's standing directive is explicit: our engine and infrastructure are ours, so architecture/renderers/placement/runtime adjustments are **bridges we build, not blockers**. Measurements guide that engineering; they do not close it. See `research/DEEPSEEK_ROSTER_SWEEP_20261214.md` for primary sources, exact byte totals and the independent PASS.

## Final revised lineup recommendation — D107 / INDEPENDENT PASS

The complete reconciled recommendation is now `research/FINAL_REVISED_LINEUP_20261214.md`. Its order is:
**HauhauCS no-download baseline → DeepSeek-Coder-V2-Lite bridge → licence-cleared compact challengers**.
Existing Omni/Whisper/Piper baselines precede new sensory downloads.

New compact proposals are **Ornith-1.5-9B Q3_K_M** (4.306 GiB, licence gate first), **OmniCoder-9B Q3_K_M** (4.306 GiB, Apache-declared), and **GLM-4-9B-0414 IQ4_XS** (4.901 GiB, MIT but official batch/translation role limitation). None is approved or acquired. KAT/35B Ornith/GLM-4.7 stay WATCH; Tiel/Holo/MiniCPM/LFM2.5 are rejected for this coding selection now.

Sensory additions remain **LFM2.5-VL-450M** (0.309 GiB with projector, proposed general vision) and **DeepSeek-OCR-2** (6.313 GiB BF16, proposed dedicated OCR). MiniMax flagship artifacts and V4.1-Flash-1214 are not practical local candidates. North remains PHASE_A_REAL_BLOCK_ONLY.

GLM/MiniMax/sensory research passed independent re-review after correcting the LFM threshold to **not exceeding US$10M**, including exactly US$10M. Qwen/MoE research and the assembled lineup also passed independent review. Receipts are preserved in `evidence/FINAL_LINEUP_INDEPENDENT_REVIEW_20261214.md`; this section is not owner approval or model qualification.



## D108 measured HauhauCS baseline — no promotion

D108 committed the isolated device-selection revision at b436a8e1356b54e897cb677720164b10bc9490b3 and ran the owned r7 Gemma4 path without downloading. Hybrid-10 reached READY with the exact D103 identity and answered four predeclared prompts; the deterministic static classifier passed 4/4, with AGENT explicitly capped at 220 tokens and zero executable repair verification. Load was 83,506 ms, warm-up 104,301 ms, and decode was 2.16–2.43 tok/s. Free RAM fell to 971,218,944 B, so this is a measurement, not an operationally accepted resident placement. The corrected CPU ngl=0 path refused admission at 8,287,351,424 B required versus 7,339,433,984 B free; an earlier device=cpu/ngl=16 control was invalid and preserved separately. All MODEL leases are released. See phase-03-d108-gpu-placement.md and d108-hauhaucs-baseline.json.

## D109 measured E4B role baseline — no promotion

D109 is classified as MEASURED_BASELINE_NOT_ROLE_QUALIFIED. Exact E4B identity and the accepted r7 placement reached READY at ctx 8192, answered all four role prompts and passed the four static checks. AGENT reached its 384-token cap before complete verification, executable repair verification remains zero, and no owner-accepted dossier revision was produced. The earlier identical configuration failed before READY with 0xC0000409 / GGML_ASSERT(ctx->mem_buffer != NULL); its root cause is NOT ESTABLISHED and is not generalized into a model defect. See evidence/phase-03-d109-e4b-role-baseline.md and evidence/d109-e4b-baseline.json; the classifier passes 45 reproduction checks.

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
