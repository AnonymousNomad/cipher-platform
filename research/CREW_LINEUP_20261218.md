# Cipher Platform — the crew lineup (2026-12-18) and the on-disk audit

Status: RESEARCHED RECOMMENDATION — owner decides. Nothing downloaded, deleted or promoted.
Budget: **16 GiB RAM + 6 GiB VRAM = ~22 GiB combined**, GPU+CPU offload supported by our engine.
"Fit" below is judged against that combined figure, not 6 GiB. Every byte total is from Hugging Face
?blobs=true inventories; card claims are labelled as publisher claims.

## A. Already on disk (audit 2026-12-18, files > 50 MB, depths to 3)
| file | GiB | where | note |
|---|---:|---|---|
| North-Mini-Code-1.0-UD-Q2_K_XL.gguf | 9.76 | E:\models\north-mini-code | Phase A only; generation/serving unbuilt |
| Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf | 6.87 | E:\models\gemma4-12b | + mmproj 0.16; approved baseline |
| gemma-4-12b-it-qat-q4_0.gguf | 6.50 | E:\models\gemma4-12b | official QAT |
| gemma4-v2-Q3_K_M.gguf | 5.67 | E:\models\gemma4-12b | agentic fine-tune, Q3 |
| gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf | 4.97 | E:\models\gemma4-e4b | current resident (+ mmproj 0.92) |
| Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf | 1.80 | C:\CipherModels\qwen25-coder-3b | small coder |
| LFM-2.6B-Claude4.8-...-Fable5-Distilled.i1-Q4_K_M.gguf | 1.46 | E:\models\lfm2-2.6b-distill | small |
| InternVL3-2B-Instruct-Q4_K_M.gguf | 1.04 | L:\models\internvl3-2b | vision (+ mmproj 0.31) |
| LFM3-Omni-2B-Q4_K_M.gguf | 1.02 | E:\models\lfm3-omni-2b | omni (+ mmproj 0.27) |
| LFM2.5-1.2B-Instruct-Q8_0.gguf | 0.42 | E:\models\lfm2.5-1.2b-instruct | small |
| ggml-base.en.bin / en_US-amy-medium.onnx | 0.14 / 0.06 | C:\CipherModels | Whisper STT / Piper TTS |

Free space at check: C 9.6 GiB · E 22.1 GiB · L 18.5 GiB. RAM total 15.92 GiB.

## B. The crew lineup by role

### 1. Lead coder / software engineering / debugging — OWNER-APPROVED: Qwen4-35B-A3B
- Qwen/Qwen4-35B-A3B (Dec 3 2026, Apache-2.0, 35B total / 3B active MoE, 1M context, image-text-to-text, hybrid thinking xhigh/high/low/off, MTP updated 12/7). Unsloth: "strongest under 50B", 61.8 DeepSWE v1.1 (publisher).
- Best local artifact: **unsloth/Qwen4-35B-A3B-GGUF, dynamic UD quants**. Unsloth guidance: 3-bit GGUFs run on ~18 GB total memory with the Engram (n-gram table) offloaded to SSD; 4-bit targets 24 GB. For 18 GB total memory they name **UD-IQ3_XXS** with short context.
  - Sizes on disk (repo folder totals): UD-IQ3_XXS 26.76 GiB · UD-IQ3_S 27.76 · UD-Q3_K_XL 28.76 · UD-IQ4_XS 29.84 · UD-Q4_K_M 32.77.
  - Engram lives on SSD, so RAM+VRAM use is lower than the file; SSD space must hold the whole file. **Need ~27–29 GiB free on one drive** → free space first.
  - Bridge: qwen4_moe / "qwen4exp" — llama.cpp supports it from b12969; our certified engine is llama.cpp b11946 → engine advance + gate widening + renderer (we own the engine).
  - Vision: it is image-text-to-text; mmproj would need the r7 --mmproj path (not present).
- Also exists: banyohavlusu23 Qwen4-35B-A3B DeepSeek-V4.1-Flash coding distill (LoRA; backbone Q3_K_M 16.2 GiB + separate PLE shard ~11.5 GiB → ~28 GiB; community, defer).

### 2. DeepSeek route (approved, unacquired) — DeepSeek-Coder-V2-Lite Q3_K_M 7.57 GiB; bridge: deepseek2 gate + renderer.
Fast new deepseek weighing: **DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic Q4_K_M 2.59 GiB** (also Q5_K_M 2.94, Q6_K 3.32, Q8_0 4.29) and **9B heretic Q4_K_M 5.38 GiB** (IQ4_XS 4.99, Q8_0 9.11). Family qwen3_5 — already admitted by r7; smallest download, fastest to measure.

