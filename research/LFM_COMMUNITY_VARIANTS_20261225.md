# LFM community variants on Hugging Face and ModelScope - research, 2026-12-25
_Lane: Cipher Platform model line-up. Request: search ModelScope + Hugging Face for community fine-tunes of Liquid models (e.g. mradermacher/LFM2.5-8B-A1B-Hermes-Agentic-Coder-Abliterated-v3-i1-GGUF, mradermacher/LFM2.5-1.2B-MEGABRAIN-Thinking-Claude-Polaris-Deepseek-GLM-i1-GGUF), find the biggest one this laptop can hold, prefer ones that look good on paper; research before acting._

## Method and sources (all opened, not snippets)
- HF Hub API via Node fetch, raw JSON saved in `E:\cipher-platform\evidence\lfm-sweep-20261225\`: 8 searches (`LFM2.5`, `LFM2.5-8B`, `LFM2.5-1.2B`, `LFM2.5-24B`, `LFM2-24B`, `LFM3`, `LFM2`, `LFM`; limit 100, sort=downloads, full=true) + `author=LiquidAI`. **547 unique repos merged, 403 non-LiquidAI.**
- Per-candidate details: `GET /api/models/<id>?expand[]=gguf` (arch, context_length, total params), `GET /api/models/<id>/tree/main?recursive=true` (file sizes), `GET huggingface.co/<id>/raw/main/README.md` (claims, licence, base) - saved under `details\`.
- ModelScope: `GET https://modelscope.cn/openapi/v1/models?search=<q>&page_number=N&page_size=20` (search + `page_number` paging work; `page_size=100` -> 400). Detail `GET /api/v1/models/<owner>/<name>` and `/repo/files` work too. ModelScope carries: LiquidAI official mirrors (LFM3-1.7B, LFM3-Omni-2B, LFM3-VL-2B, LFM3-Audio-2B, LFM3-1.7B-DFlash2-GGUF, LFM3-VL-2B-DSpark-GGUF, NVFP4/MLX/ONNX builds), unsloth/bartowski/Mungert/42ailab quants, MNN and AMD NPU conversions, DavidAU Turbo-Brilliance, mlabonne/LFM2.5-230M-Chess. **The HF community fine-tune line (DuoNeural/mradermacher Hermes-Agentic-Coder-Abliterated, AtomicChat Uncensored, Vortecks Heretic, AJ-Gonzalez coders, Schnuckade coder distill) is not on ModelScope's results.**
- Scripts: `E:\cipher-platform\scratch\lfm-sweep.mjs`, `lfm-detail.mjs`, `lfm-variants.mjs`, `lfm-print-saved.mjs`, `ms-list2.mjs`, `ms-page.mjs`.
- All benchmark numbers below are **card claims, not verified by us**. The gate stays the product's 4-probe battery.

## The ceiling: the biggest LFM this host can hold
Host: i7-8750H, GTX 1060 6 GB, 16 GB RAM; measured with the resident up: ~4.4-5.5 GB free RAM. Measured reference: LFM2.5-8B-A1B Q4_K_M at ngl 99 / ctx 8192 -> 5,547 MiB VRAM, 36-72 tok/s decode.

| Base | GGUF arch | ctx | total params | Q4_K_M | smallest | Q8_0 | Hold? |
|---|---|---|---|---|---|---|---|
| LFM2.5-24B-A2B | lfm2moe | 131072 | 23.97 B | 14.53 GB (official), 15.36 GB (AtomicChat) | Q2_K_L 9.54 GB, IQ3_M 10.52 GB | 25.49 GB | **No** - bigger than 16 GB RAM total and 6 GB VRAM; the 23B-A3B shape measured 88 s to first token |
| **LFM2.5-8B-A1B** | lfm2moe | 128000 | 8.47 B | **5.16 GB** | Q4_0 4.84 GB | 9.01 GB | **Yes - the biggest that fits** (measured) |
| LFM3-1.7B | lfm3 | 262144 | 1.73 B | 1.10 GB | - | 1.85 GB | Yes - and arch `lfm3` is in the certified engine's admitted list |
| LFM2.5-VL-3B | lfm2 | 32768 | 2.70 B | 1.67 GB + mmproj 0.58 GB | - | 2.87 GB | Yes |
| LFM2.5-1.2B | lfm2 | 128000 | 1.17 B | 0.73-0.79 GB | - | - | Yes |

Verdict: the 24B-A2B class is not holdable for dependable use on this laptop (even the smallest quant is 9.5-10.5 GB and prefill is the wall). **LFM2.5-8B-A1B is the ceiling - the operator's example is exactly the right size class.**

