# Q6 — The CUDA pin, and a loud failure when the GPU is not used

**Answer: there are two pins, one per lineage, and neither is "CUDA 12.x" in general. The own runtime's
CUDA backend was already built and qualified on this card. The certified build ships Vulkan and has
no CUDA path at all. The loud-failure requirement is real and is currently unmet in five places.**

## Pin 1 — the own runtime: CUDA 12.6.85, sm_61, MSVC 14.44

From `records/P4_GPU_DEVICE_QUALIFICATION.md` (2026-10-15, COMPLETE) — this is his own measurement on
this exact card, and it outranks every web claim:

- ggml-cuda built from the pinned tree rev `259f2e2a531af9ed3efa7f66adaa5eb5b53da95f`.
- CUDA Toolkit **12.6.85**, assembled from NVIDIA official redistributables, every archive SHA-256
  verified against NVIDIA's manifest.
- `CMAKE_CUDA_ARCHITECTURES=61` (Pascal only); `GGML_CUDA_FA=OFF` (the Execution IR has no
  flash-attention op); `GGML_CUDA_NCCL=OFF`; `-allow-unsupported-compiler`; built with Ninja.
- Host compiler **MSVC 14.44.35207** (VS 2022 BuildTools). VS 2026 / MSVC 14.51 is **not** usable —
  nvcc 12.6 hits a cudafe++ access violation, verified.
- **CUDA 13.x has dropped Pascal offline compilation.** The "CUDA v13.2" stash under Program Files
  is an incomplete stub with no nvcc.
- The machine's PATH contains a corrupted quoted entry that breaks batch parsing inside nvcc's
  internal vcvars64 call; build scripts sanitise PATH first. Recipe: `tools/build_ggml_cuda.bat`.
- `ggml-cuda.dll` registers a `CUDA0` device **only when staged next to the executable**.

## Pin 2 — the certified build: Vulkan, and no CUDA

`E:\covert-engine-r7` ships `ggml-vulkan.dll` (41,958,912 B) and thirteen `ggml-cpu-*.dll`
variants. There is no `ggml-cuda.dll`. Its `CERTIFICATION.json` `known_limits` records why:

> "A CUDA backend was attempted and deferred: this box has a portable CUDA 12.6 toolkit and an
> sm_61 ggml-cuda.dll, but the source-built llama.dll is API-incompatible with the engine (missing
> symbol `llama_version`). The recipe is to build from tag b11946."

The attempt is still on disk at `E:\covert-engine-cuda-test`: `ggml-cuda.dll` 78,114,816 B,
`cublasLt64_12.dll` 531,812,352 B, and a `llama.dll` of 2,218,496 B against r7's 3,695,616 B.

**So: the CUDA deferral is a lineage-B problem with a known recipe. It does not apply to the own
runtime, whose CUDA backend works.**

## The loud-failure requirement is unmet

The plan requires that a run which does not use the GPU fails loudly or reports it. Today
`DeviceKind::Cpu` is hard-coded in the working tree at:

- `crates/covert-engine/src/bin/covert-harness.rs:67` and `:310` — **the probe producer**
- `crates/covert-daemon/src/state.rs:204` — **the always-on server itself**
- `crates/covert-engine/src/bin/covert-resident.rs:84`
- `crates/covert-engine/src/bin/covert-continuity.rs:95`
- `crates/covert-engine/src/engine.rs:58` (the default config)

And `crates/covert-engine/tests/p3_unit.rs:188` proves a CUDA policy is **refused** when the device
kind is CPU — so this is a hard gate, not a default that a flag can override.

The cost of the silent fallback is measured, not hypothetical: 8.48 tok/s on CPU against 15.45 on
the GPU, and a 301+ token prefill takes 12,253.8 ms on CPU against 778.1 ms on the GPU.

## What to do

1. Pin the own runtime to CUDA 12.6.85 / sm_61 / MSVC 14.44 and **stop re-deriving it**. The recipe
   exists and the build is qualified.
2. Treat r7's Vulkan path as the interim production path. Adding CUDA to r7 is a separate, deferred
   task with a known recipe — not a prerequisite for anything.
3. Remove the hard-coded `DeviceKind::Cpu` from the daemon and the producer. This is the single
   change that makes GPU behaviour measurable at all.
4. Report the resolved device everywhere: `/v1/system`, the placement plan, the receipt, and the
   dossier environment key.
5. **Fail, do not degrade.** If a GPU was requested and the resolved device is CPU, refuse the run.
   A wrong TTFT is worse than no TTFT — r7's own defect list says so, and the same logic applies to
   a wrong device.

## What not to do

- Do not "upgrade" to CUDA 13. It cannot compile for Pascal.
- Do not switch the host compiler to VS 2026 for CUDA work. It breaks nvcc 12.6.
- Do not enable flash attention on the own runtime: the Execution IR has no flash-attention op.
- Do not report READY without naming the device that was actually used.

## Open issues

- Whether the own runtime's CUDA path still works after the branch moved to `r0-android-jni` has not
  been re-verified. The qualification is dated 2026-10-15 and the tree has moved since.

## Dependencies

Q1 (the planner targets a device), Q9 (the environment key must carry the device), Phase 2 and 3.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| silent CPU fallback | half the decode speed and a fifth of the prefill speed, with a clean-looking receipt | refuse the run; report the resolved device |
| CUDA 13 installed by a future toolchain update | the Pascal build stops compiling | pin 12.6.85; the build script refuses a different major |
| host compiler upgraded | nvcc 12.6 fails with an access violation | pin MSVC 14.44 for CUDA work; record it in the build script |
| `ggml-cuda.dll` not staged beside the binary | no CUDA device is registered and the run silently goes CPU | check `device_count_all()` at startup and refuse |
| PATH corruption breaks the build | an unreproducible build failure that looks like a code bug | build scripts sanitise PATH first, as the recipe already does |
