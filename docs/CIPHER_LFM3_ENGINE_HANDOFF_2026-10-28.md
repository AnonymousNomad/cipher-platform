# CIPHER — LFM3 NATIVE ENGINE HANDOFF

Date: 2026-10-28
Status: **HANDOFF — not implemented by this worker.**
Purpose: give the engine owner a precise, testable implementation plan for native `lfm3` support
without this worker editing another owner's worktree or the frozen certified artifact.

## 1. Why this handoff exists

The certified Covert Engine supports only `qwen2` and `lfm2`:

- `crates/covert-engine/src/engine.rs:530` matches `qwen2`/`lfm2`;
- `engine.rs:533` returns `unsupported architecture family '{}' (fail closed; supported: qwen2, lfm2)`;
- `probe.rs:25` publishes `supported_families()`;
- dedicated `plan_lfm2.rs` and `plan_qwen2.rs` implement the two supported plans.

`LFM3-1.7B` is architecture `lfm3` (24 layers: 13 gated short convolutions, 5 sliding-window
attention, 6 global attention; partial rotary 0.5; sandwich norm; tied embeddings; 128k vocab).
It cannot load in the certified engine.

The production path chosen for this mission is a separately certified llama.cpp provider inside
`pc-manager` (see `docs/CIPHER_LFM3_PRODUCTION_CERTIFICATION_2026-10-28.md`). This handoff is for
the alternative: native, frozen-engine support with the existing inference boundary.

## 2. Ownership and authorization

| Worktree | Branch / HEAD | Owner | Constraint |
|---|---|---|---|
| `E:\covert-engine` | `r0-android-jni` / `3020b7f` | `saul-codex` (ACTIVE) | R0 provenance only; dirty worktree; do not edit |
| `E:\covert-engine-qwen35-candidate` | `qwen35-candidate-b6` / `9ace4fe` | `glm-zcode` (ACTIVE) | experimental lane; do not edit |
| `E:\covert-engine-first-inference` | `post-b5-first-inference` / `3d42bfa` | frozen certified artifact | do not modify; re-certification required |

This handoff must be executed by the owning worker/operator in a clean, authorized worktree. It
must not be implemented by DeepSeek in another owner's worktree.

## 3. Required engine changes

### 3.1 Architecture registration

- `crates/covert-engine/src/probe.rs`: add `"lfm3"` to `supported_families()`.
- `crates/covert-engine/src/engine.rs`: add `LoadedModel::Lfm3`; extend the `load_model` match;
  keep the fail-closed unknown-family path.
- `crates/covert-engine/src/model.rs`: add `load_lfm3` / `Lfm3Model` with:
  - 24 layers, hidden 2048, 16 attention heads, 4 KV heads, head_dim 128;
  - 13 convolution layers (`conv_L_cache` 7, conv bias false, sandwich norm);
  - 5 sliding-attention layers (window 256, rope theta 10000);
  - 6 full-attention layers (partial rotary 0.5, rope theta 1e6);
  - tied `token_embd` when `lm_head` is absent (the LFM3 GGUF uses tied embeddings);
  - 128,000 vocab; 262,144 native context; 8192 deployment context.
- `crates/covert-engine/src/plan_lfm3.rs`: model-specific graph/plan for conv + sliding/full
  attention layers, KV/conv state tensors, and per-layer dispatch.

### 3.2 State / admission / runtime

- `engine.rs`: add LFM3 state sizing (KV cache + convolution/recurrent state) to the existing
  `admit_load` calculation; preserve the 1 GiB reserve and fail-closed behavior.
- `session.rs`: LFM3 phase/state handling; no change to the public session contract.
- `covert-abi-ggml`: only if required by LFM3 operators; do not weaken existing LFM2/Qwen2 paths.

### 3.3 Conversation / template

- `crates/covert-engine/src/conversation.rs`: add an LFM3 ChatML renderer:
  `<|im_start|>system ... <|im_end|>`, user/assistant turns, `<think>` handling, and the pinned
  LFM3 template hash. The model card template uses `enable_thinking` (default true); Cipher's
  tool protocol requires a deterministic disable or a documented strip/correction path.
- Pin `template_identity` in the model identity block and the run store.
- Tokenizer: LFM3 128k BPE with special tokens 124893/124894/124900; record tokenizer SHA-256.

### 3.4 Daemon / API

- `crates/covert-daemon/src/state.rs`: load-error classification for LFM3 load failures.
- `/v1/system` and `/v1/models`: report `arch_family: "lfm3"`, model/tokenizer/template hashes,
  ctx, quantization, device canonicality, and `supported_families` including `lfm3`.
- Keep `/v1/chat` body fields and refusal vocabulary unchanged (no tool roles, no stop,
  no response_format).

### 3.5 Tests and re-certification

Minimum tests:

1. load LFM3 Q4_K_M on CPU-canonical (and GPU only if the certified runtime supports it);
2. deterministic short generation vs. a reference runtime;
3. conv/sliding/full attention state correctness across turns;
4. context/KV admission + 1 GiB reserve refusal;
5. template/thinking/tool-call formatting;
6. run-store identity (build/model/tokenizer/template/ctx);
7. fail-closed wrong architecture/model/tokenizer;
8. full Cipher six-task + extended battery through the certified engine.

Re-certification:

- build in a clean owned worktree; record exact commit, binary SHA-256 and build id;
- update `E:\covert-engine-first-inference\certified\CERTIFICATION.json` and the frozen artifact
  only through the engine owner's certification process;
- update `src/engine/certified-identity.mjs` pins (`CERTIFIED_BUILD_ID`,
  `CERTIFIED_BINARY_SHA256`, artifact path);
- set `CIPHER_MODEL_SHA256` to the LFM3 hash and the Covert model/tokenizer paths;
- re-run `s3-regression` 72/72 plus the LFM3 production certification battery;
- keep the llama.cpp provider and Qwen/LFM2.5 rollback until the certified-engine path passes.

## 4. Acceptance boundary

Native LFM3 support is accepted only when the **certified engine** (not the isolated provider)
passes the full battery, the identity gate, Resource Admission and recovery. Until then, the
llama.cpp provider is the only LFM3 path and must remain separately gated and reversible.

## 5. Why this worker stopped here

`pc-manager` is assigned to DeepSeek; the engine worktrees are assigned to other workers and the
certified artifact is frozen. Editing them would violate the Worker Mesh ownership boundary. The
implementation above is complete enough for the owner to execute without re-investigation.
