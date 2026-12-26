# R11 model inventory — measured 2026-12-18 (Q1)

**Source:** `scripts/r11-inventory-scan.mjs` → `evidence/r11-model-inventory-20261218.json` (folder scan of E:/models with artefacts and docs; registry import of `src/models/registry.mjs`; cloud discovery receipts `E:/CipherHome/state/cloud/receipts.jsonl`, 2026-12-18T16:50Z). Status: **measured**; candidate classification is a draft for Q2.

## Local — E:/models: 20 folders; 7 hold model artefacts

| folder | artefacts (MB) | notes |
|---|---|---|
| gemma4-e4b | gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf 5088; mmproj 946 | resident `cipher` (D91 serving revision); registry file present |
| gemma4-12b | Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf 7039; mmproj 167 | registry `gemma4-12b-hauhaucs` present; registry `cipher-deep` expects gemma4-v2-Q3_K_M.gguf which is NOT on disk |
| qwen4-35b-a3b | shard1 16417; shard2 10987 | shard 1 SHA-256 MISMATCH (qwen4-download-verification-20261218.json); qwen4exp bridge not started |
| north-mini-code | North-Mini-Code-1.0-UD-Q2_K_XL.gguf 9995 | registry present |
| lfm2-2.6b-distill | LFM-2.6B-…Distilled.i1-Q4_K_M.gguf 1491 | registry `cipher-forge-distill` present |
| lfm3-omni-2b | LFM3-Omni-2B-Q4_K_M.gguf 1049; mmproj 278 | registry `cipher-omni` present |
| lfm2.5-1.2b-instruct | LFM2.5-1.2B-Instruct-Q8_0.gguf 433 | registry `lfm25-recovery` present |

**Empty folders (0 files):** aide-house, deepseek-coder-v2-lite, lfm2.5-2.6b-qad-q4_0, runtime.

**Metadata / fragments only (no model artefact):** deepseek-coder-1.3b-instruct (config/tokenizer/LICENSE), deepseek-r1-distill-qwen-1.5b (same), lfm2.5-230m-hf (config/tokenizer), lfm3-1.7b (chat_template.jinja), lfm2.5-thinking (scripts/traces + verify json), mini-coder-4b-Q8 (.cache only), edge-lab (4 files), house-model (1,439 files — training repo: base-hf-ricdomolm, cipher_base, fable5, lfm25_gguf, venv-train), official (one covert-verify json).

**Loose E:/models files:** Phi-3-mini…gguf.aria2, Qwen2.5-Coder-3B…gguf.aria2 (partial downloads), verify jsons.

## Registry vs disk (src/models/registry.mjs — 37 entries: 35 local, 2 cloud)

- **Local declared files present (7):** cipher, cipher-forge-distill, cipher-omni, lfm25-recovery, north-mini-code, internvl3-2b, gemma4-12b-hauhaucs.
- **Local declared files missing: 22** (e.g. cipher-deep → gemma4-v2-Q3_K_M.gguf; cipher-forge → Qwen_Qwen3.5-4B-Q4_K_M.gguf; qwen25-coder-3b; lfm3-1.7b; deepseek-coder-v2-lite; lfm25-2.6b-official/uncensored; gemma4-e4b-stock; gemma4-12b-official; phi3-mini; …). Entries with no file: 6.
- Finding: the registry and the disk disagree (22 missing) — reconcile in Q1/Q2 before qualifying anything.

## Cloud — 3 discovery receipts, 55 models

