---
name: deterministic-replay
description: Re-score a recorded run without re-running the model, by replaying the recorded tool-call sequence with no model call. Use when building evidence, scoring, regression detection or a probe receipt.
---

# Deterministic replay

Covers gap **G8** (measurement, severity high). Phase 4 and 5.

## What to do

1. Record, per turn: model id and variant, role, every tool call with full arguments and outcome,
   exit codes, approval events, TTFT, tokens/s, token counts, context payload hash, receipt id, and
   the state transition it caused.
2. Replay the recorded sequence with **no model call**. Replay is what makes a score reproducible, a
   regression detectable and a closed loop honest.
3. Keep the record raw. Counts and summaries are projections, not the record.
4. Record what was reused: the reused-token count and the batch geometry, so a replay can state
   exactly what was and was not recomputed.

## Why

DSH ships `llm-replay`. We capture raw evidence but it is not replayable, so a result cannot be
re-scored without re-running the model — and re-running costs minutes on this box.

## What not to do

- Do not summarise the record and call it the record.
- Do not replay a run that used prompt-cache reuse without recording the reused tokens. llama.cpp's
  own documentation says caching can make logits nondeterministic across batch sizes.
- Do not re-run the model and call it a replay. That is a second measurement, not a reproduction.

## Issues

- The determinism policy has to be explicit: reuse off for scored probes, or reused tokens recorded.
- A replay proves the record reproduces the score; it does not prove the model is good.

## Dependencies

`prefix-cache-discipline` (`research/q02`), Phase 4 and 5.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a replay re-runs the model | the "reproduction" is a fresh, different measurement | replay makes no model call |
| the record is summarised | a later grader cannot re-score | raw evidence, projections kept separate |
| reuse makes a score irreproducible | a promotion rests on a number that cannot be repeated | reuse off for probes, or recorded |
| a receipt omits the payload hash | two different contexts look identical | the context payload hash is mandatory |
