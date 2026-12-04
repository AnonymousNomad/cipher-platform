# MoE with GPU/CPU offloading on this machine: what the certified runtime can already do, what the machine can host tonight, and what would make it competitive

Date: 2026-12-04. Actor: minimax (MiniMax Code). Project: `pc-manager`.
Branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f2636045bef0d2a77ecca91caf70eb0c42`.
**No commit was made. Git index empty.**
Authority: `assignment.check(mode=mutate)` ALLOWED / ACTIVE_ASSIGNMENT_MATCH.
Status: **RESEARCH AND DESIGN.** Nothing was built, downloaded, started, swapped or repaired.

## 1. The question, and the answer

The operator asked me to stop assuming that only what fits in his 6 GB GPU matters, and to research whether
Mixture-of-Experts (MoE) models with GPU/CPU offloading can be genuinely competitive on this machine. The
answer has three parts, and the second one decides everything.

1. **The certified runtime can already place expert weights on the host.** Not under the upstream name:
   the wrapper has no `--n-cpu-moe`, but its `--cpu-tensor` IS llama.cpp's buffer-type override mechanism
   and it takes **patterns**. The pinned library carries the expert tensor names. So an expert-offloaded
   MoE is expressible today with one flag and no engine change.
2. **This machine cannot host a competitive MoE tonight.** Not because of the GPU: because of RAM, the
   model disk and the engine's own admission gate. Measured: 2,944 MB of RAM available, 2,130 MiB of
   VRAM free, a 5.34 GB resident that takes about ten minutes to load from a degraded volume, and an
   admission gate that refuses a model whose host-resident part does not fit free RAM.
3. **If the machine were fixed, the prize is real - but it is a quality tier, not a speed tier.** The
   bandwidth ceiling for a 30B-A3B-class MoE with experts in RAM is about 14 tok/s, the only measured
   all-experts-on-CPU figure for a 20B MoE is 6.8 tok/s, and the two best candidates are far above any
   dense model that fits this GPU (SWE-bench Verified 53.2 / 60.7 for gpt-oss-20b; Qwen3-30B-A3B about
   equal to Qwen3-32B on base evaluations).

So the design is **two tiers**: keep the dense GPU lineup for interactive work, and add ONE MoE lane for
quality-heavy work - as a **resident swap, not a sidecar seat**, because 12 GB of weights cannot sit
beside a running resident on 16 GB of RAM.

## 2. What the certified runtime can do (MEASURED on this machine)

Evidence: read-only string scans of the certified artifacts, and the engine's own log.

| Artifact | Size | What its strings prove |
|---|---|---|
| `E:\covert-engine-r7\covert-engine.exe` | 747,008 B | a small Rust wrapper (`crates\covert-engine-runtime\src\main.rs`) around `llama.dll` with its own argument parser |
| `llama.dll` | 3,695,616 B | `llama.cpp b11946-8ca4060b7 (in-process library)`; `tensor_buft_overrides` present; expert tensor names present |
| `ggml-vulkan.dll` | 41,958,912 B | the GPU backend the resident runs on (`device_canonicality: GPU_VULKAN`) |
| `ggml-cpu-*.dll` | 0.9-1.9 MB each | CPU backends for many microarchitectures (haswell, skylakex, icelake, ...) |
| `ggml-rpc.dll` | 231,424 B | present, but the wrapper exposes no `--rpc` flag, so it is unreachable |

**Flags the wrapper accepts** (its own usage and validation strings): `serve`, `--model`, `--llama-dll`,
`--bind`, `--port`, `--ctx`, `--threads`, `--batch`, `--ubatch`, `--device vulkan|cpu`, `--n-gpu-layers`,
`--cpu-tensor`, `--template`, `--tokenizer`, `--token-file`, `--temp`.

**Flags it does not have**: `--n-cpu-moe`, `--cpu-moe`, `--override-tensor`, `--tensor-split`, `--main-gpu`,
`--split-mode`, `--cache-type-k` / `--cache-type-v`, `--no-mmap`, `--mlock`, `--fit`, `--rpc`, `--parallel`,
`--flash-attn`, `--jinja`, `--help`. The upstream flags exist in llama.cpp's own command-line tools at
this build, but this certified engine is not one of them: it parses its own small set.

**`--cpu-tensor` is the offload mechanism.** The wrapper's own diagnostics say so:
`TENSOR_OVERRIDE_UNAVAILABLE: llama.cpp reports no override slots`,
`TENSOR_OVERRIDE_REFUSED: <n> patterns exceed the <m> slots llama.cpp reports`,
`TENSOR_OVERRIDE_UNAVAILABLE: the resolved buffer type is '<x>', not the CPU`. So it builds llama.cpp
buffer-type overrides from **one or more patterns**, refuses more patterns than llama.cpp has slots, and
refuses any override that does not resolve to the CPU buffer type. It can only ever move tensors TO the
host - never the reverse.

**The library knows the expert tensors**: `ffn_gate_exps`, `ffn_up_exps`, `ffn_down_exps`,
`ffn_gate_shexp`, `ffn_up_shexp`, `ffn_down_shexp`, `exp_probs_b`, `ffn_moe_gate`, `ffn_gate_inp`,
`n_expert`, `n_expert_used`, and `blk.` (227 occurrences). One pattern such as
`.*ffn_(gate|up|down|gate_up)_exps.*` therefore matches every routed-expert tensor of a standard MoE in
**one override slot**. The `gate_up` alternative matters: upstream's own convenience flag was wrong for
fused gate+up models until March 2026, and a pattern we write ourselves does not inherit that bug.

**Architectures the library carries** (string evidence): `cohere2moe`, `lfm2moe`, `deepseek2`, `olmoe`,
`qwen3moe`, `gpt-oss` / `openai_moe`, `llama4`, `arctic`, `dbrx`, `granite`, `ernie`, `hunyuan`, plus the
dense `gemma4` and `qwen35` in use. `mixtral` was not found in the string table - which is not the same
as "unsupported", but is not evidence of support either.

**The product's family gate is the other half.** `src/models/roster.mjs` records that North-Mini-Code
(`cohere2moe`) is NOT admitted by the current R7 family gate, and the two `lfm2moe` registry entries are
`kernel and family admission unverified`. Loading an MoE is therefore a product decision as well as a
placement decision.

## 3. What this machine can host (MEASURED tonight)

| Resource | Measured | Consequence |
|---|---|---|
| RAM | 16,307 MB total, **2,944 MB available**, 318 MB cache | a 10-12 GB weight cannot be made resident |
| Commit | 23,510 MB of a 32,691 MB limit (71 %) | about 9 GB of headroom, all of it pagefile |
| Pagefile | `C:\pagefile.sys`, 16,384 MB, **4,976 MB in use** | memory pressure is already paging |
| VRAM | 6,144 MiB total, 3,902 MiB used, **2,130 MiB free** | only a small model's attention fits beside production |
| Largest processes | MiniMax Code 2,551 + 1,795 + 306 MB, MsMpEng 590, WindowsTerminal 570, TextInputHost 530, opencode-cli 466, OpenCode 324 | the desktop apps, not the engine, hold most of the RAM |
| Model disk | E: is a degraded volume (recorded media errors, NTFS Warning / Full Repair Needed) | every start re-reads gigabytes from it |

**The engine's own admission gate** (`E:\CipherHome\state\engine.log`, filtered and redacted) shows how
it decides. For the resident (gemma4, 5,335,289,696 B, Q4_K_M, ctx 8192, 42 layers, ngl 99):

```
[covert-engine] admission free_ram=<3.16 to 11.59 GB> model_bytes=5335289696 resident=2312110080 gpu_bytes=3023179616 state_estimate=271581184 (hybrid:attention-kv+sliding-window) arch=gemma4 ctx=8192 decoder_layers=42
[covert-engine] READY arch=gemma4 quant=Q4_K - Medium ctx=8192 layers=42 ngl=99 load_ms=<566896 to 7068264>
```

Two facts follow. First, the gate charges the **host-resident part** (2.31 GB here - the per-layer
embedding table pinned by `--cpu-tensor`) against free RAM and refuses with `RESOURCE_ADMISSION_REFUSED`
otherwise, so a 12 GB MoE whose experts stay on the host would be refused outright at 2.9 GB free.
Second, **the resident's own start-to-ready time is 9.4 minutes at best and nearly two hours at worst**
(latest logged start 612,067 ms), while a 1.56 GB CPU seat was ready in 15,455 ms. A 12 GB weight on this
disk is therefore a twenty-minute-or-worse load, repeated at every start, with no `--no-mmap` or `--mlock`
on the wrapper to turn it into a one-time read.

**Every local model in the registry is dense**: gemma4 5.34 GB, gemma4-12b 6.09 GB, qwen3.5-4b 3.01 GB,
qwen25-coder-3b 1.93 GB, lfm2.5-1.2b 1.25 GB, lfm3-omni-2b 1.10 GB, lfm3-1.7b 1.10 GB,
lfm2-2.6b-distill 1.56 GB. The only MoE weight on disk is North-Mini-Code (cohere2moe, 10,480,001,120 B)
behind the RED storage gate, and `E:\models\deepseek-coder-v2-lite` is an **empty directory**.

## 4. What the outside evidence says (SOURCED)

Throughput with expert offload (decode; every row is a different host, none of them this laptop):

| Model / quant | Placement | Host | Decode tok/s | Source (type, date) |
|---|---|---|---|---|
| gpt-oss-120b MXFP4 | -ngl 999 + progressive --n-cpu-moe | 20 GB GPU, 64 GB DDR4-3200 | 20 | The Register (secondary, 2025-08-24) |
| gpt-oss-20b MXFP4 | --cpu-moe (all experts on CPU), 3.5 GB VRAM | ARM64 + CUDA | 6.8 (vs 46.9 all-GPU) | LeafAI whitepaper v3.0 (fork bindings, 2025-10-08) |
| Qwen3-30B-A3B Q4_K_M | --n-cpu-moe 15 of 48, 15.9 GB VRAM | RTX 5060 Ti 16 GB, 89.6 GB/s RAM | 20-34 | modelvram (secondary, measured) |
| gpt-oss-20b | all experts on GPU | RTX 5060 Ti 16 GB | 37-64 | modelvram (secondary) |
| GPT-OSS 20B | --n-cpu-moe 12 of 24 / 24 of 24 | 2x RTX PRO 6000, Xeon, 1.5 TB RAM | 18.3 / 9.4 | TensorSharp bench (fork doc) |
| Gemma-4-26B-A4B Q4_K_M | --n-cpu-moe 12 / 8, Vulkan | 2x Vulkan GPU | 17.9 / 21.5 | note.com (secondary, 2026-08-31) |
| DeepSeek-V2-Lite-Chat Q4_K_S | CPU only, 4 threads | 4-vCPU AVX-512 Xeon | 9.4-10.5 | llamaperf (secondary) |
| DeepSeek-V2-Lite Q4_K_S | CPU only, 4 threads | i5-11300H | 13.79 | llamaperf report (secondary) |
| DeepSeek-V2-Lite Q2_K | host-RAM experts, 1.6 GB VRAM | RTX 4090 | 37.5 (vs 65 all-VRAM) | ollama #17557 (fork) |

**Not found**: any partial-offload measurement on 6-8 GB VRAM with 16-32 GB DDR4 for the candidate models.
The pattern is nevertheless clear: expert offload costs a factor of about 7 when every expert is on the
CPU, less when only some layers are, and the loss is paid in decode speed - not in quality.

Quality against the dense models that fit this GPU:

| Model | Total / active | Evidence | Source |
|---|---|---|---|
| gpt-oss-20b | 21 B / 3.6 B | MMLU 84.0 / 85.3, GPQA-D 66.0 / 71.5, AIME25 72.1 / 91.7, SWE-bench Verified 53.2 / 60.7 (medium / high reasoning) | arXiv 2508.10925 Table 3 (2025-08) |
| Qwen3-30B-A3B | 30.5 B / 3.3 B | beats Qwen2.5-14B-Base on all 15 tasks, about equal to Qwen3-32B-Base | Qwen3 report arXiv 2505.09388 Table 5 |
| Qwen3-8B (dense comparator) | 8 B | MMLU 76.89, MMLU-Pro 56.73, GPQA 44.44, GSM8K 89.84, MATH 60.80, MBPP 69.80 | same report, Table 6 |
| DeepSeek-V2-Lite | 16 B / 2.4 B | MMLU 58.3, HumanEval 29.9, GSM8K 41.1 | DeepSeek model card (2024-05) |
| OLMoE-1B-7B | 7 B / 1.3 B | MMLU 54.1, HellaSwag 80.0, ARC-C 62.1 | OLMoE model card (2024-09) |
| Qwen1.5-MoE-A2.7B | 14.3 B / 2.7 B | MMLU 62.5, HumanEval 34.8 | qwen.moe (2024-03) |

Size and licence:

| Model | Q4-class GGUF | Licence |
|---|---|---|
| gpt-oss-20b | MXFP4 **12.11 GB** (verified via the Hugging Face tree API) | Apache-2.0 + gpt-oss usage policy |
| Qwen3-30B-A3B | Q4_K_M **18.56 GB** (verified) | Apache-2.0 |
| DeepSeek-V2-Lite | Q4_K_M **10.36 GB** (verified) | DeepSeek licence (field not extracted) |
| Qwen1.5-MoE-A2.7B | about 9 GB - not found | Apache-2.0 |
| OLMoE-1B-7B | about 4.7 GB - not found | Apache-2.0 (not re-verified) |
| Mixtral-8x7B | about 26 GB - not found; exceeds this machine's RAM | Apache-2.0 |

Upstream lineage, for the record: `--n-cpu-moe` merged 2025-08-04 (PR #15077, sha ec428b02); range and
list syntax 2025-09-14 (PR #15975); the fused gate+up expert regex was fixed 2026-03-11 (PR #20416);
an expert cache (`--moe-cache-mib`, PR #21614, `docs/moe-cache.md`) and expert prefetch
(`--prefetch-experts-slots`, PR #28414) came later; `--fit-target` above 4095 MiB overflows on Windows
(issue #20308); a Vulkan MoE decode bandwidth anomaly is open (issue #33270). **The caching and prefetch
features post-date b11946**, so this build has neither.

## 5. The arithmetic ceiling

bytes per token is about (active expert parameters x bytes per weight) + (dense parameters x bytes per
weight); the ceiling is min(RAM bandwidth, CPU matvec throughput) / bytes per token.

- Anchor: Qwen3-30B-A3B Q4_K_M reads about **1.86 GB of its 17.2 GB per generated token** (modelvram,
  secondary) - about 0.56 bytes per parameter.
- Bandwidth: Intel ARK lists **37.5 GB/s** maximum for the i7-8750H (two channels, DDR4-2400); DDR4-2666
  dual channel is 42.7 GB/s theoretical; about **25 GB/s measured** on 8750H laptops (TechSpot, secondary).
- **ESTIMATE** (arithmetic shown): 1.86 GB / 25 GB/s = **about 14 tok/s** for Qwen3-30B-A3B with experts in
  RAM - and the CPU compute path binds below that: the 6.8 tok/s all-experts-on-CPU measurement is a 7x
  penalty against 46.9 tok/s with every expert on the GPU.
- gpt-oss-20b: 3.6 B active at MXFP4 4.25 bits is about 1.9 GB per token, so the same order: about
  13 tok/s by bandwidth, probably 6-9 tok/s in practice.

## 6. The design

1. **Tier A - interactive (unchanged).** Dense models on the GPU: the resident plus the measured seats.
   This is not "limiting to the GPU"; it is the only placement that fits the machine's memory envelope,
   and it is the fastest one.
2. **Tier B - quality (new, exactly one lane).** One MoE served with its routed experts on the host, as a
   **resident swap in the roster, not a sidecar seat**. On 16 GB of RAM a 12 GB weight cannot coexist with
   a running resident, and the engine's admission gate would refuse it anyway. The swap path already
   exists (`src/models/swap.mjs`); what is missing is a measured MoE placement and a family-gate admission.
3. **The order of work** - each step is a gate, not a suggestion:
   - **Storage.** Decide where a 12 GB weight lives and how it is loaded. Today a 5.3 GB load takes about
     ten minutes; the wrapper has no `--no-mmap` or `--mlock` to make it a one-time read.
   - **RAM.** Make room: the desktop apps hold about 4.7 GB and the pagefile already carries 5 GB. A 12 GB
     MoE needs the resident stopped and most of the machine to itself.
   - **Engine.** No change is required for expert offload (`--cpu-tensor` with an expert pattern). Worth
     certifying later: KV-cache type flags (more layers on the GPU), `--mlock` / `--no-mmap` (one-time read
     on a degraded disk), `--fit` (but `--fit-target` above 4095 MiB is broken on Windows).
   - **Product.** Admit the MoE family in the roster; measure the placement with the existing probe;
     **verify that the offload actually happened** - the wrapper's own TENSOR_OVERRIDE diagnostics, the
     READY line's layers and ngl, and a measured decode speed. Never assume a pattern matched.
   - **Model.** gpt-oss-20b is the strongest candidate for coding and planning (SWE-bench Verified
     53.2 / 60.7; 12.11 GB; Apache-2.0 plus the gpt-oss usage policy). Qwen3-30B-A3B is stronger on base
     evaluations but 18.56 GB does not fit 16 GB of RAM. DeepSeek-V2-Lite (10.36 GB) is the weakest of the
     three on its own card, and the DeepSeek-Coder-V2-Lite directory on E: is empty. The 7B-class MoEs
     (OLMoE, Qwen1.5-MoE) are not worth a lane: they are no better than a dense Qwen3-8B that fits the GPU.
4. **What is not proposed here**: no download, no model swap, no engine rebuild, no storage repair and no
   read of the North weight. Each needs the operator's word.

## 7. Not proven

- No measured MoE-offload decode figure exists for a 6-8 GB VRAM + 16-32 GB DDR4 laptop; every
  class-relevant number is extrapolated from 16 GB+ cards or DDR4-3200 desktops.
- The 8750H's CPU matvec throughput for Q4_K_M expert GEMV is unmeasured, and it is probably the true
  ceiling - below the bandwidth ceiling.
- Whether the wrapper's pattern matcher is a search or a full match, and whether it accepts a
  comma-separated list (the slot-limit message implies several patterns). A single `.*...*` pattern is
  robust to either, but it has not been run.
- Vulkan MoE decode efficiency on Pascal (upstream issue #33270).
- Three model sizes and one licence field were not verified (Hugging Face API returned 401).
- The expert tensor names of cohere2moe are unknown: the only such weight is behind the RED storage gate.
- One secondary source disagrees with upstream about which layers `--n-cpu-moe` counts; upstream says
  layers 0 to N-1, and upstream is the authority.

## 8. Sources

PRIMARY - llama.cpp repository and papers:
- https://github.com/ggml-org/llama.cpp/pull/15077 (`--n-cpu-moe`, `--cpu-moe`)
- https://github.com/ggml-org/llama.cpp/pull/15975 (range and list syntax)
- https://github.com/ggml-org/llama.cpp/pull/15191 (draft variants)
- https://github.com/ggml-org/llama.cpp/pull/20416 (fused gate+up expert regex fix)
- https://github.com/ggml-org/llama.cpp/pull/21614 and https://github.com/ggml-org/llama.cpp/blob/master/docs/moe-cache.md (expert cache)
- https://github.com/ggml-org/llama.cpp/pull/28414 (expert prefetch)
- https://github.com/ggml-org/llama.cpp/blob/master/tools/fit-params/README.md (`--fit`)
- https://github.com/ggml-org/llama.cpp/issues/20308 (`--fit-target` overflow on Windows)
- https://github.com/ggml-org/llama.cpp/issues/33270 (Vulkan MoE decode bandwidth anomaly)
- https://github.com/ggml-org/llama.cpp/pull/7628 (Vulkan MoE support)
- https://arxiv.org/abs/2508.10925 (gpt-oss-20b / 120b model card)
- https://arxiv.org/abs/2505.09388 (Qwen3 technical report)
- https://huggingface.co/deepseek-ai/DeepSeek-V2-Lite and https://huggingface.co/allenai/OLMoE-1B-7B-0924 (model cards)
- https://www.intel.com/content/www/us/en/products/sku/126689/intel-core-i78750h-processor-12m-cache-up-to-4-90-ghz/specifications.html (ARK)

SECONDARY - press, aggregators, forks:
- https://www.theregister.com/software/2025/08/24/how-to-run-llms-on-pc-at-home-using-llamacpp/
- https://modelvram.com/llm-vram-calculator/qwen3-30b-a3b/ and https://modelvram.com/llm-vram-calculator/gpt-oss-20b/
- https://raw.githubusercontent.com/LeafAI/Inferring/main/docs/MOE-CPU-OFFLOADING-WHITEPAPER.md (fork bindings)
- https://github.com/zhongkaifu/TensorSharp/blob/main/docs/moe_cpu_offload_benchmark.md (fork)
- https://llamaperf.com/model/deepseek-v2 and https://llamaperf.com/report/1681
- https://note.com/ai_gem3/n/ncf754acc8f43 (Vulkan MoE measurement)
- https://github.com/ollama/ollama/issues/17557 (fork)
- https://www.techspot.com/review/1604-intel-core-i7-8750h/page2.html (measured memory bandwidth)
- https://hmc-tech.com/cpus/intel-core-i7-8750h


## 9. Addendum 2026-12-04 18:42Z - the storage question is measured, and the MoE model is already on disk

### 9.1 The storage question is answered (MEASURED)

Bounded read-only measurement: 512 MiB total, 8 MiB chunks, 240 s wall deadline, two named
currently-unloaded model files, no writes, no directory enumeration.

| File | Bytes | Offset | Read | Chunk median | p95 | Max | Stalls over 1 s | Errors |
|---|---|---|---|---|---|---|---|---|
| `E:\models\gemma4-12b\gemma4-v2-Q3_K_M.gguf` | 6,087,086,624 | 1 GiB | 65.4 MB/s | 118.0 ms | 284.3 ms | 299.2 ms | 0 | 0 |
| `E:\models\qwen3.5-4b\Qwen_Qwen3.5-4B-Q4_K_M.gguf` | 3,013,027,808 | 512 MiB | 101.8 MB/s | 80.6 ms | 181.9 ms | 182.0 ms | 0 | 0 |

A cold large-file read on E: is therefore 65-102 MB/s with no read errors in 512 MiB. Reading the
5.34 GB resident sequentially at that rate is about 52-82 seconds, which does **not** explain a
measured 9.4-118 minute start-to-ready time. **The cause of the slow loads is still not established.**

### 9.2 The drive map, and what "Healthy" does not mean (MEASURED)

| Physical disk | Size | Partitions | Volumes |
|---|---|---|---|
| ST1000LX015-1U7172 (HDD, IDE) | 931.51 GB | 2 | **E: 818.5 GB and L: 113.01 GB** |
| KINGSTON RBUSNS8154P3128GJ (NVMe) | 119.24 GB | 3 | C: 118.1 GB, SYSTEM 0.25 GB, Recovery 0.87 GB |

**E: and L: are two partitions of the same physical disk.** There is no second copy of anything on
either volume anywhere on this machine; C: is the only other disk and has 7.24 GB free.

`Get-Volume` reports Healthy / OK for all three volumes, `Get-PhysicalDisk` reports Healthy / OK
for both disks, and the Seagate's failure prediction is `PredictFailure: False, Reason 0`. The
System event log disagrees:

| Event | Count | Window |
|---|---|---|
| `disk` Id 7 "The device, \\Device\\Harddisk0\\DR0, has a bad block." | **407** | 2026-11-28 08:25:13 to 2026-12-03 13:01:31 |
| `Microsoft-Windows-Ntfs` Id 98 Error | 1 | 2026-11-29 04:37:19 |
| `Microsoft-Windows-Ntfs` Id 98 Warning | 1 | 2026-11-28 08:51:18 |
| `Ntfs` Id 55 Error | 1 | 2026-11-28 08:51:18 |

`Harddisk0` is the Seagate, so those bad blocks sit on the physical device that holds both E: and
L:. The volume-level "Healthy" is not a trustworthy health signal for this disk.

### 9.3 Shadow copies are not the missing space (MEASURED)

`vssadmin list shadowstorage`: C: 0 B used of a 3.00 GB maximum; L: 509 MB used of 4.47 GB;
E: 589 MB used of 10.0 GB. Six shadow copies exist, all `ClientAccessibleWriters`, dated
2026-12-02 and 2026-12-04. NTFS metadata: E: MFT valid data length 3.84 GB, L: 684.50 MB,
C: 1.69 GB. Neither accounts for the space a file walk cannot see.

### 9.4 The MoE model is already on disk (VERIFIED from the file's own header)

`E:\models-battery\gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf`, 12.02 GB, GGUF v3, 658 tensors, 60 KV pairs:

| Key | Value |
|---|---|
| `general.architecture` | gemma4 |
| `general.name` | Gemma-4-26B-A4B-It |
| `general.size_label` | 26B-A4B |
| `general.license` | apache-2.0 |
| `gemma4.block_count` | 30 |
| `gemma4.context_length` | 262144 |
| `gemma4.embedding_length` | 2816 |
| `gemma4.feed_forward_length` | 2112 |
| `gemma4.expert_count` | **128** |
| `gemma4.expert_used_count` | **8** |
| `gemma4.expert_feed_forward_length` | 704 |

150 expert-related tensors, per layer:

- `blk.N.ffn_gate_up_exps.weight [2816x1408x128] type=18` (fused gate and up, 128 experts)
- `blk.N.ffn_down_exps.weight [704x2816x128] type=20`
- `blk.N.ffn_gate_inp.weight [2816x128] type=0` (the router, which must stay on the GPU)
- plus `.scale` tensors of the same names

A vision projector sits beside it: `E:\models-battery\mmproj-F16.gguf`, 1.11 GB.

What this changes in section 6:

1. **The expert pattern is verified against real tensor names, not inferred.**
   `.*ffn_(gate|up|down|gate_up)_exps.*` matches `ffn_gate_up_exps` and `ffn_down_exps` and does
   **not** match `ffn_gate_inp`, so the router stays on the GPU. The fused gate-and-up naming is
   exactly the case upstream PR #20416 fixed.
2. **No download is needed for the MoE lane.** That removes one of the gates in section 6.
3. **The family gate is not a blocker for this model.** The production resident already runs
   `arch=gemma4`; the gate's refusal concerns `cohere2moe` and `lfm2moe`, not `gemma4`.
4. **The blocker is still RAM, not storage.** 12.02 GB of weights, of which roughly 10.8 GB are
   expert tensors, against 2,944 MB available and 71 % commit. The resident must be stopped and
   most of the machine given to the swap. Nothing here changes that conclusion.

### 9.5 Not proven, added by this addendum

- The 12.02 GB model has **not** been loaded, run or qualified. Reading its header is a
  metadata-only read; no weight bytes were evaluated and no engine was started.
- Whether the wrapper's pattern matcher accepts this pattern is still unrun.
- No measured decode speed exists for this model on this machine, with or without offload.
- The cause of the 9.4-118 minute start-to-ready loads is still not established.
- At the time of writing, roughly 630 GB of E: was still unmeasured. The inventory is reported
  to the operator separately and is not complete.
