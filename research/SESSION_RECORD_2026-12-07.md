# Session record — model lineup research, 2026-12-07

**Purpose:** durable state so nothing is lost. Written at the owner's instruction
("save everything what we've done so far so we don't forget").

**D107 erratum:** the LFM commercial-use threshold is **not exceeding US$10M annual revenue**, including
exactly US$10M. Commercial use above that threshold is not licensed. The earlier “below $10,000,000”
summary below is superseded by the quoted licence clauses and this correction.

---

## 1. Owner decisions this session

| decision | status |
|---|---|
| DeepSeek coder (DeepSeek-Coder-V2-Lite) | **APPROVED** |
| "the G" (gpt-oss / Gemma — ambiguous, to confirm) | **APPROVED** |
| Uncensored Gemma (Gemma4-12B-QAT-Uncensored-HauhauCS) | **APPROVED** |
| The rest of the lineup | **NOT APPROVED** |

## 2. Owner directives issued at the end of the session

1. **The research was too shallow.** Verbatim: "You did very base level research try again",
   "this is still base level research", "I do not approve of everything",
   "I'm not satisfied with this shallow level of research you did". Scope must go far wider.
2. **Qwen is back on the table — conditionally.** Verbatim: "I'll put Quinn back on the table but it
   better be a damn good fucking Quinn model". The standing no-Qwen exclusion is **lifted**, with a
   quality bar. Every Qwen-derived candidate must be flagged as such.
3. **He asked about his own North Mini Code model** ("What about my N mini code model"). It lives at
   E:\models\north-mini-code (9.99 GB, UD-Q2_K_XL) under a RED gate — metadata only, weights never read.
4. **He says a GLM model fits** ("there's a GLM model that fits too"). The first pass found only
   GLM-5.3-Flash at ~146 GB, which does not fit. A smaller GLM must be found.
5. **He asked whether any MiniMax variants exist** ("is there any mini Max variants").
   llama.dll registers the string minimax-m3, so the runtime can load one.
6. **He wants newer DeepSeek coder variants**, and notes V2-Lite is a community variant rather than a
   new release. Community derivatives of V2-Lite must be searched.
7. **Save everything** so the work is not lost.

## 3. Verified machine budget (MEASURED, this session)

- GPU GTX 1060, 6,144 MiB. 3,991 MiB in use with the E4B resident.
- Engine plan for that model: 2,884 MiB weights + 259 MiB state = 3,143 MiB.
- **Runtime overhead above plan ~848 MiB → plan with 850 MiB.** Usable for weights + KV: **5,294 MiB**.
- RAM 15.93 GiB total, **8.34 GiB free** at measurement (the earlier 3.8 GB figure is stale).
- Cold start of a 5 GB model: **2.3–4.1 minutes**. One warm slot. Second concurrent chat → 503 ENGINE_BUSY.
- Disk: C: 2.92 GB free · E: 85.44 GB · L: 20.25 GB. **Downloads go to E: or L:.**

## 4. Runtime facts read from source (commit de73796 — NOT the shipped binary)

- **Arch gate** — llama.rs:600, one matches!: "lfm3" | "lfm2" | "qwen2" | "qwen35" | "gemma4",
  else MODEL_UNSUPPORTED.
- **Thinking** qualified for qwen35 and gemma4 only.
- **Prompt rendering** — gemma4 has its own renderer; every other family goes through
  llama_chat_apply_template, which does NOT evaluate Jinja and falls back to ChatML. Non-ChatML
  families need a byte-exact renderer or they answer badly and silently.
- **--cpu-tensor is a SUBSTRING match on tensor names** (gguf.rs plan_placement). So
  --cpu-tensor exps pins expert tensors to CPU while attention stays on GPU. **The MoE configuration.**
- **--no-swa-full** cuts Gemma 4 12B KV from **2,688 MiB to 448 MiB** at ctx 8192 (main.rs).
- **No --mmproj flag** → no vision or audio through r7, although mtmd.dll ships the projectors.
- **No sampling parameters** (unknown parameters refused); **no flash-attn flag**;
  **no draft-model / speculative-decoding flag**.
- **r7 cannot be patched** — its CERTIFICATION.json names source_head de73796, which does not build
  the shipped binary.

## 5. Architectures registered in llama.dll (string scan, MEASURED)

PRESENT: granite, granitehybrid, granitemoe, graniteswitch, granite, gpt-oss, lfm2, lfm2moe, lfm3,
deepseek2, deepseek4, deepseek41, bailingmoe3, minicpm, minicpm5, dots1, seed_oss, ernie4_5, hunyuan,
falcon-h1, qwen35, qwen35moe, paddleocr, mamba2, jamba, smallthinker, arcee, apertus, phi3, phi4,
smollm3, olmo2, exaone4, mistral4, glm5, glm5-next, llama4, internlm2, cohere2, plamo3, stablelm2,
rwkv6, prism, engram, maion-coder, kda, jais2, minimax-m3, falcon3, clip.

