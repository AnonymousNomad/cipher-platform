# Q2 — KV prefix reuse

**Answer: the design is already written, pure and unit-tested in the own runtime. The work is to wire
it into the serving path, decide the determinism policy, and measure the hit rate on real traffic.**

## What is already built — `records/P2_PREFIX_CACHE.md` (2026-10-15)

- Two-region context model: `TurnSpec { stable, tail }`.
- Composite key: `turn_key = SHA-256(base_key || 0x7c "stable" || LE(u32) token ids)`.
- `base_key` covers engine version, Model IR version, Execution IR version, backend ABI version,
  **model artifact SHA-256 (content identity, never path or name)**, tokenizer SHA-256, template
  identity, vocab size, eos id, tokenisation flags, KV dtype and geometry, layer count.
- `decide_reuse` is pure and unit-tested: `reuse_disabled` → full prefill; identity mismatch →
  full reset; otherwise exact token longest-common-prefix →
  `reuse` / `truncate_reuse` / `full_prefill` / `full_reuse`.
- Its own law: **"Never by string similarity — token ids are the authority."**
- Copy-on-write multi-session sharing was **deliberately not implemented** in P2.

## What the measurements say

P4 measured the value of reuse on this box: turn 3 with 150 reused tokens, CPU 776.9 ms vs GPU
103.8 ms — a 7.5x reuse-TTFT speedup. Reuse is worth more than almost any other optimisation
available here, because prefill is where the GPU wins hardest.

## The reference implementation, for comparison

llama.cpp's server does the same job with coarser identity: `--cache-prompt` (on by default),
`--cache-reuse N` (minimum chunk to reuse via KV shifting, default 0), `--slot-save-path` with
`POST /slots/{id}?action=save|restore`, and `tokens_cached` in the response. Its identity is
"the previous completion on this slot", not a content-addressed key — which is why a model swap or a
template change can silently reuse the wrong KV.

## The determinism problem — this is the real finding

llama.cpp's own documentation says of `cache_prompt`: *"Because (depending on the backend) the
logits are not guaranteed to be bit-for-bit identical for different batch sizes (prompt processing
vs. token generation) enabling this option can cause nondeterministic results."*

The platform scores probes deterministically and replays them without a model call. Those two
requirements are in tension with reuse.

**Policy to adopt:** a scored probe run either disables reuse, or records the reused-token count and
the batch geometry so a replay can state exactly what was and was not recomputed. A replay that
claims to reproduce a scored run without saying how much was reused is a false receipt.

## What to do

1. Wire `decide_reuse` into the serving path with the `base_key` as designed. Do not weaken the
   key; the artifact SHA-256 and template identity are what stop a wrong reuse.
2. Keep the prefix byte-identical: system prompt plus tool schemas are assembled once and never
   mutated. Volatile content is appended to the tail.
3. Report `tokens_cached` on every response and include it in the receipt.
4. Measure the hit rate on real harness traffic, per session and per turn shape. A hit rate is a
   measurement, never an assertion.
5. Decide eviction explicitly. **The record does not say what is evicted, and that is an open gap.**

## What not to do

- Do not reuse across a model swap, a template change, a tokenizer change or a KV geometry change —
  every one of those is already in `base_key`, so the correct behaviour is to let the key do its job.
- Do not add copy-on-write multi-session sharing now. It was deferred deliberately in P2 and the
  scheduler question (Q3) has to be answered first.
- Do not report a cache hit without the reused-token count.

## Open issues

- Eviction policy is undefined.
- Reuse and grammar-constrained decoding (Q4) interact: a grammar change changes the request but not
  the prefix, so the cached KV stays valid — but this needs a test, not an assumption.
- Reuse across a client restart depends on Phase 3's slot persistence.

## Dependencies

Q3 (slot model), Q4 (grammar stability), Phase 3 (the server owns the warm slot).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| prefix mutated mid-session by an injected timestamp or tool list | every turn is a full prefill | append-only tail; a contract test asserts the prefix is byte-identical |
| reuse after a template change | wrong tokens served from a stale KV | template identity is inside `base_key` |
| reuse across a model file replaced in place | wrong model's KV | artifact SHA-256, never the path |
| nondeterminism from reuse during a scored probe | a score that cannot be reproduced | disable reuse or record reused tokens and batch geometry |
| unbounded warm slots | VRAM exhaustion | explicit eviction, and the planner's admission envelope sees it |
