# Cipher Platform — conditional Qwen/MoE coding sweep

Date: 2026-12-14
Status: RESEARCHED RECOMMENDATION ONLY — owner decides
Scope: six Qwen/Qwen-derived candidate families, the missing Qwen3.5-4B artifact as context, and MoE/control comparisons.

No model was approved, downloaded, acquired, served, qualified, or selected by this research. No engine test, product-code change, credential access, paid API, gradient training, or Unsloth implementation path occurred. Architecture/renderers/placement remain bridges to build, not pseudo-blockers.

## Verdict summary

| Candidate/family | Disposition | Exact smallest defensible GGUF set considered | Reason |
|---|---|---:|---|
| Tesslate/OmniCoder-9B — QWEN-DERIVED | PROPOSED | 4,623,524,160 B / 4.306 GiB | Compact Apache-declared coder; publisher Terminal-Bench improvement needs local reproduction. |
| ornith-ai/Ornith-1.5-9B — QWEN/GEMMA LINEAGE | PROPOSED, licence gate first | 4,623,524,896 B / 4.306 GiB | Strongest practical publisher coding table; compact dense base is preferable to marginal 35B. |
| junafinity/Ornith-1.5-9B-uncensored — QWEN/GEMMA LINEAGE | WATCH | 4,623,525,024 B / 4.306 GiB | No coding-retention benchmark; Apache-2.0 derivative declaration conflicts with upstream MIT metadata. |
| Kwaipilot/KAT-Coder-V2.5-Dev — QWEN-DERIVED | WATCH | 14,870,829,472 B / 13.850 GiB | Strong publisher coding evidence, but IQ3 quality and 16-GB laptop placement are unmeasured. |
| ornith-ai/Ornith-1.5-35B-A3B — QWEN/GEMMA LINEAGE | WATCH | 15,340,447,392 B / 14.287 GiB | Excellent publisher BF16/agent results do not establish low-quant or local usability. |
| peculiar-ragdoll/Tiel-Coder-35B-A3B — QWEN/GEMMA LINEAGE | REJECT-FOR-NOW | 13,211,177,344 B / 12.304 GiB, size evidence only | Ornith requant plus Sharp template, not a new coder; benchmarked Q4 is 22.4 GB and laptop tier is unbenchmarked. |
| Hcompany/Holo-3.1-35B-A3B — QWEN-DERIVED | REJECT-FOR-NOW for coding | 22,197,153,888 B / 20.673 GiB with projector | Opened evidence is computer-use/GUI, not software engineering; artifact also exceeds practical memory. |
| openbmb/MiniCPM-V-4.7-35B-A3B — QWEN BACKBONE | REJECT-FOR-NOW for coding | 19,847,862,240 B / 18.485 GiB with projector | Vision/on-device candidate, no opened coding-agent evidence, and recommended IQ4 tier is too large. |
| Existing Qwen3.5-4B Q4_K_M — QWEN | WATCH / RESTORE-IDENTITY | 2,783,446,368 B / 2.592 GiB current candidate only | Historical 4/4 certification survives, but the certified artifact is missing; a current GGUF is not automatically that artifact. |

PROPOSED means worth presenting for Nomad's choice, never owner approval. WATCH means do not acquire yet. REJECT-FOR-NOW is bounded to this coding lane and current evidence.

### Recommended order

1. Run the already-present, approved Gemma4-12B HauhauCS baseline first; this requires no download and remains unqualified until measured.
2. For a new compact coding measurement, choose OmniCoder Q3_K_M for the cleanest Apache-declared path, or Ornith-1.5-9B Q3_K_M after reconciling its licence metadata. Ornith has the stronger publisher coding table.
3. Keep KAT and 35B Ornith as WATCH fallbacks only if compact candidates miss the quality bar. Do not start with marginal 13–15 GiB low-quant artifacts.
4. Keep gpt-oss-20b as the existing proposed-not-approved Slot C. Do not displace approved DeepSeek-Coder-V2-Lite or approved HauhauCS by elimination.
5. Exclude Tiel, Holo, MiniCPM, and LFM2.5 from the present coding selection for the specific reasons below.

## Measurement and arithmetic rules