ABSENT: lfm3moe, granite4, minicpm5_moe, inkling2_loop, whisper, kokoro.
NOT TESTED: longcat-flash-sparse, k2_horizon, nemotron_h_moe, nomic-bert-moe, ernie5_5.

**The shallow-research failure:** the first pass queried roughly thirty repos and a dozen search
terms. It never searched GLM, MiniMax, Kimi, Yi, Baichuan, InternLM, StepFun, Spark, TeleChat, XVERSE,
Orion, CodeLlama, StarCoder, OpenCoder, Magicoder, WizardCoder, or most of the architectures listed
above. That is the gap the owner is holding this session accountable for.

## 6. What is on disk (verified byte-exact this session)

| file | bytes | source repo | licence |
|---|---|---|---|
| gemma4-12b\gemma4-v2-Q3_K_M.gguf | 6,087,086,624 | yuxinlu1/gemma-4-12B-agentic-fable5-composer2.5-v2-3.5x-tau2-GGUF | apache-2.0 |
| gemma4-12b\Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf | 7,381,381,760 | HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced | gemma |
| gemma4-12b\mmproj-Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-BF16.gguf | 175,115,264 | same | gemma |
| gemma4-12b\gemma-4-12b-it-qat-q4_0.gguf | 6,975,879,296 | google/gemma-4-12b-it-qat-q4_0-gguf | apache-2.0 |
| gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf | 5,335,289,696 | certified, serving | — |
| gemma4-e4b\gemma-4-E4B-it-mmproj-BF16.gguf | 991,552,000 | — | — |
| lfm3-omni-2b\LFM3-Omni-2B-Q4_K_M.gguf | 1,099,630,080 | — | LFM Open License |
| lfm3-omni-2b\mmproj-LFM3-Omni-2B-Q4_K_M.gguf | 291,586,720 | — | LFM Open License |
| north-mini-code\North-Mini-Code-1.0-UD-Q2_K_XL.gguf | 9,994,508,... | — | RED GATE |

**Corrections:** E:\models\deepseek-coder-v2-lite is an EMPTY DIRECTORY (no weights).
mini-coder-4b-Q8, deepseek-coder-1.3b-instruct and lfm3-1.7b hold only configs/tokenizers/cache stubs.
lfm2.5-2.6b-qad-q4_0 and aide-house are empty. **No full-file SHA-256 exists for any 12B model** —
only a 16 MiB prefix digest.

## 7. Licences read from primary source

- **apache-2.0** — yuxinlu1 12B agentic + coder, google QAT 12B, gpt-oss-20b, granite vision/speech.
- **LFM Open License v1.0** (read verbatim) — commercial use licensed **only below $10,000,000 annual
  revenue**; above the Threshold commercial use "is not licensed under this Agreement". Applies to
  every LiquidAI model.
- **gemma** — HauhauCS uncensored 12B. Terms **NOT read**.
- **deepseek-license** — DeepSeek-Coder-V2-Lite. Model card says the series "supports commercial
  use". Full licence **NOT read**.

## 8. Evidence files

    research/LINEUP_2026-12-07.md               the first lineup (partly approved, partly rejected)
    research/SESSION_RECORD_2026-12-07.md       this record
    research/lineup-verify-2026-12-07.json      30 repos: licence, base, arch, ctx, base config, sizes
    research/fit-arithmetic-2026-12-07.json     derived KV and placement arithmetic
    research/moe-sweep-2026-12-07.json          MoE discovery sweep
    research/moe-verify-2026-12-07.json         16 MoE repos
    research/hf-sweep-2026-12-07.json           2,084 GGUF repos
    scripts/gguf-kv.mjs, gguf-kv-one.mjs        GGUF v3 metadata readers
    scripts/lineup-verify.ps1, fit-arithmetic.ps1, moe-sweep.ps1, moe-verify.ps1

**ModelScope** verified real and complete for three repos; the earlier "0 .gguf files" was our own
wrong filter (ModelScope types files as blob, not file).

## 9. Open work

1. Wide re-sweep across **every** registered architecture and every major lab family.
2. Find a **GLM** model that fits; find any **MiniMax** variant; assess **North Mini Code**.
3. Find **newer / community DeepSeek coder** variants.
4. Re-evaluate **Qwen** candidates against the owner's quality bar.
5. The Slot A vs Slot C throughput measurement still needs the warm slot — **owner's call**.
