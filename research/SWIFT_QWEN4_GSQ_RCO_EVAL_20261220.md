# SWIFT-QWEN4-GSQ-RCO EVALUATION (2026-12-20, owner-referenced)

**Source (owner link):** huggingface.co/ukisai/Swift-Qwen4-35B-A3B-GSQ-RCO-GGUF
**Provenance:** OPENED the HF API + raw README + file tree (2026-12-20). 433 likes, 549,633 downloads, created 2026-12-11, Apache-2.0 (LICENSE-APACHE-2.0 + NOTICE present).

## What it is (two layers, do not conflate)
1. **Swift Qwen4-35B-A3B (the MODEL):** UkisAI's reasoning-efficient derivative of Qwen/Qwen4-35B-A3B. Method: contextual on-policy distillation (arXiv 2608.07935) + adaptive entropy-sparing (arXiv 2611.11901) + module-decoupled on-policy distillation for Qwen4's hybrid-attention MoE. Vendor claim: **54.2% fewer thinking tokens** (Terminal-Bench 2.1 median; 48.2% fewer mean) while **beating the base model** - ~+7.0pp Terminal-Bench 2.1, +7.1pp LiveCodeBench, +1.3pp AIME 2026, +1.2pp DeepSWE v1.1. Same eval protocol, single-turn averages over 5 seeds. THESE ARE UKISAI'S OWN BENCHMARKS (vendor claims, arXiv methods behind them, not independently reproduced here).
2. **GSQ-RCO (the QUANTIZATION):** IST-DASLab's published non-uniform mixed-precision method. GSQ (Gumbel-Softmax Quantization, arXiv 2604.18556) learns per-tensor grid/scales; RCO (Riemannian Constrained Optimization, arXiv 2605.00649) assigns per-tensor quant types under a size budget. "The resulting files are standard GGUF." This release is "built on the per-tensor allocations and the unchanged GSQ-RCO tensors of IST-DASLab's GSQ-RCO release." Four sizes: IQ2_S (2.75 bpw), Q2_K_XL (3.00), IQ3_XXS (3.25), IQ3_S (3.50) - measured on the MoE weights only.

## File sizes (VERIFIED from the tree API) - the decisive fact
Every quant is 2 shards; **shard 2 is 39,063 MB and IDENTICAL across all four quants** - a quantization-invariant component, almost certainly the model's 20B-parameter n-gram embedding held in BF16 (20B x 2 bytes ~ 40 GB). Shard 1 (the quantized 35B MoE) differs per quant:
- IQ2_S: 12,766 + 39,063 = **~50.6 GB**
- Q2_K_XL: 13,793 + 39,063 = **~51.6 GB**
- IQ3_XXS: 14,818 + 39,063 = **~52.6 GB**
- IQ3_S: 15,844 + 39,063 = **~53.6 GB**
Plus mmproj-Qwen4-35B-A3B-BF16.gguf (861 MB, multimodal projector) and separate ngram/ files.

## Hardware verdict (DECISIVE)
The owner's machine: 16 GB single-channel RAM, GTX 1060 6 GB, **E: has 16.9 GB free**. This release is ~50-54 GB per quant - **2x the official UD-IQ3_XXS already on disk (26.76 GB, hash-verified D161)**. It will NOT fit on E: (16.9 GB free) and is even further from loading in 16 GB RAM than the official already is. The official UD-IQ3_XXS quantizes the whole 55B (MoE + n-gram embedding) to ~3.9 bpw avg = 26.76 GB; this GSQ-RCO release keeps the 20B n-gram embedding in BF16 (~7.7 bpw avg = ~52 GB) - higher fidelity on that component, at a size cost the owner's hardware cannot pay.

## Recommendation
- **The quantization is NOT the win for this hardware.** Wrong artifact: ~52 GB, will not fit on disk, will not load. The official UD-IQ3_XXS (on disk, verified) remains the better local fit - and the live-load blocker (RAM) is unchanged by this find.
- **The interesting part is Swift (the tuned MODEL), not the quant.** Swift's claimed ~54% fewer thinking tokens + ~+7pp on agentic/coding benchmarks is genuinely relevant to Cipher's work IF the vendor claims hold - but they are UkisAI's own benchmarks, not independently reproduced.
- **If the owner wants Swift's tuning:** the path is a SIZE-FITTING Swift quantization (one that also quantizes the 20B n-gram embedding, ~2-2.5 bpw on the MoE), NOT this release. That is a lineup decision (R9) for the owner.
- **Cloud alternative:** Qwen4-35B-A3B is already served on the NVIDIA cloud endpoint (qwen/qwen4-35b-a3b - used in the R11 cloud samples D145/D149 and last night's CU attempts), though not necessarily the Swift variant.
- **Licence/trust:** Apache-2.0, IST-DASLab published research (GSQ + RCO, arXiv + code), popular and community-vetted. Clean on the licence gate.

## Not claimed / not done
No download, no benchmark reproduction, no engine load test. The Swift benchmark claims are vendor-reported (OPENED the card, not independently verified). The shard-2 = BF16 n-gram embedding reading is a strong inference from the identical 39 GB shard, not a confirmed tensor map. Any swap is the owner's lineup decision (R9).