GiB means bytes / 1,073,741,824. Byte totals below are summed from actually opened Hugging Face ?blobs=true file inventories. Every selected quant is one complete GGUF file; where vision is the candidate's role, the required projector is explicitly included. Optional MTP, imatrix, draft heads, and projectors are otherwise excluded.

“Smallest defensible” means the lowest standard tier worth a local quality gate, not a claim of proven quant quality. Q2-only savings are not treated as sufficient justification for an agentic coder. No throughput, KV size, current free RAM/VRAM, or runtime compatibility was measured in this lane.

Fit classes: COMPACT = plausible bounded-context candidate; CPU-SPILL = partial offload required; MARGINAL-16GB = memory admission and mmap/placement measurement essential; EXCLUDED = role, provenance, path, or artifact size fails this sweep.

## 1. Tesslate/OmniCoder-9B — PROPOSED — QWEN-DERIVED

Claim (25 words): Qwen-derived dense coder with publisher-reported Terminal-Bench gains and practical Q3 size; contradictory benchmark metadata and quant quality require local verification.

- Primary card: <https://huggingface.co/Tesslate/OmniCoder-9B/raw/main/README.md>
- Config: <https://huggingface.co/Tesslate/OmniCoder-9B/raw/main/config.json>
- Exact GGUF inventory: <https://huggingface.co/api/models/Tesslate/OmniCoder-9B-GGUF?blobs=true>
- Licence: Apache-2.0 declared in the opened card/API. Base is explicitly Qwen/Qwen3.5-9B.
- Architecture: dense Qwen3.5 hybrid, Qwen3_5ForConditionalGeneration; 32 layers, gated DeltaNet/full-attention interleave, native 262,144 context; vision tower exists but is unnecessary for text coding.
- Role evidence: publisher reports Terminal-Bench 2.0 23.6 (21/89) versus Qwen3.5-9B 14.6, and GPQA Diamond 83.8. The card's YAML instead says Terminal-Bench 28.1; this contradiction remains unresolved. No independent or Q3 reproduction was opened.

| Required file | Bytes | GiB | Publisher SHA-256 |
|---|---:|---:|---|
| omnicoder-9b-q3_k_m.gguf | 4,623,524,160 | 4.306 | 881c47477a2193fdc665e13a859f7b541162ce323f798abb5c6fb94c49954051 |
| Complete Q3_K_M total, one shard | 4,623,524,160 | 4.306 | — |

Fit class: COMPACT, subject to real KV and runtime measurement.
Runtime bridge: retain qwen35 admission; implement byte-exact Jinja/tool rendering and required sampling controls. Do not assume generic ChatML reproduces the card's agent behaviour.
Smallest next measurement: after owner authorization, run one Q3 artifact at ctx 8192 through TOOL/CODE/AGENT/REFUSE, a 200-token decode, and peak RAM/VRAM recording against the same control prompts.

## 2. Ornith-1.5-9B base — PROPOSED, licence gate first — QWEN/GEMMA LINEAGE FLAGGED

Claim (24 words): Dense Ornith 9B is the strongest practical candidate on publisher coding tables; ablated and 35B variants require separate quality and provenance gates.

- Base card: <https://huggingface.co/ornith-ai/Ornith-1.5-9B/raw/main/README.md>
- Conventional base GGUF inventory: <https://huggingface.co/api/models/mradermacher/Ornith-1.5-9B-GGUF?blobs=true>
- Official GGUF inventory: <https://huggingface.co/api/models/ornith-ai/Ornith-1.5-9B-GGUF?blobs=true>
- Lineage: the card says Ornith-1.0 was developed on Qwen3.5 and Gemma4; this 9B config is Qwen3.5 dense hybrid. Exact contribution of each ancestor is not specified.
- Licence: MIT declared upstream, but <https://huggingface.co/ornith-ai/Ornith-1.5-9B/raw/main/LICENSE> returned 404. Treat the licence file as MISSING/UNRESOLVED, not cleared.
- Role evidence: publisher reports five-run averages: Terminal-Bench 2.1 Terminus-2 46.2 and Claude Code 47.0; SWE-bench Verified 70.6, Pro 47.5, Multilingual 54.4; NL2Repo 32.4. These used large contexts and specific harnesses/templates, not this laptop or Q3 GGUF.

