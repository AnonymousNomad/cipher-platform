---
name: offline-completion
description: Provide offline edit prediction and completion on the 6 GB card, measured fully offline. Use when designing local-first features or when a claim of running without internet is made.
---

# Offline completion

Covers gap **G5** (local first, severity high). Phase 9.

## What to do

1. Measure the acceptance rate on recent edits from this repository, **fully offline**. The
   measurement is the acceptance, not the feature.
2. Serve it from our own GGUF models on our own engine. The local tier is the local tier; it is not
   a cloud call with a fallback.
3. Budget the card explicitly. A second resident model competes with the session for 6 GiB, and the
   placement planner has to see both.
4. Capture the network while it runs. An offline feature that reaches the network is a defect.

## Why

Zed has a dedicated edit-prediction provider slot and Continue has an Autocomplete role. We have
none, and the register calls this our strongest local differentiator and it is missing.

## What not to do

- Do not claim offline without a capture. `egress-proof` is the sibling skill.
- Do not let the completion model silently evict the session's layers.
- Do not measure acceptance on synthetic text. Recent edits from this repository, or it does not
  count.

## Issues

- A second resident model on a 6 GiB card is a placement problem, and the mixed curve has never been
  measured (`research/q01`).
- Completion latency matters more than quality here; a slow completion is a rejected completion.

## Dependencies

`two-tier-compute-placement`, the slot model (`research/q03`), Phase 9.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| the completion model takes the session's VRAM | the session slows or fails to load | the planner admits both or refuses one |
| "offline" is asserted, not captured | a false sovereignty claim | a network capture, every time |
| acceptance is measured on synthetic text | a number that means nothing | recent edits from this repository |
| a slow completion is shown anyway | the operator rejects the feature | a latency floor, and an honest "too slow" state |
