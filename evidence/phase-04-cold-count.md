# Phase 4 — gated cold prompt counting

Status: **IMPLEMENTED / TESTED / LIVE-VERIFIED**. Full-suite delta: **VERIFIED — ZERO FAILURE-SET DELTA**. Product commit: **NOT AUTHORIZED / NOT MADE**.

## What changed

- `E:/pc-manager/src/resident.mjs` attempts at most one bounded `maxTokens: 1` engine call per operator turn, and only when a cold model/home has no calibration and its raw estimate crosses the compaction checkpoint. Ordinary cold turns and warm model/home turns do not pay for a count call.
- A successful count is exact for the messages in that model-call step. It is never reused as the exact count for a later tool round. After compaction or trimming, the measured raw/token ratio calibrates the changed prompt estimate.
- The calibration store now persists **raw character estimate versus actual engine tokens**. Storing exact-versus-exact or calibrated-versus-actual would manufacture a false factor near 1.
- The shared `calibrationFactor` guard rejects extreme extrapolation ratios. An unchanged prompt still uses its exact count while the portable factor is `null`; changed context never inherits an unguarded ratio.
- `E:/pc-manager/src/engine/covert-client.mjs` preserves usage and timings on `THINKING_INCOMPLETE`, so a one-token thinking count can be an incomplete answer and still supply a valid prompt count.
- The turn receipt carries `cold_prompt_count`: attempted, measured, prompt tokens, completion tokens, latency, status and reason. The extra completion is not added to the answer output-token total.

## Feasibility evidence

| Measurement | Result |
|---|---|
| `max_tokens: 0` | HTTP 400 `INVALID_MAX_TOKENS`; rejected |
| Simple one-token call and identical control | HTTP 200 twice; 16 prompt tokens and 1 completion token each |
| Exact resident body, non-thinking | 2,045/2,045 and 2,044/2,044 in two runs |
| Exact resident body, thinking | 2,197/2,197 and 2,196/2,196 in two runs |
| Count-call latency in those runs | 9.585–10.507 seconds |
| 40,000-character control | 6,555 tokens: **not over context**; the first label was rejected |
| Corrected 70,000-character control | HTTP 400 `CONTEXT_EXCEEDED` in 188 ms, no usage; fallback is mandatory |

The exact-body measurement used a test-only `NODE_OPTIONS --import` interceptor. It preserved the real request unchanged, forced only the count request to one token, forwarded after count refusal, and recorded metadata only. Its local fake-engine contracts pass **3/3**. No message text, authorization value or generated reply text was recorded by that interceptor.

## Production live regression

The original 9,000-character cold-prompt case was rerun without the interceptor:

| Field | Cold turn | Warm turn |
|---|---:|---:|
| Raw estimate | 6,082 | 3,936 |
| Estimate used | **3,695 exact** | **2,393 calibrated** |
| Real engine prompt tokens | **3,695** | **2,526** |
| Calibration factor | 0.608 | 0.608 |
| Extra count attempted | yes | **no** |
| Compaction ran | **false** | false |
| Rot reached | **false** | false |
| Trimmed items | 0 | 0 |

The cold count took **19,373 ms**. This is why the implementation counts only at the checkpoint instead of taxing every cold turn. Both turns returned replies. The persisted calibration after the warm turn is raw **3,936 / actual 2,526**, not exact-versus-exact.

The live assessment passes **11/11** checks. Focused contracts pass **19/19**, including below-checkpoint avoidance, warm-calibration avoidance, refusal fallback, thinking-incomplete usage, later-tool-round isolation, and raw-pair persistence. The affected set passes **59/59**.

The first full-suite run found five added failures in three files. Their diffs showed that existing scripted fixtures had consumed the first real reply as the new bounded count response. Those fixtures now return a distinct one-token usage result without consuming the real script; the production gate was not changed to accommodate them. The completed final suite is **1,547 tests / 1,473 pass / 68 fail / 6 skipped**, with zero added, removed or cause-changed failures against the 1,539-test delegation baseline. Final process and listener inventories are empty.

## Limits and non-claims

- A one-token count is extra model generation and is not shown as answer text. It is explicitly receipted.
- Over-window prompts can refuse before producing usage, so the character-estimate fallback and fitting path remain necessary.
- This increment does not accept semantic Compact, prove a current compaction-token reduction, call a hosted reviewer, prove cloud parity, or wake the platform from a human voice.
- Semantic answer quality is not evaluated as a new acceptance claim in this increment.
- No `CIPHER_CLOUD_*` value was read, logged, hashed or stored. No tokenizer package was installed.
- `E:/pc-manager` remains deliberately uncommitted.

## Evidence

- `evidence/phase-04-zero-token-probe.json`
- `evidence/phase-04-one-token-probe.json`
- `evidence/phase-04-production-count-live.json` (includes the invalid 40,000-character over-context label; corrected by v2)
- `evidence/phase-04-production-count-live-v2.json`
- `evidence/phase-04-cold-count-live.json`
- `evidence/phase-04-cold-count-assessment.json`
- `evidence/phase-04-cold-count-focused.log`
- `evidence/phase-04-cold-count-affected.json`
- `evidence/full-suite-classification-after-cold-count.json` (first run: five added fixture failures)
- `evidence/full-suite-delta-after-cold-count.json` (first run)
- `evidence/full-suite-classification-after-cold-count-v2.json` (zero delta before the shared-guard edge case)
- `evidence/full-suite-delta-after-cold-count-v2.json`
- `evidence/full-suite-classification-after-cold-count-v3.json` (final)
- `evidence/full-suite-delta-after-cold-count-v3.json` (final)
