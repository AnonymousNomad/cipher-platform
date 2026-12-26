# KV tier and systems thinking — what this machine can actually do

**Date:** 2026-12-24 · **Lane:** Cipher Platform · **Actor:** minimax
**Scope:** measurement and research only. No engine change, no model load, no download, no daemon change. Answers the operator's question: how much systems thinking Cipher can carry, including SSD/flash KV offloading, so small local models become dependable.

## 1. The host, measured

| Fact | Value | How it was measured |
|---|---|---|
| GPU | GTX 1060, 6144 MiB total, 4093 MiB used, 1939 MiB free | nvidia-smi |
| RAM | 15.92 GB total, 6.24 GB free | Win32_OperatingSystem |
| C: | Kingston RBUSNS8154P3128GJ NVMe, 118.1 GB, **6.61 GB free**, 144 MB/s write | Get-Disk; 128 MB WriteThrough probe, removed, free space unchanged |
| E: + L: | **one** Seagate ST1000LX015 1 TB spinning disk (818.5 + 113.0 = 931.5 GB). E: 52.5 MB/s write, 99.8 MB/s cold read | Get-PhysicalDisk; 1 GB WriteThrough probe; cold read of a 1.5 GB file |
| Free space | C: 6.62 GB · E: 20.98 GB · L: 11.83 GB | Get-PSDrive |

Get-Disk and Get-Partition enumerate only the NVMe (C:). The Seagate has no drive letter in the Storage module; the mapping is from the exact size match and the HDD-class throughput. Earlier notes treated E: and L: as separate working disks. They are one spinning drive.

Consequence: every model load is disk-bound. Measured loads on this disk: 5.06 GB in 65 s (nemotron-3.5-bolt-e4b), 12.91 GB in 173.5 s (gemma4-26b-a4b), 11.46 GB in 261.5 s (glm-4.7-flash-reap), all from src/models/roster.mjs. The 26B heretic's "engine stalled in I/O" is the same disk.

## 2. What the certified engine can do with the KV cache

The running engine is covert-engine.exe r8 (build `covert-engine-inprocess-b12969-allfam-r8-20261222`). Its source is `E:/covert-engine-r7-src/crates/covert-engine-runtime/src` (main.rs, llama.rs, http.rs, gguf.rs, sampling.rs). It binds llama.cpp's C API in-process.

- Its own `--help`: `covert-engine serve --model PATH [--llama-dll PATH] [--bind 127.0.0.1] [--port 8788] [--ctx 8192] [--threads 8] [--device vulkan|cpu] [--token-file PATH]`. The supervisor additionally passes `--n-gpu-layers`, `--batch`, `--ubatch`, `--cpu-tensor`, `--no-swa-full`, `--template`.
- `llama.rs` binds `type_k`, `type_v`, `offload_kqv`, `flash_attn_type`, `swa_full`, `kv_unified` and the tensor-buffer override table. It sets `cp.offload_kqv = n_gpu_layers != 0` (line 505) and `cp.swa_full = swa_full` (line 511). `type_k` and `type_v` are never assigned, so the cache is f16.
- `llama.rs:629` clears the memory. `http.rs:506-526` hard-codes the reply's state block: `enabled: false`, `lookup: "COLD_PATH"`, `save: "SKIPPED_DISABLED"`, `reused_tokens: 0`, `cache_mode: null`. **Every turn re-prefills the whole conversation and no KV is persisted.**
- `llama_state_get_size` is bound but unused. The P2-era tree holds the machinery this would switch on: `engine.rs` ("persistent sessions with bounded same-session prefix KV reuse") and `statestore.rs` ("provenance-bound persistent state store": build id, backend revision, backend policy, context parameters, prefix digest; refuses persistence when the build id is unknown).
- `--cpu-tensor` is a substring match on tensor names, the same idea as llama.cpp's tensor override. Verified tensor names: GLM-4.7-Flash-REAP carries `ffn_gate_exps`, `ffn_up_exps`, `ffn_down_exps` on 46 layers, with separate `ffn_gate_shexp` (shared expert) and `ffn_gate_inp` (router). gemma-4-26B-A4B carries `ffn_gate_up_exps`, `ffn_down_exps` on 30 layers with `ffn_gate_inp`. So `--cpu-tensor exps` is the `--cpu-moe` split, expressible today as a placement.

## 3. How big these KV caches are (computed from GGUF metadata, not measured VRAM)

