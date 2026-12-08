# PLATFORM RESEARCH — ROUND 7, 2026-12-07

Scope: **the economics of the cloud tab.** Round 2 built the routing layer; the cost model was left
unfinished. This round prices the three endpoints and states what the numbers can and cannot decide.

**Nothing here was measured on this machine, and none of it is his contracted rate.**

---

## 0. Provenance

| label | meaning |
|---|---|
| OFFICIAL | the vendor's own pricing page, fetched this session |
| SEARCH-SNIPPET | only the search result text was seen |
| SECONDARY | a price-comparison site or aggregator, not the vendor |
| NOT VERIFIED | recorded as a claim, not established |

---

## 1. The three endpoints, priced from public pages

### 1.1 MiniMax — the only official price list fetched

From `platform.minimax.io/docs/pricing/overview` (OFFICIAL — the search result carried the table; the
fetched page itself was mostly navigation, so treat the figures as official-page text, not a full read):

| model | input $/1M | output $/1M | **prompt-cache read $/1M** |
|---|---|---|---|
| MiniMax-M4 | 0.80 | 3.10 | **0.05** |
| MiniMax-M3.1-Flash | 0.15 | 0.60 | **0.015** |
| MiniMax-M3 (≤512k, permanent 50% off) | 0.30 | 1.20 | 0.06 |
| MiniMax-M3 (>512k, permanent 50% off) | 0.60 | 2.40 | 0.12 |

**The number that matters is the cache-read price.** On M4 a cached input token costs $0.05 where a
fresh one costs $0.80 — a **16x difference**. That is Q2's prefix-reuse finding expressed as money,
and it is why round 6's "one session, one level" rule is not a nicety. A session that changes its
reasoning level mid-thread pays full input price on its whole history.

### 1.2 AMD Token Lab — every listed model is free-tier

From an aggregator citing models.dev, updated 5 Dec 2026 (SECONDARY — not the vendor's own page):

| model | input | output | cache read | context |
|---|---|---|---|---|
| DeepSeek V4.1 Flash | free | free | free | 1.0M |
| MiniCPM-V 4.7 35B-A3B | free | free | free | 262k |
| MiniCPM-V 4.7 1B | free | free | free | 200k |
| MiniCPM5-2B | free | free | free | 131k |
| Qwen3.8 27B | free | free | free | 262k |
| DeepSeek V4 Flash 0731 | free | free | free | 1.0M |
| Gemma 4 31B IT | free | free | free | 262k |

**Seven models, all free-tier, including two vision models and a 1.0M-context model.** If that holds
it is the cheapest cloud tier by a wide margin. **NOT VERIFIED** against AMD's own page, and a free
tier usually carries rate limits or a quota — which is the number that actually decides whether it is
usable.

### 1.3 NVIDIA NIM — usage-based, enterprise is quote-only

From a price-comparison site, "last verified 19 August 2026" (SECONDARY):

- usage-based from **$0.90 per 1M tokens blended**; Llama 3.3 70B $0.90/1M, Mixtral 8x22B $1.20/1M
- a Developer tier with free credits; enterprise pricing is quote-based
- on OpenRouter the same models range $0.04–$1.20 per million input tokens by model size

**That verification date is three months stale.** Treat the figures as indicative only.

---

## 2. What the routing research already established

Round 2 cited the IEEE INDIACom 2026 hybrid local-cloud paper: **78% cost reduction against a
cloud-only rollout, 97.8% accuracy, 86% of queries executed locally.** This round does not re-derive
it. It is the reason a cloud tab exists at all: the cloud is for the queries the local model should
not attempt, not a default.

---

## 3. What these numbers can and cannot decide

**They can decide:** the shape of the routing policy. With cache-read at 1/16 of input price, the
platform should keep a cloud session's prefix stable and pay for reuse; with a free tier available,
the platform should prefer it for anything non-sensitive.

**They cannot decide:** what a turn actually costs him. He has a partner-program relationship with
MiniMax and he keeps NVIDIA and AMD Token Lab because he already has them — his contracted rates,
quotas and rate limits are his, and they are not on any public page. **Public list price is not his
price.** The platform should therefore record the observed cost per turn from the provider's own
usage response, and never compute a cost from a hard-coded table.

---

## 4. What this changes for Cipher

1. **Cost is measured per turn from the provider response, never from a table.** A hard-coded price
   list will be wrong the first time a plan changes.
2. **The receipt carries the cache-read token count.** Without it the 16x difference is invisible and
   the routing policy cannot be evaluated.
3. **A free tier is a routing target, not a default.** It needs its rate limit measured before it is
   trusted with anything.
4. **The cloud tab is for escalation, not for defaults.** 86% local execution is the target the
   research supports.

---

## 5. Still open after this round

- His actual rates, quotas and rate limits on all three endpoints — **only he has these.**
- AMD Token Lab's own pricing page — not fetched; the aggregator is the only source.
- NVIDIA NIM's current pricing — the available figure is three months stale.
- Whether the free tier's rate limit makes it usable for real turns.

---

## 6. Sources

| # | source | label |
|---|---|---|
| 1 | [MiniMax API pricing overview](https://platform.minimax.io/docs/pricing/overview) | OFFICIAL |
| 2 | [AMD Token Lab pricing, aggregator](https://sovyron.com/providers/amd-tokenlab/) — data from models.dev, 5 Dec 2026 | SECONDARY |
| 3 | [NVIDIA NIM pricing](https://costbench.com/software/llm-api-providers/nvidia-nim/) — verified 19 Aug 2026 | SECONDARY |
| 4 | [Hybrid local-cloud architecture](https://ieeexplore.ieee.org/document/11525699) — IEEE INDIACom 2026, cited in round 2 | SEARCH-SNIPPET |
