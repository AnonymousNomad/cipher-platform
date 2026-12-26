# MOST-POWERFUL QWEN4 COMMUNITY VARIANT (2026-12-20, owner-requested)

**Owner ask (refined):** not specifically an uncensored model - "the most powerful variant / community variant" of the new Qwen4. He owns the engine (CPU+GPU offload), so feasibility is not the constraint; he wants the strongest community Qwen4-35B-A3B variant.

**Provenance labels (R3 discipline):** Swift benchmarks OPENED (fetched the Swift-GSQ-RCO README). ThinkingCap card data + the NanoBench comparison are SEARCH-SNIPPET (the AGI Hunt benchmark page is Cloudflare-gated; the ThinkingCap HF card content came via search). Fable-5 / Claude-Opus / Strata cards OPENED.

## The independent community benchmark (the key evidence)
"Qwen4-35B-A3B finetunes benchmarked" (AGI Hunt / Reddit, jucabala457, 2026-12-13) - 18 NanoBench runs, 13 tasks (4 agentic, 5 coding, 4 systems), RTX 5050 laptop, six finetunes vs baseline. SEARCH-SNIPPET results:
- **ThinkingCap**: score **99.87** (best), -65.3% execution time, -71.2% uncached tokens.
- **Kvark-Sparkle**: 99.37, -56.4% time (similar to ThinkingCap).
- **Swift**: the ONLY model with three perfect **39/39** passes, but ~1.8x slower than ThinkingCap.
- **Luce**: fastest (-75.6%, 13.2 min) + leanest (-77.5% tokens) but COLLAPSED on the longest systems task (75/70/47).
- Every finetune's worst run beat the baseline's best run on time/token metrics.
CAVEAT: small community benchmark (18 runs, 1 laptop GPU), suggestive not definitive.

## The two leading "most powerful" candidates
**Swift (UkisAI)** - the CAPABILITY leader. OPENED claims: **beats the base Qwen4-35B-A3B** across coding/math/instruction/agentic - ~+7.0pp Terminal-Bench 2.1, +7.1pp LiveCodeBench, +1.3pp AIME 2026, +1.2pp DeepSWE v1.1 - while using **54.2% fewer thinking tokens** (median). Method: contextual on-policy distillation (arXiv 2608.07935) + adaptive entropy-sparing (arXiv 2611.11901) + module-decoupled on-policy distillation for Qwen4's hybrid-attention MoE. Only variant with perfect agentic passes on the community bench. CAVEATS: capability benchmarks are UkisAI's OWN (vendor-run, same eval protocols, 5 seeds); ~1.8x slower than ThinkingCap.

**ThinkingCap (BottleCapAI)** - the EFFICIENCY / community-bench leader. Card data (SEARCH-SNIPPET): cuts output tokens **29% avg (19-47% by benchmark)** holding **76.7% avg accuracy vs the base's 77.9%** (i.e. near-base power, far fewer tokens). Benchmarks: GPQA-Diamond 86.99->84.22 (-47.4% tokens), RealWorldQA 82.88->82.14 (-24.3%), ERQA 67.19->67.05 (-26.8%), tau2-bench agentic 82.30->82.40 (+0.10pp, -18.7% tokens). Best NanoBench score (99.87). It MAINTAINS base accuracy rather than beating it.

## Other candidates checked (not the most powerful)
- **Fable-5 Coding Distill** (banyohavlusu23): OPENED - 1-epoch BF16 LoRA of Qwen4-35B-A3B on fable-5 coding/debugging traces (teacher Fable 5), Apache-2.0, coding/agentic focus, quants Q8_0->IQ2_XXS + BF16 LoRA. No benchmark scores on the card. A coding-specialist distill, not benchmarked as strongest.
- **Claude-Opus-Reasoning-Distilled** (rico03): OPENED - LoRA distilled on Claude Opus 4.6/4.7 reasoning traces, merged 16-bit. Author HONESTLY states "lightly tested, not benchmarked"; local run ~52 tok/s PP / 37 tok/s gen on an RTX 5060 Ti + 32 GB; "arithmetic correct in some runs, wrong in others"; reasoning could loop. NOT the most powerful.
- **Strata** (strata-engine): OPENED - NOT a finetune; a RUNTIME/packaging (keeps active parts on GPU, rest in RAM/disk; runs on 6 GB VRAM or 16 GB Mac; three quality packs). A runner like the owner's own engine, not a model variant.
- **Base Qwen4-35B-A3B** at BF16/FP8 = highest fidelity (no quant/tuning loss) but that is the BASE, not a community variant; native multimodal (text/image/video in), released 2026-12-04 (ModelBrief, SEARCH-SNIPPET).

## Recommendation (owner asked me to figure it out)
- **Most POWERFUL by capability claim: Swift (UkisAI)** - the only variant that explicitly OUTPERFORMS the base model on the agentic/coding/reasoning benchmarks that matter to Cipher (~+7pp class), with published method, plus perfect agentic passes on the community bench. Cost: vendor-run benchmarks + ~1.8x slower.
- **Most POWERFUL by community-bench score + efficiency: ThinkingCap (BottleCapAI)** - best NanoBench score (99.87), near-base accuracy at 29-71% fewer tokens. The pragmatic "base-level power at a fraction of the compute" choice for everyday local-assistant work.
- **Both are qwen4exp GGUF variants** -> they ride the owner's engine bridge (b12969, D163) like the official UD-IQ3_XXS already on disk.
- **For Cipher specifically:** ThinkingCap is the leaner everyday-assistant pick (efficiency = speed + cost on his hardware); Swift is the peak-capability pick if he wants to chase the +7pp agentic/coding claim and accepts slower + vendor benchmarks. A sensible lineup: keep the official UD-IQ3_XXS as the verified baseline, add ONE of these as the elevated variant.

## Not claimed / not done
No download, no local benchmark reproduction, no engine load test. Swift capability numbers are vendor-run (OPENED the card, not independently reproduced). ThinkingCap + NanoBench numbers are SEARCH-SNIPPET (the AGI Hunt page is Cloudflare-gated; the ThinkingCap card came via search) - upgrade to OPENED by fetching the cards directly before any commitment. "Most powerful" is task-dependent (agentic vs coding vs reasoning vs efficiency); the answer above is for Cipher's general assistant+coding+agentic use. Any swap is the owner's lineup decision (R9).
