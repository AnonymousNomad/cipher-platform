# AMD Token Lab / DeepSeek-V4.1-Flash — live proof (2026-12-21 03:29 UTC / 21:29 local 2026-12-20)

## What was asked
Owner: add the AMD Token Lab endpoint configured inside MiniMax Code as another model provider because it has DeepSeek-V4.1-Flash (fast replies, useful cloud test model).

## What the record already had (verified before touching anything)
- src/cloud/providers.mjs declares `amd-token-plan` (https://api.tokenlab.amd.com/v1, CIPHER_CLOUD_AMD_PLAN_KEY, AMD_POINTS) and `amd-token-plan2` (same base URL, CIPHER_CLOUD_AMD_PLAN2_KEY). Both are slot declarations only - no socket is opened by that module.
- Operator state E:\CipherHome\state\cloud\providers.json: amd-token-plan enabled=true, ceiling 200000 tokens, set 2026-12-18. amd-token-plan2 disabled, no credential present.
- Discovery receipt 2026-12-19: amd-token-plan CATALOGUE_READ count=11: Clef, d3, d3-flash, DeepSeek-V4.1-Flash, DeepSeek-V4-Flash, Gemma-4-31B-IT, MiniCPM5-2B, MiniCPM-V-4.7-1B, MiniCPM-V-4.7-35B-A3B, Qwen3.8-27B, Qwen4-35B-A3B.
- Mission receipt 2026-12-18T16:53:12Z on cloud:amd-token-plan / DeepSeek-V4.1-Flash: COMPLETE, REAL_MODEL_RESULT, usage 1144+34 tokens, cost_state NOT_REPORTED (RATE_NOT_VERIFIED).
Conclusion: the AMD provider is NOT missing; it is declared, enabled, credentialed and had already answered once.

## Live proof re-run (this turn, via the product route)
- POST http://127.0.0.1:8741/api/cloud/mission (operator bearer) body { provider: "amd-token-plan", model: "DeepSeek-V4.1-Flash", objective: "Reply with exactly one word: pong", acceptance_criteria: ["A reply text is returned"] }
- Result: 2472 ms, ok=true, run.ok=true, steps=1, text="pong".
- New receipt appended: 37 lines now in E:\CipherHome\state\cloud\receipts.jsonl; last line: kind=mission provider=cloud:amd-token-plan model=DeepSeek-V4.1-Flash model_result=REAL_MODEL_RESULT status=COMPLETE at=2026-12-21T03:29:10Z cost=NOT_REPORTED.

## What is still missing for the owner request (the real work)
1. Composer CLOUD MODELS list is read-only today: rows are listed (from /api/cloud/state discovery) but a click does not select a cloud model nor run a cloud mission.
2. Cloud tab (02 CLOUD) has a free-text MODEL input only - nothing offers the discovered AMD catalogue (DeepSeek-V4.1-Flash etc.) for selection.
3. The cloud-state route is cold-slow (~3.2 s first call, ~40-110 ms warm; evidence/cloud-state-spaced-timing-20261221.txt) - acceptable, but the composer loads it lazily; the tab polls every 10 s.
4. DPAPI key vault (owner GO, D181) not built.

## Evidence files
- evidence/cloud-state-spaced-timing-20261221.txt (route timing: 3343 ms cold then 112/106/112/113/194 ms at 6 s spacing)
- this file
