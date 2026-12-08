# Local evidence — measured on this machine

Every row was read from a file or a command in this session. Local evidence outranks any web claim
about this machine. Paths are given so any row can be re-checked.

## Hardware

| fact | value | source |
|---|---|---|
| GPU | NVIDIA GeForce GTX 1060, 6144 MiB, driver 582.28, compute capability 6.1 | `nvidia-smi` |
| GPU memory used after the orphan was stopped | 713 MiB of 6144 MiB | `nvidia-smi`, 2026-12-07 |
| System RAM | 16,698,316 KB total | prior session, `Get-CimInstance` |
| CUDA toolkit that works here | 12.6.85, `CMAKE_CUDA_ARCHITECTURES=61` | `records/P4_GPU_DEVICE_QUALIFICATION.md` |
| Host compiler that works with nvcc 12.6 | MSVC 14.44.35207 (VS 2022 BuildTools) | same |
| Host compiler that does **not** work | VS 2026 / MSVC 14.51 (cudafe++ access violation, verified) | same |
| CUDA 13.x | drops Pascal offline compilation | same |
| CUDA graphs | unavailable on this architecture | same |

## The two engine lineages

| | **A — own runtime** | **B — in-process runtime (r7)** |
|---|---|---|
| crate | `crates/covert-engine` + `covert-abi-ggml` | `crates/covert-engine-lfm3`, package renamed `covert-engine-runtime` for r7 |
| compute path | own GGUF parser, own Model IR, `CVP1` plan wire, ggml C shim `covert_be_*` | `llama.dll` build `b11946-8ca4060b7`, loaded with `libloading` |
| devices | `DeviceKind { Cpu, Cuda }` | `--device vulkan\|cpu` |
| policies | `cpu-canonical-v1`, `cuda-fast-v1`, `cuda-full-v1` | none |
| GPU proof | `records/P4_GPU_DEVICE_QUALIFICATION.md`, 2026-10-15, COMPLETE | `E:\covert-engine-r7\CERTIFICATION.json`, 2026-11-17 |
| measured GPU bytes | 2,196 MiB (weights 2007 + KV 36 + compute 150 + ~3) | 3,023,179,616 B |
| measured host bytes | 2.41 GB RSS after load (weights read for upload) | 2,312,110,080 B |
| decode speed | 15.45 tok/s GPU vs 8.48 CPU (Qwen2.5-Coder-3B Q4_K_M, ctx 1024) | 15.39 tok/s (gemma-4-E4B Q4_K_M, ctx 8192) |
| prefill | 8.3x GPU over CPU; 15.7x on a 301+ token prompt | 3,702-token prompt in 55,650 ms |
| reuse TTFT | 7.5x GPU over CPU | not measured |
| cold load | ~11–13 s, dominated by the full-file SHA-256 (~10.2 s) | 4,127 ms at 4,982 MB free |
| placement planner | admission envelope + `COVERT_VRAM_MARGIN_MB` (256 MiB default) | `gguf::plan_placement(tensors, n_gpu_layers, cpu_tensors)` |
| blocker | `P4_TOKEN_IDENTITY_BLOCKED` — token identity vs the reference runtime is unmet | declared `source_head` `de73796` does not contain the crate it names |
| on the current branch | yes, 7 crates on `r0-android-jni` | **no** — the directory is absent at `HEAD` |

## What pins the GPU off, today

`DeviceKind::Cpu` is hard-coded in the working tree at:

- `crates/covert-engine/src/bin/covert-harness.rs:67` and `:310` — the probe producer
- `crates/covert-daemon/src/state.rs:204` — **the always-on server itself**
- `crates/covert-engine/src/bin/covert-resident.rs:84`
- `crates/covert-engine/src/bin/covert-continuity.rs:95`
- `crates/covert-engine/src/engine.rs:58` (default config)

`crates/covert-engine/tests/p3_unit.rs:188` proves a CUDA policy is **refused** when the device
kind is CPU, so this is a hard gate rather than a default.

## The host fingerprint cannot see the GPU

