# Q1 — Offload planner

**Answer: two planners already exist, one per lineage. The work is to unify them, publish the plan as
evidence, and measure the one curve nobody has measured: tokens/s against layers-on-GPU on this box.**

## What is already built

| | lineage A (own runtime) | lineage B (r7) |
|---|---|---|
| mechanism | admission envelope, predicted before allocation | `gguf::plan_placement(tensors, n_gpu_layers, cpu_tensors)` |
| evidence | `records/P4_GPU_DEVICE_QUALIFICATION.md` | `crates/covert-engine-lfm3/src/main.rs` at `de73796` |
| inputs | weights, KV, compute reserve, margin | tensor table, layer count, pinned-tensor list |
| margin | `COVERT_VRAM_MARGIN_MB`, default 256 MiB | none — placement is chosen, not admitted |
| refusal | fail-before-execution on non-admission | none; a bad placement simply does not reach READY |

P4's envelope, measured: weights 2001 MiB + KV 36 MiB + compute reserve 150 MiB + 256 MiB margin =
2444 MiB predicted against 5199 MiB free → admitted; 2196 MiB measured after allocation.

r7's placement, measured: 3,023,179,616 B on the GPU, 2,312,110,080 B on the host. Its rationale is
specific and worth keeping: gemma-4-E4B carries a 262,144-row per-layer embedding table of 2205 MiB
beside only 2290 MiB of transformer layers, so the embedding is pinned to the host and the 42
transformer layers live in VRAM. `--batch 256 --ubatch 128` "was the change that made this placement
load at all on this card".

## What the measurements say about cost

- GPU-resident decode ≈ 15.4 tok/s; CPU-only ≈ 8.5 tok/s (P4, Qwen2.5-Coder-3B Q4_K_M, ctx 1024).
  These are different models from r7's 15.39 tok/s — **do not blend them.**
- Prefill: 8.3x GPU over CPU; 15.7x on a 301+ token prompt. Reuse-TTFT: 7.5x.
- Decode is kernel-launch bound on Pascal: ~1.4k ops per token, CUDA graphs unavailable. D2H is
  ~0.6 MB per token ≈ 1% of the ~66 ms decode step, so transfer is not the constraint.
- **The mixed curve does not exist.** Nobody has measured tokens/s at intermediate layer counts on
  this box. Every claim about "partial offload" on this machine is currently an extrapolation.

## What to do

1. Make the planner a **pure function**: `plan(tensor_table, vram_free, ctx, batch, margin) ->
   { per-tensor device, predicted bytes, mode, refusal }`. Testable without a GPU.
2. Objective, in order: maximise layers on the GPU subject to the admission envelope; then place the
   largest remaining tensors on the host by bytes touched per token; then minimise host bytes,
   because 16 GB of RAM is shared with the OS and the client.
3. **Refuse before execution.** Never OOM mid-load. r7's all-on-GPU attempt did not reach READY
   within the observation window at ctx 4096; that is the failure mode refusal prevents.
4. Emit the plan as evidence: resolved device, layers on GPU, pinned tensors, predicted and measured
   bytes, batch pair, load time. r7 already reports `arch_family`, `quantization`, `ctx_len`,
   `n_layer`, `n_gpu_layers`, `load_ms` — keep that and add the mode name.
5. Measure the missing curve: one pinned model, one context, greedy, `n_gpu_layers` across
   {0, 8, 16, 24, 32, 42}. Report tokens/s and TTFT **separately** for GPU-resident and mixed.

## What not to do

- Do not raise the context length to "use up" VRAM. Context costs KV and compute reserve, and the
  reserve is what keeps a long prompt from being rejected.
- Do not chase a smaller file with i-quants to fit more layers — see Q7; on Pascal that trade can
  make the model slower.
- Do not treat "fits" as "runs well". r7's all-on-GPU placement fit on paper and did not reach READY.
- Do not let `--device cpu` (which sets `n_gpu_layers` to 0) pass as a normal run. It is a
  different mode with roughly half the decode speed and it must be reported as such.

## Open issues

- The usable VRAM is not a constant: 5199 MiB free at P4's load, and the orphan proved that a
  stale process can take 3.7 GiB of the card. The planner must read free VRAM at plan time, not
  assume a number.
- P4's scope was single device, single sequence, f16 KV, ctx 1024. Multi-session and quantised KV
  change the envelope and have not been re-derived.

## Dependencies

Q6 (which backend the planner targets), Q7 (which quantisation it may assume), Phase 3 (the server
must report the plan it used).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| planner assumes stale free VRAM | OOM mid-load, or a refused load that should have been admitted | read free VRAM at plan time; re-check after allocation |
| margin too small | a long prompt blows the compute reserve and is rejected | keep the reserve as a function of batch and context, not a constant |
| margin too large | a model that would fit is refused | make the margin configurable and record the value used |
| silent CPU fallback | half the speed, and the receipt says nothing | refuse, or report the mode loudly — see Q6 |
| two planners drift apart | the two lineages disagree about the same model | one pure function, shared by both, pinned by a test |
