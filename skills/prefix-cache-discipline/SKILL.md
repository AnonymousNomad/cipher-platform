---
name: prefix-cache-discipline
description: Keep the system prompt and tool schemas byte-identical from the first token, reuse by content-addressed token identity, and measure the hit rate. Use when assembling a prompt, adding a tool, or reporting a cache hit.
---

# Prefix cache discipline

Platform skill. Phase 2 and 3. Governs `research/q02`.

## What to do

1. The system prompt plus tool schemas are assembled **once** and are byte-identical from the first
   token across turns. Volatile content is appended to the tail, never injected into the prefix.
2. Reuse by **exact token longest-common-prefix**, never by string similarity. Token ids are the
   authority.
3. The base key covers engine version, Model IR version, Execution IR version, backend ABI version,
   **model artifact SHA-256 (content identity, never path or name)**, tokenizer SHA-256, template
   identity, vocab size, eos id, tokenisation flags, KV dtype and geometry, layer count.
4. Report `tokens_cached` on every response and put it in the receipt.
5. A scored probe either **disables reuse** or records the reused-token count and the batch
   geometry, so a replay can state exactly what was and was not recomputed.
6. Measure the hit rate on real traffic. A hit rate is a measurement, never an assertion.

## Why

Reuse is worth a **7.5x TTFT speedup** on this box (turn 3 with 150 reused tokens: 776.9 ms on CPU
against 103.8 ms on the GPU). On the cloud paths it is also a cost control, because cached input is
billed at a fraction of input.

## What not to do

- Do not inject a timestamp, a session id or a reordered tool list into the prefix.
- Do not reuse across a model swap, a template change, a tokenizer change or a KV geometry change —
  every one of those is already in the base key, so let the key do its job.
- Do not report a cache hit without the reused-token count.
- Do not add copy-on-write multi-session sharing before the slot model is settled.

## Issues

- **Eviction is undefined.** The record does not say what is evicted, and that is an open gap.
- The reference implementation documents that prompt caching can make logits nondeterministic
  across batch sizes. The determinism policy must be explicit, not inherited.
- Reuse and grammar-constrained decoding interact; a grammar change does not change the prefix, so
  the cached KV stays valid — but that needs a test, not an assumption.

## Dependencies

`research/q02`, `q03`. `deterministic-replay` consumes the reused-token record.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the prefix is mutated mid-session | every turn is a full prefill | append-only tail; a contract test asserts byte identity |
| reuse after a template change | wrong tokens from a stale KV | template identity is inside the base key |
| a model file is replaced in place | the wrong model's KV is reused | artifact SHA-256, never the path |
| reuse during a scored probe | a score that cannot be reproduced | reuse off, or reused tokens and geometry recorded |
| unbounded warm slots | VRAM exhaustion | explicit eviction, visible to the placement planner |
