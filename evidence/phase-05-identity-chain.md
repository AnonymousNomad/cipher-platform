# Phase 5 — identity is versioned, append-only and receipted

**Date:** 2026-12-08 · **Status: work item 3 IMPLEMENTED and VERIFIED; the phase's exit gate is NOT met** ·
**Code:** `src/harness/identity-chain.mjs`, `tests/identity-chain.test.mjs`

## The rule

One continuous identity, versioned. **Every change is an append carrying a receipt that names who made
it and why.** There is no mode switch and no branch: a change is a new version in one linear history, or
it is nothing.

This is the answer to the risk the phase records — that a model's own output drifts into the identity.
A model may propose a change; the change is attributed, receipted and visible, and history is never
rewritten.

## Verified — 6 of 6

- a change is a new version with a parent link and a receipt naming the author and the reason
- **an unattributed or unreasoned change is refused** — an identity change with no author is exactly the
  drift the chain exists to prevent
- a change that changes nothing is refused rather than recorded as a version
- **history is append-only**: after a second change, the first version's bytes are still the file's prefix
- a tampered entry breaks verification (`HASH_MISMATCH`)
- a broken parent link breaks verification (`PARENT_LINK_BROKEN`)

## A defect in my own test, fixed

The parent-link test used `require('node:crypto')` inside an ES module and failed with
`require is not defined`. It now imports at the top. The module itself was never wrong.

## What this step does NOT do

- **The live identity is untouched.** `E:\CipherHome\identity\personality.json` has not been migrated
  into a chain — that would be a write to the operator's live home, and nothing in this step has his
  word for it. Every test runs against a temporary directory.
- **No product path uses the chain.** It can hold a versioned identity; nothing writes one.
- **The exit gate is reachable here after all — this paragraph was wrong.** It says the machine serves
  one local model and the second roster model is too big. `evidence/roster-disk-mismatch.md` measured
  the disk: **two artifacts in the families the engine admits, small enough for this card, are present** —
  `cipher-omni` (LFM3-Omni-2B, 1,099,630,080 B) and `cipher-forge-distill` (LFM2.6B distill,
  1,563,669,920 B). The gate is not yet run: it needs the binding swapped and the engine restarted per
  model.

## The chain is bound to both services

`createHarnessService` accepts an `identityChain` and exposes `service.identityChain` and
`service.identityVersion()`. `localService` and `cloudService` each bind
`<CIPHER_HOME>/state/identity/chain.jsonl`.

**Binding it writes nothing.** The chain is append-only and only writes when a change is appended, so
constructing the service does not touch the operator's home. An unbound service reports **no identity**
rather than inventing one.

The harness contract suite is unchanged at **174 of 174**.
