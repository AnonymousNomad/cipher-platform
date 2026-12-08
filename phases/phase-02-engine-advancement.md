# Phase 2 — Engine advancement

**Status: PLANNED. Not authorised to build.**

## Purpose

Advance the own Rust runtime until it beats the certified r7 build on a **named benchmark**, without
breaking the thing that is currently serving. The owner's decision is in
`decisions/D01-engine-trunk.md`: r7 keeps serving, the own runtime advances, cutover happens on the
benchmark — not on a date.

## Entry gate

1. D01 accepted. **Met.**
2. The own runtime's CUDA pin re-verified on the current branch. **NOT met.** The qualification in
   `records/P4_GPU_DEVICE_QUALIFICATION.md` is dated 2026-10-15 and the tree has since moved to
   `r0-android-jni`. Whether the CUDA path still builds and runs is unknown.
3. `P4_TOKEN_IDENTITY_BLOCKED` is either resolved or formally accepted as a documented divergence.
   **NOT met.** This is the largest technical risk in the phase.

## Work items

1. **Remove the CPU pins.** `covert-daemon/src/state.rs:204`, `covert-harness.rs:67` and `:310`,
   `covert-resident.rs:84`, `covert-continuity.rs:95`, `engine.rs:58`. This is the single change
   that makes GPU behaviour measurable at all, and it is a prerequisite for Phases 3 and 4.
2. **Unify the placement planner** into one pure function: admission envelope (predict, refuse before
   execution) plus per-tensor placement, with the plan emitted as evidence. See `research/q01`.
3. **Wire the prefix cache** (`records/P2_PREFIX_CACHE.md`) into the serving path, and report
   `tokens_cached`. See `research/q02`.
4. **Decide the determinism policy** for scored runs: reuse off, or reused tokens and batch geometry
   recorded. See `research/q02`.
5. **Tool-call grammar** behind a switch, shape-only, never forced for `auto`. See `research/q04`.
6. **Lookup decoding** behind a switch, gated per task type. **No draft model.** See `research/q05`.
7. **Model residency with explicit eviction.** The prefix-cache record does not define eviction; this
   phase must.
8. **Quantisation defaults**: K-quants with FP32 accumulation, Q4_K_M, KV q8_0 — and one measurement
   to settle the i-quant question. See `research/q07`.

## Exit gate — the cutover benchmark

All seven conditions in `decisions/DECISION_LOG.md` D07, measured on this machine, on the same
pinned artifact, same context, greedy decoding:

1. decode tokens/s ≥ r7 for the same model and context;
2. TTFT measured from the start of the request, including prefill;
3. a prompt far larger than the batch size is accepted;
4. cold load reaches READY at the same free-RAM floor;
5. the placement actually used is reported, and the mode is named;
6. token identity is met, or the divergence is measured, documented and accepted by the owner;
7. the dossier's environment key can express the run that actually happened.

Failing any one keeps r7 in service.

## What not to do

- Do not retire r7 before the gate. It is the only certified build on the machine.
- Do not build a second placement planner. Two already exist; unify them.
- Do not add a draft model. It competes for the VRAM that holds the target's layers.
- Do not enable flash attention in the own runtime: the Execution IR has no flash-attention op.
- Do not let a run fall back to CPU silently. Refuse it, or report the mode loudly.
- Do not "upgrade" to CUDA 13. It cannot compile for Pascal.

## Risks

| risk | why it matters |
|---|---|
| token identity may not be closable | the own runtime's outputs are not yet proven identical to the reference; a scored probe on it is not yet comparable |
| the CUDA path may have rotted on the current branch | the qualification is a month old and the branch moved |
| P4's scope was ctx 1024, single sequence, f16 KV | the platform needs long contexts and multiple sessions; the admission envelope must be re-derived |
| the mixed GPU/CPU curve has never been measured | every partial-offload claim on this box is currently an extrapolation |

## Skills used

`two-tier-compute-placement`, `prefix-cache-discipline`, `grammar-tool-calls`,
`claim-and-evidence-discipline`
