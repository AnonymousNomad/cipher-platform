# Getting More Out of the Hardware — MoE Offloading Research

**Date:** 2026-12-19 · **For:** nomad · **Machine:** ASUS ROG Strix GL703GM (spec re-verified live today)
**Question:** Can this older laptop run bigger models, and what settings or changes unlock it?

---

## The short answer

**Yes — and your Qwen4-35B-A3B (a Mixture-of-Experts model) was exactly the right choice for this machine.**

The technique is **MoE expert offloading**: a MoE model has a small "always-on" part (attention + shared layers) and a huge cold "expert" part that is 85–95% of the file but only a sliver of it is touched per token. You keep the always-on part on the GPU and let the cold experts live in system RAM and stream across the memory bus. This is proven to run 30B–35B-class models at usable speeds on GPUs *weaker* than yours.

Two unlocks stand between you and running it well:

1. **Software (free):** the right launch flags — see §4.
2. **Hardware (~$30–40, the single highest-ROI change):** your RAM is **one stick running single-channel**. Adding a second matched 16 GB DDR4-2667 SODIMM → **32 GB dual-channel** roughly **doubles memory bandwidth** *and* gives a 35B model's experts room to fit in RAM instead of streaming off the disk. For MoE offloading this is the biggest lever available.

---

## 1. The hardware, verified today (2026-12-19)

| Component | What you actually have | Why it matters here |
|---|---|---|
| CPU | Intel i7-8750H, 6c/12t, 2.2 GHz base, 3.9 GHz all-core turbo | Runs the CPU-resident experts. Stronger than the i7-6700 in the best precedent, but thermally limited (~95 °C throttle). |
| GPU | NVIDIA GTX 1060, **6 GB** GDDR5, Pascal (driver 32.0.15.8228) | Holds the always-on layers + KV cache. Windows reports 4 GB — that's a known underreport; it's 6 GB. |
| RAM | **1× 16 GB DDR4-2667, SINGLE-CHANNEL** (SK Hynix, ChannelA-DIMM0) | ⚠️ The ceiling. Cold experts stream across this bus every token. Single-channel is ~half the bandwidth of dual-channel. |
| Storage | C: **5.4 GB free** (critical) · E: **15.2 GB free of 819** (nearly full) · L: 11.8 GB | Affects page-file/mmap health and any re-download. See §7. |
| Power | High-performance plan active | Good baseline for sustained inference on AC. |

**The honest framing:** a *dense* model is capped hard by 6 GB of VRAM — that wall does not move. A *MoE* model changes the game, because you only need the small active part on the GPU. Your Qwen4-35B-A3B is a MoE, which is why this machine is far more capable than its age suggests.

---

## 2. The technique: MoE expert offloading

A current MoE checkpoint (Qwen3-MoE, GLM, DeepSeek, gpt-oss) splits into:

- **Attention + Dense FFN + Shared-expert FFN** — "always active," used every token. **Keep these on the GPU.**
- **Routed-expert FFN** — 85–95% of the file's bytes, but only a few experts fire per token. **Park these on the CPU / in RAM** and stream them.

llama.cpp exposes this directly. The two equivalent knobs:

- `--n-cpu-moe N` — keep the MoE weights of the first N layers on the CPU.
- `-ot "exps=CPU"` (or `--cpu-moe`) — regex tensor override putting routed experts on CPU.

Combined with `-ngl 999` (push everything else to the GPU), you get: hot layers + KV cache on the GPU, cold experts in RAM. That is the whole trick.

---

## 3. Proof it works on hardware like yours

These are real, recent results — not theory:

| Source | Hardware | Model | Result |
|---|---|---|---|
| llamaperf.com (Dec 2026) | **GTX 1660 SUPER 6 GB + 16 GB RAM**, IQ3_XXS | Qwen3-30B-A3B | **33.9 tok/s** generation |
| mdda.net (May 2026) | **GTX 1080 8 GB (Pascal, same gen as your 1060)** + i7-6700 + 32 GB RAM | Qwen 35B-A3B, Q4_K_M | **~25 tok/s** — "a card that has no business running a 35B model" |
| r/LocalLLaMA | 6 GB GTX 1660 SUPER | Qwen3-30B-A3B IQ3_XXS | 11–34 tok/s (MoE expert cache) |
| r/LocalLLaMA | 16 GB RAM, CPU-only | Qwen3-30B-A3B Q4 | runs, "really impressed" |

**Your position:** your GTX 1060 6 GB is a notch below both precedent GPUs, and your 16 GB single-channel is below the 32 GB in the mdda case. So expect to land in the **~10–25 tok/s** range for a 30–35B MoE *as-is*, and **~20–35 tok/s after the dual-channel RAM upgrade.** Those are estimates from close analogues, not measurements of your box — the real number comes from running it. Even the low end is very usable for chat/agent work.

---

## 4. The settings — a tuned launch command

A realistic starting point for a 30–35B MoE on this machine (llama-server):

```
llama-server ^
  -m Qwen4-35B-A3B-UD-IQ3_XXS.gguf ^
  -ngl 999 ^
  --n-cpu-moe 30 ^
  -fa on ^
  -b 4096 -ub 4096 ^
  -t 6 ^
  -c 8192 ^
  --no-mmap
```

What each knob does:

