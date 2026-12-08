---
name: two-tier-compute-placement
description: Treat the 6 GB Pascal GPU and 16 GB of system RAM as two designed tiers, admit a placement before execution, and report the mode that was actually used. Use whenever a model is loaded, a context is sized, or a speed figure is quoted.
---

# Two-tier compute placement

Platform skill. Phase 2 and 3. Governs `research/q01`, `q06` and `q07`.

## What to do

1. Treat compute as **two tiers**, not one tier with a fallback. The GTX 1060 6 GB (Pascal, CC 6.1)
   plus 16 GB of system RAM and a 6-core/12-thread CPU. Mixed GPU/CPU offload is a designed
   operating mode with its own measured numbers.
2. Make the planner a **pure function**: `plan(tensor_table, vram_free, ctx, batch, margin)` →
   per-tensor device, predicted bytes, mode, refusal. Testable without a GPU.
3. **Admit before executing.** Refuse when predicted bytes exceed free VRAM minus the margin. Never
   OOM mid-load.
4. **Read free VRAM at plan time.** It is not a constant: the orphan process proved a stale
   process can hold 3.7 GiB of the card.
5. Report the plan as evidence: resolved device, layers on GPU, pinned tensors, predicted and
   measured bytes, batch pair, load time, and the **mode name**.
6. Report GPU-resident and mixed numbers **separately**. Never blend them.
7. Default quantisation: K-quants with FP32 accumulation, `Q4_K_M`, KV `q8_0`.

## Why

The owner corrected this framing explicitly on 2026-12-07: mixed offload is designed, not a
fallback. The measured stakes are real — 15.45 tok/s on the GPU against 8.48 on CPU, and a 301+
token prefill of 778 ms against 12,254 ms.

## What not to do

- Do not let a run fall back to CPU silently. Refuse, or report the mode loudly.
- Do not raise the context to "use up" VRAM. Context costs KV and compute reserve.
- Do not add a draft model. It competes for the VRAM that holds the target's layers.
- Do not enable flash attention in the own runtime: the Execution IR has no flash-attention op.
- Do not chase a smaller file with i-quants to fit more layers; on Pascal that trade can invert.
- Do not "upgrade" to CUDA 13. It cannot compile for Pascal.

## Issues

- **The mixed curve has never been measured on this box.** Every partial-offload claim here is
  currently an extrapolation.
- P4's admission envelope was derived for single device, single sequence, f16 KV, ctx 1024. It must
  be re-derived for long contexts and quantised KV.
- Two planners already exist (`gguf::plan_placement` in r7, the P4 envelope in the own runtime).
  Unify them; do not build a third.

## Dependencies

`research/q01`, `q06`, `q07`. Phase 2 and 3.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| silent CPU fallback | half the decode speed with a clean-looking receipt | refuse the run; report the resolved device |
| stale free-VRAM assumption | OOM mid-load, or a refusal that should have been admitted | read free VRAM at plan time |
| margin too small | a long prompt blows the compute reserve | reserve is a function of batch and context |
| margin too large | a model that would fit is refused | configurable, and the value used is recorded |
| two planners drift | the two lineages disagree about the same model | one pure function, pinned by a test |
| a fit is read as "runs well" | r7's all-on-GPU placement fit on paper and never reached READY | admit, then measure |