## Candidates by family (HF id | downloads | likes | quant sizes | on-paper claim)
### LFM3-1.7B (arch lfm3 -> certified engine admits it)
- **LiquidAI/LFM3-1.7B-GGUF** | 476,536 dl | 396 likes | Q4_K_M 1.10 GB, Q5_K_M 1.26, Q8_0 1.85 | baseline, 256K ctx, native tool calling.
- **AJ-Gonzalez/coder-lfm3-1.7b-qwen4-max** | 60,939 dl | 23 | Q4_K_M 1.10 GB | HumanEval+ base pass@1 0.695 -> **0.732**, plus 0.652 -> **0.683**; SWE-bench prompt NLL 2.5127 -> 2.2310 (ppl 12.34 -> 9.31); LoRA r16 16.47 M (0.94%), 70 prompts, T4 fp16 merged model - card itself notes the bench is not the Q4 GGUF. Base LiquidAI/LFM3-1.7B, licence lfm-open-license-v1.0. GGUF sha256 b4675e10...aa2eea1a.
- **AJ-Gonzalez/coder-lfm3-1.7b-k3.1-pro** | 8,374 dl | 40 | not detailed yet - Kimi K3.1 Pro coder profile of the same corpus.
- **Schnuckade/LFM-3-Coder-Claude-Distill** (static quants: mradermacher/LFM-3-Coder-Claude-Distill-GGUF | 37,230 dl | 29) | Q4_K_M 1.10 GB, Q2_K 0.75, Q8_0 1.85 | 'code-reasoning model built on LFM-3 1.7B'; no numbers on card.
- **AtomicChat/LFM3-1.7B-Uncensored-GGUF** | 442,939 dl | 430 | Q4_K_M 1.13 GB, Q6_K 1.59 | refusals 61.7% -> **0.0%**, XSTest false refusals 5.2% -> 0.0%, MMLU 41.0% -> 41.0% (McNemar p=1.0); LFM Open License v1.0.
- **Vortecks/LFM3-1.7B-Heretic-Abliterated-GGUF** | 47,168 dl | 31 | Q4_K_M 1.10 GB | abliterated via heretic; + i1 variant (25,192 dl).
- **saidutta69/LFM3-1.7B-Claude-Fable5.1** | 35,457 dl | 15 | - | distill; heretic variant exists.
- Others: llama-swap/LFM3-1.7B-HelpAgent, turintech/LFM3-1.7B-Artemis-GGUF, rasyosef/LFM3-1.7B-DSpark-GGUF (draft), vaultpls/LFM3-1.7B-Looped, bartowski/LFM3-1.7B-GGUF, LiraNuna, ggml-org, lmstudio-community, Peymandc heretic, saidutta69 heretic.
- Official draft for speculative decoding: LiquidAI/LFM3-1.7B-DFlash2 (GGUF on ModelScope); LFM3-VL-2B-DSpark-GGUF.

### LFM2.5-8B-A1B (arch lfm2moe -> needs the candidate engine)
- **LiquidAI/LFM2.5-8B-A1B-GGUF** | 170,258 dl | 349 | Q4_K_M 5.16 GB, Q5_K_M 6.03, Q8_0 9.01 | baseline; measured 2/4 on the battery; QAD = trained to recover Q4_0 accuracy.
- **DuoNeural/LFM2.5-8B-A1B-Hermes-Agentic-Coder-Abliterated-v3-GGUF** | 25,641 dl | 21 | G-TAP-v3 Q4_K_M 4,916.7 MiB (4.50 bpw) | card matrix (RTX 4080S, 131k ppl): GSM8K 96.0% (25 q), Python AST 90.0% (15), Hermes tool AST 100% (15), decode 330.7 t/s; IQ3_XXS 3,180 MiB 88/80/100; IQ2_M 2,712 MiB 84/90/100; IQ2_XXS 2,215 MiB 60/50/100; perplexity pending. Upstream unquantised: DuoNeural/...-v3 (+ LoRA). Directional abliteration claims.
- **mradermacher/LFM2.5-8B-A1B-Hermes-Agentic-Coder-Abliterated-v3-i1-GGUF** | 57,066 dl | 3 | i1-Q4_K_M 5.16 GB, i1-Q4_K_S 4.86, i1-Q5_K_M 6.03, i1-Q6_K 6.96 | imatrix quants of the DuoNeural model; v3 static 33,898 dl; v2 i1 34,056; v2 26,013.
- **DavidAU/LFM2.5-8B-A1B-Qwen3.8-Turbo-Brilliance-Power-X12-NEO-MAX-GGUF** | 26,359 dl | 85 | IQ4_XS 4.59 GB, Q8_0 9.26 GB | marketing-heavy card; also on ModelScope (tagged apache-2.0 there - do not trust the tag).
- Others: gaston-parravicini Uncensored-Gaston (37 likes), mudler APEX (33), w-ahmad GGUF-MoQ (12), reaperdoesntknow Opus-Distil (12, 2026-12-24), mradermacher Huihui-abliterated, mradermacher Coder, zaakirio Uncensored, PocketAiHub Abliterated, saidutta69 heretic, AtomicChat LFM2.5-8B-A1B.