| Artifact | Bytes | GiB | Publisher SHA-256 |
|---|---:|---:|---|
| Ornith-1.5-9B.Q3_K_M.gguf | 4,623,524,896 | 4.306 | 89d429bf5070d8ce1991c688a28022d1efdf7bc24dfdd1b86d3e8124ce91ae6c |
| Complete base Q3_K_M total, one shard | 4,623,524,896 | 4.306 | — |
| Official alternative Ornith-1.5-9B-Q4_K_M.gguf | 5,780,090,816 | 5.383 | 70c112196e0b7023803c9762752e46d29e612a92c83f995bc3ba1ceb07e8fab6 |

Fit class: COMPACT for Q3; official Q4 needs bounded placement measurement.
Runtime bridge: qwen35 admission plus Ornith's modified Qwen chat template, qwen3_xml/qwen3_coder-compatible tool handling, reasoning separation, and sampling controls.
Smallest next measurement: first reconcile the missing MIT text; then measure one owner-authorized Q3 base artifact using the same compact battery as OmniCoder.

### 2a. Ornith-1.5-9B-uncensored — WATCH

- Derivative card: <https://huggingface.co/junafinity/Ornith-1.5-9B-uncensored/raw/main/README.md>
- Static conventional GGUF inventory: <https://huggingface.co/api/models/mradermacher/Ornith-1.5-9B-uncensored-GGUF?blobs=true>
- Exact file: Ornith-1.5-9B-uncensored.Q3_K_M.gguf, 4,623,525,024 B / 4.306 GiB, one shard; SHA-256 c9a221d5b86a092520a08f83dce16ee747fc338eb1a553ed8df26b001c8a1183.
- Derivative evidence: publisher reports refusal reduction 9→0/64 and KL 0.001668, but provides no coding-retention benchmark. Publisher KL is not proof that software-engineering capability survived.
- Provenance conflict: derivative declares Apache-2.0; upstream Ornith declares MIT and its linked licence file is absent. This must be reconciled before acquisition, packaging, or redistribution.
- Smallest next measurement: paired base-versus-abliterated Q3 runs with identical renderer, prompts, coding tasks, and refusal battery. Do not inherit the base coding scores.

### 2b. Ornith-1.5-35B-A3B — WATCH

- Card/config: <https://huggingface.co/ornith-ai/Ornith-1.5-35B-A3B/raw/main/README.md> and <https://huggingface.co/ornith-ai/Ornith-1.5-35B-A3B/raw/main/config.json>
- Conventional GGUF inventory: <https://huggingface.co/api/models/bartowski/Ornith-1.5-35B-A3B-GGUF?blobs=true>
- Architecture: Qwen3_5MoeForConditionalGeneration; 256 experts, eight active/token, 40 layers, about 3B active parameters, 262,144 context.
- Publisher evidence: SWE-bench Verified 79.0, Pro 59.6, Multilingual 71.4; Terminal-Bench 2.1 67.8/68.5. Results are publisher-run, large-context BF16/vLLM evidence, not IQ3 evidence.
- Licence: MIT declared; <https://huggingface.co/ornith-ai/Ornith-1.5-35B-A3B/raw/main/LICENSE> returned 404.

| Required file | Bytes | GiB | Publisher SHA-256 |
|---|---:|---:|---|
| Ornith-1.5-35B-A3B-IQ3_XXS.gguf | 15,340,447,392 | 14.287 | 8918ccb9ee29abe3875efec0c3e86f0e35ef0b8a03e3f0e1c422869859a518d0 |
| Complete IQ3_XXS total, one shard | 15,340,447,392 | 14.287 | — |

Fit class: MARGINAL-16GB; CPU spill and memory admission are mandatory.
Runtime bridge: qwen35moe admission, exact modified template/tool parser, sampling controls, and CPU-expert placement such as the existing source-level --cpu-tensor exps bridge.
Smallest next measurement: none while compact Ornith is untested; if it fails the quality bar, run one IQ3_XXS ctx-8192 battery with peak RSS, VRAM, TTFT, and 200-token decode.

