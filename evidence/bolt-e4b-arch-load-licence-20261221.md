# Bolt E4B and Gemma-26B uncensored — arch + load evidence (2026-12-21 ~05:20-05:35 UTC)

## GGUF header reads (parsed from the local files, 2026-12-21)
- NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf: general.architecture=gemma4, general.name=NVIDIA-Nemotron-3.5-Bolt-E4B, block_count 42, context_length 131072, embedding_length 2560, embedding_length_per_layer_input 256, file_type 17. Shape is identical to the resident gemma-4-E4B-it-ultra-uncensored-heretic (gemma4, 42 blocks, 131072, 2560).
- gemma-4-26B-A4B-it-ultra-uncensored-heretic-Q3_K_M.gguf: general.architecture=gemma4, name Gemma 4 26B A4B It Ultra Uncensored Heretic, block_count 30, context_length 262144, embedding_length 2816, expert_count 128, expert_used_count 8, expert_feed_forward_length 704 (MoE 26B-A4B confirmed in the header).

## Bolt E4B load test — b11960-vulkan llama-bench (the r7-lineage llama.cpp build; r7 itself is b11946)
- Command: llama-bench.exe -m <Bolt Q4_K_XL> -p 16 -n 4 -ngl 0 -t 4 (CPU-only; -ngl 0 so it would not fight the resident engine for VRAM).
- Result: exit 0, model loaded and benchmarked: `gemma4 E4B Q5_K - Medium | 4.70 GiB | 7.52 B | Vulkan | ngl 0 | pp16 16.81 ± 1.85 t/s | tg4 3.44 ± 0.25 t/s`. File evidence: evidence/bolt-e4b-loadtest-b11960.txt.
- Reading: the gemma4 E4B architecture IS admitted by the b11960 build (loader accepted it, ran prompt + generation). This is b11960, NOT the resident r7 (b11946): r7 is the same gemma4-capable lineage (it serves the E4B Heretic) but this specific quant was not loaded through r7's covert-engine. Admission is therefore PROVEN at b11960 level and STRONGLY EXPECTED on r7; the product gate still needs the r7/engine load recorded before calling it admitted.
- Speed note: 3.44 t/s tg is CPU-only on 4 threads with the disk busy downloading — not a placement result; the real number comes from the six-gate placement step on VRAM.

## Gemma-26B-A4B ultra-uncensored heretic — load status
- NOT load-tested yet. Header says gemma4 (same arch family as the resident E4B, but 30 blocks / 128 experts / MoE). Expected to load on the gemma4-capable build; needs its own load test (b11960 or r7) and the six-gate placement battery.

## Licence readings (gate 6, texts opened 2026-12-21)
- Nemotron Bolt E4B (unsloth GGUF) README front-matter: license: other, license_name: openmdw-1.1, license_link https://openmdw.ai/license/1-1/ ; base_model nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16 (quantized). NVIDIA's own repo card declares the same openmdw-1.1. The OpenMDW 1.1 terms text has NOT yet been read — record the reading before redistribution or commercial packaging.
- Gemma-4-26B-A4B it ultra-uncensored heretic (llmfan46 GGUF) README front-matter: license: apache-2.0 BUT license_link points to https://ai.google.dev/gemma/docs/gemma_4_license (Google's Gemma 4 licence), base_model llmfan46/gemma-4-26B-A4B-it-ultra-uncensored-heretic; tags heretic, uncensored, decensored, abliterated, ara. Reading: the derivative is tagged Apache-2.0 but is a derivative of Gemma-4 which carries the Gemma licence — treat as Gemma-4-licence-bound derivative (same as the resident E4B Heretic); read the Gemma 4 licence text before redistribution or commercial packaging.
- Neither licence blocks local personal use. No redistribution / commercial packaging is claimed.