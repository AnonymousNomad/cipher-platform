---
name: egress-proof
description: Prove sovereignty instead of asserting it - a full mission under network capture shows zero external connections. Use when making or defending any claim of running without internet or being sovereign.
---

# Egress proof

Covers gap **G14** (sovereignty, severity high). Phase 9.

## What to do

1. Capture the network for a **full mission**, not a single call.
2. The local path must show **zero external connections**.
3. The capture is the evidence. A design that says "offline" is not evidence.
4. Name the path that was captured. A cloud turn obviously reaches the network; the claim applies
   to the local path, and saying which path was captured is part of honesty.

## Why

Continue publishes a "run without internet" guide. Our sovereignty is asserted, not verified, and
the register records that there is no egress proof. The acceptance is a full mission under network
capture showing zero external connections.

## What not to do

- Do not claim sovereignty from a design, a config flag or a comment.
- Do not exempt a component from the capture without saying so.
- Do not capture a single turn and call it a mission.
- Do not weaken the capture to make the run pass.

## Issues

- The platform's own cloud tab is a legitimate egress path. The capture must name which surface ran.
- A capture that is not stored with its receipt is a claim, not proof.

## Dependencies

Phase 9. `offline-completion` is the feature this proves.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a hidden telemetry call reaches the network | the sovereign claim is false | capture the whole mission, including startup |
| a capture covers one turn only | a background egress path is missed | capture a full mission |
| the capture is not retained | the claim cannot be checked later | store it with the receipt |
| a component is quietly exempted | the proof has a hole in it | exemptions are named in the evidence |
