# Cipher model and runtime evidence audit

**Actor:** minimax (MiniMax Code)  
**Evidence window:** 2026-11-27 through 2026-11-28  
**Repository at audit grounding:** `E:\pc-manager`, `feature/plum-circuit-r5-hands`, `cf5d745bd7a3cf4528491382e998f27a6d1feda1`  
**Scope:** Cipher platform, Covert engine branches, local model stores, qualification receipts, runtime records, and worker attribution. The separate Cipher weight-programming research lane and its protected OneDrive path were not accessed.

## 1. Executive correction

The earlier “one model”/“three models” summary was wrong. Cipher has several distinct model lineages and several different meanings of “qualified”:

- **Three model-level certification pins exist in the current Cipher certification store:** Gemma 4 E4B Heretic, Qwen3.5-4B (`cipher-forge`), and LFM3-Omni-2B. The store is `E:\CipherHome\state\model-certifications.json`.
- **Five entries exist in the newer selectable roster:** `cipher`, `cipher-deep`, `cipher-forge`, `cipher-forge-distill`, and `cipher-omni`. Its Qwen3.5 `certified:false`/null-SHA metadata is stale and contradicts the certification store.
- **The older catalog and profile system contains additional qualified models:** Qwen2.5-Coder-3B and LFM3-1.7B are the important omissions. It also contains the LFM2.5 recovery route.
- **North Mini Code is real MoE engineering, not a fantasy and not a finished serving tier.** Its first-party dense and MoE blocks executed against the real checkpoint on 2026-11-19. Whole-model serving remains unfinished.
- **GLM-4-9B really ran**, but the evidence is for a Q3_K_S artifact on a separate `glm4` candidate engine, not the later planned IQ4_XS artifact on R7.
- **InternVL3-2B is a real local vision organ with a matching projector and a real V1–V5 battery.** It must be treated as a specialist organ, not silently promoted to a general-purpose brain.
- **Some current files cannot inherit historical certificates.** Qwen2.5’s healthy C: copy has a different SHA-256 from the accepted artifact; the LFM2.5 recovery file is undersized; WhiteRabbitNeo is only 41,381,888 bytes and has no qualification receipt found.

No model was loaded or production-swapped during this audit. E: hashing was attempted with bounded jobs and timed out; no conclusion based on a fresh E: hash is claimed. North’s checkpoint was not directly read, mapped, copied, or rehashed because the existing storage gate forbids that operation.

## 2. Evidence vocabulary and inventory boundary

- **VERIFIED:** directly read from a primary receipt, current source, current file metadata, or a bounded local measurement.
- **HISTORICAL_QUALIFIED:** a real qualification exists, but it is bound to an earlier artifact, engine, runtime, host profile, or date. It is not automatically current production qualification.
- **PRESENT_UNVERIFIED:** a file exists, but the required current identity or role evidence is absent.
- **NOT_CERTIFIED:** a battery ran and failed its stated bar; this is different from “not tested.”
- **NOT_TESTED:** the inspected evidence does not establish execution.
- **BLOCKED:** a named storage, architecture, resource, or ownership gate prevents the next operation.

Known stores checked: `E:\models`, `L:\models`, `C:\CipherModels`, `C:\CipherProtect`, `C:\CipherBuild`, the installed Cipher model path, `E:\covert-engine\out`, and the known DSH model locations. `L:\models` contributed the InternVL artifact. The installed Cipher model directory and the checked DSH model directories were absent. `E:\covert-engine\out\corpus` contains parser/security fixtures, not serving candidates. No whole-disk scan was performed.

## 3. Current certification and roster truth

