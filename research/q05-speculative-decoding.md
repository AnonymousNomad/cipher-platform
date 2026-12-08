# Q5 — Speculative decoding on Pascal

**Answer: do not adopt draft-model speculative decoding on this box. Adopt lookup / prompt-n-gram
decoding, gate it per task type, and keep it off for scored probes.**

## What the sources say

| finding | source | provenance |
|---|---|---|
| Best case 1.61x at K=6; acceptance falls from 69.7% at K=1 to 37.8%. **Three of five configurations decelerate** — the draft overhead exceeds a small target's entire decode step. | arxiv.org/html/2607.17283v1 | PRIOR-OPENED |
| 2026 reports of 1.5–2.5x decode for one user. | gpuwerk.com/blog/speculative-decoding-mtp-eagle/ | PRIOR-OPENED |
| Strongly task-dependent: prompt n-gram 6.19x on a file rewrite; DFlash 0.69x on an essay; MTP 1.04x on an essay. | sotaaz.com/post/spec-decode-by-task-en | PRIOR-OPENED |
| MTP answers identical at temperature zero in only 7 of 50 cases; +1,296 MiB VRAM at 131K context. | mauriziofonte.it blog on MTP speedup and output drift | PRIOR-OPENED |
| A bad draft match makes it slower: Gemma 4 with an int4 draft went 60 → 45 tok/s. | runaihome.com speculative decoding setup, 2026 | PRIOR-OPENED |

## Why a draft model is the wrong trade here

The card is 6 GiB and the target already needs most of it — r7's measured GPU footprint is
3,023,179,616 B for a 4B-class model at ctx 8192. A draft model competes for the same VRAM that
holds the target's layers and KV cache, and Q1's whole problem is that layers on the GPU are the
scarce resource. The measured win also assumes compute headroom, and P4 measured the opposite on
this card: decode is **kernel-launch bound** at ~1.4k ops per token with CUDA graphs unavailable.
Adding a draft model's kernels to a launch-bound decode is exactly the configuration that
decelerates.

## What to do

1. **Lookup / prompt-n-gram decoding instead.** It needs no extra weights and no extra VRAM, and its
   measured wins are on precisely this platform's traffic: file rewrites, repeated tool scaffolding,
   boilerplate. llama.cpp exposes it as `--lookup-cache-dynamic` (`llama-server(1)`, Debian manpage).
2. **Gate it per task type and measure.** A 0.69x result must be able to switch it off automatically.
3. **Off for scored probes.** MTP matching the greedy answer in only 7 of 50 cases means
   implementations drift. The platform's probes are scored deterministically and replayed without a
   model call; speculative decoding is incompatible with that unless it is switched off.
4. Record whether it was on, per turn, in the receipt.

## What not to do

- Do not spend VRAM on a draft model while the target is layer-limited on a 6 GiB card.
- Do not quote a speedup from a benchmark on other hardware. The 1.61x figure is not this box.
- Do not enable it globally "because it is faster". Three of five configurations were slower.

## Open issues

- No measurement of lookup decoding exists on this machine. It is a hypothesis until measured.
- Whether lookup decoding interacts with prefix reuse (Q2) is untested — both mutate the KV path.

## Dependencies

Q1 (VRAM budget), Q2 (KV path), Phase 2 (the engine must expose the switch).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a draft model pushes layers off the GPU | slower decode *and* a smaller effective context | no draft model; the planner's envelope forbids it |
| speculative decoding changes greedy output | a probe score stops reproducing | off for probes; recorded per turn |
| a task type where it decelerates | the platform gets slower without noticing | per-task gating with a measured floor |
| a vendor speedup figure is quoted as ours | a false performance claim | only measured numbers from this box may be published |
