# R9 — Vision & Audio Organ Candidates for Cipher (Windows 11, GTX 1060 6 GB)

**Research date:** 2026-10-21
**Status:** RESEARCH ONLY — no code written, nothing downloaded, nothing installed.
**Scope:** which small vision / audio model can serve as an on-demand *specialist organ* that returns **text** to a text-only brain.

---

## 0. Hardware & budget model used throughout

| Item | Value | Source |
|---|---|---|
| GPU | GTX 1060 6 GB, Pascal, FP32 only, no tensor cores | operator spec |
| RAM | 16 GB total | operator spec |
| Usable for Cipher while operator apps run | ~5.0 GB | operator spec |
| Text brain, already resident | 1.34 GB | operator spec |
| **Headroom for an organ while brain is loaded** | **~3.6 GB** | derived (5.0 − 1.34) |
| Headroom, brain unloaded (sequential) | ~4.6 GB | derived (5.0 − 0.4 OS slack) |
| Storage | E: 43 GB free, L: 101 GB free | operator spec |
| llama.cpp build on disk | **version 9940 (259f2e2a5), Clang 20.1.8, Windows x64** | `llama-cli --version` |

**Design law assumed:** "one heavy organ at a time" — vision/audio is loaded on demand, answers in text, then unloads. That law is *load-bearing* for most candidates below.

### Confidence legend
- **HIGH** — read directly from the model publisher's repo, llama.cpp source/docs, or a measurement on this machine.
- **MEDIUM** — consistent across secondary sources / derived arithmetic from HIGH inputs.
- **LOW** — single low-quality source, community claim, or my projection. Treat as a hypothesis.

---

## 1. ⚠️ BLOCKING FINDING FIRST — the installed llama.cpp cannot use the GPU

Before any model recommendation, this had to be settled, because it invalidates every "6 GB VRAM" throughput assumption.

```
E:\llama-cpp\llama-cli.exe --list-devices
Available devices:
```

(empty)

And the binary directory contains **no GPU backend at all**:

```
ggml-cpu-alderlake.dll, ggml-cpu-cannonlake.dll, ggml-cpu-cascadelake.dll,
ggml-cpu-cooperlake.dll, ggml-cpu-haswell.dll, ggml-cpu-icelake.dll,
ggml-cpu-ivybridge.dll, ggml-cpu-piledriver.dll, ggml-cpu-sandybridge.dll,
ggml-cpu-sapphirerapids.dll, ggml-cpu-skylakex.dll, ggml-cpu-sse42.dll,
ggml-cpu-x64.dll, ggml-cpu-zen4.dll   ← CPU kernels only
```

No `ggml-cuda.dll`, no `ggml-vulkan.dll`. **This is a CPU-only build.** Everything in the "GTX 1060 6 GB" column of this document describes what the hardware *could* do with a CUDA/Vulkan build; the build actually installed will run every candidate on the i7-8750H CPU at CPU speeds.

**Confidence: HIGH** (measured on this machine, 2026-10-21).

> Consequence: the first action item is not a model choice, it is *"replace or supplement the engine with a CUDA build (sm_61) or a Vulkan build"* — see §10, item 1. All memory figures below remain valid (they are RAM/VRAM budget figures), but all latency figures assume a working GPU build.

**Architecture support in build 9940 (measured by scanning `llama.dll` / `mtmd.dll`):**