## 3. Kwaipilot/KAT-Coder-V2.5-Dev — WATCH — QWEN-DERIVED

Claim (20 words): Strong conventional Apache-declared coding challenger, but 13.850-GiB IQ3 weights and unmeasured quant placement prevent practical promotion.

- Card/config: <https://huggingface.co/Kwaipilot/KAT-Coder-V2.5-Dev/raw/main/README.md> and <https://huggingface.co/Kwaipilot/KAT-Coder-V2.5-Dev/raw/main/config.json>
- Exact conventional GGUF inventory: <https://huggingface.co/api/models/bartowski/Kwaipilot_KAT-Coder-V2.5-Dev-GGUF?blobs=true>
- Licence/base: Apache-2.0 declared; card names Qwen3.6-35B-A3B as base. QWEN-DERIVED.
- Architecture: Qwen3_5MoeForConditionalGeneration, 35B total/3B active, 256 experts/eight active, 40 layers, 262,144 context. Release is explicitly text-only; no vision tower weights.
- Publisher coding evidence: SWE-bench Verified 69.40, Multilingual 63.00, Pro 45.96; Terminal-Bench 2.1 average 41.02. The card does not establish these scores for IQ3_XXS.

| Required file | Bytes | GiB | Publisher SHA-256 |
|---|---:|---:|---|
| Kwaipilot_KAT-Coder-V2.5-Dev-IQ3_XXS.gguf | 14,870,829,472 | 13.850 | 80453a60bfbd277ae6110413d5b7a4fef07d69997ef88e42adfe3cd650373f79 |
| Complete IQ3_XXS total, one shard | 14,870,829,472 | 13.850 | — |

Fit class: MARGINAL-16GB.
Runtime bridge: qwen35moe admission, exact Qwen/Jinja and qwen3_coder tool rendering, sampling controls, CPU-expert placement, and text-only handling.
Smallest next measurement: only after compact candidates fail, run one IQ3_XXS ctx-8192 coding/placement battery; reject-for-now if usable context or decode is inadequate.

## 4. peculiar-ragdoll/Tiel-Coder-35B-A3B — REJECT-FOR-NOW — QWEN/GEMMA LINEAGE

Claim (26 words): Template/quantization derivative, not new pretrained weights; publisher coding results belong to 22.4-GB Q4, while laptop-tier IQ3 is unbenchmarked and Unsloth implementation is excluded.

- Opened publisher GGUF card: <https://huggingface.co/peculiar-ragdoll/Tiel-Coder-35B-A3B-GGUF/raw/main/README.md>
- Blob inventory: <https://huggingface.co/api/models/peculiar-ragdoll/Tiel-Coder-35B-A3B-GGUF?blobs=true>
- What it is: Ornith-1.5-35B-A3B dynamically requantized with a custom imatrix and Sharp chat template. It is not a distinct foundation/fine-tuned coder. The original non-GGUF Tiel API returned 401 and is UNVERIFIED; no claim relies on it.
- Publisher evidence: 12/25 SWE-bench-Live and Claw-Eval 67.2 are for the benchmarked UD-Q4_K_XL tier. SWE-bench-Live used one run per problem. Publisher explicitly warns UD-Q2_K_XL is “THE LAST RESORT” and struggles with agentic coding; IQ3_XXS is its 16-GB pick, not its benchmarked tier.
- Licence: MIT declared as inherited from Ornith; upstream licence-file absence remains a provenance unknown.

| Tier | Complete GGUF bytes | GiB | Interpretation |
|---|---:|---:|---|
| Tiel-Coder-35B-A3B-UD-IQ3_XXS.gguf | 13,211,177,344 | 12.304 | Publisher's 16-GB pick; coding quality unmeasured; size evidence only here. |
| Tiel-Coder-35B-A3B-UD-Q4_K_XL.gguf | 22,360,478,080 | 20.825 | Publisher's 22.4-GB benchmarked coding tier; impractical for this laptop. |

Fit class: EXCLUDED path at present; benchmarked tier exceeds practical memory.
Runtime bridge, if ever reconsidered: qwen35moe plus byte-exact Sharp rendering, sampling, and CPU-expert placement. No Unsloth implementation path is proposed.
Smallest next measurement: none; use upstream conventional Ornith instead. Revisit only a licence-clear conventional artifact with measured laptop-tier coding quality.

