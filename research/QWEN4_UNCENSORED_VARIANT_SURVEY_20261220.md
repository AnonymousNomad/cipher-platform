# QWEN4 UNensored/ABLITERATED VARIANT SURVEY (2026-12-20, owner-requested)

**Owner frame (corrected mid-task):** he owns the custom runtime engine (Covert Engine) with CPU+GPU offloading and owns the whole infrastructure - feasibility is NOT gated by 16 GB RAM; a 35B MoE splits across VRAM+RAM and runs, speed tracking the offload split. The 3B-active-per-token design is what keeps a 35B fast-ish. Do not gatekeep on the 16 GB figure.

**Method:** OPENED the HF API (search qwen4 / uncensored / abliterated) + raw READMEs + file trees (sizes VERIFIED from the tree API, 2026-12-20). Every Qwen4 variant in the field is the SAME base: **Qwen4-35B-A3B** (35B MoE, 3B active/token, + a 20B-param n-gram embedding). No smaller Qwen4 size appears in these results.

## The uncensored / abliterated field (verified sizes where measured)

| repo | downloads | likes | smallest full quant | notes |
|---|---|---|---|---|
| AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF | 15.9M | 4,451 | AD-IQ2_XXS **21.5 GB** (IQ2_XS 22.5, IQ3_S 28.9, IQ4_XS 33) | MOST popular uncensored; standard GGUF; community-vetted |
| SC117/Qwen4-35B-A3B-abliterated-UD-GGUF | 9.2M | 1,608 | LoRA **0.1 GB** + mmproj 0.8 GB | abliterated LoRA ON a Unsloth-UD base - needs a compatible base, not a standalone model |
| OpenUncensored/Qwen4-35B-A3B-Uncensored-GGUF | 8.2M | 678 | (not measured) | |
| synthetic0x/Qwen4-35B-A3B-Heretic-GGUF | 5.4M | 351 | (not measured) | Heretic family (= owner's resident gemma "Ultra Uncensored Heretic") |
| huihui-ai/Huihui-Qwen4-35B-A3B-abliterated-GGUF | 3.1M | 685 | (not measured) | huihui-ai = known uncensored provider |
| dealignai/Qwen4-35B-A3B-UNCENSORED-GGUF | 2.9M | 607 | (not measured) | |
| nokeepai/Qwen4-35B-A3B-Unbound-GGUF | 2.7M | 748 | (not measured) | |
| OS-Software/Qwen4-35B-A3B-Uncensored-Heretic-v3-GGUF | 2.4M | 520 | GSQ-RCO IQ2_S **23.2 GB** (IQ3_XXS 25.2, Q2_K_XL 24.2, IQ3_S 26.2) | Heretic family; GSQ-RCO method |
| OBLITERATUS/Qwen4-35B-A3B-OBLITERATED | 695K | 935 | (not measured) | literally "OBLITERATED" |
| HauhauCS/Qwen4-35B-A3B-Uncensored-HauhauCS-Balanced | 567K | 191 | single-file IQ2_M **31.7 GB** (IQ3_XS 34.4, IQ4_XS 38.4, Q5_K_P 44.8) | "Balanced" in the name; HauhauCS = provider the project already knows (Gemma4-12B HauhauCS, D108) |
| orcarouter/Qwen4-35B-A3B-abliterated-GGUF | 551K | 1,891 | (not measured) | high likes-to-downloads (well-regarded); svpak's Basalt is built on orcarouter-abl |
| svpak/Qwen4-35B-A3B-Abliterated-STQ-2.25bpw-8GB-Basalt | 101K | 4 | **23.7 GB .basalt** (NOT .gguf) | STQ trellis quant (blazedraper/basalt), purpose-built for the **qwen4exp** pack; "8GB" in the name is misleading - the file is 23.7 GB; engine compatibility UNVERIFIED (non-GGUF container) |

## What "Basalt"/"STQ" is (OPENED blazedraper/basalt docs)
A quantization format for the **qwen4exp** pack (the Qwen4 architecture the owner's engine bridge targets, D163). Routed experts: NVFP4 / MXFP8 / **STQ PAIR1 trellis tiles** (16x16 Hadamard-128 rotated, types 192..212, 1.50-4.00 bpw). Standard GGUF uncensored quants (AtomicChat/Heretic/HauhauCS) are the safe choice for the llama.cpp-based engine; .basalt is a different container - verify the engine reads it before counting on it.

## Recommendation (owner asked me to figure it out)
- **Top pick - balanced + uncensored + fast + safe for his engine:** AtomicChat/Qwen4-35B-A3B-Uncensored at **IQ2_XXS (21.5 GB)** or IQ2_XS (22.5 GB). Most popular + community-vetted, uncensored, smallest full GGUF (best speed under offload), standard GGUF (works with the qwen4exp b12969 bridge). Step up to IQ3_S (28.9 GB) for fidelity if speed allows.
- **If he wants his Heretic family:** OS-Software Heretic-v3 IQ2_S (23.2 GB).
- **If he wants the literal "Balanced" + a known provider:** HauhauCS Uncensored Balanced (31.7 GB min - larger, higher-quality quants to 44.8 GB).
- **Wild card for qwen4exp:** svpak Basalt/STQ 2.25bpw abliterated (23.7 GB) - purpose-built for qwen4exp, trellis quant = high fidelity at low bits, BUT non-GGUF container: verify engine support first.
- **Cloud alternative:** Qwen4-35B-A3B already serves on the NVIDIA endpoint (not the uncensored variants specifically).

## Not claimed / not done
No download, no benchmark reproduction, no engine load test. Sizes VERIFIED from the tree API for AtomicChat/Heretic/HauhauCS/svpak; the rest are download/like counts only. "Uncensored"/"abliterated" quality differences between providers are NOT benchmarked here (each removes refusals differently). Basalt/STQ engine compatibility UNVERIFIED. Any swap is the owner's lineup decision (R9).