| Architecture | In `llama.dll` | In `mtmd.dll` | Meaning |
|---|---|---|---|
| `qwen3vl` | ✅ | ✅ | Qwen3-VL **and** Qwen3.5 vision both supported (Qwen3.5 reuses the Qwen3-VL ViT — confirmed in PR #19468) |
| `qwen35` | ✅ | (via qwen3vl) | Qwen3.5 text arch supported |
| `gemma4` | ✅ | ✅ | Gemma 4 (vision + audio) supported |
| `gemma3n` | ✅ | ✅ | Gemma 3n supported |
| `qwen2vl` | ✅ | ✅ | Qwen2 / Qwen2.5-VL supported |
| `internvl`, `minicpmv`, `ultravox`, `whisper`, `qwen3a` | — | ✅ | projectors present |
| `qwen3tts`, `pockettts`, `qwen3asr` | ❌ | ❌ | **not** in this build — local `llama-tts.exe` therefore presumably OuteTTS-class only |

**Confidence: HIGH** (binary string scan + `src/llama-model.cpp` + `tools/mtmd/mtmd.cpp`).

`mtmd.dll` has **no `qwen35` string** but does have `qwen3vl` — this is not a gap: Qwen3.5's projector is registered as `qwen3vl_merger` (visible in the llama.cpp issue log at #21268). So Qwen3.5 vision *is* reachable on this build.

---

## 2. R-A — Does "Qwen3-VL-4B-Instruct-Uncensored" actually exist?

**Yes. It is real, and it is a genuine derivative — not a fan re-upload of the base.**

| Fact | Value | Source | Confidence |
|---|---|---|---|
| Publisher | `Felldude` | https://huggingface.co/Felldude/Qwen3-VL-4B-Instruct-Uncensored | HIGH |
| Created | 2026-06-28 | HF API | HIGH |
| Base model | `Qwen/Qwen3-VL-4B-Instruct` | model card YAML | HIGH |
| Method | *Supervised fine-tune* on image+text pairs at 1024 px, "Full FP32 Training (AdamW NO 8bit Optimizers)" | model card | HIGH |
| Stated intent | "high affinity with limited hallucination on NSFW task" | model card | HIGH |
| Licence | `apache-2.0` (inherited from base) | model card | HIGH |
| Downloads/month | **246** | HF API | HIGH |
| Known limitation | "limited video caption ability" | model card | HIGH |
| GGUF quants | mradermacher: Q2_K…Q8_0 + **mmproj Q8_0 (0.42 GB) and F16 (0.78 GB)** | https://huggingface.co/mradermacher/Qwen3-VL-4B-Instruct-Uncensored-GGUF | HIGH |
| **Q4_K_M** | **2.33 GB** | same repo file listing | HIGH |
| **Q5_K_M** | **2.69 GB** | same repo file listing | HIGH |
| Abliterated sibling | `dummy9996/Qwen3-VL-4B-Instruct-Uncensored-abliterated` → quantized by mradermacher | https://huggingface.co/mradermacher/Qwen3-VL-4B-Instruct-Uncensored-abliterated-GGUF | HIGH |
| Independent abliterated v1 | `prithivMLmods/Qwen3-VL-4B-Instruct-abliterated-v1` | https://huggingface.co/prithivMLmods/Qwen3-VL-4B-Instruct-abliterated-v1 | MEDIUM (repo exists; card not read) |
| Other reposts | `fsxedx/…`, `jiuuxianglizhi/…-FP8`, `Kutches/Kr3a` (a container repo holding an FP8 file) | HF API | HIGH |

**Key practical point:** the mmproj is the *vision tower*, which this SFT did **not** touch. Its mmproj is byte-size-identical to Qwen's official `mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf` (0.42 GB). So the uncensored LLM is a **drop-in swap** for the base LLM at identical memory cost — no new architecture, no new projector, no re-plumbing.

**Is llama.cpp support real?** Yes.
- Qwen3-VL support merged: https://github.com/ggml-org/llama.cpp/pull/16780 (merged 2025-10-30).
- A correctness bug in the ViT position-embedding interpolation (the thing that breaks **grounding / bounding boxes / non-square images**) was only fixed 2026-07-20: https://github.com/ggml-org/llama.cpp/pull/25781.
- Related open/closed grounding defects: https://github.com/ggml-org/llama.cpp/issues/16880
- Build 9940 post-dates both, and `qwen3vl` is present in both DLLs → **supported on this machine. HIGH.**

**Verdict on R-A:** the artifact exists, is a real SFT derivative under Apache-2.0, has a working mmproj, and is compatible at exactly 2.33 GB (Q4_K_M) + 0.42 GB (mmproj Q8_0). But see §8 and §9 — existence ≠ recommend.

---

## 3. R-B — Qwen3.5-4B: **the premise is wrong — it is natively multimodal, not text-only**

This needs to be explicit because the task brief assumed otherwise.

| Fact | Value | Source | Confidence |
|---|---|---|---|
| Exists | Yes | https://huggingface.co/Qwen/Qwen3.5-4B | HIGH |
| Release | **2026-03-02** (family announced Feb 2026) | https://www.llmreference.com/model/qwen3.5-4b ; https://ai.google.dev/gemma/docs/releases context | MEDIUM |
| Modalities | **Text + Image input → Text output.** *Not* text-only. | Qwen3.5 family page, Ollama library ("Text, Image"), Radxa docs ("native multimodal") | HIGH |
| Architecture | Hybrid linear-attention (Gated DeltaNet) + full attention; dense and MoE variants; partial IMRoPE; early-fusion vision | https://github.com/ggml-org/llama.cpp/pull/19468 | HIGH |
| Licence | `apache-2.0` | HF API `cardData.license` | HIGH |
| Downloads/month | 7,630,082 | HF API | HIGH |
| GGUF Q4_K_M | **2.55 GB** | https://huggingface.co/unsloth/Qwen3.5-4B-GGUF | HIGH |
| GGUF Q5_K_M | **2.93 GB** | same | HIGH |
| mmproj | **mmproj-BF16 0.63 GB** / F16 0.63 / F32 1.24 | same repo | HIGH |
| llama.cpp text support | merged PR #19435 (dense/MoE, no vision) then #19468 (with vision) | GitHub | HIGH |

So: **"Qwen3.5-4B uncensored multimodal derivatives" is not a hypothetical — the *base* is already multimodal**, and uncensored derivatives exist (e.g. `DavidAU/Qwen3.5-4B-Deckard-HERETIC-UNCENSORED-Thinking`, base `Qwen/Qwen3.5-4B`).

**But the vision path in llama.cpp is not healthy:**

| Issue | State | Impact | Source |
|---|---|---|---|
| Qwen3.5 mmproj quality far below HF transformers — 38.6% → **25.3%** (base) and 96.4% → **62.7%** (LoRA) on an 83-image held-out set, *bit-identical between Q4_K_M and Q8_0*, i.e. **structural, not quantization noise** | Opened 2026-10-17, **closed as "not planned"** | Directly disqualifying for a vision organ | https://github.com/ggml-org/llama.cpp/issues/30742 |
| `llama-server` stack-overflow / access-violation crash on hybrid-recurrent qwen3_5_moe + mmproj when text and image turns alternate | Opened 2026-08-29, **open / stale** | Instability risk | https://github.com/ggml-org/llama.cpp/issues/27931 |
| `qwen35moe` mmproj not auto-loaded (LM Studio engine) | Closed as not planned | Packaging wart | https://github.com/ggml-org/llama.cpp/issues/23113 |
| FA-enabled builds punt Qwen3.5 ViT to CPU → image encode 13.4 s | Fixed by #21271 | Historical | https://github.com/ggml-org/llama.cpp/issues/21272 |

**Verdict on R-B:** premise corrected — Qwen3.5-4B *is* multimodal and *does* have mmproj support. But as of four days before this report, the community evidence is that **llama.cpp's Qwen3.5 vision path loses a large fraction of accuracy versus the reference implementation, and the maintainers closed the report without a plan to fix it.** Do not build the vision organ on it today. Re-test in a few months.

---

## 4. R-C — Master candidate table

Column notes:
- **Q4 size** = the smallest *usable* 4-bit GGUF published in the named repo (Q4_K_M where available).
- **mmproj size** = smallest published projector that is not obviously quality-destroying (Q8_0 where available).
- **Fits alongside brain?** = fits in the ~3.6 GB headroom *with* the 1.34 GB brain resident, including KV and image-encode peak. "Sequential" = needs the brain unloaded.
- *Prices are weights on disk; RAM at runtime is higher.*

| Model | Params | Vision | Audio | mmproj GGUF | Q4 size | mmproj size | Licence | llama.cpp support | Fits alongside brain? | Conf. |
|---|---|---|---|---|---|---|---|---|---|---|
| **Qwen3-VL-4B-Instruct** | 4B | ✅ | ❌ | ✅ Q8_0 / F16 | **2.33 GB** (Q4_K_M) | **0.42 GB** (Q8_0) | Apache-2.0 | ✅ since #16780; ViT fix #25781 (2026-07) | ❌ sequential (≈4.5 GB peak) | HIGH |
| **Qwen3-VL-4B-Instruct-Uncensored** (Felldude) | 4B | ✅ | ❌ | ✅ same as base | **2.33 GB** | **0.42 GB** | Apache-2.0 | ✅ same as base | ❌ sequential | HIGH |
| **Qwen3.5-4B** | 4B | ✅ | ❌ | ✅ BF16 0.63 GB | 2.55 GB | 0.63 GB | Apache-2.0 | ✅ but **vision accuracy defect #30742** | ❌ sequential | HIGH |
| **Gemma 4 E2B-it** | 2.3B eff (5.1B w/ emb) | ✅ | ✅ **in** | ✅ (vision **+ audio** in one file) | **2.65 GB** (Q4_0, ggml-org) / 3.12 GB (QAT q4_0) | **0.52 GB** (Q8_0) / 0.92 GB (QAT) | **Apache-2.0** | ✅ first-class (ggml-org ships it) | ⚠️ borderline (3.2–4.0 GB) → sequential in practice | HIGH |
| **Gemma 4 E4B-it** | 4.5B eff (8B w/ emb) | ✅ | ✅ in | ✅ | 4.28 GB (Q4_0) / 4.80 GB (QAT) | 0.52 / 0.92 GB | Apache-2.0 | ✅ | ❌ never (≥5.3 GB) | HIGH |
| **Gemma 3 4B-it** | 3.9B (+400M SigLIP) | ✅ (896²) | ❌ | ✅ 0.79 GB f16 | 2.32 GB | 0.79 GB | **Gemma Terms (not OSI)** | ✅ long-standing | ❌ sequential | HIGH |
| **Qwen2.5-VL-3B-Instruct** | 3B | ✅ | ❌ | ✅ Q8_0 0.79 GB | 1.80 GB | 0.79 GB | Apache-2.0 | ✅ | ⚠️ marginal (~3.4 GB) | HIGH |
| **InternVL3-2B** | 2B (300M ViT + 1.5B LLM) | ✅ | ❌ | ✅ Q8_0 0.31 GB | **1.04 GB** | **0.31 GB** | Apache-2.0 | ✅ | ✅ **yes (~2.1 GB)** | HIGH |
| **InternVL3-1B** | 1B | ✅ | ❌ | ✅ Q8_0 0.31 GB | ⚠️ no Q4 published in ggml-org (Q8 0.63 GB) | 0.31 GB | Apache-2.0 | ✅ | ✅ yes | HIGH |
| **SmolVLM2-2.2B-Instruct** | 2.2B | ✅ | ❌ | ✅ Q8_0 0.55 GB | 1.04 GB | 0.55 GB | Apache-2.0 | ✅ | ⚠️ weights yes, **KV heavy** (see §5.4) | HIGH |
| **Moondream2 (20250414)** | 1.86B | ✅ | ❌ | ✅ f16 0.85 GB | ❌ **f16 text model only, 2.64 GB** in ggml-org | 0.85 GB | Apache-2.0 | ✅ | ❌ (3.5 GB weights alone) | HIGH |
| **Moondream3 / 3.1** | 9B tot / 2B act (MoE) | ✅ | ❌ | ❌ | n/a | n/a | **Moondream Model Licence 1.0** | ❌ needs Photon, **Ampere+** | ❌ | HIGH |
| **MiniCPM-V 4.5** | **8.70B** | ✅ | ❌ | (fork territory) | ~5.2 GB | ~1.5 GB | Apache-2.0 | partial/projector newer types exist | ❌ too large | HIGH |
| **MiniCPM-V 2.6** | 8B | ✅ | ❌ | fork only | ~5.0 GB | ~1.4 GB | MiniCPM Model Licence | fork only | ❌ too large | MEDIUM |
| **Qwen2.5-Omni-3B** | **5.54B total** | ✅ | ✅ **in** (out only via vLLM/py) | ✅ Q8_0 **1.43 GB** | 1.96 GB | **1.43 GB** | "other" (Qwen licence) | ✅ listed in official multimodal docs | ❌ (3.39 GB weights + buffers) | HIGH |
| **Gemma 3n E2B/E4B** | 2B/4B eff | ✅ | ✅ in | ✅ | ~2.7 / ~4.3 GB | ~0.5 GB | Gemma Terms | ✅ `gemma3n` present in build | ⚠️ E2B borderline | MEDIUM |
| **Voxtral-Mini-3B-2507** | 3B | ❌ | ✅ in | ✅ Q8_0 0.67 GB | 2.30 GB | 0.67 GB | Apache-2.0 | ✅ listed | ⚠️ marginal | HIGH |
| **Ultravox v0.5 1B** | 1B | ❌ | ✅ in | ✅ **f16 1.28 GB** | 0.75 GB | **1.28 GB** | Apache-2.0 (Llama 3.2 base: Llama licence) | ✅ listed | ⚠️ mmproj dominates | HIGH |
| **Qwen3-ASR-0.6B** | 0.6B | ❌ | ✅ **in (ASR only)** | ✅ Q8_0 0.20 GB | Q8_0 0.75 GB | 0.20 GB | Apache-2.0 | ✅ listed in docs | ✅ **yes (~1.05 GB)** | HIGH |
| **Qwen3-Omni-30B-A3B** | 30B | ✅ | ✅ | 1.23 GB | **17.28 GB** | 1.23 | Apache-2.0 | ✅ | ❌ absurd | HIGH |
| **MiniCPM-o 2.6** | 8B | ✅ | ✅ **in + out** | fork only | ~5.0 GB | n/a | MiniCPM licence | ❌ **OpenBMB fork only** | ❌ | HIGH |
| **MiniCPM-o 4.5** | 9B | ✅ | ✅ in + out | custom | ~8.0 GB (Q4_K_M) → **~9 GB VRAM** | n/a | MiniCPM licence | ❌ **`llama.cpp-omni` fork only** | ❌ | HIGH |
| **Phi-4-multimodal** | 5.6B | ✅ | ✅ in (no out) | projector type `PHI4` exists in mtmd | ~3.5–4 GB | ~0.6 GB | MIT | ⚠️ projector type present; GGUF availability not verified | ❌ tight/unverified | LOW |
| **Moshi** | 7B | ❌ | ✅ in + out | ❌ | n/a | n/a | CC-BY 4.0 (code MIT) | ❌ separate Rust stack | ❌ | MEDIUM |

### 4.1 Notable per-candidate notes

**Gemma 4** — the single most important 2026 find. Released 2026-03-31 (E2B/E4B/26B-A4B/31B), 12B added 2026-06-03. **Licence changed from Gemma Terms to Apache-2.0** — a material improvement over Gemma 3. E2B/E4B take **text + image + video + audio** in, text out, 128K context, and are explicitly supported by llama.cpp with vision *and* audio in one mmproj. Vision encoder ~150M, audio encoder ~300M. Google also publishes QAT q4_0 GGUFs (quantization-aware training — preferred over post-hoc Q4).
Sources: https://gemma.ai/models/gemma-4/model-card · https://gemma.ai/deployment/llamacpp/ · https://ai.google.dev/gemma/docs/releases

**InternVL3-2B** — the sleeper. 300M ViT + Qwen2.5-1.5B LLM = 1.35 GB total weights, and (critically, §5.3) a very light KV cache. This is the only credible candidate that can genuinely **coexist** with the resident brain.

**Moondream3/3.1** — real (2026) but wrong for this machine: 9B MoE, custom licence, and its local runtime (Photon) requires **Ampere or newer** — Pascal is explicitly out.

**MiniCPM-V 4.5** — 8.70B params confirmed via HF safetensors metadata; too large, full stop.

**Qwen2.5-Omni-3B** — 5.54B *actual* params (3B LM + audio + vision encoders), and the mmproj alone is 1.43 GB. It also runs into the documented llama.cpp position that Qwen2-Audio-class models give "very poor result" in GGUF (docs/multimodal.md). Not worth the 3.4 GB.

---

## 5. Memory-budget worked examples

**KV formula used** (KV cache only, weights excluded):

```
bytes/token = 2 (K and V) × n_attention_layers × n_kv_heads × head_dim × bytes_per_element
```

Configs read from the publishers' `config.json` on 2026-10-21.

### 5.1 Qwen3-VL-4B-Instruct — primary quality option

Config (HIGH): hidden 2560, **36 layers**, 32 heads, **8 KV heads**, head_dim 128, vocab 151936.

| Component | Q4_K_M / 4K ctx | Q5_K_M / 4K ctx | Notes |
|---|---|---|---|
| LLM GGUF | 2.33 GB | 2.69 GB | measured file size |
| mmproj Q8_0 | 0.42 GB | 0.42 GB | measured file size |
| KV cache @ 4096, f16 | **0.56 GB** | 0.56 GB | 144 KiB/token × 4096 |
| KV cache @ 4096, q8_0 | 0.28 GB | 0.28 GB | `-ctk q8_0 -ctv q8_0` |
| Image-encode peak (1024 px) | 0.6–1.2 GB | 0.6–1.2 GB | **ESTIMATE, LOW** — see §5.5 |
| Runtime/allocator overhead | ~0.2 GB | ~0.2 GB | estimate |
| **Peak, brain unloaded** | **≈ 4.1–4.7 GB** | ≈ 4.5–5.1 GB | 4K ctx |
| **Peak, brain resident** | ≈ 5.4–6.0 GB | — | **exceeds 5.0 GB → will not coexist** |
| At 2K ctx + q8_0 KV | ≈ 3.6–4.2 GB | — | the only coexist-ish configuration |

**Reading:** Qwen3-VL-4B is a *sequential* organ on this box. Load brain-out, run, unload. Its KV is expensive (144 KiB/token) because of 36 layers × 8 KV heads.

### 5.2 Gemma 4 E2B-it — unified vision + audio-in option

Config (HIGH): hidden 1536, **35 layers**, 8 heads, **1 KV head (MQA)**, head_dim 256, vocab 262144, **sliding_window 512 on 29 of 35 layers**, full attention only on layers 5/11/17/23/29/34.

| Component | ggml-org Q4_0 | Google QAT q4_0 | Notes |
|---|---|---|---|
| LLM GGUF | 2.65 GB | 3.12 GB | measured |
| mmproj (vision **+ audio**) | 0.52 GB (Q8_0) | 0.92 GB (BF16) | measured |
| KV @ 8192 | **0.065 GB** | 0.065 GB | 6 full layers × 6 KiB/token × 8192 = 50 MB, + 15 MB fixed for the 29 SWA layers |
| Image/audio encode peak | 0.5–1.0 GB | 0.5–1.0 GB | ESTIMATE, LOW |
| Runtime overhead | ~0.2 GB | ~0.2 GB | |
| **Peak, brain unloaded** | **≈ 3.4–3.9 GB** | ≈ 4.0–4.4 GB | 8K ctx |
| **Peak, brain resident** | ≈ 4.7–5.2 GB | ≈ 5.3–5.7 GB | marginal-to-no |

**Reading:** the KV cache is *astonishingly* small — MQA (1 KV head) × 256-dim × only 6 global layers. At 128K context the global KV would still only be ~0.8 GB. This is the single most context-efficient model in the table by a wide margin. What hurts it is the **262K vocabulary** inflating the weight file (2.65 GB for a "2B effective" model).

### 5.3 InternVL3-2B — the only true coexister

Config: InternViT-300M-448px + Qwen2.5-1.5B-Instruct (HIGH on composition; the per-layer KV below is an ESTIMATE from the Qwen2.5-1.5B architecture: 28 layers, 2 KV heads, head_dim 128 → **28 KiB/token**).

| Component | Value | Notes |
|---|---|---|
| LLM GGUF Q4_K_M | 1.04 GB | measured |
| mmproj Q8_0 | 0.31 GB | measured |
| KV @ 4096 | 0.11 GB | estimate |
| KV @ 8192 | 0.22 GB | estimate |
| Image-encode peak (448 px tiles) | 0.3–0.5 GB | ESTIMATE, LOW; small ViT |
| Runtime overhead | ~0.15 GB | |
| **Peak, brain unloaded** | **≈ 1.9–2.1 GB** | 4K ctx |
| **Peak, brain resident** | **≈ 1.9–2.1 GB** | **fits inside 3.6 GB headroom with ~1.5 GB spare** |

### 5.4 The SmolVLM2 trap (why "smaller" ≠ "lighter")

`SmolVLM2-2.2B-Instruct` config: hidden 2048, **24 layers**, head_dim 64. At hidden/head_dim = 32 heads with (inferred) 32 KV heads — i.e. **full MHA** — its KV is ≈ **192 KiB/token**, *more than Qwen3-VL-4B's 144 KiB/token* despite being half the parameter count.
**KV: ESTIMATE, MEDIUM** (kv_heads key absent from config; inferred).
Practical consequence: at 8K context SmolVLM2 costs ~1.5 GB of KV. It is not the cheap option it appears to be.

### 5.5 Where the image-encode peak numbers come from (honest accounting)

There is **no published per-model measurement** for ViT activation peak on this hardware. Two anchors justify the 0.5–1.2 GB band:
1. llama.cpp's `mtmd` fit-target machinery defaulted to a **1024 MB** mmproj budget before PR #21489 made it per-device: https://github.com/ggml-org/llama.cpp/pull/21489
2. A reported CPU-fallback case for a Qwen3.5 projector allocated **~111 MB** of compute buffer at the tested resolution, vs ~25 MB in the graceful path: https://github.com/ggml-org/llama.cpp/issues/21272

**Confidence: LOW.** This is the number most likely to be wrong, and it is exactly why §10 exists.

---

## 6. R-D — Audio: is any native audio candidate actually viable?

### 6.1 What each candidate can do

| Model | Params | Audio **IN** | Audio **OUT** | Vision | llama.cpp (mainline) | Realistic footprint | Verdict |
|---|---|---|---|---|---|---|---|
| **Gemma 4 E2B** | 2.3B eff | ✅ ASR + speech translation + audio understanding | ❌ | ✅ | ✅ **yes, official** | 3.2–4.0 GB | **Viable** |
| **Gemma 4 E4B** | 4.5B eff | ✅ | ❌ | ✅ | ✅ | 5.2–6.0 GB | Too big to coexist |
| **Gemma 3n E2B/E4B** | 2B/4B eff | ✅ (6.25 tok/s audio) | ❌ | ✅ | ✅ | similar to Gemma 4 | Superseded by Gemma 4 (licence + quality) |
| **Qwen2.5-Omni-3B** | 5.54B | ✅ | ⚠️ only via vLLM/transformers, **not** llama.cpp | ✅ | ✅ in | 3.4 GB weights | No — mmproj 1.43 GB, licence "other", audio quality caveat |
| **MiniCPM-o 2.6** | 8B | ✅ | ✅ **both, end-to-end** (ChatTTS-200M) | ✅ | ❌ **OpenBMB fork only** | ~6 GB | **No** — size + fork |
| **MiniCPM-o 4.5** | 9B | ✅ | ✅ both | ✅ | ❌ **`llama.cpp-omni` fork only**; Q4_K_M ≈ **8 GB model / ~9 GB VRAM** | No |
| **Voxtral-Mini-3B** | 3B | ✅ | ❌ | ❌ | ✅ | 2.97 GB | Only as a pure transcriber; Qwen3-ASR is cheaper |
| **Ultravox v0.5 1B** | 1B | ✅ | ❌ | ❌ | ✅ | 2.03 GB (mmproj 1.28 GB!) | Poor value |
| **Qwen3-ASR-0.6B / 1.7B** | 0.6/1.7B | ✅ ASR only | ❌ | ❌ | ✅ | **1.05 GB** (0.6B+mmproj) | **Best-in-class specialist STT** |
| **Moshi** | 7B | ✅ | ✅ both, full-duplex | ❌ | ❌ separate stack | ~5 GB+ | No |
| **Phi-4-multimodal** | 5.6B | ✅ | ❌ | ✅ | projector type `PHI4` exists in `mtmd.cpp`; GGUF availability unverified | ~4.2 GB | Unproven; low priority |

Sources: https://raw.githubusercontent.com/ggml-org/llama.cpp/master/docs/multimodal.md · https://github.com/tc-mb/llama.cpp-omni · https://huggingface.co/openbmb/MiniCPM-o-2_6 · https://huggingface.co/moonshotai (Moshi) · https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF

### 6.2 The specialist alternative (the fallback architecture)

| Piece | Component | Size | Licence | Notes | Confidence |
|---|---|---|---|---|---|
| **STT** | whisper.cpp `base` | 142 MiB disk / ~388 MB RAM | **MIT** (code); Whisper weights MIT | C++ / ggml, CPU-fine | HIGH |
| STT (better) | whisper.cpp `small` | 466 MiB / ~852 MB | MIT | The quality/size sweet spot | HIGH |
| STT (quantised) | whisper `small-q5_1` | **181 MiB** | MIT | Cheapest good option | HIGH |
| STT (best) | whisper.cpp `large-v3-turbo-q5_0` | 547 MiB / ~2.5 GB RAM | MIT | Overkill for a 4-core-ish budget | HIGH |
| STT (llama.cpp native) | **Qwen3-ASR-0.6B** | 0.75 + 0.20 = **0.95 GB** | Apache-2.0 | Runs in the *same* engine already installed; multilingual; listed in official docs | HIGH |
| **TTS** | **Windows SAPI** | **0 MB** | OS | Zero install, robotic, instant | HIGH |
| TTS | **Piper** + one medium voice | **~70 MB** disk / ~150 MB RAM | **MIT** (code); **per-voice licences vary** | Natural-ish, CPU, streaming | MEDIUM (sizes from a third-party reference stack: https://github.com/netzhandwerker/whisper-piper-stack) |
| TTS (same engine) | OuteTTS-0.3-1B Q4_K_M | 0.69 GB | Apache-2.0 (Llama arch) | `llama-tts.exe` exists locally, but build 9940 has **no `qwen3tts` arch string**, so newer TTS archs are absent | MEDIUM |

**Note:** `llama-tts.exe` is present in the installed build, but `qwen3tts`/`pockettts` are **not** in `llama.dll`, so the modern Qwen3-TTS path is not available on this binary. OuteTTS-class (Llama + WavTokenizer decoder) is the plausible target.

### 6.3 Audio verdict — explicit

> **No native all-in-one audio model is viable on this hardware. `AUDIO_VIA_SPECIALIST_ADAPTER` is the correct architecture.**
>
> - The only small models that do **audio in *and* audio out** are MiniCPM-o 2.6 (8B) and MiniCPM-o 4.5 (9B) — both need **non-mainline forks**, both are ≥6 GB, both break the 5 GB budget outright.
> - Every mainline-llama.cpp audio model that fits is **audio-in only** and emits **text**.
> - Therefore the resident loop must be: **mic → STT specialist → text brain → TTS specialist → speaker.**
> - **One genuine upgrade is available:** *Gemma 4 E2B* is a real, Apache-2.0, officially-supported **single-organ "ears + eyes"** model (audio understanding *and* vision in, text out) at 3.2–4.0 GB. It is worth adopting **in addition to**, not instead of, the STT/TTS adapters — it can answer "what is in this sound/image?" but it cannot be your voice loop.
> - **Recommended default stack:** `Qwen3-ASR-0.6B` (STT, same engine, 0.95 GB) + `Windows SAPI` initially, upgrading to `Piper` (~70 MB, MIT) for naturalness. Total ≈ 1.0 GB — trivially inside budget and coexists with everything.

---

## 7. R-E — Measured throughput on Pascal 6 GB

**There is no credible published token/sec benchmark for a 3–4B vision-language model on a GTX 1060 6 GB.** I looked; it does not exist in a usable form. Stating otherwise would be fabrication, so here is what *does* exist and what can be honestly derived.

### 7.1 What exists (text-only, exact GPU)

From https://www.localscore.ai/accelerator/1289 (crowd-sourced, same accelerator — **MEDIUM** confidence, non-peer-reviewed):

| Model | Quant | Prompt tok/s | Generation tok/s | TTFT |
|---|---|---|---|---|
| Llama 3.2 1B Instruct | Q4_K_M | 1863 | **76.9** | 722 ms |
| DeepSeek R1 Distill Qwen 1.5B | Q4_K_M | 1475 | **62.5** | 897 ms |
| DeepSeek R1 Distill Qwen 7B | Q4_K_M | 365 | **19.1** | 3.53 s |

This is a **text-only, GPU-enabled** table. It tells us: on Pascal, throughput scales roughly as expected with weight size (1B → 77 tok/s, 7B → 19 tok/s), i.e. these models are memory-bandwidth bound and Pascal has no compute headroom to spare.

### 7.2 What can be derived (clearly labelled estimate)

For a **4B Q4 (2.3–2.7 GB)** on a working CUDA build of a 1060 6 GB, interpolating the two anchors above:

- text generation: **~25–40 tok/s**, **LOW-MEDIUM confidence**, *projection, not measurement*
- prompt/vision-token ingestion: **~300–600 tok/s**, LOW confidence
- **first-visual-response latency** for a 1024 px image (~1.0–1.6K image tokens): **~3–7 s**, LOW confidence — dominated by ViT encode, not by LLM prefill

### 7.3 What the currently installed build will actually do

Because build 9940 is **CPU-only** (§1), the real number today is an i7-8750H, 6C/12T, DDR4 dual-channel:

- memory-bandwidth ceiling ≈ 25 GB/s ÷ 2.33 GB ≈ **10 tok/s theoretical**, realistically **3–7 tok/s**
- image encode: **likely 10–30 s per 1024 px image** — corroborated in kind by the CPU-fallback report of **13.4 s** image encoding on a much newer i5-1235U (https://github.com/ggml-org/llama.cpp/issues/21272)

**Confidence: MEDIUM for the direction, LOW for the exact numbers.** This is a design-level conclusion: *as installed, this stack is not interactive for images.*

---

## 8. R-F — "Uncensored": what it actually means, technically

Four distinct things get sold under that word. They are **not** equivalent, and the differences matter for a resident organ.

| Kind | What it is | Quality cost | Trust |
|---|---|---|---|
| **1. Plain re-upload** | Same weights, new repo name, sometimes only a renamed file. | none | Harmless but pointless; verify by hashing. |
| **2. Abliteration ("abliterated")** | A refusal direction is extracted from residual-stream activations, then weight matrices are projected orthogonal to it. No training. | **Real and uneven.** One cross-architecture study of 16 models found GSM8K deltas from **+1.51 pp to −18.81 pp (−26.0% relative)**; mathematically-flavoured reasoning is the most sensitive capability. Heretic-style Bayesian-optimised abliteration showed KL divergence **0.043–1.646** with model-dependent capability impact. | Medium. Single-pass methods (DECCP/ErisForge) preserved capability better than optimised ones in that study. https://arxiv.org/pdf/2512.13655v2 |
| **3. "Decensored" / targeted SFT** | A supervised fine-tune on the behaviour you want (this is what `Felldude/Qwen3-VL-4B-Instruct-Uncensored` is — full FP32 SFT on image/text pairs at 1024 px). | Can be **larger** than abliteration, and *targeted*: a 1024 px captioning SFT is likely to degrade OCR, grounding, long-document and video behaviour. The card itself admits "limited video caption ability". | Low until benchmarked. 246 downloads/month, no published evals. |
| **4. Merge / "aggressive" blends** | Weight-space interpolation of several finetunes. | Unpredictable; no principled guarantee on any behaviour. | Lowest. |

**Two findings from the literature that should govern the decision:**

1. **Abliteration removes refusal; it does not create capability.** Refusal-removal and task capability are orthogonal axes; post-edit capability remains capacity-bound (25–48% on 3B vs 88–97% on 14B in one coding study). At 3–4B you have the least capability to spare. https://arxiv.org/html/2606.05396
2. **"Abliteration is not a scalpel."** Holding provenance constant across two MoE families, abliterated arms were systematically **more optimistic (+12.2 pp Gemma, +7.4 pp Qwen)**, justified themselves at greater length, and used **fewer explicit uncertainty words** in forced self-critiques — while the *sign* of the confidence shift reversed between families. The authors' conclusion is the one that matters here: *"Whoever deploys an 'uncensored' model as an agent is deploying a measurably different decision-maker, not the base model minus refusals."* The same paper also caught two independent **toolchain contamination channels** (a mismatched quantizer pair, and a stale community chat template silently mangling the prompt) — i.e. community-modified checkpoints routinely carry artefacts nobody intended. https://arxiv.org/html/2607.17427v1

**Practical trust rules for this project:**
- A derivative is trustworthy only if the card states **base model + exact method + eval numbers**. "Uncensored" alone is a marketing string.
- **Hash-verify** the mmproj against the official base repo — for Qwen3-VL-4B it should be the *same file*; if it differs, the vision tower was modified and quality is unknown.
- **Pin the chat template.** The single most common silent corruption in community checkpoints.
- Re-run *your own* task battery on any derivative before it becomes a resident organ; do not inherit the base model's reputation.
- For a **text-description organ**, the refusal direction is rarely the binding constraint. Absurdly, the "uncensored" variant buys you very little here while risking the vision quality you actually need.

*This section reports the technical landscape and risks only; it makes no recommendation about what content to generate.*

---

## 9. RECOMMENDATION

### 9.1 Finalists

#### 🥇 Finalist 1 — **Qwen3-VL-4B-Instruct** (Q4_K_M + mmproj Q8_0)
`Qwen/Qwen3-VL-4B-Instruct` · `unsloth/Qwen3-VL-4B-Instruct-GGUF` · `Qwen/Qwen3-VL-4B-Instruct-GGUF`

- **Why:** the strongest vision capability that fits at all — OCR, document parsing, GUI/screen understanding, grounding, spatial reasoning, 32-language OCR. Apache-2.0. First-class llama.cpp support already present in build 9940, including the July-2026 ViT position-embedding correctness fix that grounding depends on. Footprint 2.33 + 0.42 = **2.75 GB of weights**, ~4.1–4.7 GB peak.
- **Why not something bigger:** 8B class (MiniCPM-V, Qwen3-VL-8B) cannot fit even sequentially.
- **Cost:** sequential only — the brain must be unloaded (144 KiB/token KV, 36 layers).
- **Confidence in the choice: HIGH.**

#### 🥈 Finalist 2 — **Gemma 4 E2B-it** (QAT q4_0 or ggml-org Q4_0 + mmproj)
`ggml-org/gemma-4-E2B-it-GGUF` · `google/gemma-4-E2B-it-qat-q4_0-gguf`

- **Why:** the only candidate that is **vision *and* audio-in in a single organ**, Apache-2.0, officially supported by llama.cpp (Google's own docs point at llama.cpp as the most capable local runtime for it). Its KV cache is *the smallest in the entire table* — MQA with 1 KV head and 512-token sliding windows on 29/35 layers — so long context is essentially free (~65 MB at 8K). This is the pragmatic route to "Cipher can hear and see".
- **Cost:** the 262K vocabulary inflates the weights — 2.65 GB (Q4_0) or 3.12 GB (QAT) plus 0.52/0.92 GB mmproj, so it is borderline-sequential, not coexisting.
- **Confidence: HIGH** on facts, **MEDIUM** on it beating Qwen3-VL-4B at pure OCR/grounding (it will not; it wins on modality breadth and context cost).

#### 🥉 Finalist 3 — **InternVL3-2B** (Q4_K_M + mmproj Q8_0)
`ggml-org/InternVL3-2B-Instruct-GGUF`

- **Why:** **1.35 GB of weights** and a ~28 KiB/token KV. This is the only credible organ that can sit resident *alongside* the 1.34 GB brain inside the 3.6 GB headroom, with ~1.5 GB spare. That makes it the right choice for **fast, always-available, cheap visual triage** ("what's on screen?", "is there an error dialog?") while Qwen3-VL-4B stays the heavy sequential organ for real work.
- **Cost:** materially weaker visual reasoning and OCR than the 4B class. It is a triage organ, not the primary one.
- **Confidence: HIGH.**

### 9.2 Explicit REJECTED list

| Rejected | Reason |
|---|---|
| **Qwen3-VL-4B-Instruct-Uncensored** (Felldude) | Real and drop-in, but it is a narrow 1024 px SFT aimed at NSFW captioning with **no published evals** and 246 downloads/month. For a *text-description* organ the refusal direction is rarely the constraint, so you take the quality risk for almost no benefit. Keep as an A/B experiment only. |
| **Qwen3.5-4B** (as vision organ) | Premise corrected — it *is* multimodal and mmproj exists — but llama.cpp's Qwen3.5 vision path shows **38.6%→25.3% / 96.4%→62.7% accuracy loss vs reference, structural (Q4 and Q8 identical)**, and the report was **closed as "not planned" on 2026-10-17**. Plus an open crash on hybrid-recurrent + mmproj. Not buildable-on today. |
| **Gemma 4 E4B** | 4.80 GB (QAT) + 0.92 GB mmproj = 5.7 GB of weights. Cannot fit even with the brain unloaded. |
| **Gemma 3 4B** | Superseded on every axis by Gemma 4 E2B: worse licence (**Gemma Terms vs Apache-2.0**), no audio, 896² fixed input, heavier mmproj (0.79 vs 0.52 GB). Keep only as a fallback if Gemma 4 misbehaves. |
| **Qwen2.5-VL-3B** | Perfectly good, but strictly dominated: same vendor lineage, less capable (MMMU 51.7), *heavier mmproj* (0.79 GB vs 0.42 GB) and same 144 KiB/token KV as Qwen3-VL-4B for a 1.8 GB weight saving. If you want a 3B, InternVL3-2B is the better budget pick. |
| **SmolVLM2-2.2B** | Looks tiny (1.59 GB), but its **MHA KV is ~192 KiB/token — heavier than the 4B Qwen** — and its visual reasoning is far below the 4B class. The "small" advantage is illusory. |
| **Moondream2** | ggml-org ships **only f16** text weights (2.64 GB) + 0.85 GB mmproj → 3.5 GB before KV. Narrow skill set (caption/query/detect). No advantage over InternVL3-2B. |
| **Moondream3 / 3.1** | 9B MoE, **custom Moondream Model Licence 1.0**, and its local engine requires **Ampere or newer** — Pascal is explicitly excluded. |
| **MiniCPM-V 4.5** | **8.70B params.** ~5.2 GB Q4 + mmproj. Too large, unconditionally. |
| **MiniCPM-V 2.6** | 8B, fork-only support. Too large. |
| **Qwen2.5-Omni-3B** | 5.54B actual params, **1.43 GB mmproj**, licence "other", and llama.cpp's own docs record that Qwen2-Audio-class models give "very poor result" in GGUF. 3.39 GB of weights for a compromised audio path. |
| **Qwen3-Omni-30B-A3B** | 17.28 GB Q4. Absurd for this machine. |
| **MiniCPM-o 2.6 / 4.5** | The only true audio-in+out small models, but 8B/9B and **non-mainline forks only**; MiniCPM-o 4.5 is ~8 GB Q4 / ~9 GB VRAM. Breaks the budget twice over. |
| **Ultravox 1B** | 1B model with a **1.28 GB mmproj** — the projector costs more than the LLM, for audio-in only. Qwen3-ASR-0.6B is 1/6th the footprint. |
| **Voxtral-Mini-3B** | Audio-in only, no vision; 2.97 GB. Qwen3-ASR-0.6B does the STT job at 0.95 GB. |
| **Phi-4-multimodal** | 5.6B, projector type exists in `mtmd.cpp` but **GGUF availability and quality unverified**. No reason to take an unproven 4.2 GB option when Gemma 4 E2B exists. |
| **Moshi** | 7B, audio-only, no llama.cpp path. |

---

## 10. WHAT MUST BE VERIFIED LOCALLY (nothing else can settle these)

Ordered by how much they change the design.

1. **Get a GPU-capable llama.cpp build, then re-measure everything.**
   Build 9940 here is CPU-only (`--list-devices` empty, no `ggml-cuda.dll`). Decide: CUDA sm_61 build vs Vulkan build on Pascal. *This single item decides whether the vision organ is interactive (seconds) or unusable (tens of seconds).* Nothing in §7.2 can be trusted until this is done.

2. **Actual image-encode latency and peak RAM at 1024 px**, for each finalist, with `llama-mtmd-cli` and `-c 4096`. This is the number I could only estimate (§5.5, LOW confidence) and it is the one most likely to break the memory budget. Measure peak RSS / VRAM, not just steady state.

3. **Real KV-cache cost per model on this build** — run with `-c 2048` and `-c 8192` and diff RSS, at `-ctk/-ctv f16` and `q8_0`. My §5 figures are config-derived arithmetic; llama.cpp's actual allocation (including compute buffers and SWA handling for Gemma 4) must be confirmed, especially the MQA+SWA claim that Gemma 4 E2B's KV is ~65 MB at 8K.

4. **Whether brain + organ can truly coexist, or must be strictly sequential.** Load the 1.34 GB brain, then the organ, and watch total commit charge under the operator's real workload (~5 GB available). Specifically test InternVL3-2B (predicted: yes, ~1.5 GB spare) and Gemma 4 E2B (predicted: no/marginal).

5. **Task-level quality on *Cipher's actual jobs*, not benchmarks.** Build a 30–50 item local battery from real use: screenshot → text, dialog/button identification, error-message OCR, chart reading, handwriting, low-light photo, multi-image comparison. Score Qwen3-VL-4B vs Gemma 4 E2B vs InternVL3-2B. Public MMMU/OCRBench numbers do not predict GUI/screenshot performance, and this is the only measurement that justifies the primary organ.

**Runner-up checks (do after the five above):**
6. Gemma 4 E2B **audio** path: does the single mmproj actually carry the audio encoder on this build, what is ASR WER on the operator's mic/accents, and what audio length fits the context?
7. Whether `Felldude`'s mmproj is byte-identical (sha256) to Qwen's official `mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf` before ever treating the uncensored build as a drop-in.
8. CPU-only fallback viability: is 3–7 tok/s + 10–30 s/image acceptable for *any* non-interactive batch use, or is the organ GPU-only?
9. Disk: 2.75 GB (Qwen3-VL) + 3.2–4.0 GB (Gemma 4 E2B) + 1.35 GB (InternVL) + STT/TTS ≈ 8–9 GB — fits E:'s 43 GB, but confirm before staging all three.
10. Whether Qwen3-ASR-0.6B's GGUF loads on build 9940 — `qwen3asr` is **absent** from this build's strings, even though upstream docs list it, so the "same engine" pitch for STT may need a build upgrade.

---

## 11. Source ledger

**llama.cpp (primary)**
- Multimodal docs (supported models, `-hf`, `--mmproj`, audio/image/video): https://raw.githubusercontent.com/ggml-org/llama.cpp/master/docs/multimodal.md
- Architecture dispatch table (Qwen3VL, QWEN35, GEMMA4, GEMMA3N, QWEN3TTS): https://raw.githubusercontent.com/ggml-org/llama.cpp/master/src/llama-model.cpp
- Projector type enum (QWEN3VL, GEMMA4V/A/UA/UV, INTERNVL, MINICPMV, ULTRAVOX, VOXTRAL, QWEN25O, PHI4, WHISPER): https://raw.githubusercontent.com/ggml-org/llama.cpp/master/tools/mtmd/mtmd.cpp
- Qwen3-VL support PR: https://github.com/ggml-org/llama.cpp/pull/16780
- Qwen3-VL ViT position-embedding fix: https://github.com/ggml-org/llama.cpp/pull/25781
- Qwen3-VL grounding issue: https://github.com/ggml-org/llama.cpp/issues/16880
- Qwen3.5 support PR (dense/MoE + vision, same ViT as Qwen3-VL): https://github.com/ggml-org/llama.cpp/pull/19468
- **Qwen3.5 vision quality defect (closed not-planned, 2026-10-17):** https://github.com/ggml-org/llama.cpp/issues/30742
- Qwen3.5 hybrid-recurrent + mmproj crash: https://github.com/ggml-org/llama.cpp/issues/27931
- Qwen3.5 mmproj auto-load: https://github.com/ggml-org/llama.cpp/issues/23113
- Qwen3.5 FA/CPU-fallback (13.4 s image encode): https://github.com/ggml-org/llama.cpp/issues/21272 ; fix https://github.com/ggml-org/llama.cpp/pull/21271
- `mtmd_get_memory_usage` / mmproj fit target: https://github.com/ggml-org/llama.cpp/pull/21489

**Models / publishers**
- Qwen3-VL-4B-Instruct: https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct · GGUFs https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF · https://huggingface.co/unsloth/Qwen3-VL-4B-Instruct-GGUF
- Qwen3-VL-4B-Instruct-Uncensored: https://huggingface.co/Felldude/Qwen3-VL-4B-Instruct-Uncensored · GGUF https://huggingface.co/mradermacher/Qwen3-VL-4B-Instruct-Uncensored-GGUF · abliterated https://huggingface.co/prithivMLmods/Qwen3-VL-4B-Instruct-abliterated-v1
- Qwen3.5-4B: https://huggingface.co/Qwen/Qwen3.5-4B · GGUFs https://huggingface.co/unsloth/Qwen3.5-4B-GGUF
- Gemma 4 model card: https://gemma.ai/models/gemma-4/model-card · llama.cpp guide: https://gemma.ai/deployment/llamacpp/ · releases: https://ai.google.dev/gemma/docs/releases · audio: https://gemma.ai/get-started/capabilities/audio/
- Gemma 4 GGUFs: https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF · https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF · QAT https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf
- Gemma 3 4B: https://huggingface.co/ggml-org/gemma-3-4b-it-GGUF · architecture https://developers.googleblog.com/en/gemma-explained-whats-new-in-gemma-3
- Qwen2.5-VL-3B: https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF · https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct
- InternVL3: https://huggingface.co/ggml-org/InternVL3-2B-Instruct-GGUF · https://huggingface.co/ggml-org/InternVL3-1B-Instruct-GGUF
- SmolVLM2: https://huggingface.co/ggml-org/SmolVLM2-2.2B-Instruct-GGUF
- Moondream2: https://huggingface.co/ggml-org/moondream2-20250414-GGUF · Moondream 3.1: https://huggingface.co/moondream/moondream3.1-9B-A2B
- MiniCPM-V 4.5: https://huggingface.co/openbmb/MiniCPM-V-4_5 · MiniCPM-o 2.6: https://huggingface.co/openbmb/MiniCPM-o-2_6 · omni fork: https://github.com/tc-mb/llama.cpp-omni
- Audio: https://huggingface.co/ggml-org/Qwen2.5-Omni-3B-GGUF · https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF · https://huggingface.co/ggml-org/Voxtral-Mini-3B-2507-GGUF · https://huggingface.co/ggml-org/ultravox-v0_5-llama-3_2-1b-GGUF · https://huggingface.co/OuteAI/OuteTTS-0.3-1B-GGUF

**Specialist STT/TTS**
- whisper.cpp (MIT) + memory table: https://github.com/ggml-org/whisper.cpp · quantised sizes: https://huggingface.co/ggerganov/whisper.cpp
- Piper stack reference (MIT; ~70 MB medium voice): https://github.com/netzhandwerker/whisper-piper-stack

**Performance**
- GTX 1060 6 GB measured text throughput: https://www.localscore.ai/accelerator/1289

**Uncensored / abliteration literature**
- Cross-architecture abliteration evaluation (GSM8K −18.81 pp worst case, KL 0.043–1.646): https://arxiv.org/pdf/2512.13655v2
- Abliteration is not a scalpel (decision-disposition shift; toolchain contamination): https://arxiv.org/html/2607.17427v1
- Willing but unable — refusal vs capability are orthogonal: https://arxiv.org/html/2606.05396

**Local measurements (this machine, 2026-10-21)**
- `llama-cli --version` → `version: 9940 (259f2e2a5)`, Clang 20.1.8, Windows x86_64
- `llama-cli --list-devices` → *empty*
- `E:\llama-cpp\*.dll` → CPU backends only, **no CUDA/Vulkan**
- Binary string scan of `llama.dll` / `mtmd.dll` → arch/projector support matrix in §1

---

*End of R9. No models were downloaded; no software was installed; all sizes are publisher-reported GGUF file sizes read from the Hugging Face API on 2026-10-21.*