- **minimax (11):** DeepSeek-Flash, MiniMax-M4, MiniMax-M3.1-Flash, MiniMax-M3, MiniMax-M2.7, MiniMax-M2.7-highspeed, MiniMax-M2.5, MiniMax-M2.5-highspeed, MiniMax-M2.1, MiniMax-M2.1-highspeed, MiniMax-M2.
- **nvidia (33):** bigcode/starcoder2-15b, fastino/gliner2-pii, google/gemma-3-12b-it, google/gemma-3-4b-it, minimaxai/minimax-m3.1-flash, moonshotai/kimi-k3.1-pro, nvidia/ai-synthetic-video-detector, nvidia/cosmos-reason2-8b, nvidia/embed-qa-4, nvidia/ising-calibration-1.5-31b, nvidia/llama-3.1-nemoguard-8b-topic-control, nvidia/llama-3.1-nemotron-safety-guard-8b-v3, nvidia/llama-3.2-nemoretriever-1b-vlm-embed-v1, nvidia/llama-3.2-nv-embedqa-1b-v1, nvidia/nemotron-3-nano-omni-30b-a3b-reasoning, nvidia/nemotron-3-ultra-550b-a55b, nvidia/nemotron-3.5-bolt-e4b, nvidia/nemotron-3.5-decision-8b, nvidia/nemotron-3.5-embed-1b, nvidia/nemotron-3.5-embed-8b, nvidia/nemotron-3.5-lightning-30b-a3b, nvidia/nemotron-3.5-super-vl-120b-a12b, nvidia/nv-embedqa-mistral-7b-v2, nvidia/nvclip, nvidia/riva-translate-4b-instruct-v2, perplexity-ai/pplx-decider-v1.3, poolside/laguna-xs-2.1, **qwen/qwen4-35b-a3b**, snowflake/arctic-embed-l, stepfun-ai/step-5-preview, thinkingmachines/inkling-2-mini, thinkingmachines/inkling-2-small, z-ai/glm-5.3-flash.
- **amd-token-plan (11):** Clef, d3, d3-flash, DeepSeek-V4.1-Flash, DeepSeek-V4-Flash, Gemma-4-31B-IT, MiniCPM5-2B, MiniCPM-V-4.7-1B, MiniCPM-V-4.7-35B-A3B, Qwen3.8-27B, Qwen4-35B-A3B.

## Draft classification (confirm in Q2)

- **Local candidates:** gemma4-e4b (resident, small), gemma4-12b (HauhauCS), qwen4-35b-a3b (blocked: shard/bridge), north-mini-code, lfm2-2.6b-distill, lfm3-omni-2b, lfm2.5-1.2b-instruct.
- **Cloud chat/agent candidates (sample across slots):** minimax — DeepSeek-Flash, MiniMax-M4, MiniMax-M3.1-Flash; nvidia — moonshotai/kimi-k3.1-pro, minimaxai/minimax-m3.1-flash, qwen/qwen4-35b-a3b, z-ai/glm-5.3-flash, stepfun-ai/step-5-preview, google/gemma-3-12b-it; amd — Qwen4-35B-A3B, Qwen3.8-27B, DeepSeek-V4.1-Flash, Gemma-4-31B-IT.
- **Not chat/agent (classify out):** embed/PII/video-detector/nvclip/embedqa/nemoretriever, nemoguard/safety-guard, riva-translate, decision models, etc.

## Findings

1. Only **7 real local artefacts** on disk (several with vision mmproj files); most folders are empty or metadata-only.
2. **22 registry-declared local files are missing** — registry-disk reconciliation is a prerequisite for qualification.
3. **Qwen4 not usable yet** (shard 1 SHA mismatch, bridge not started); E: free ≈ 9.6 GB — a 17 GB re-fetch has a space constraint and needs a destination decision.
4. Cloud side is rich: 55 models, including qwen/qwen4-35b-a3b on NVIDIA (receipt evidence).

## Registry reconciliation (evidence/r11-registry-reconciliation-20261218.json)

- Registry total 37: 35 local, 2 cloud.
- **Local present (7):** cipher, cipher-forge-distill, cipher-omni, lfm25-recovery, north-mini-code, internvl3-2b, gemma4-12b-hauhaucs.
- **Local missing on disk (22):** cipher-deep, cipher-forge, qwen25-coder-3b, lfm3-1.7b, glm4-9b-0414, deepseek-coder-v2-lite, lfm25-2.6b-official, lfm25-2.6b-uncensored, qwen35-2b-uncensored, smollm2-360m, qwen25-coder-1.5b, qwen25-coder-0.5b, lfm25-thinking, lfm25-qad, mini-coder-4b-q4, mini-coder-4b-q8, phi3-mini, qwen3-4b-minimax-m21-coder, qwen35-4b-q5, whiterabbitneo-v3-7b, gemma4-e4b-stock, gemma4-12b-official.
- **No file declared (6):** glm4-9b-0414-iq4xs, davidau-lfm25-8b-a1b, davidau-lfm25-24b-a2b, ministral-3-8b, deepseek-r1-distill-qwen-1.5b, deepseek-coder-1.3b.
- Consequence: only the present ids can enter the battery/qualification; the missing ones are either restore, re-download (destination/space decision) or retire from the registry (owner call where a download is implied).
