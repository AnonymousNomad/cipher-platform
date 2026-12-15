# Cipher Platform — GLM, MiniMax, vision/audio sweep

**Date:** 2026-12-14
**Status:** RESEARCHED; owner decision pending
**Scope:** local coding/planning candidates plus exactly four sensory candidates.
**No download, engine test, serving, product-code change, credential use, paid API, training, approval or role qualification occurred.**

## Verdict summary

| Candidate | Disposition | Evidence-bounded verdict |
|---|---|---|
| GLM-4-9B-0414 | **PROPOSED / NOT APPROVED** | IQ4_XS and Q3_K_L are laptop-scale; official Z.ai material limits the 9B role, so coding/planning value is unproven. |
| GLM-4.7-Flash | **WATCH** | Stronger official coding evidence, but the smallest opened quant is 18132721120 B / 16.887 GiB and creates substantial mmap/paging risk. |
| MiniMax M2 / M2.1 / M2.5 / M2.7 | **REJECT-FOR-NOW locally** | Each published weight list totals about **214.329 GiB**; active parameters do not make the complete artifact small. |
| MiniMax M3 | **REJECT-FOR-NOW locally** | Published safetensors total **795.514 GiB**. |
| MiniMax M3.1-Flash | **REJECT-FOR-NOW locally** | Published safetensors total **235.083 GiB including DSpark**; the separate hosted route is unchanged. |
| MiniMax SynLogic-7B | **WATCH** | The realistic small MiniMax exception: Q4_K_M is **4.361 GiB**, but its evidence is logical reasoning, not coding. |
| LFM2.5-VL-450M | **PROPOSED / NOT APPROVED** | Smallest credible new general-vision candidate: **332,128,736 B / 0.309 GiB** with Q8 projector; not fine-grained OCR. |
| LFM3-VL-2B | **WATCH** | Larger **1.213 GiB** general image/video fallback; measure on-disk Omni and 450M first. |
| LFM3-Audio-2B | **WATCH** | Official GGUF supports ASR and TTS through llama.cpp **b11960+**; existing Whisper/Piper/Omni baselines come first. |
| DeepSeek-OCR-2 | **PROPOSED / NOT APPROVED** | Dedicated OCR/document-to-Markdown candidate, **6.313 GiB BF16**; not general vision, coding, ASR or TTS. |

**PROPOSED means a bounded measurement candidate only.** It does not mean owner approval, acquisition, runtime compatibility or promotion.

## Fit and engine rules

- Prior local measurements: GTX 1060 6 GiB, 16 GB RAM, one warm slot, approximately **5,294 MiB for weights + KV** after measured runtime overhead. Free memory varies; no new resource measurement was taken in this sweep.
- **GPU-BORDERLINE** means the artifact may approach that budget before context and runtime variation. **CPU-SPILL** means partial offload/mmap is possible in principle, not that throughput is acceptable.
- Per D100–D105, architecture admission, renderers, placement and runtime work are **bridges we build, never pseudo-blockers**. Conversely, a GGUF or architecture string is not evidence of working local serving.
- Current engine admission and prompt rendering remain unchanged. GLM needs explicit glm4/glm4_moe_lite support verification, admission and a byte-exact renderer; sensory models need the appropriate libmtmd/projector/audio path.
- Existing on-disk **LFM3-Omni-2B + projector**, installed **Whisper ASR**, and **Piper TTS** are baselines, not newly qualified candidates in this report.

# 1. GLM coding/planning candidates

## GLM-4-9B-0414 — PROPOSED / NOT APPROVED

**Claim (27 words):** Laptop-scale through IQ4_XS or Q3_K_L, but official role evidence is weaker than LM Studio’s coding label; measure before considering a coding or planning slot.

