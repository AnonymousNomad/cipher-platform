# PLATFORM RESEARCH — ROUND 10, 2026-12-07

Scope: **running small language models locally and improving their output throughput.** The owner
asked for this specifically. This round is about tokens per second, not about quality.

**Nothing here was measured on this machine.** His own measurements are in `AGENT_NOTES.md` and
`research/SESSION_RECORD_2026-12-07.md`; they are the only local numbers that count.

---

## 0. Provenance

| label | meaning |
|---|---|
| SEARCH-SNIPPET | only the search result text was seen |
| SECONDARY | a vendor blog or third-party write-up, not research |
| OFFICIAL | the vendor's own documentation |
| LOCAL | evidence from this machine. Outranks any web claim about this box. |
| NOT VERIFIED | recorded as a claim, not established |

---

## 1. The finding that should govern every throughput decision

**A short benchmark inverts its own conclusion at real length.**

From a first-hand write-up of tuning Qwen3.8-27B on an RTX 5080 (SECONDARY, August 2026):

> Built it, measured it: CUDA gives +20% on generation. I was about to switch my working scripts
> over. **Then I measured on a real prompt of 64 thousand tokens — CUDA came out 45% slower.**

> I caught that same reversal three times in one day: speculative decoding through MTP gave **+25% on
> a short request and −12% on a long one**, n-gram lookup **+400% and −34%**, the DFlash2 draft model
> **+29% and −43%**.

> **On this workload any short benchmark inverts your conclusions at real length.**

**Why this lands hard on Cipher.** Q5 already decided: no draft model, retrieval-based decoding
instead, gated per task type, off for scored probes. This does not change that decision — it explains
why the decision was right and makes it stronger. Cipher's design is built on **long stable prefixes**
(Q2: the stable prefix carries the system prompt and tool schemas, and reuse is worth a measured 7.5x
reuse-TTFT speedup). So Cipher's real context depth is deep, and every short benchmark will mislead.

**The rule to adopt:** no throughput claim is accepted unless it was measured at the context depth the
platform actually uses, on the model actually served, on this card. A number measured at 512 tokens is
not a number about a 64K-token turn.

---

## 2. The order the flags must be set in

From a performance-flag guide (SECONDARY, November 2026):

> Set them in this order: **size the model first, then GPU layers, then MoE offload, then context, then
> the KV cache type, then speculative decoding, then multi-GPU split.** Each step changes what the next
> one can do, which is why a flat list of twenty flags leaves people slower than they started.

> **A rebuild can move speed as much as a flag.**

**That ordering is already the platform's architecture.** Q1 owns placement, Q7 owns the KV type, Q5
owns speculative decoding. What is new is that the order is a **dependency chain**, not a checklist:
sizing the model decides how many layers fit, which decides whether MoE offload is even meaningful,
which decides the context budget, which decides the KV type, which decides whether a draft model has
room. Touching them out of order is how a 6 GiB card stops fitting.

---

## 3. Quantisation is nearly proportional to speed — and that is the mechanism

From a quantisation guide (SECONDARY):

> **Generation speed rises almost in proportion to how much smaller the file gets, because decode is
> limited by memory bandwidth.**

| type | bits per weight |
|---|---|
| F16 | 16 |
| Q8_0 | 8.5 |
| Q6_K | 6.56 |
| Q5_K_M | 5.69 |
| **Q4_K_M** | **4.85 — the default for most people** |
| IQ4_XS | 4.25 |
| Q3_K_M | 3.91 |
| Q2_K | 3.35 |

> Start with Q4_K_M; with spare memory move up to Q5_K_M or Q6_K, and **drop model size before going
> below 4 bits.**

**This is the single most actionable throughput finding for this box, and it explains his own
measurement.** Q7 records that the GTX 1060 has **192 GB/s of bandwidth**, no tensor cores, and FP16
at 1/64 of its FP32 rate. If decode is bandwidth-bound, then the resident 12B Q4_K_M at a measured
**4.94 tok/s** is not slow because of a flag — it is slow because 12B at Q4_K_M is a large amount of
weight to move per token through 192 GB/s. The lever is **file size**, and file size is a
quantisation-and-model-size decision, not a runtime flag.