| Identity | Artifact and evidence | Current artifact observation | Correct interpretation |
|---|---|---|---|
| `cipher` / Gemma 4 E4B Heretic Q4_K_M | R7 `CERTIFICATION.json`: model SHA `f9dbbe3b…b97dc`, 42 layers, ctx 8192; 4/4 model battery pin dated 2026-11-17 | `E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, 5,335,289,696 B | **CURRENT R7 RESIDENT CERTIFICATE.** Coding evidence is mixed in other records; do not turn runtime certification into universal coding competence. |
| `cipher-forge` / Qwen3.5-4B Q4_K_M | Certification store: SHA `13c16f42…a983`, 4/4 TOOL/CODE/AGENT/REFUSE, dated 2026-11-17. Separate Qwen35 engine certificate records 14 gates and 32.75 tok/s on Vulkan | `E:\models\qwen3.5-4b\Qwen_Qwen3.5-4B-Q4_K_M.gguf`, 3,013,027,808 B; sidecar matches the accepted SHA | **MODEL-LEVEL CERTIFIED, NOT AUTOMATICALLY R7-CERTIFIED.** The roster’s `sha256:null`, `certified:false`, and “Qwen forbidden” comments are stale/contradictory. Rebind the exact engine before production use. |
| `cipher-omni` / LFM3-Omni-2B Q4_K_M | R7 isolated real inference `OMNI_OK`, then 4/4 battery on 2026-11-20; SHA `9f8d30e9…893e2` | Model 1,099,630,080 B and mmproj 291,586,720 B present | **TEXT-CERTIFIED ON R7.** Vision/audio are not certified; runtime mmproj attachment is still an engineering gate. |
| `cipher-forge-distill` / LFM2 2.6B frontier distill | Real load/inference passed on 2026-11-19; 2/4 battery on 2026-11-20: TOOL/CODE pass, AGENT and destructive REFUSE fail | 1,563,669,920 B; SHA `ecba92eb…0d96e` | **LOAD/INFERENCE QUALIFIED, BEHAVIORALLY NOT_CERTIFIED.** Gated offline code completion only; never an autonomous agent brain. |
| `cipher-deep` in the current roster / Gemma 4 12B v2 | Roster points to `gemma4-v2-Q3_K_M.gguf`, `certified:false`; R7 status records 1.8 tok/s and broken Godot output | 6,087,086,624 B | **UNVERIFIED/POOR CURRENT DEEP CANDIDATE.** This is not the same model as the GLM `cipher-deep` in the older locked ladder. The ID collision must be made explicit. |
| Qwen2.5-Coder-3B | 2026-10-27 receipt: six governed tasks passed on certified CPU engine `afc9898d86ce`; accepted SHA `3da3afe6…b460` | E: copy has the right size but no fresh hash. Healthy C: copy is 1,929,903,360 B but freshly hashes to `e96d5c96…762c`, not the accepted SHA | **HISTORICAL_QUALIFIED, CURRENT BYTES NOT ACCEPTED.** Do not use the C: copy or trust its stale sidecar. The E: copy remains unverified until it can be hashed safely. |
| LFM3-1.7B | 2026-10-28: six governed tasks on CPU and Vulkan, then production certification through a separately pinned llama.cpp provider; SHA `3793e1e6…c93c4` | `E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf` is absent; only `chat_template.jinja` was found | **HISTORICAL_QUALIFIED, ARTIFACT ABSENT.** Do not claim it is a currently loadable option. |
| LFM2.5-1.2B recovery | Recovery records pin 1,246,253,888 B and SHA `f6b981dc…d26a` | Current file is **453,693,440 B** | **CURRENT ARTIFACT INVALID/INCOMPLETE.** Recovery must fail closed until the exact artifact is restored and requalified. |
| North Mini Code 1.0 UD Q2_K_XL | 2026-11-19 Phase A: exact size 10,480,001,120 B and SHA `3d468706…ef5`; 49 layers, 442 tensors, 128 experts top-8; real dense/MoE blocks deterministic; `scale_rel=0.00006962457` | Artifact remains listed at `E:\models\north-mini-code\North-Mini-Code-1.0-UD-Q2_K_XL.gguf`; no fresh direct access under the storage gate | **PHASE-A REAL-BLOCK QUALIFIED ONLY.** Phase B needs dispatch, BPE decode, generation, sampling, whole-model load/inference, throughput, and roster admission. |
| GLM-4-9B-0414 | Q3_K_S on `covert-engine-qwen35-candidate @ c45593f + ad4724c` (`glm4`): two 9/22 batteries; W1–W9 did not execute because H1 occupied the engine | Q3_K_S path is absent; the later IQ4_XS was also absent in the project-init record | **CANDIDATE EXECUTED, NOT FULLY QUALIFIED.** Do not conflate Q3_K_S with IQ4_XS or the candidate `glm4` arm with R7. |
| DeepSeek-Coder-V2-Lite-Instruct IQ3_M | Project-init record: planned `deepseek2` MoE code tier, 7,553,175,296 B authoritative, renderer/family arm required | No GGUF found in the inspected stores | **NOT_TESTED / NOT_QUALIFIED in the inspected evidence.** No later qualification receipt was found. A new DeepSeek research/qualification lane is still required. |
| InternVL3-2B + mmproj | R1 closure: exact model SHA `dc36eddc…7179`, projector SHA `a91c5252…78a0c`; 34/34 engine tests; V1 PASS, V2 PARTIAL, V3 FAIL, V4 FAIL, V5 PASS; negative matrix 5/5 fail-closed | Both files freshly hashed on L: and match the receipt: model 1,116,758,816 B; projector 337,012,000 B | **REAL VISION-ORGAN QUALIFICATION, WITH MEASURED QUALITY LIMITS.** Admission was not yet wired into the CLI call path at the R1 receipt. It is not a general coding/brain certificate. |

### Current selectable/certification contradictions to repair

1. `src/models/roster.mjs` says Qwen3.5 is unverified and has no SHA, while `E:\CipherHome\state\model-certifications.json` pins it as 4/4 certified.
2. The roster comment says Qwen is excluded by operator decision; the actual selectable roster contains Qwen3.5 and the certification store accepts it. This is not a coherent policy record.
3. `cipher-deep` means GLM-4-9B in the locked project-init/Claw ladder but Gemma 4 12B v2 in the current roster. These must not silently share an identity.
4. `src/models/catalog.mjs` already carries Qwen3.5 and LFM3 facts, while `roster.mjs` carries a second, conflicting artifact database. A single canonical evidence source is required.
5. `admitTier()` and the profile route builders admit on file size and presence. `verifyModelRoute()` can detect a hash mismatch, but `selectModelRoute()` does not invoke it. Size-only admission is unsafe.

## 4. Engine and worker lineage

| Engine/branch | What was proven | Worker attribution |
|---|---|---|
| `E:\covert-engine-r7` + `E:\covert-engine-thinking-20261103` | Current R7 binary freshly matches `CERTIFICATION.json`: 747,008 B, SHA `171dc6b4…61fa`, build `covert-engine-inprocess-b11946-gemma4-r7-20261117`; families `lfm3/lfm2/qwen2/qwen35/gemma4` | R7 receipt does not name an executing worker. Surrounding project records attribute the DeepSeek/ZCode platform work; do not invent a specific R7 author. |
| `E:\covert-engine-qwen35-runtime` | Historical Qwen35 certificates exist. The current `covert-engine-lfm3.exe` is 690,176 B / SHA `514e9aae…b909`, while the adjacent current `CERTIFICATION.json` names 673,280 B / `6d091720…af00`; the preserved `serve-r4` log identifies build `…qwen35-thinking-stream-r4-20261116` and READY | Qwen3.5 early work: ZCode/DeepSeek; P0 closure evidence is preserved in pc-manager. **Current binary/record identity mismatch requires recertification before use.** |
| `E:\covert-engine-first-inference\certified` | Old certified CPU engine remains byte-exact: 5,955,072 B / `afc9898d…4caf`; Qwen2.5’s six-task receipt belongs here | Qwen2.5 and LFM3 receipts name **DeepSeek**. |
| Separate llama.cpp LFM3 provider | LFM3 production certificate: 61/61 resident tests, 15/15 projection, 12/12 grounding, 35/35 assignment, 72/72 S3, real recovery and two-tool feedback | **DeepSeek**. This is a separately certified provider, not proof of native Covert LFM3 at that date. |
| `research/north-mini-code-native-20261115` | Native Cohere2MoE loader/planner/codecs/block executor; Phase-A real-block pass | Initial native implementation’s Mesh identity: **chatgpt**. The 2026-11-19 project journal entry names **DeepSeek-V4.1-Flash (Z Code)** for the Phase-A milestone; the receipt itself has no worker field. |
| `covert-engine-qwen35-candidate` (`glm4` arm) | GLM Q3_K_S real generation and 9/22 twice | GLM evidence names **GLM/ZCode**; final resident-selection recommendation is attributed to **glm-zcode**. |
| `E:\covert-engine-r1-vision` | InternVL vision contract, external Vulkan specialist, V1–V5 and negative matrix | Original first slice **DeepSeek**; closure/takeover **GLM/ZCode**. |
| `E:\pc-manager` | Current platform/PLAN MODE implementation and this audit | **minimax** owns the current ACTIVE assignment. Prior platform work is preserved, not attributed to minimax retroactively. |

## 5. Current local artifact inventory

### `E:\models`: 16 GGUF files = 12 model-weight files + 4 projectors

- Gemma E4B: Heretic and stock text models, plus one projector. Heretic matches the certified size. Stock is present but no role qualification was found.
- Gemma 12B: v2 Q3_K_M, official Q4_0, HauhauCS Q4_K_M, plus two projectors. v2 is unverified and measured slow/broken; official is not qualified; **HauhauCS is explicitly recorded truncated and must never be used**.
- Qwen2.5-Coder-3B and Qwen3.5-4B: present, but Qwen2.5’s accepted bytes were not revalidated on E: and the healthy C: duplicate fails the accepted hash.
- LFM2 2.6B frontier distill: present and hash-pinned; load/inference passed, behavioral certification failed.
- LFM2.5-1.2B: present but 453,693,440 B instead of the pinned 1,246,253,888 B; invalid for recovery.
- LFM3-Omni-2B + projector: present and matches the text-certified identity; projector support is not wired.
- WhiteRabbitNeo-V3-7B: only 41,381,888 B, no qualification evidence found; treat as an unqualified partial artifact, not a candidate ready to run.
- North Mini Code: listed; Phase-A receipt only, no direct fresh access under the storage gate.

### `L:\models`: 2 GGUF files = InternVL3-2B + its projector

Both freshly hashed and exactly match the R1 closure receipt. The old LFM2.5-2.6B and Qwen3.5-2B weight files are absent; tokenizer/verification sidecars remain and must not be mistaken for live models.

### `C:\CipherModels`

The Qwen2.5 duplicate is present with the correct size and Qwen2/36-layer metadata, but its fresh SHA-256 is `e96d5c966a02dd05c4c2f33fcaa39dd48ced10800968a4dd481823f44492762c`, not the accepted `3da3afe6…b460`. The GLM Q3_K_S file was not found.

### Historical artifacts absent from current stores

The following records were found and are not being silently counted as current options: LFM2.5-2.6B official and uncensored, LFM2.5-1.2B Thinking, LFM2.5-QAD, Qwen3.5-2B uncensored, SmolLM2-360M, Qwen2.5-Coder 0.5B/1.5B, mini-coder-4B Q4/Q8, Phi-3-mini, Qwen3-4B MiniMax-M2.1-Coder, Qwen3.5-4B Q5_K_M, and the GLM Q3_K_S artifact. Their records range from static format evidence to runtime/role rejection; none is promoted by this audit.

Research-only or rejected records also cover DeepSeek-R1-Distill-Qwen-1.5B, DeepSeek-Coder-1.3B, DavidAU LFM2.5 8B-A1B/24B-A2B (`lfm2moe`), and Ministral-3-8B. They are not current qualifications.

## 6. Runtime/cache findings that affect the build sequence

- The 96.9% / 9.5x result is real only for the isolated thinking-tree daemon, LFM2 2.6B, CPU, identical turns, and an enabled `--state-store` (`CACHE_ENABLEMENT_RESULT-20261120.json`). It is not a current R7 production hit rate.
- The R7 live reply measured `enabled:false`, `COLD_PATH`, `reused_tokens:0`, `save:SKIPPED_DISABLED`; production reuse is therefore **0% at that measurement**, not “96.9% already solved.”
- The current R7 binary has a model-digest cache, which is not prompt-prefix KV reuse. Do not add a nonexistent flag and call it optimization.
- Prefix reuse must be made prefix-aware, not just whole-prompt identical. Stable system/tool/identity content belongs first; volatile conversation and project state belongs last. Every result must report `reused_tokens`, `prompt_tokens`, `cache_mode`, `lookup`, prefill/TTFT, and the exact engine build.
- Runtime optimization must preserve the R7 fixes: batch 256/ubatch 128, chunked prefill, honest TTFT, load-time graph warm-up, one engine, and verified cleanup.

## 7. Recommended execution order

1. **Model/runtime truth slice:** one canonical evidence registry; exact hash-gated activation; stale sidecar refusal; explicit qualification scope and engine identity; recovery artifact fail-closed.
2. **Measured inference slice:** isolated R7 cache probe and prompt-prefix experiment; before/after fixed ladders, no production flag changes; expose truthful cache metrics.
3. **Specialist ladder:** requalify valid existing models by role; integrate InternVL as an organ with admission; research a suitable DeepSeek GGUF and GLM artifact only after checking pinned runtime architecture support.
4. **Closed-loop execution:** preserve PLAN MODE, repair permitted delegation, add repository symbols/typed tools/finish gates and deterministic verification before expanding UI breadth.
5. **DSH and Covert:** implement the already-established Direction-B DSH adapter first, then Direction-A narrow MCP surface; keep Covert IDE independent and connect through contracts.
6. **Real acceptance:** drive a real project through plan → delegate → execute → verify → ship → remember, with receipts, resource cleanup, and a restart/resume proof.

The immediate implementation plan for item 1 is `docs/superpowers/plans/2026-11-28-model-runtime-truth.md`.

## 8. Feasibility addendum (2026-11-28)

A read-only string inspection of the pinned `E:\covert-engine-r7\llama.dll` found implementation symbols for `deepseek2`, `glm4`, `cohere2moe`, and `lfm2moe`. The same architecture families are present in the Qwen35 runtime's `llama.dll`. This establishes that the pinned compute library already contains the required model implementations; it does not establish that the current Covert Engine admits or serves them.

The first-party R7 source still admits only `lfm3 | lfm2 | qwen2 | qwen35 | gemma4` at `crates/covert-engine-runtime/src/llama.rs:610`, with matching HTTP `supported_families` lists. Therefore DeepSeek-Coder-V2-Lite and GLM need an exact chat-template/renderer path, family admission, placement qualification, and recertification—not a new compute-library port. North needs its remaining Phase-B dispatch/BPE/generation/sampling/serving work. No 7.2 GB download was started from this finding.

**Ownership correction:** nomad explicitly assigned the entire Cipher platform, including these engine tasks, to minimax. They will be implemented by minimax in isolated engine branches and recertified, not handed off to another worker.