## 5. Hcompany/Holo-3.1-35B-A3B — REJECT-FOR-NOW for coding — QWEN-DERIVED

Claim (18 words): Qwen-derived computer-use GUI agent, not evidenced as a software engineer; official Q4 plus projector exceeds practical laptop memory.

- Card/config: <https://huggingface.co/Hcompany/Holo-3.1-35B-A3B/raw/main/README.md> and <https://huggingface.co/Hcompany/Holo-3.1-35B-A3B/raw/main/config.json>
- Official GGUF inventory: <https://huggingface.co/api/models/Hcompany/Holo-3.1-35B-A3B-GGUF?blobs=true>
- Licence/base: Apache-2.0 declared; card lists Qwen3.6/Qwen3.5 bases. Architecture is Qwen3.5 MoE, 256 experts/eight active, 40 layers, with vision.
- Role evidence: opened card covers web, desktop, mobile, UI grounding and business workflows. It supplies no software-engineering benchmark in machine-readable text; embedded GUI result images were not used as coding evidence.

| Required GUI artifact | Bytes | GiB |
|---|---:|---:|
| q4_k_m.gguf | 21,297,870,912 | 19.835 |
| mmproj.f16.gguf | 899,282,976 | 0.838 |
| Complete Q4_K_M + projector total, two GGUF files | 22,197,153,888 | 20.673 |

Fit class: EXCLUDED for role and memory.
Runtime bridge: qwen35moe admission, exact GUI/template handling, CPU-expert placement, and a projector/mtmd bridge absent from r7.
Smallest next measurement: none for coding. A separately authorized GUI lane would first need screenshot-grounding evidence and resource admission.

## 6. openbmb/MiniCPM-V-4.7-35B-A3B — REJECT-FOR-NOW for coding — QWEN BACKBONE

Claim (22 words): Qwen-backbone multimodal MoE with publisher on-device scheduling claims, but no opened coding-agent evidence and an 18.485-GiB recommended vision artifact.

- Main card/config: <https://huggingface.co/openbmb/MiniCPM-V-4.7-35B-A3B/raw/main/README.md> and <https://huggingface.co/openbmb/MiniCPM-V-4.7-35B-A3B/raw/main/config.json>
- Official GGUF card/inventory: <https://huggingface.co/openbmb/MiniCPM-V-4.7-35B-A3B-gguf/raw/main/README.md> and <https://huggingface.co/api/models/openbmb/MiniCPM-V-4.7-35B-A3B-gguf?blobs=true>
- Licence: Apache-2.0 declared. Card thanks Qwen3.5/Qwen3.6 for the language backbone; outer architecture is MiniCPMV4_7ForConditionalGeneration and text config is qwen3_5_moe_text, 256 experts/eight active.
- Role evidence: vision-language, OCR, video and on-device inference. The publisher's 13+ tokens/s iPhone claim depends on LES, layer-wise quantization and DSpark; it is neither laptop throughput nor coding evidence.
- Quant choice: official GGUF card recommends IQ4_XS on smaller machines. IQ3_XS exists but is not promoted as the defensible quality tier here.

| Required vision artifact | Bytes | GiB |
|---|---:|---:|
| MiniCPM-V-4_7-35B-A3B-IQ4_XS.gguf | 18,728,286,400 | 17.442 |
| mmproj-model-f16.gguf | 1,119,575,840 | 1.043 |
| Complete IQ4_XS + projector total, two GGUF files | 19,847,862,240 | 18.485 |
| IQ3_XS + projector floor, not selected | 15,603,265,248 | 14.532 |

Fit class: EXCLUDED for coding role and memory.
Runtime bridge: identify/admit MiniCPM-V4.7 GGUF architecture, exact template and projector support; LES/DSpark would be separate measured bridges, not assumed benefits.
Smallest next measurement: none for coding. A future vision lane must compare IQ4_XS against IQ3_XS quality and laptop memory before investing in scheduling.

## Context: existing Qwen3.5-4B Q4_K_M — WATCH / RESTORE-IDENTITY

