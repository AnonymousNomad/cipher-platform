# Q7 — Quantisation on Pascal

**Answer: default to K-quants with FP32 accumulation, Q4_K_M as the default file and q8_0 as the
default KV type. Treat i-quants as a measured exception. The two sources disagree, so this must be
measured on this box before either claim is adopted.**

## The recommendation, and the source behind it

From `local-llm-rig/docs/HARDWARE_NOTES.md` (Pascal-specific notes, GTX 1060 6 GB, CC 6.1):

- The card has 192 GB/s of bandwidth, modest shader throughput and **no tensor cores at all**.
- i-quants (IQ2/IQ3/IQ4) achieve smaller files by doing **more arithmetic per weight**. On Pascal an
  `IQ4_XS` can be **smaller and slower** than the `Q4_K_M` of the same model.
- GP106 runs FP16 at **1/64 of its FP32 rate**, so anything leaning on half-precision math is a trap.
  llama.cpp handles this correctly by accumulating in FP32 for K-quants — another reason K-quants are
  the right family here.
- Its settings table for this machine: quantisation `Q4_K_M`; KV cache `q8_0`; flash attention
  "measure it — not a guaranteed win pre-Turing"; CUDA line 12.x only; max fully-GPU model **not
  established**, with ~4.3–4.4 GiB the most that reached the GPU.

## The conflicting source — recorded, not resolved

A Hugging Face model card (`wepiqx/gemma-4-12B-it-SHQ6-GGUF`, "LWQ6") claims a hand-optimised
**hybrid IQ** quantisation as a "breakthrough" for Pascal GPUs, specifically saying the insight came
from IQ quantisation types. That contradicts the note above.

Neither document is a measurement on this machine. One is a hardware-notes repo, the other is a model
card with a product to sell. **The honest state is: unresolved.** This is exactly the case where the
platform should measure rather than adopt.

## KV cache cost

From `modelvram.com/llm-vram-calculator/kv-cache-quantization/`:

| type | bytes per 32 values | bits/value | share of f16 |
|---|---|---|---|
| f16 | 64 | 16 | 100% |
| q8_0 | 34 | 8.5 | **53%** |
| q5_1 | 24 | 6 | 38% |
| q5_0 | 22 | 5.5 | 34% |
| q4_1 | 20 | 5 | 31% |
| q4_0 | 18 | 4.5 | **28%** |

Per token: Qwen3.8 27B 64 KB at f16 → 34 KB at q8_0 → 18 KB at q4_0. Llama 3.1 8B 128 KB at f16.
Quality: q8_0 +0.03% perplexity, q4_0 +3.31% — **from a single public side-by-side**, which is weak
evidence and is labelled as such by the source itself.

## What the estate already contains

The hand-written roster (`E:\pc-manager\src\models\registry.mjs`) holds Q4_K_M, Q3_K_M, Q8_0,
Q4_0, **IQ3_M** (DeepSeek-Coder-V2-Lite) and **Q2_K_XL** (North-Mini-Code). Both i-quant models are
marked `NOT_TESTED` or `PHASE_A_REAL_BLOCK_ONLY`. So no served model currently depends on the
i-quant question — which is exactly why it can be settled by measurement rather than by argument.

## What to do

1. Default family: **K-quants, FP32 accumulation, Q4_K_M**. Default KV type: **q8_0**.
2. Settle the i-quant question with one measurement here: one pinned model, one context, greedy,
   Q4_K_M against IQ4_XS, reporting decode tokens/s, TTFT and a role battery.
3. Keep the quantisation in the dossier's artifact profile. A role score earned at one quantisation
   does not transfer to another — the Q4 source in Q4's research is explicit that quantisation
   compounds tool-call failure on small models.
4. Re-derive the admission envelope (Q1) whenever the KV type changes. q8_0 roughly halves the KV
   term, which is often the difference between "fits" and "does not".

## What not to do

- Do not adopt a model card's performance claim as a platform default.
- Do not assume flash attention helps. It is not compiled into the own runtime at all, and on
  Pascal it is not a guaranteed win.
- Do not treat "smaller file" as "better". On this card the trade can invert.

## Open issues

- The i-quant question is open until measured.
- The "max fully-GPU model" for this card is **not established** by any source. r7's all-on-GPU
  attempt did not reach READY (see Q1), which is consistent with that.

## Dependencies

Q1 (the envelope), Q4 (quantisation degrades tool calls), Q10 (batteries run at the served
quantisation).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| i-quant adopted on a README's claim | a smaller model that decodes slower | measure on this box before adopting |
| a role score transferred across quantisations | a model promoted on evidence from a file it will not serve | quantisation is part of the artifact profile in the dossier |
| q4_0 KV chosen for VRAM | +3.31% perplexity on the one public test, and an unmeasured effect on tool calls | q8_0 default; q4_0 only with a measured battery |
| flash attention enabled blindly | either no effect or a regression, and the own runtime cannot run it | not compiled in the own runtime; measure before enabling anywhere |