### 3. Planning / research / long context
- Qwen4-35B-A3B (thinking mode, 1M native context) as primary once loaded.
- Fallback today: DeepSeek-V4-Pro-Qwen3.5-9B heretic (5.38 GiB) and the HauhauCS Gemma4-12B (6.87 GiB, on disk).

### 4. Computer use / GUI agent
- Local candidate: Qwen4-35B-A3B (agentic, image-text-to-text, 1M context).
- Specialist from the Dec 14 sweep: Holo-3.1-35B-A3B (GUI/computer-use; Q4+projector 20.67 GiB — borderline combined budget).
- DeepSeek-V4.1-Flash-1214 is the open computer-use leader but 215+ GiB → cloud (NVIDIA endpoint) only, not local.

### 5. NPCs / interactive personas / voice — owner's pick: NVIDIA Nemotron 3.5 Bolt E4B
- nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-4GB (Oct 2026; openmdw-1.1; commercial or non-commercial): post-trained from Gemma-4-E4B-it by NVIDIA; **8B total / 4B effective, Gemma-4-E4B architecture** (gemma4 — admitted by r7); 64K context; Q4_K_M **6.18 GB + mmproj 0.99 GB = 6.71 GiB**; "local voice/device assistants, interactive personas, edge interfaces"; thinking/instant via chat template. DFlash drafter available for speculative decoding.
- Complements: Gemma-4 E4B heretic (current resident), LFM3-Omni-2B (on disk), Whisper base.en + Piper amy (on disk).

### 6. 3D environments / 3D asset generation — new: Sandflow Dust Research v1 (Dec 2026)
- Sandflow/dust-research-v1-{2B,4B,9B}: Qwen3.5 full fine-tunes that write **3D as code** (image-to-3d, text-to-3d; 2B 5.09 GiB BF16, 4B 9.66 GiB BF16, 9B 17.55 GiB BF16). Community GGUFs exist (mradermacher, ggufvault).
- **Licence: cc-by-nc-4.0 — non-commercial.** Prototype/research only unless Sandflow licenses it.
- 9B fits combined budget at Q4 (~5–6 GiB). 4B is the smallest useful prototype.
- Other options seen: Roblox/cube (3D foundation, GitHub), mymeshy (local text/image→3D + PBR bake + MCP server) — inspect provenance/licence before adopting.

### 7. Game asset images (textures, sprites, concept art) — new guide (18 Dec 2026)
- **Z-Image Turbo** — Apache-2.0; card says fits comfortably within 16 GB VRAM; community GGUF main model 3.85 GB → usable with 6 GB card at low batch.
- **Ming-Image-0.2-Design** — MIT; Q4_K_M 4.98 GB transformer only.
- Avoid for commercial: Qwen-Image-2.1 (non-commercial licence), FLUX 3 Image Klein (FLUX Kommunity Licence — commercial licence needed), Ideogram 4.6 Dev (24 GB GPU), FLUX.2 dev/klein 9B (non-commercial).
- These are diffusion runtimes, not r7 text models → separate tool bridge.

### 8. Debugging / verification / mechanics coding
- Qwen4-35B-A3B thinking for planning/debug; DeepSeek-Coder-V2-Lite for a dedicated coding bridge; the r7 role battery + oracle for scoring.

## C. Room for downloads (no deletion without a named go)
Qwen4-35B-A3B 3-bit needs ~27–29 GiB free on one drive: E: has 22.1, L: 18.5 → short by ~5–7 GiB (E:) or ~9–11 GiB (L:).
Measured candidates to review first (not touched): E:\models gemma-4-12b duplicates (6.50 + 5.67 GiB vs HauhauCS 6.87), North-Mini-Code 9.76 GiB (unservable Phase A), old build/target trees under E: worktrees, E:\pc-manager\artifacts, C:\CipherModels leftovers.

## D. Recommended order
1. Storage room pass (read-only inventory first; delete/move only on a named go) to reach ~30 GiB free for Qwen4.
2. Qwen4-35B-A3B UD-IQ3_XXS (or UD-Q3_K_XL if room) — acquisition approval already given for the model; record the exact artifact hash; engine bridge qwen4exp + gate/renderer.
3. Quick win while the engine work happens: DeepSeek-V4-Pro-Qwen3.5-4B heretic Q4_K_M 2.59 GiB (qwen35 admitted, direct measurement).
4. Then Nemotron 3.5 Bolt E4B (NPC/persona) 6.71 GiB; Dust 4B/9B (non-commercial research) and Z-Image Turbo for the asset pipeline.