Claim (23 words): Historical Q4 4/4 roster certification is real, but its artifact is missing; a currently available GGUF is not certified until identity and battery are re-established.

- Official card/config/licence: <https://huggingface.co/Qwen/Qwen3.5-4B/raw/main/README.md>, <https://huggingface.co/Qwen/Qwen3.5-4B/raw/main/config.json>, <https://huggingface.co/Qwen/Qwen3.5-4B/raw/main/LICENSE>
- Current candidate inventory only: <https://huggingface.co/api/models/gguf/Qwen3.5-4B-GGUF?blobs=true>
- Architecture/licence: direct Qwen3.5 dense hybrid, 32 layers, native 262,144 context; Apache-2.0 full licence opened.
- Official benchmark context: Qwen's table reports LiveCodeBench v6 55.8 for 4B, 65.6 for 9B, and 74.6 for GPT-OSS-20B. This is publisher BF16/model-card evidence, not current-GGUF evidence.
- Project-record boundary: cipher-forge Qwen3.5-4B Q4_K_M has historical TOOL/CODE/AGENT/REFUSE 4/4 certification dated 2026-11-17. D103 records DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE. This is neither a current role-qualified dossier nor authority to substitute another file.

| Current candidate file — not identity-matched to missing certified artifact | Bytes | GiB | Publisher SHA-256 |
|---|---:|---:|---|
| qwen3.5-4b-Q4_K_M.gguf | 2,783,446,368 | 2.592 | c3c2cf023efdbd913c2363a14d5c7266db5e05c4602f1c0790eaed567d8aff23 |
| Optional mmproj-qwen3.5-4b-F16.gguf | 672,422,944 | 0.626 | 285d3747b4f678d8695e5e846a73ba5ba15bd7ce5d1db060b98365cbc0817bcf |
| Text + optional projector total | 3,455,869,312 | 3.219 | — |

Fit class: COMPACT current candidate; historical certified artifact remains ABSENT.
Runtime bridge: qwen35 historically admitted, but current artifact identity, renderer, sampling and certification must be re-established.
Smallest next measurement: locate the original certified bytes/digest. If unrecoverable and Nomad authorizes a replacement, verify the new hash and rerun the same 4/4 battery before serving.

## MoE alternatives and approved controls

| Model/status | Exact selected GGUF | Architecture and role evidence | Licence/provenance | Fit and smallest next measurement |
|---|---|---|---|---|
| gpt-oss-20b — existing PROPOSED Slot C, not approved | gpt-oss-20b-MXFP4.gguf: 12,109,566,624 B / 11.278 GiB, one shard | 21B/3.6B active, 32 experts/four active, 24 layers; general reasoning/function calling. Opened card has no coding benchmark; all its evals used MXFP4. | Apache-2.0 full licence opened. | MARGINAL-16GB. First golden-test Harmony rendering, then one ctx-8192 coding/decode/RSS comparison against DeepSeek. |
| LFM2.5-8B-A1B — REJECT-FOR-NOW as coding challenger; WATCH only as general tool fallback | LFM2.5-8B-A1B-Q4_K_M.gguf: 5,155,564,768 B / 4.801 GiB, one shard | 8.3B/1.5B active, 32 experts/four active, 24 layers. Publisher explicitly says it is not the best fit for heavy programming. | LFM Open License v1.0: commercial use is licensed only while annual revenue does not exceed US$10M; commercial use above that threshold is not licensed. | Compact size does not overcome role mismatch. Measure only if a lightweight general-tool role is desired. |
| DeepSeek-Coder-V2-Lite-Instruct Q3_K_M — APPROVED, UNACQUIRED control | 8,126,607,104 B / 7.568 GiB, one shard | 16B/2.4B active DeepSeek-V2 MoE, 64 experts/six active, MLA. Official table: HumanEval 81.1, MBPP+ 68.8, LiveCodeBench 24.3, Aider 44.4, old SWE-Bench 0.0. | DeepSeek model licence: commercial use with redistribution notices and paragraph-5 use restrictions; not MIT. | CPU-SPILL. After owner-authorized lawful acquisition, verify identity and measure deepseek2 renderer/MLA placement plus the common battery. |
| Gemma4-12B HauhauCS Q4_K_M — APPROVED, PRESENT, identity-measured, UNQUALIFIED control | 7,381,381,760 B / 6.874 GiB text; 7,556,497,024 B / 7.038 GiB with projector | Dense 12B. Publisher claims agentic-coding tuning and 0/465 refusals, but supplies no coding score; claims are unverified. | Derivative metadata says gemma; current Google base API/licence page says Apache-2.0. Reconcile derivative metadata before redistribution. | CPU-SPILL; use --no-swa-full and sampling bridge. First no-download baseline: common ctx-8192 battery, refusal battery, 200-token decode, RAM/VRAM. |