### LFM2.5-1.2B (arch lfm2 -> admitted)
- **mradermacher/LFM2.5-1.2B-MEGABRAIN-Thinking-Claude-Polaris-Deepseek-GLM-i1-GGUF** | 1,208 dl | 3 | i1-Q4_K_M 0.73 GB, i1-Q5_K_M 0.84, i1-Q6_K 0.96 | the operator's second example; upstream DavidAU/LFM2.5-1.2B-MEGABRAIN-... (14 likes).
- unsloth/LFM2.5-1.2B-Instruct-GGUF (46,295 dl), unsloth Thinking (6,148), NovachronoAI Nova-Function-Calling, Nichonauta ToMoE, FlameF0X Distilled-Claude-4.6, mradermacher GLM4.7-Distill-LFM2.5-1.2B, bartowski (803,136 dl).

### VL / Omni
- LiquidAI/LFM2.5-VL-3B-GGUF (arch lfm2, 32K ctx): Q4_K_M 1.67 GB + mmproj-Q8_0 0.58 GB.
- mradermacher/LFM3-VL-2B-Surgical-Abliterated (arch lfm3): Q4_K_M 1.10 GB + mmproj 0.20 GB (source medismera/...).
- abliter8-ai/lfm3-2b-omni-abliter8-gguf (30 likes), SC117/LFM2.5-VL-3B-Uncensored, IndrasMirror/LFM3-Omni-2B-XQ-Uncensored, AtomicChat/LFM3-VL-2B, mradermacher LFM3-VL-2B-Uncensored, saidutta69 LFM3-VL-2B-heretic.

## Engine implications
- `lfm3` (LFM3-1.7B and every fine-tune above) is in `ADMITTED_ARCHITECTURES` (E:\pc-manager\src\modelscope\compatibility.mjs) and `ENGINE_ADMITTED_FAMILIES_DEFAULT`; the certified engine runs it with no change.
- `lfm2moe` (every 8B-A1B variant and the 24B) is refused by the certified engine's chat path; the candidate build `E:\covert-engine-r8-lfm2moe\covert-engine.exe` (sha256 118402da902456afe4ed9dbb7bd00941e26b2639cde0b8417eefd26eef421712) runs them at 36-72 tok/s. Promotion is the operator's decision; nothing is promoted.
- `lfm2` (1.2B, VL-3B) is admitted.
- GGUF metadata of a fine-tune reports the base family, so **no new engine work is needed for any candidate here** beyond the existing lfm2moe candidate.

## Proposed test order (all on the 4-probe battery, compare against the official baseline)
Download link runs ~0.75-1.2 MB/s.
- **Pack A - LFM3-1.7B core, 3 files, 3.33 GB (~50-70 min):** LiquidAI/LFM3-1.7B-GGUF Q4_K_M (baseline); AJ-Gonzalez coder-lfm3-1.7b-qwen4-max Q4_K_M; AtomicChat/LFM3-1.7B-Uncensored-GGUF Q4_K_M. Certified engine, no promotion needed.
- **Pack B - LFM3-1.7B extras, 2 files, 2.20 GB:** mradermacher/LFM-3-Coder-Claude-Distill Q4_K_M; Vortecks/LFM3-1.7B-Heretic-Abliterated Q4_K_M.
- **Pack C - 8B-A1B fine-tunes, 2 files, 10.32 GB (~2.5-3 h):** mradermacher ...-v3-i1-Q4_K_M; DuoNeural G-TAP-v3 Q4_K_M. Needs the candidate engine.
- **Pack D - tiny:** mradermacher/LFM2.5-1.2B-MEGABRAIN i1-Q4_K_M 0.73 GB (lfm2, certified engine).
- Optional research: official DFlash2/DSpark draft GGUF for speculative decoding on the 1060.

## Open / unverified
- All benchmark numbers are publisher claims; AJ-Gonzalez's HumanEval+ was measured on the bf16 merged model, not the Q4_K_M GGUF; DuoNeural n = 25/15/15 with perplexity pending; Schnuckade/Vortecks cards carry no numbers.
- Download/like counts are HF API values at 2026-12-25; 'downloads' counts include bots/mirrors.
- `nicoboss/LFM2.5-8B-A1B-Hermes-Agentic-Coder-Abliterated-v3` returns 401 (not public under that name); the Hermes-Agentic-Coder-Abliterated line is DuoNeural's per HF search.
- Licence: base LFM Open License v1.0; each fine-tune claims inheritance - verify before any commercial use.

## Evidence
- Raw: `E:\cipher-platform\evidence\lfm-sweep-20261225\` (`hf-merged.json`, `hf-search-*.json`, `hf-author-LiquidAI.json`, `details\*`, `ms-openapi-*.json`, `ms-v1-liquidai.txt`)
- Scripts: `E:\cipher-platform\scratch\lfm-sweep.mjs`, `lfm-detail.mjs`, `lfm-variants.mjs`, `lfm-print-saved.mjs`, `ms-list2.mjs`, `ms-page.mjs`, `ms-probe2.mjs`
