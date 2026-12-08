# Phase 2 — throughput measured at the depth the platform actually uses

**Date:** 2026-12-08 · **Status: MEASURED** · **Evidence:** `evidence/phase-02-throughput.json`
**Driver:** `scripts/measure-throughput.mjs`

**The rule this obeys** (research round 10): "no throughput claim is accepted unless it was measured at
the context depth the platform actually uses, on the model actually served, on this card." A short
benchmark inverts its own conclusion at real length, so every number below comes from a real platform
turn through `POST /api/chat`, and every depth is the engine's own `prompt_tokens`, not an estimate.

Model served: `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` through covert-engine r7, engine
context 8192. Engine ready after **30,176 ms**. Machine clean afterwards: daemon stopped, 0 engine
processes, no listener, GPU back to baseline.

---

## The measurements

| turn | prompt tokens | completion | engine tok/s | prefill ms | TTFT ms | decode ms | wall ms |
|---|---|---|---|---|---|---|---|
| baseline, no padding | **1,988** | 140 | 23.0 | 13,505 | 14,113 | 6,082 | 22,377 |
| padded toward 2,000 | 2,262 | 151 | 24.0 | 10,127 | 10,777 | 6,292 | 16,603 |
| padded toward 4,000 | 4,079 | 138 | 15.7 | 20,940 | 21,757 | 8,783 | 30,764 |
| padded toward 6,000 | 5,280 | 112 | 21.8 | 29,984 | 30,312 | 5,150 | 36,226 |
| repeat of the deepest | 5,280 | 112 | 26.5 | 29,521 | 29,854 | 4,230 | 34,618 |

Prefill cost per prompt token: **6.79 / 4.48 / 5.13 / 5.68 / 5.59 ms**.

## What this establishes

**The platform's own depth is about 1,988 prompt tokens for a short message.** That is the system prompt
plus the tool schemas plus the message — the floor every turn pays before the operator sees a word.

**Prefill dominates every turn, at every depth measured.** At the platform's own depth a 140-token answer
cost **13.5 s of prefill against 6.1 s of decode**. At 5,280 tokens it is **30.0 s of prefill against
5.1 s of decode**. The first token arrives at 10.8–30.3 s depending on depth. This is the number that
governs the platform's feel, and it is not the token rate.

**Decode runs at 15.7–26.5 tok/s** across 2–5.3k depth, median about 23. The 15.7 at 4,079 tokens is a
single sample and is reported as measured, not smoothed.

**The first turn after engine start is the most expensive per token** — 6.79 ms/token at 1,988 tokens
against 4.48 ms/token on the next turn at 2,262. A warm-up effect, not a depth effect.

## What this does NOT establish

- **The repeat probe is not a clean prefix-reuse test.** The deepest prompt was sent twice and
  prefill was 29,521 ms against 29,984 ms — a 1.5 % difference, so no measurable reuse benefit at this
  depth. But the platform's conversation history grows between turns and its context-fit can drop a
  block, so the two prompts are not byte-identical even though both report 5,280 tokens. Whether the
  engine reuses a prefix at all at real depth is **NOT ESTABLISHED**. This is telemetry gap 3, still open.
- **The depth sweep is not a controlled sweep.** The padding was computed against the measured baseline,
  but the platform's own history and context-fit shape each prompt, which is why the depths land at
  2,262 / 4,079 / 5,280 rather than on the requested targets. Each row is a real platform turn at a
  real reported depth; the rows are not the same prompt with more padding.
- **The interim contract's reuse claim does not reproduce at depth.** Its 207 ms figure was measured on
  a 16-token prompt; nothing here supports it at 1,988–5,280 tokens.
- **One sample per depth.** These are single runs, not distributions.

## What this means for the phases after this one

- The resident slot is now **measured on this machine at the depth the platform uses**, which is what the
  lineup gate asks for the model that is actually being served. It says nothing about which models the
  lineup should hold — that lane is still pending.
- With an 8,192-token engine window and a ~1,988-token floor, the usable conversation window is about
  6,000 tokens, and a full-window prefill would cost roughly 45 s at the measured rate. Phase 4's
  "context window default that is not the maximum, with the rot threshold stated" should be decided
  against these numbers, not against the window size.
- Any context-engine work that adds tokens to the stable prefix pays this prefill cost on every turn.
