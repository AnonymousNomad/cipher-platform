# D01 — Engine trunk

**Date:** 2026-12-07 · **Made by:** the owner · **Status:** ACCEPTED

> "Keep r7 serving, advance the own runtime, cut over on a named benchmark."

## Why the decision was needed

The approved plan assumed one engine: his own Rust runtime, with llama.cpp present only as a pinned
test oracle. The artefacts say there are **two engines inside `E:\covert-engine`**, and the
certified build that was serving on the card is not the one the plan describes.

| | **A — own runtime** | **B — in-process runtime (r7)** |
|---|---|---|
| crate | `crates/covert-engine` + `covert-abi-ggml` | `crates/covert-engine-lfm3`, package renamed `covert-engine-runtime` for r7 |
| compute path | own GGUF parser, own Model IR, `CVP1` plan wire, ggml C shim `covert_be_*` | `llama.dll` build `b11946-8ca4060b7` via `libloading` |
| devices | `DeviceKind { Cpu, Cuda }` | `--device vulkan\|cpu` |
| policies | `cpu-canonical-v1`, `cuda-fast-v1`, `cuda-full-v1` | none |
| GPU proof | `records/P4_GPU_DEVICE_QUALIFICATION.md`, 2026-10-15, COMPLETE | `E:\covert-engine-r7\CERTIFICATION.json`, 2026-11-17 |
| measured GPU bytes | 2,196 MiB | 3,023,179,616 B |
| decode | 15.45 tok/s GPU vs 8.48 CPU (Qwen2.5-Coder-3B Q4_K_M, ctx 1024) | 15.39 tok/s (gemma-4-E4B Q4_K_M, ctx 8192) |
| blocker | `P4_TOKEN_IDENTITY_BLOCKED` | declared `source_head` `de73796` does not contain the crate it names |
| on the current branch | yes, 7 crates on `r0-android-jni` | **no** — the directory is absent at `HEAD` |

The plan's decision 1 describes lineage A. The only certified, measured, GPU-serving build on the
machine is lineage B, which is llama.cpp-backed. That conflict had to be resolved by the owner, not
by the agent.

## What the decision means

1. **r7 keeps serving.** It is the only certified build on this machine and it works. Nothing about
   it is thrown away.
2. **The own runtime advances.** The owner's original goal — his own runtime engine, not llama.cpp —
   stays alive, with a real CUDA backend already built and qualified on this exact card.
3. **Cutover happens on a named benchmark, not on a date.** The benchmark is D07 in
   `DECISION_LOG.md`: seven conditions, all of which must pass on this machine.

## What it changes in the plan

- Phase 2's exit gate is the cutover benchmark, not a feature list.
- Phase 3 may proceed on r7 with a **documented interim contract**, so the server work is not blocked
  behind the engine work.
- Phase 4's first task is extending the dossier identity, because `env_key` has no representation
  for a Vulkan run and therefore cannot describe the engine that is serving.
- The r7 CUDA deferral (a source-built `llama.dll` missing `llama_version`) is a **lineage-B**
  problem with a known recipe. It does not apply to the own runtime.

## What is still unresolved

- Whether the own runtime's CUDA path still builds and runs on the current branch. The qualification
  is dated 2026-10-15 and the tree has since moved to `r0-android-jni`.
- `P4_TOKEN_IDENTITY_BLOCKED` — the own runtime's outputs are not yet proven token-identical to the
  reference runtime. Until that is met or formally accepted, a scored probe on the own runtime is
  not comparable with one on r7.
- The mixed GPU/CPU curve has never been measured on this box.

## Evidence

`evidence/LOCAL_EVIDENCE.md`, `research/q01-offload-planner.md`, `research/q06-cuda-pin.md`,
`research/q09-accelerator-env-key.md`, `phases/phase-02-engine-advancement.md`.