**Official URLs:** [Z.ai GLM-4 README](https://raw.githubusercontent.com/zai-org/GLM-4/main/README.md), [official model card](https://huggingface.co/zai-org/GLM-4-9B-0414/raw/main/README.md), [config](https://huggingface.co/zai-org/GLM-4-9B-0414/raw/main/config.json), [MIT licence](https://huggingface.co/zai-org/GLM-4-9B-0414/raw/main/LICENSE), [official blobs API](https://huggingface.co/api/models/zai-org/GLM-4-9B-0414?blobs=true).

### Exact sizes

Official BF16 weights comprise four shards:

| Shard | Bytes |
|---|---:|
| model-00001-of-00004.safetensors | 4,984,283,160 |
| model-00002-of-00004.safetensors | 4,895,274,600 |
| model-00003-of-00004.safetensors | 4,895,274,616 |
| model-00004-of-00004.safetensors | 4,025,786,080 |
| **Complete BF16 shard total** | **18800618456 (17.509 GiB)** |

Each GGUF below is a **single complete artifact**, not a quant set to sum with other quants. Bartowski’s opened card marks these files Split=false.

| Opened mirror artifact | Exact size |
|---|---:|
| bartowski THUDM_GLM-4-9B-0414-IQ4_XS.gguf | **5262275968 B / 4.901 GiB; 5018.5 MiB** |
| lmstudio-community GLM-4-9B-0414-Q3_K_L.gguf | 5196608640 B / 4.840 GiB |
| lmstudio-community GLM-4-9B-0414-Q4_K_M.gguf | 6166574208 B / 5.743 GiB |
| lmstudio-community GLM-4-9B-0414-Q6_K.gguf | 8266642560 B / 7.699 GiB |
| lmstudio-community GLM-4-9B-0414-Q8_0.gguf | 9999611008 B / 9.313 GiB |

GGUF sources: [LM Studio card](https://huggingface.co/lmstudio-community/GLM-4-9B-0414-GGUF/raw/main/README.md), [LM Studio blobs](https://huggingface.co/api/models/lmstudio-community/GLM-4-9B-0414-GGUF?blobs=true), [bartowski card](https://huggingface.co/bartowski/THUDM_GLM-4-9B-0414-GGUF/raw/main/README.md), [bartowski blobs](https://huggingface.co/api/models/bartowski/THUDM_GLM-4-9B-0414-GGUF?blobs=true).

The older “IQ4_XS about 5,037 MB” record is therefore only approximate. The currently opened exact artifact is **5,262,275,968 B = 5018.5 MiB = 4.901 GiB**.

### Licence, architecture and role

- **Licence:** MIT; the complete official licence was opened and read.
- **Architecture:** Glm4ForCausalLM / glm4, BF16 source, 40 layers, 32 attention heads, 2 KV heads, native 32,768 positions.
- **Official limitation:** Z.ai’s GLM-4 README states that GLM-4-9B-0414 **has not undergone the same agent-capability enhancements as GLM-4-32B-0414** and is instead optimized primarily for large-scale batch operations such as translation.
- LM Studio’s community card says “advanced coding, artifact generation, function calling, and agentic capabilities,” but that community description does not override Z.ai’s explicit 9B limitation. No local coding result supports it.

### Fit class and runtime bridge

**GPU-BORDERLINE for IQ4_XS/Q3_K_L; CPU-SPILL for Q4_K_M.** From the opened geometry, an FP16 KV estimate is 40 KiB/token, hence 320 MiB at 8,192 tokens. IQ4_XS plus that estimate leaves only about -44.5 MiB inside the old 5,294-MiB envelope. This is an estimate, not an admission measurement.

Required bridge: verify glm4 support in our newer llama library, widen admission, implement and hash-check the GLM prompt renderer, then measure placement. The community quant used llama.cpp b5228; that does not certify Cipher’s pinned engine.

**Next measurement:** At context 8,192, verify rendered-prompt bytes, then record RSS, VRAM, paging and 200-token decode for IQ4_XS; afterwards run 20 multi-file repair and 20 planning tasks against cipher E4B.

## GLM-4.7-Flash — WATCH

**Claim (24 words):** Official 30B-A3B coding evidence is attractive, but the smallest opened GGUF is 16.887 GiB, making mmap behaviour and sustained paging the decisive unanswered measurement.

**URLs:** [official card](https://huggingface.co/zai-org/GLM-4.7-Flash/raw/main/README.md), [config](https://huggingface.co/zai-org/GLM-4.7-Flash/raw/main/config.json), [official blobs](https://huggingface.co/api/models/zai-org/GLM-4.7-Flash?blobs=true), [LM Studio card](https://huggingface.co/lmstudio-community/GLM-4.7-Flash-GGUF/raw/main/README.md), [LM Studio blobs](https://huggingface.co/api/models/lmstudio-community/GLM-4.7-Flash-GGUF?blobs=true).

- **Exact size:** smallest opened quant, GLM-4.7-Flash-Q4_K_M.gguf, **18132721120 B / 16.887 GiB**. Other opened quants: Q6_K 24614785504 B / 22.924 GiB; Q8_0 31842799072 B / 29.656 GiB. Each is one file.
- **Official source weights:** 48 safetensors shards totalling **62444175504 B / 58.156 GiB**.
- **Licence:** MIT declared by the official card/API. Both /raw/main/LICENSE and /raw/main/LICENSE.md returned 404, so the full licence text is **UNVERIFIED**.
- **Architecture:** Glm4MoeLiteForCausalLM / glm4_moe_lite; 30B-A3B MoE, 64 routed experts, four routed experts per token plus shared expert, 47 layers.
- **Role evidence:** official card publishes SWE-bench Verified 59.2 and LiveCodeBench v6 64.0. These are vendor results, not local qualification.
- **Fit class:** **MMAP/PAGING RISK**. The Q4 artifact alone exceeds this laptop’s roughly 15.93-GiB physical RAM. Three billion active parameters does not reduce the stored artifact or prove acceptable expert paging.

Required bridge: glm4_moe_lite admission/support, byte-exact renderer, expert placement and optional MTP handling. These are engineering costs, not a permanent prohibition.

**Next measurement:** Only if Nomad selects it: at context 8,192 record RSS, VRAM, page faults and 200-token decode; if stable, compare 20 coding tasks against the 9B candidate.

# 2. MiniMax local candidates

The [official MiniMaxAI catalogue API](https://huggingface.co/api/models?author=MiniMaxAI&limit=100) returned 24 model IDs. SynLogic-7B is the only identified sub-10B text reasoning candidate in that opened list; VTP-Small is vision feature extraction, not a coding assistant. This is a current catalogue observation, not a claim about future releases.

## MiniMax M2 / M2.1 / M2.5 / M2.7 — REJECT-FOR-NOW locally

**Claim (22 words):** Excellent official coding and agent evidence cannot overcome roughly 214.329 GiB of published weights per version on a 16-GB, one-warm-slot laptop.

| ID | Published safetensors blob sum | Blob count | Licence evidence |
|---|---:|---:|---|
| MiniMax-M2 | **230134264792 B / 214.329 GiB** | 130 | Modified MIT; additional display condition above 100M MAU or US$30M ARR |
| MiniMax-M2.1 | **230134264792 B / 214.329 GiB** | 130 | Modified MIT; commercial products/services must display “MiniMax M2.1” |
| MiniMax-M2.5 | **230134264560 B / 214.329 GiB** | 125 | Card declares modified-MIT; full licence **UNVERIFIED** after 404s |
| MiniMax-M2.7 | **230134260592 B / 214.329 GiB** | 125 | Non-commercial licence; commercial use requires prior written authorization |

**Primary sources:**

- M2: [card](https://huggingface.co/MiniMaxAI/MiniMax-M2/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M2/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M2?blobs=true), [full licence](https://raw.githubusercontent.com/MiniMax-AI/MiniMax-M2/main/LICENSE).
- M2.1: [card](https://huggingface.co/MiniMaxAI/MiniMax-M2.1/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M2.1/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M2.1?blobs=true), [full licence](https://raw.githubusercontent.com/MiniMax-AI/MiniMax-M2.1/main/LICENSE).
- M2.5: [card](https://huggingface.co/MiniMaxAI/MiniMax-M2.5/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M2.5/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M2.5?blobs=true).
- M2.7: [card](https://huggingface.co/MiniMaxAI/MiniMax-M2.7/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M2.7/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M2.7?blobs=true), [full licence](https://huggingface.co/MiniMaxAI/MiniMax-M2.7/raw/main/LICENSE).

**Architecture:** MiniMaxM2ForCausalLM / minimax_m2, FP8 MoE, 62 layers, 256 local experts and eight experts per token. M2’s card states 230B total and 10B active parameters; active count is compute evidence, not local storage fit.

**Role:** official cards provide substantial coding, terminal, tool-use and agentic evidence. That role strength is why the family matters, not evidence that this host can serve it.

**Fit class:** **REJECT-FOR-NOW locally**. No architecture inference or hypothetical extreme quant changes the opened artifact arithmetic. M2.5 and M2.7 shard names advertise more shards than the API returned; totals above are exact for the published blob lists, not completeness certification.

**Next measurement:** None on this host. Reassess only when a specific official smaller artifact is published; first recompute complete bytes, then measure RSS/paging and 200-token decode.

## MiniMax M3 — REJECT-FOR-NOW locally

**Claim (19 words):** Native multimodal coding strength is irrelevant to this laptop’s local slot when the published weight list alone totals 795.514 GiB.

**URLs:** [card](https://huggingface.co/MiniMaxAI/MiniMax-M3/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M3/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M3?blobs=true), [licence](https://huggingface.co/MiniMaxAI/MiniMax-M3/raw/main/LICENSE).

- **Exact size:** 59 safetensors blobs, **854176398808 B / 795.514 GiB**.
- **Architecture:** MiniMaxM3SparseForConditionalGeneration / minimax_m3_vl; native image/video/text MoE with sparse attention. Card states approximately 428B total and 23B active.
- **Licence:** MiniMax Community License; commercial attribution and one-time notice, with prior written authorization above US$20M yearly revenue.
- **Role/fit:** coding and cowork, **REJECT-FOR-NOW locally**. No local run is justified by the opened sizes.

**Next measurement:** No local measurement; revisit only a specifically published smaller official artifact.

## MiniMax M3.1-Flash — REJECT-FOR-NOW locally

**Claim (21 words):** M3.1-Flash improves official agentic coding evidence, but its 235.083-GiB published artifact is not a local laptop candidate; hosted usage remains separate.

**URLs:** [card](https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash/raw/main/config.json), [blobs](https://huggingface.co/api/models/MiniMaxAI/MiniMax-M3.1-Flash?blobs=true), [licence](https://huggingface.co/MiniMaxAI/MiniMax-M3.1-Flash/raw/main/LICENSE).

- **Exact published total:** 49 safetensors blobs, **252418287306 B / 235.083 GiB**, including DSpark draft head **2301867426 B / 2.144 GiB**.
- **Main-model blob subtotal:** **250116419880 B / 232.939 GiB**; the headline total deliberately includes the draft head.
- **Architecture:** MiniMaxM3SparseForConditionalGeneration / minimax_m3_vl; native multimodal sparse MoE with quantization-aware training and DSpark. Card states approximately 428B total and 23B active.
- **Licence:** MiniMax Community License; commercial attribution and one-time notice, with prior written authorization above US$20M yearly revenue.
- **Fit:** **REJECT-FOR-NOW locally**. The existing hosted M3.1-Flash cloud route is a separate deployment choice and is not changed by this local rejection.

**Next measurement:** None locally; do not spend resources attempting a flagship load. Keep any cloud evaluation in the existing cloud lane.

## MiniMax SynLogic-7B — WATCH

**Claim (23 words):** This is the realistic small MiniMax exception, but official evidence targets logical reasoning and mathematics, not general coding, tool selection or software-engineering competence.

**URLs:** [official card](https://huggingface.co/MiniMaxAI/SynLogic-7B/raw/main/README.md), [config](https://huggingface.co/MiniMaxAI/SynLogic-7B/raw/main/config.json), [official blobs](https://huggingface.co/api/models/MiniMaxAI/SynLogic-7B?blobs=true), [GGUF mirror card](https://huggingface.co/mradermacher/SynLogic-7B-GGUF/raw/main/README.md), [GGUF blobs](https://huggingface.co/api/models/mradermacher/SynLogic-7B-GGUF?blobs=true).

- **Official BF16 size:** four shards, **15231271864 B / 14.185 GiB**.
- **Practical GGUF:** Q4_K_M **4683074304 B / 4.361 GiB**; IQ4_XS **4250299136 B / 3.958 GiB**. Each is one complete file.
- **Licence:** MIT declared in the official card/API and mirror. Official /raw/main/LICENSE returned 404, so the full official licence file is **UNVERIFIED**.
- **Architecture:** Qwen2ForCausalLM / qwen2, 28 layers, based on Qwen2.5-7B-Base. Qwen2 is already in Cipher’s prior admission list; prompt rendering and actual serving remain unverified.
- **Role/fit:** logical reasoning, **GPU-CANDIDATE / WATCH**, not a coding replacement. No training is proposed; the publisher’s own RL provenance is descriptive only.

**Next measurement:** At context 8,192, run 20 logic and 20 planning tasks with 200-token decode; record prompt bytes, RSS, VRAM and paging, and compare against GLM-4-9B rather than assuming coding competence.

# 3. Sensory candidates — exactly four

## A. LFM2.5-VL-450M — PROPOSED / NOT APPROVED — general vision

**Claim (22 words):** Smallest credible general-vision addition at 0.309 GiB with projector, intended for captioning, detection and grounding, explicitly not knowledge-intensive work or fine-grained OCR.

**URLs:** [native card](https://huggingface.co/LiquidAI/LFM2.5-VL-450M/raw/main/README.md), [config](https://huggingface.co/LiquidAI/LFM2.5-VL-450M/raw/main/config.json), [native blobs](https://huggingface.co/api/models/LiquidAI/LFM2.5-VL-450M?blobs=true), [GGUF card](https://huggingface.co/LiquidAI/LFM2.5-VL-450M-GGUF/raw/main/README.md), [GGUF blobs](https://huggingface.co/api/models/LiquidAI/LFM2.5-VL-450M-GGUF?blobs=true), [licence](https://huggingface.co/LiquidAI/LFM2.5-VL-450M/raw/main/LICENSE).

| Required Q4_K_M + Q8 projector artifacts | Exact bytes |
|---|---:|
| LFM2.5-VL-450M-Q4_K_M.gguf | 229313568 |
| mmproj-LFM2.5-VL-450m-Q8_0.gguf | 102815168 |
| **Complete pair total** | **332128736 (0.309 GiB)** |

- **Native size:** 897484568 B / 0.836 GiB.
- **Licence:** LFM Open License v1.0; commercial use is licensed only while annual revenue does not exceed US$10M; commercial use above that threshold is not licensed.
- **Architecture:** Lfm2VlForConditionalGeneration / lfm2_vl; LFM2 text backbone with SigLIP2 NaFlex 86M vision encoder.
- **Role boundary:** general captioning, object detection and bounding-box grounding. The official card says it is not well suited to knowledge-intensive tasks or fine-grained OCR.
- **Fit class:** **SMALL GPU-CANDIDATE**. Cipher still needs the libmtmd/projector bridge and byte-exact ChatML-like vision template; no existing-r7 inference is claimed.

**Next measurement:** Thirty engine screenshots: caption, detection and grounding accuracy plus per-image latency/RSS/VRAM; include fine-OCR negative controls and compare on-disk LFM3-Omni first.

## B. LFM3-VL-2B — WATCH — general image/video vision

**Claim (21 words):** A stronger 1.213-GiB image/video fallback, but not a coding or complex-reasoning model; it should earn a download only after cheaper baselines fail.

**URLs:** [native card](https://huggingface.co/LiquidAI/LFM3-VL-2B/raw/main/README.md), [config](https://huggingface.co/LiquidAI/LFM3-VL-2B/raw/main/config.json), [native blobs](https://huggingface.co/api/models/LiquidAI/LFM3-VL-2B?blobs=true), [GGUF card](https://huggingface.co/LiquidAI/LFM3-VL-2B-GGUF/raw/main/README.md), [GGUF blobs](https://huggingface.co/api/models/LiquidAI/LFM3-VL-2B-GGUF?blobs=true), [licence](https://huggingface.co/LiquidAI/LFM3-VL-2B/raw/main/LICENSE).

| Required Q4_K_M + Q8 projector artifacts | Exact bytes |
|---|---:|
| LFM3-VL-2B-Q4_K_M.gguf | 1099627808 |
| mmproj-LFM3-VL-2B-Q8_0.gguf | 203031872 |
| **Complete pair total** | **1302659680 (1.213 GiB)** |

- **Native size:** 3836417920 B / 3.573 GiB. Card gives 1.92B parameters: 1.73B language, 164M vision and 25M projector.
- **Licence:** LFM Open License v1.0; commercial use is licensed only while annual revenue does not exceed US$10M; commercial use above that threshold is not licensed.
- **Architecture:** Lfm3VlForConditionalGeneration / lfm3_vl with LFM3 text and native vision encoder.
- **Role boundary:** image/video understanding and grounding. The official card does not recommend it for coding, multi-turn conversations or complex reasoning.
- **Fit class:** **GPU-CANDIDATE / WATCH**. The GGUF card documents supported llama.cpp applications; Cipher’s libmtmd, projector and renderer bridge is still required.

**Next measurement:** Repeat the same 30-screenshot battery plus five short clips; measure task accuracy, frame latency and peak memory against 450M and on-disk Omni.

## C. LFM3-Audio-2B — WATCH — ASR and TTS, measured separately

**Claim (23 words):** Official GGUF supports speech recognition and synthesis at laptop-scale sizes through llama.cpp b11960+, but installed Whisper/Piper and on-disk Omni must be compared first.

**URLs:** [native card](https://huggingface.co/LiquidAI/LFM3-Audio-2B/raw/main/README.md), [config](https://huggingface.co/LiquidAI/LFM3-Audio-2B/raw/main/config.json), [native blobs](https://huggingface.co/api/models/LiquidAI/LFM3-Audio-2B?blobs=true), [GGUF card](https://huggingface.co/LiquidAI/LFM3-Audio-2B-GGUF/raw/main/README.md), [GGUF blobs](https://huggingface.co/api/models/LiquidAI/LFM3-Audio-2B-GGUF?blobs=true), [licence](https://huggingface.co/LiquidAI/LFM3-Audio-2B/raw/main/LICENSE).

| Audio artifact pair | Exact total |
|---|---:|
| Q4_K_M model 1099626016 B + Q8 projector 303811840 B | **1403437856 B / 1.307 GiB** |
| Q4_K_M model + Q4_K_M projector 172418048 B | **1272044064 B / 1.185 GiB** |

- **Native repository weights:** 4151872860 B / 3.867 GiB, including the separate audio tokenizer.
- **Licence:** LFM Open License v1.0; commercial use is licensed only while annual revenue does not exceed US$10M; commercial use above that threshold is not licensed.
- **Architecture:** Lfm3AudioForConditionalGeneration / lfm3_audio; LFM3 backbone, causal audio encoder and LiquidCodec tokenizer.
- **ASR role:** 16-kHz audio to text, including multilingual transcription. **TTS role:** text to 24-kHz speech through the documented llama-tts route. Voice chat is a third workflow and is English-only according to the card.
- **Runtime bridge:** the official GGUF card explicitly requires **llama.cpp b11960+** and documents ASR, llama-tts and realtime support. Cipher’s pinned b11946 therefore needs the runtime/projector/audio bridge; no current compatibility claim.

**Next measurement:** Twenty fixed clips for ASR WER/RTF and twenty prompts for TTS RTF/blind quality, reported separately against installed Whisper/Piper and on-disk Omni.

## D. DeepSeek-OCR-2 — PROPOSED / NOT APPROVED — dedicated OCR

**Claim (20 words):** Storage-feasible dedicated OCR and document-grounding candidate, not general vision or coding; its BF16 memory and custom runtime remain completely unmeasured here.

**URLs:** [official card](https://huggingface.co/deepseek-ai/DeepSeek-OCR-2/raw/main/README.md), [config](https://huggingface.co/deepseek-ai/DeepSeek-OCR-2/raw/main/config.json), [blobs](https://huggingface.co/api/models/deepseek-ai/DeepSeek-OCR-2?blobs=true), [Apache licence](https://huggingface.co/deepseek-ai/DeepSeek-OCR-2/raw/main/LICENSE.txt).

- **Exact size:** one model-00001-of-000001.safetensors, **6778573880 B / 6.313 GiB**. D105’s tensor accounting gives 3,389,119,360 BF16 parameters.
- **Licence:** Apache-2.0; full text opened.
- **Architecture:** DeepseekOCR2ForCausalLM / deepseek_vl_v2 with custom Transformers code.
- **Role boundary:** OCR, document grounding and conversion to Markdown. It is not the general screenshot sensor, ASR model, TTS voice, coding model or planning model.
- **Fit class:** **STORAGE-FEASIBLE ONLY**. BF16 weights alone exceed 6 GiB VRAM before runtime overhead. The card’s reference path uses trust_remote_code=true, CUDA, BF16 and flash-attention-2; GTX 1060 compatibility and CPU spill are NOT_MEASURED.
- **Runtime bridge:** establish a supported custom Transformers/vLLM or own-engine path. The presence of a deepseekocr string in an existing library does not establish OCR-2 compatibility.

**Next measurement:** First establish a working CPU/CUDA path; then use 20 documents to measure character error, Markdown/table correctness, page latency and peak RSS/VRAM.

# 4. Recommended disposition and owner-choice sequence

1. **No-download sensory baseline first:** measure the existing LFM3-Omni, Whisper and Piper artifacts before acquiring LFM3-VL or LFM3-Audio.
2. **If Nomad wants one bounded GLM probe:** choose GLM-4-9B IQ4_XS, record the renderer/resource receipt, and let repair/planning results decide; do not infer utility from the family label.
3. **If a small new general-vision sensor is wanted:** LFM2.5-VL-450M is the smallest credible proposal. Keep LFM3-VL as the quality fallback.
4. **If document OCR is a real requirement:** retain DeepSeek-OCR-2 as a separate proposed OCR probe, not a general-vision substitute.
5. **Keep SynLogic-7B and GLM-4.7-Flash on WATCH:** one is role-specialized; the other carries substantial paging risk.
6. **Reject current MiniMax flagship artifacts locally for now.** This does not alter the separate hosted M3.1-Flash route or forbid future smaller releases.

# 5. Explicit unknowns and failed verification

- No model was downloaded, hashed, loaded, served or role-qualified; no throughput, quality, memory or compatibility result is claimed.
- Hugging Face byte totals are computed from opened ?blobs=true file lists. They are not publisher-hash verification or an independent completeness proof.
- M2.5 and M2.7 published blob-list completeness is unresolved where shard names advertise more shards than returned entries.
- M2.5’s card declares modified-MIT, but its full licence was not opened: [HF LICENSE 404](https://huggingface.co/MiniMaxAI/MiniMax-M2.5/raw/main/LICENSE), [HF LICENSE.md 404](https://huggingface.co/MiniMaxAI/MiniMax-M2.5/raw/main/LICENSE.md), [GitHub LICENSE 404](https://github.com/MiniMax-AI/MiniMax-M2.5/blob/main/LICENSE).
- GLM-4.7-Flash declares MIT, but [LICENSE 404](https://huggingface.co/zai-org/GLM-4.7-Flash/raw/main/LICENSE) and [LICENSE.md 404](https://huggingface.co/zai-org/GLM-4.7-Flash/raw/main/LICENSE.md) leave its full text unverified.
- SynLogic-7B declares MIT, but [official LICENSE 404](https://huggingface.co/MiniMaxAI/SynLogic-7B/raw/main/LICENSE) leaves its full text unverified.
- M2 and M2.1 HF /raw/main/LICENSE paths returned 404; their full licences were instead opened successfully from the official GitHub links cited above.
- No current free-RAM/VRAM measurement was taken; fit classes use the earlier 5,294-MiB planning envelope only.
- Smaller unopened community quants may exist. “Smallest opened” is deliberately narrower than “smallest available anywhere.”
- No claim is made that the official MiniMax catalogue is frozen or that a future small coding model cannot appear.

# 6. Source register

## OPENED — local project evidence

- E:/cipher-platform/AGENT_NOTES.md
- E:/cipher-platform/decisions/DECISION_LOG.md — D100–D105
- E:/cipher-platform/research/LINEUP_2026-12-07.md
- E:/cipher-platform/research/SESSION_RECORD_2026-12-07.md

## OPENED — external primary/model sources

Every external URL cited in the candidate sections and failed-verification list above was actually fetched. HTTP 200 opened sources support claims; 404 entries are explicitly UNVERIFIED and support no positive licence-text claim. The opened set comprises:

- Z.ai official GLM-4 GitHub README; GLM-4-9B and GLM-4.7 cards/configs/blob APIs; GLM-4-9B full MIT licence.
- LM Studio GLM-4-9B and GLM-4.7 GGUF cards/blob APIs; bartowski GLM-4-9B GGUF card/blob API.
- MiniMaxAI official organization API; M2, M2.1, M2.5, M2.7, M3, M3.1-Flash and SynLogic cards/configs/blob APIs.
- MiniMax M2 and M2.1 official GitHub licences; M2.7, M3 and M3.1-Flash full HF licences.
- mradermacher SynLogic-7B-GGUF card/blob API.
- LiquidAI LFM2.5-VL-450M, LFM3-VL-2B and LFM3-Audio-2B native cards/configs/licences/blob APIs and official GGUF cards/blob APIs.
- DeepSeek-OCR-2 official card/config/Apache-2.0 licence/blob API.

## SNIPPET-ONLY

**No load-bearing claim relies on a search snippet.** Web-search snippets were used only to discover official repository URLs, which were then opened separately. There are no snippet-only citations in the verdicts.

## UNVERIFIED

The licence-file 404s and completeness limitations listed in section 5 are unverified. No failed fetch was used as evidence of absence beyond the specific file path returning 404.