`crates/covert-dossier/src/host.rs` `host_fingerprint()` returns
`{ os, os_build, cpu_arch, cpu_features, core_topology, ram_class_gib, accelerator: null }`.
It is deliberately bounded — no serials, GUIDs, usernames, paths or network identifiers — and its
own comment says dynamic state "is MEASUREMENT, never identity". The consequence is that the
dossier's environment key cannot distinguish one CUDA GPU from another, and has no representation
at all for a Vulkan run.

## The estate

| fact | value | source |
|---|---|---|
| `E:\covert-engine` branches | 34 | `git branch -a` |
| `covert-engine*` directories on E: | 23 | `Get-ChildItem E:\ -Directory` |
| `E:\covert-engine` working tree | dirty: 7 modified, 1 deleted, 3 untracked | `git status --porcelain=v2` |
| r7's declared source head | `de73796` — a real commit in `E:\covert-engine` | `git cat-file -t` |
| crate at `de73796` | `crates/covert-engine-lfm3`, package `covert-engine-lfm3` | `git ls-tree`, `git show` |
| crate r7 claims | `covert-engine-runtime` — **does not exist at `de73796`** | `CERTIFICATION.json` vs `git show` |
| batteries present | `fair-helix-v1` (manifest only), `fair-helix-v1.1`, `role-agent-v1`, `role-coding-v1`, `role-planning-v1`, `role-review-v1` | `records/batteries/` |
| `fair-helix-v1.source.json` | **missing** — that battery is not reproducible | same |

## Free space

C: about 3.16 GB · E: about 85 GB · L: about 20 GB (measured earlier in this session).

## r7 restarted under Phase 3 (2026-12-07)

| fact | value |
|---|---|
| binary SHA-256 | `171dc6b4...61fa`, equals `CERTIFICATION.json` |
| model SHA-256 | `f9dbbe3b...97dc`, digest cache HIT |
| admission | free_ram 6,719,397,888, resident 2,312,110,080, gpu 3,023,179,616, state 271,581,184 |
| READY | arch=gemma4 quant=Q4_K-Medium ctx=8192 layers=42 ngl=99 **load_ms=139,398** |
| GPU after start | 3,950 MiB of 6,144 MiB |
| `GET /health` unauthenticated | 200 `{"ok":true,"service":"covert-engine"}` |
| `GET /v1/system` unauthenticated | 401 |
| unknown `/v1/*` route unauthenticated | 401 |

`CERTIFICATION.json` records `load_ms = 4127` for the same binary and model. This start measured
139,398 ms on the first start and **243,973 ms on a second start with the page cache warm**, so the cold-cache hypothesis is refuted and the certified 4,127 ms is not reproducible on this box. Full detail and the
server contract: `contracts/interim-r7-contract.md`.

## r7 contract confirmed against the live binary (2026-12-07)

| check | result |
|---|---|
| `GET /v1/system` authenticated | 200; `engine_crate` `covert-engine-runtime`; `supported_families` includes `gemma4` |
| device block | `selected_device` vulkan, `device_name` a hard-coded literal, `fallback_status` NONE, **no placement plan** |
| buffered turn | 200, `object` `covert.chat`, `usage` 16 prompt / 1 completion, `timings` present |
| streamed turn | 200, 4 SSE events, `parity` MATCH, terminal `[DONE]` |
| second concurrent request | **503 `ENGINE_BUSY`** in 99 ms while the first ran 1,209 ms |
| **context reuse** | same 16-token prompt prefilled in 13-17 ms three times; a different 16-token prompt took 207 ms; every receipt still said `reused_tokens: 0` and `COLD_PATH` |
| `state_bytes_measured` | 975,890 B at 1 token |
| long turn | 50 completion tokens, 22.67 tok/s (the certified 15.39 was a 200-token turn, not comparable) |
| second start, page cache warm | `load_ms` 243,973 at 4.71 GB free; first start 139,398 at 6.72 GB free |

Full report: `evidence/contract-confirmation.json`. Client: `src/r7-client.mjs`.
Probe: `scripts/confirm-contract.mjs`. Contract: `contracts/interim-r7-contract.md` (FINAL).
