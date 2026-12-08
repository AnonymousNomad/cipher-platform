---
name: per-turn-instrumentation
description: Record TTFT, tokens per second, token counts, exit codes and a receipt id on every turn so speed and cost claims come from our own runs. Use when building any turn path, metric surface or receipt.
---

# Per-turn instrumentation

Covers gap **G13** (instrumentation, severity high). Phase 3 and 5.

## What to do

1. Every turn records: model id and variant, role, TTFT, tokens/s, token counts, exit codes, receipt
   id, context payload hash, reused-token count and the **resolved device**.
2. **TTFT is measured from the start of the request and includes the prefill.**
3. Report GPU-resident and mixed GPU/CPU numbers **separately**. Never blend them into one figure.
4. Bind every displayed metric to a reading. A static label where a reading belongs is a defect.
5. A metric that cannot be read renders as unknown, in the unknown colour — never as zero and never
   as live.

## Why

LM Studio and Aider surface tok/s; providers expose latency. We have no per-turn ledger, so speed
and cost claims cannot be made from our own runs.

The proof that this matters is in r7's own defect list: the engine started its TTFT clock **after**
the prefill and reported `ttft_ms = 0.3168` for a request whose first token took **110.5 seconds**.
Its note says a wrong TTFT is worse than no TTFT, because it makes a slow model look instant.

## What not to do

- Do not measure TTFT after the prefill.
- Do not blend compute modes.
- Do not paint a live lamp on a value that has not been read.
- Do not present a DOM string as a pixel. Measure the element, then crop exactly that rectangle
  from the matching image.

## Issues

- A metric surface is where the prior slice caught three real defects: a truncated verdict, a chip
  contradicting the card beside it, and a pre-read placeholder wearing the live green.
- Instrumentation costs a little latency; measure it rather than assuming it is free.

## Dependencies

Phase 3 (the server owns the turn), `research/q01` (the mode), `research/q02` (reused tokens).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| TTFT excludes the prefill | a slow model looks instant | measure from request start |
| two modes are averaged | a number that describes nothing | report modes separately, always |
| a lamp shows live before a read | the operator trusts an unread value | unknown is its own state and colour |
| a metric is truncated on screen | the DOM holds the sentence, the screen does not | measure rendered geometry, not the DOM string |
| metrics are collected but not receipted | a claim cannot be traced to a run | the receipt id is part of every record |