**What this does not license.** Q7 also records that i-quants (IQ2/IQ3/IQ4) do *more arithmetic per
weight*, so on Pascal an `IQ4_XS` can be **smaller and slower** than the `Q4_K_M` of the same model.
The proportionality holds for K-quants, not for i-quants on this card. Q7 left the i-quant question
unresolved and said to measure it; that stands.

---

## 4. Prefill is a separate problem, and there is now a method for it

**FastPrefill** (NeurIPS 2026 poster). SEARCH-SNIPPET:

> In local deployment the **prefill stage dominates Time-to-First-Token**, yet existing acceleration
> methods struggle to balance speed and quality.

> FastPrefill employs an offline data-driven optimizer to determine **layer-wise pruning schedules**
> that maximize fidelity under a latency constraint, and executes these schedules via an
> algorithm–system co-design supporting **head-specific sparse attention** at runtime.

It is a poster, not a paper, and nothing here was measured on this box. But the shape is right for
Cipher: Q2 measured that prefill is where the GPU wins hardest, and the platform's long stable prefix
means prefill cost is the dominant recurring cost. A layer-wise pruning schedule under a latency
constraint is exactly the kind of thing the placement planner could own.

**It is a hypothesis, not a plan.** It needs a learned schedule, and the programme builds artifacts,
not trained models — so the schedule would have to be an admitted artifact with a digest, or it is out
of scope.

---

## 5. What this changes for Cipher

1. **No throughput claim is accepted without the context depth it was measured at.** A 512-token
   benchmark is not evidence about a 64K-token turn, and the reversal is measured, not theoretical.
2. **The flag order is a dependency chain and the platform already owns each link.** Q1 placement →
   Q7 KV type → Q5 speculative decoding. Do not reorder.
3. **Decode throughput on this card is a file-size problem.** The resident 12B at 4.94 tok/s is
   bandwidth-bound. The lever is quantisation and model size, not a flag.
4. **Do not go below 4 bits to save space — drop the model size instead.** (SECONDARY; consistent with
   Q7's K-quants default.)
5. **Q5's decision is strengthened, not changed.** Retrieval-based decoding stays; speculative
   decoding stays off for scored probes; and now the reason is sharper — short benchmarks invert.
6. **Prefill acceleration is an open design question**, not a flag.

---

## 6. Still open after this round

- **The i-quant question on Pascal** — Q7 left it unresolved and said measure it. Still unresolved.
- **Whether `llama-bench` or a real request is the right instrument here** — the guide says run one
  of them at real context depth; nobody has run either on this box.
- **The 12B's throughput at other quantisations** — 4.94 tok/s is one measurement at one quantisation.
- **Nothing in this round was measured on this machine.**

---

## 7. Sources

| # | source | label |
|---|---|---|
| 1 | [CUDA vs Vulkan in llama.cpp — five wrong turns](https://arm1.ru/en/blog/cuda-vs-vulkan-in-llama-cpp-on-an-rtx-5080) — the benchmark inversion | SECONDARY |
| 2 | [llama.cpp performance flags, in order](https://vramcalculator.com/llama-cpp-performance-flags/) | SECONDARY |
| 3 | [Which quantisation should you pick?](https://inferenceacademy.com/blog/which-quantisation-should-you-pick) — speed proportional to file size | SECONDARY |
| 4 | [FastPrefill — layer-wise progressive token pruning](https://neurips.cc/virtual/2026/loc/paris/poster/154875) — NeurIPS 2026 poster | SEARCH-SNIPPET |
| 5 | [One-trillion-parameter LLM on an AMD Ryzen AI Max+ cluster](https://www.amd.com/en/developer/resources/technical-articles/2026/how-to-run-a-one-trillion-parameter-llm-locally-an-amd.html) — llama.cpp RPC path | OFFICIAL |

**Local research this round builds on and does not re-derive:** q01-offload-planner.md (placement on a
6 GiB card), q05-speculative-decoding.md (no draft model, retrieval-based, gated per task type, off for
probes), q07-pascal-quantization.md (192 GB/s, no tensor cores, FP16 at 1/64, K-quants, the unresolved
i-quant question), q02-kv-prefix-reuse.md (the 7.5x reuse-TTFT measurement and the long stable prefix),
and `research/SESSION_RECORD_2026-12-07.md` (the 51.4 tok/s and 4.94 tok/s measurements).