| Model | Geometry | Window | ctx 4096 | ctx 8192 | ctx 32768 |
|---|---|---|---|---|---|
| gemma-4-E4B (resident) | 42 layers, 2 KV heads, dim 512 (SWA 256), 18 shared-KV layers | 512 | ~0.13 GB | ~0.24 GB | ~0.91 GB |
| gemma-4-26B-A4B | 30 layers, 8 KV heads on SWA layers (dim 256), 2 on the 5 global layers (dim 512) | 1024 | ~0.29 GB | ~0.38 GB | ~0.88 GB |
| GLM-4.7-Flash-REAP (MLA) | 47 layers, 1 KV head, 576 K + 512 V | none | ~0.40 GB | ~0.80 GB | ~3.2 GB |

f16 throughout; a q8_0 cache would roughly halve each figure. The engine's own note for the 12B candidate: 448 MiB at ctx 8192 with `--no-swa-full`, 2688 MiB with the full-context cache.

**These caches are small because of grouped-query attention, sliding windows and shared KV layers. On this host the KV cache is not what limits model size or context.**

## 4. What "KV offloading in flash" means elsewhere

- llama.cpp's server already has the pieces: `-ctk/-ctv` (q8_0, q4_0, …), `-nkvo` (KV on the host), `-cram/--cache-ram` plus **`-cdisk/--cache-disk PATH`** (experimental disk prompt cache that survives a restart), `--slot-save-path` with `POST /slots/{id}?action=save|restore`, `--cache-prompt`, `--cache-reuse`, `-cmoe/--cpu-moe`, `-ncmoe/--n-cpu-moe`, `-ot`. Read from tools/server/README.md on 2026-12-24.
- LMCache stores KV in CPU memory, local disk, remote disk and Redis for vLLM and SGLang (arXiv 2510.09665). SGLang HiCache is GPU L1, host L2, distributed storage L3. AttentionStore keeps a hierarchy across memory and storage with layer-wise preloading (arXiv 2403.19708; time-to-first-token down 87% on multi-turn). "LLM in a flash" streams **weights** from flash with windowing and row-column bundling (arXiv 2312.11514).
- All of it assumes a paged-attention serving engine and a fast local disk. Cipher's engine is a single-stream in-process llama.cpp build on a laptop whose only SSD has 6.6 GB free.

**Per-token KV streaming from disk is not available on this host.** At 100 MB/s a 0.24–0.80 GB cache costs 2.4–8 s per token. A checkpoint tier (save once, restore once) costs the same 2.4–8 s and pays only when re-prefilling the prefix is slower than that, which is what the disabled state tier makes every turn pay today.

## 5. Ranked levers for this machine

1. **Storage.** Models load from a spinning disk. On the NVMe the same loads would be seconds. Needs room on the only SSD (6.6 GB free) or a second SSD. No code.
2. **MoE split with the flag that already exists.** Placement `n_gpu_layers: all, cpu_tensor: "exps"` keeps attention, routers and shared experts on the card and routed experts in RAM. Expected to be a large decode gain for GLM-4.7-Flash-REAP (3B active; 15.0 s for a one-word reply at ngl 22 today) and gemma-4-26B-A4B (4B active; 21.1 s). Cost: one isolated seat probe, then re-certification if it wins. Needs the resident swapped out for RAM admission.
3. **Switch the engine's state tier on (prefix reuse plus KV checkpoint).** The engine reports `COLD_PATH` and `reused_tokens: 0` on every reply. Reuse removes the full re-prefill on every turn of a long session; a checkpoint survives restarts and swaps. Cost: an r8 runtime change (new build id), then re-certification of every seat.
4. **KV quantisation or KV on the host.** Saves 0.1–0.4 GB here. Needs the same engine rebuild as (3) for a small gain. Not worth it on its own.
5. **Speculative or n-gram decoding.** Helps turns that copy code out of context; does nothing when the bottleneck is RAM bandwidth. Needs engine support.

## 6. Not measured

- The prefill cost of a real 5–8K-token turn on the resident. That number decides what lever 3 is worth.
- The `--cpu-tensor exps` probe on either MoE seat.
- C: reclaim candidates. The storage inventory was cancelled earlier and never produced.

## 7. Sources

- llama.cpp server README (read) — https://raw.githubusercontent.com/ggml-org/llama.cpp/master/tools/server/README.md
- MoE offload in llama.cpp, `--cpu-moe` and `-ot exps=CPU` (read) — https://huggingface.co/blog/Doctor-Shotgun/llamacpp-moe-offload-guide
- LMCache (read) — https://arxiv.org/abs/2510.09665
- AttentionStore (read) — https://arxiv.org/abs/2403.19708
- LLM in a flash (read) — https://arxiv.org/abs/2312.11514
- SGLang HiCache (search result; page not opened) — https://docs.sglang.io/docs/advanced_features/hicache_design
- Local: engine source and `--help`, GGUF metadata of four model files, disk probes (section 1).