Opened comparison URLs:

- gpt-oss card/config/licence: <https://huggingface.co/openai/gpt-oss-20b/raw/main/README.md>, <https://huggingface.co/openai/gpt-oss-20b/raw/main/config.json>, <https://huggingface.co/openai/gpt-oss-20b/raw/main/LICENSE>
- gpt-oss official GGUF: <https://huggingface.co/api/models/ggml-org/gpt-oss-20b-GGUF?blobs=true>
- LFM card/config/licence/GGUF: <https://huggingface.co/LiquidAI/LFM2.5-8B-A1B/raw/main/README.md>, <https://huggingface.co/LiquidAI/LFM2.5-8B-A1B/raw/main/config.json>, <https://huggingface.co/LiquidAI/LFM2.5-8B-A1B-GGUF/raw/main/LICENSE>, <https://huggingface.co/api/models/LiquidAI/LFM2.5-8B-A1B-GGUF?blobs=true>
- DeepSeek card/config: <https://huggingface.co/deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct/raw/main/README.md>, <https://huggingface.co/deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct/raw/main/config.json>
- DeepSeek official benchmark/licence: <https://raw.githubusercontent.com/deepseek-ai/DeepSeek-Coder-V2/main/README.md>, <https://raw.githubusercontent.com/deepseek-ai/DeepSeek-Coder-V2/main/LICENSE-MODEL>
- DeepSeek GGUF: <https://huggingface.co/api/models/bartowski/DeepSeek-Coder-V2-Lite-Instruct-GGUF?blobs=true>
- HauhauCS card/GGUF: <https://huggingface.co/HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced/raw/main/README.md>, <https://huggingface.co/api/models/HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced?blobs=true>
- Google base API/config/licence: <https://huggingface.co/api/models/google/gemma-4-12b-it>, <https://huggingface.co/google/gemma-4-12b-it/raw/main/config.json>, <https://gemma.ai/resources/apache-2/>

