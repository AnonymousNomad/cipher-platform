# Phase 7 — Cloud

**Status: PLANNED. Not authorised to build.**

## Purpose

The owner's AMD token plan, his NVIDIA API account and his MiniMax subscription behind **one**
adapter, driven by the same harness, emitting the same evidence as a local turn.

## Entry gate

The local evidence schema exists (Phase 5). A cloud turn that emits a different schema means the
loop is not closed and nothing compounds. Also: **re-check the official terms at entry** — they have
already changed once (see `research/q13`).

## Work items

1. **One adapter interface** over the three providers. Credentials by **variable name only**; never
   a value, never logged, never hashed, never stored by this project.
2. **Rate limit as a typed state** with a retry-after, surfaced in the UI. A 429 is an answer, not a
   model failure. This session already hit a real one from a local NVIDIA compatibility proxy.
3. **Cache-aware prefix handling.** Prompt caching is billed at a fraction of input, so the prefix
   discipline from `research/q02` is a cost control here as well as a speed control.
4. **Cloud identity binding** in the dossier: a cloud model has no artifact to hash, so its identity
   is provider + model identifier + endpoint + date.
5. **Bidirectional delegation**: a local model may delegate a bounded subtask to a cloud model and
   vice versa, under the same approval matrix, with the delegation receipt naming the other side and
   carrying its hashes. Gap **G6**.
6. **Same evidence schema, same UI.** Gap **G12**, severity critical.

## Exit gate

**Each provider answers through the same interface and emits the same evidence schema as a local
turn, in the same UI — and no key value is ever read or logged.** The second half is a test, not an
assertion.

## What not to do

- Do not make cloud the default path. Local is the default; cloud is a tab.
- Do not hard-code a hosted model identifier. The brief records them as UNVERIFIED.
- Do not treat a free tier as unlimited. NVIDIA's free tier is 40 RPM with no per-token billing.
- Do not quote a third-party tracker's figure as a term. The official page is the term.

## Risks

| risk | why it matters |
|---|---|
| the two paths diverge anywhere but execution | the loop is not closed and nothing compounds |
| a key value reaches an evidence file | a credential leak in a receipt |
| a 429 is reported as a model failure | a model is wrongly marked unqualified |
| the licence texts were never fetched | redistribution or commercial packaging would be unlicensed |

## Skills used

`harness-driven-cloud-surface`, `cross-model-delegation`, `dossier-identity-and-env-key`,
`claim-and-evidence-discipline`