| Flag | Effect |
|---|---|
| `-ngl 999` | Put every layer on the GPU (then pull experts back with --n-cpu-moe). |
| `--n-cpu-moe N` / `-ot "exps=CPU"` | Keep routed experts on CPU/RAM. **This is the key flag.** |
| `-fa on` | Flash attention — less KV memory, faster. |
| `-b 4096 -ub 4096` | Bigger batches. CPU+GPU MoE is very sensitive to prompt-processing batch size; defaults (2048/512) are too small. |
| `-t 6` | Threads = physical cores (your 6). |
| `-c 8192` | Context. Lower it to save KV memory; raise it only if VRAM allows. |
| `--no-mmap` / `--mlock` | Keep the model in RAM instead of paging — matters once it fits (i.e., after the 32 GB upgrade). |
| `-ctk q8_0 -ctv q8_0` | KV-cache quant to save VRAM. **Caveat:** q4_0 KV can degrade quality; q8_0 is safe, asymmetric q8/q4 is the advanced move. |

**The tuning loop** (from the mdda.net write-up, which is the closest match to your box):
1. Does it start at all? Pick a conservative `--n-cpu-moe` (high = more on CPU), expect OOMs, dial back.
2. Find a sensible CPU-MoE starting point with headroom for the KV cache.
3. Can `-c` (context) go up? Bump it, watching the startup memory breakdown.
4. **Optimise for speed:** drop `--n-cpu-moe` one layer at a time (push more onto the GPU) until OOM, then back off one. That's your working floor.
5. Toggle `-fa`, `--mmap`, and KV quant — some matter, some don't.

---

## 5. The runtime / engine question (this feeds the Qwen4 lane)

Your resident engine is **Covert Engine r7 = llama.cpp Vulkan b11946**.

- `--n-cpu-moe` needs llama.cpp **b8000+** — you already qualify.
- But the **Qwen4 architecture needs b12969+** — you do *not* (this is the existing Qwen4-lane blocker).
- So you need a newer engine regardless. Options: a current **llama.cpp** build, or **ik_llama.cpp** — the fork with the best MoE offloading, SOTA quants, and tensor-level placement tricks (it's what the heavy MoE users run).
- **Caveat:** your engine is **Vulkan**; the precedents above used **CUDA**. MoE offload is backend-agnostic at the ggml level, but Vulkan-on-Pascal can have its own quirks. Worth a direct A/B when the engine is upgraded.

---

## 6. Honest limits — what this machine will NOT do

- **Your Qwen4 file is 26.76 GB** (two shards: 16.03 + 10.73). That is **larger than your 22 GB of combined RAM+VRAM.** As-is it would have to mmap-stream cold experts off the disk — it runs, but slowly. **The 32 GB dual-channel upgrade is what makes it comfortable** (whole model resident in RAM).
- **The realistic ceiling is ~30–40B MoE.** Bigger MoE (gpt-oss-120B, 235B-class) needs far more RAM than even 32 GB; they are not happening on this box.
- **Throughput is memory-bandwidth-bound.** 20–35 tok/s for a 30–35B MoE is the realistic ceiling after upgrade — genuinely usable, but not 100+ tok/s frontier speeds. That's the DDR4 bus, not the model.
- **Prompt processing is heavier than generation** on this setup (long contexts ingest slowly).
- **Thermals:** the i7-8750H throttles near 95 °C. Long inference can throttle; clean fans / repaste / undervolt (per the PC manual) buy sustained speed.

---

## 7. Adjacent findings you should know about (flagged, not fixed)

These surfaced while verifying the hardware and affect the Qwen4 lane directly:

- 🔴 **C: is critically low — 5.4 GB free of 118 GB.** The page file and shader cache are starving; SSDs degrade above ~90% full. This is a system-health issue independent of the LLM work.
- 🟡 **E: is nearly full — 15.2 GB free of 819 GB.** A 16 GB shard re-download will **not** fit alongside the existing copy. This is the disk wall for the Qwen4 shard-1 re-download (see the Qwen4 lane).
- 🟡 **Single-channel RAM** — the #1 MoE ceiling, and the cheapest fix (§The short answer).

---

## 8. Recommended path (in order of ROI)

1. **Add a second matched 16 GB DDR4-2667 SODIMM → 32 GB dual-channel (~$30–40).** Confirm a free SODIMM slot first. This is the single change that most "gets more out of the hardware" for bigger models: ~2× memory bandwidth + the model fits in RAM.
2. **Upgrade the engine** to llama.cpp ≥ b12969 (or ik_llama.cpp) — required for the Qwen4 architecture anyway, and it brings the best MoE offloading.
3. **Use the launch flags in §4**, tuned with the §4 loop.
4. **Clear storage headroom** (C: and E:) so the Qwen4 shard work and the page file have room.
5. **Cooling/undervolt** if sustained inference throttles.

---

## Sources (opened, not snippets)

- quantized.uk — "Run 30B–120B MoE Models on 12–24 GB GPUs with --n-cpu-moe" (Cookbook, 2026-12-02)
- mdda.net — "Running ~30B MoE models on an old GTX 1080" (2026-05-11) — closest hardware analogue
- DocShotgun gist — "llamacpp-moe-offload-guide.md" (updated 2026-12-08) — comprehensive CPU+GPU MoE tuning
- llamaperf.com — Qwen3-30B-A3B on GTX 1660 SUPER 6 GB / 16 GB RAM / IQ3_XXS = 33.9 t/s (2026-12-15)
- r/LocalLLaMA — Qwen3-30B-A3B on 6 GB GTX 1660 SUPER; 16 GB RAM CPU-only runs
- ikawrakow/ik_llama.cpp — the MoE-offload / SOTA-quant fork
- PC management skill — verified machine profile for the GL703GM

*Prepared autonomously over the weekend per the owner's grant. Claims are marked measured vs estimated; nothing here is a measurement of this exact box until the engine + RAM upgrades land and it is actually run.*