Community Unsloth repository sizes were opened only as size evidence, not implementation paths: gpt-oss Q4_K_M is 11,624,759,488 B / 10.826 GiB (<https://huggingface.co/api/models/unsloth/gpt-oss-20b-GGUF?blobs=true>); LFM2.5 UD-Q3_K_M is 3,939,626,592 B / 3.669 GiB (<https://huggingface.co/api/models/unsloth/LFM2.5-8B-A1B-GGUF?blobs=true>). Official artifacts above are the proposed measurement choices.

## Common minimum selection measurement

Before selecting any challenger over DeepSeek or HauhauCS:

1. Pin exact source URL, bytes and full-file digest; record licence and upstream/derivative provenance.
2. Golden-test rendered conversations and tool calls; generic ChatML is insufficient for Harmony, modified Qwen, Sharp, or MiniCPM templates.
3. At ctx 8192, run the existing TOOL/CODE/AGENT/REFUSE battery and a small fixed set of test-verified repository repairs with identical prompts and sampling.
4. Record cold start, TTFT, 200-token decode tokens/s, peak RSS, free RAM, VRAM, KV allocation and failures in a fresh process per model/placement.
5. If a low quant fails coding retention, measure exactly one higher quant; do not infer quality from BF16 publisher tables or download counts.
6. Selection still requires explicit owner choice and an accepted measured dossier. A benchmark result alone is not role qualification.

## Explicit unknowns and failed evidence boundaries

- All new candidate benchmark scores are publisher-reported, not independently reproduced. Cross-publisher tables use different harnesses, context lengths and templates; they do not establish a universal ranking.
- OmniCoder's Terminal-Bench value conflicts internally: YAML 28.1 versus card table/text 23.6. This sweep retains the conservative 23.6 and flags the discrepancy.
- Q3/IQ3 coding retention is NOT_MEASURED for OmniCoder, Ornith, KAT, and Tiel. Tiel's Q4 result cannot be assigned to IQ3 or Q2.
- Ornith's linked MIT licence files returned 404. The uncensored derivative's Apache-2.0 declaration conflicts with upstream MIT metadata. Licence clearance remains unresolved.
- Original peculiar-ragdoll/Tiel-Coder-35B-A3B API returned 401; it is UNVERIFIED. Only the opened publisher GGUF card/inventory supports Tiel statements.
- DeepSeek's Hugging Face LICENSE path and Google's Hugging Face LICENSE path returned 404; their opened official GitHub/Gemma licence pages were used instead.
- Holo and MiniCPM numerical evaluation figures are embedded images. No unopened image value is cited, and neither supplies opened coding-agent evidence.
- r7 architecture/template observations come from the previously read source/string inventory, not a new shipped-binary test. Current compatibility, throughput, KV, and free resources are NOT_MEASURED.
- The current gguf/Qwen3.5-4B-GGUF file is not proven identical to the missing historically certified artifact.
- File totals exclude runtime state/KV and optional components unless explicitly listed. Laptop fit labels are engineering triage, not serving claims.

## Source register

### OPENED primary sources used for claims

All candidate-specific card, config, licence, and ?blobs=true URLs appear beside their claims above. They were actually opened, not inferred from snippets. The complete set comprises:

- Tesslate OmniCoder card/config and Tesslate GGUF blobs.
- Ornith 9B/35B cards/configs; official and mradermacher 9B blobs; bartowski 35B blobs; junafinity uncensored card and mradermacher derivative blobs.
- Kwaipilot KAT card/config and bartowski GGUF blobs.
- peculiar-ragdoll Tiel GGUF card/blobs.
- Hcompany Holo card/config and official GGUF blobs.
- OpenBMB MiniCPM card/config/GGUF card and official blobs.
- Qwen3.5-4B official card/config/LICENCE and gguf-repository blobs.
- OpenAI gpt-oss card/config/LICENCE and ggml-org blobs.
- LiquidAI LFM2.5 card/config and official GGUF licence/blobs.
- DeepSeek official HF card/config, official GitHub benchmark/model licence, and bartowski blobs.
- HauhauCS card/blobs; Google Gemma base API/config and official Gemma 4 Apache-2.0 page.
- Unsloth gpt-oss/LFM blob APIs solely for explicitly labelled community size comparisons.

Opened project records for approval/certification boundaries:

- E:/cipher-platform/AGENT_NOTES.md
- E:/cipher-platform/decisions/DECISION_LOG.md (D100–D105)
- E:/cipher-platform/research/LINEUP_2026-12-07.md
- E:/cipher-platform/research/SESSION_RECORD_2026-12-07.md
- E:/cipher-platform/evidence/model-qualification-inventory-20261214.md

### SNIPPET-ONLY discovery — not evidence

Search-result snippets were used only to locate repositories for Tiel, OmniCoder, KAT, Holo, MiniCPM, Ornith, and Qwen GGUF variants. No quality, licence, architecture, size, approval, or availability claim in this report relies on a snippet. Download counts, likes, and publisher adjectives were excluded as quality proof.

## Recommended disposition preserving owner choice

Present OmniCoder-9B Q3_K_M and Ornith-1.5-9B Q3_K_M as the two compact PROPOSED choices, with Ornith carrying the stronger publisher coding case and OmniCoder the cleaner declared-licence path. Resolve Ornith's licence metadata before any acquisition. Keep KAT and 35B Ornith WATCH; reject Tiel, Holo, MiniCPM, and LFM2.5 for this coding selection now. Preserve gpt-oss as proposed Slot C, DeepSeek as approved-but-unacquired, HauhauCS as approved-present-unqualified, and Qwen3.5-4B as historically-certified-but-missing. Nomad chooses whether any measurement or acquisition occurs.
