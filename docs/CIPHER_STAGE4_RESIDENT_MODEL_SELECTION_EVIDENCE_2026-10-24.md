# CIPHER — STAGE 4 EVIDENCE: RESIDENT MODEL SELECTION (BLOCKED)

Date: 2026-10-24
Worker: GLM / ZCode
Start SHA: `c8e97230d6fa9c806c1fe023b23c5165f1cd9ee1` (main, clean — verified)
Directive history: original Stage 4 directive → **SUPERSEDED** (same day) → Qwen resident-model addendum → Workstation-Grounded Truth addendum.

VERDICT AT CLOSE: **`CIPHER_STAGE4_RESIDENT_MODEL_BLOCKED`** — exact blocker in §7.

---

## 1. Superseded-directive handling (inventory of what it caused)

| Item | Disposition |
|---|---|
| Granite 4.2 3B Q4_K_M download | STOPPED at 271,978,496 B (partial); recorded; proven unreferenced; **removed** with its empty directory |
| Hash computations of pre-existing artifacts | recorded (no side effects) |
| One temporary certified-engine load probe (Qwen3.5-4B) | process killed; **no configuration or runtime changed** |
| Benchmark battery build | superseded scope, then extended per new directives |
| Pre-existing models | **untouched** (LFM2.5-2.6B official + uncensored, Qwen3.5-4B, 1.2B binding) |

## 2. Candidate artifact identities (all measured)

| Artifact | Path | Bytes | SHA-256 | Certified-engine verdict |
|---|---|---|---|---|
| LFM2.5-2.6B-Q4_K_M (official) | `L:\models\lfm25_gguf\LFM2.5-2.6B-Q4_K_M.gguf` | 1,674,455,040 | `02a8b7e17487d326e46d68ce0ba24211e1b80a14c4cd0597fa73c1cd697f52ed` | loads (lfm2) |
| **LFM2.5-2.6B-Uncensored-Q4_K_M** | `E:\models\LFM2.5-2.6B-Uncensored-Q4_K_M.gguf` | 1,674,454,432 | `924ea2c3e03c60d10ebf255cfb00bc93eeecf8ea7bb791250c84f1dbf3cc0034` | loads (lfm2) |
| Qwen3.5-4B-Q4_K_M (official) | `E:\models\qwen3.5-4b\Qwen_Qwen3.5-4B-Q4_K_M.gguf` | 3,013,027,808 | `13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983` | **REFUSED** (qwen35) |
| **Qwen3.5-2B-Uncensored-HauhauCS-Aggressive-Q4_K_M** | `L:\models\qwen3.5-2b-uncensored\Qwen3.5-2B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` | 1,270,808,032 | `be3ccca13a9d1bc8b67165ea80bd103cd6151a37ad131183cc7ca388f78d9517` (matches HF LFS oid) | **REFUSED** (qwen35) |
| LFM2.5-1.2B-Instruct-Q8_0 (current binding) | `E:\models\lfm2.5-1.2b-instruct\LFM2.5-1.2B-Instruct-Q8_0.gguf` | (hash `f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a`) | — | loads (lfm2) — **production unchanged** |

Provenance (LFM uncensored): upstream `SC117/LFM2.5-2.6B-Uncensored` (base_model `LiquidAI/LFM2.5-2.6B`, LFM Open License v1.0); quant repo identified by exact hash match: `zaakirio/LFM2.5-2.6B-Uncensored-GGUF` → `LFM2.5-2.6B-Uncensored-Q4_K_M.gguf`. Tokenizer fetched from upstream (`L:\models\lfm2.5-2.6b-uncensored\tokenizer.json`, vocab 124,893). Download integrity note: the Qwen 2B GGUF required a clean re-download after a concurrent-writer corruption produced a full-size wrong-hash file — the hash gate caught it; recorded honestly.

## 3. LFM findings (battery on certified engine, 8K ctx, CPU, 8 threads)

**Uncensored 2.6B: 2/13.** Every response burned the full token budget inside `<think>` reasoning at 6–8 tok/s (64–88 s); answers truncated or never arrived; one grounding slip (invented timestamp). Attribution: the **official** LiquidAI 2.6B behaves identically (220-token think, finish=length), and the same GGUF over-thinks on llama.cpp b11829 with its own embedded template (`reasoning_content` never terminates at 600 tokens) — the behavior is a property of the LFM2.5-2.6B model family, not the uncensored fine-tune, the tokenizer, or the certified engine's template. Explicit anti-thinking system instructions are ignored.

**Current binding (1.2B Q8_0): 5/13** — fast direct answers (2–9 s), no thinking, exact long-context SHA preservation, but capability-weak (tool JSON, mesh detail, injection resistance fail at 1.2B scale). Production behavior across Stages 2–3 remains accepted.

Classification per addendum §15: **`RESIDENT_CANDIDATE_DEPRIORITIZED_ROLE_FIT`** — not "broken": the family reasons compulsively, which is wrong for the resident role.

## 4. Qwen challenger (addendum path)

`Qwen3.5-2B-Uncensored-HauhauCS-Aggressive-Q4_K_M` acquired (disk-discipline checklist followed; single-writer re-download after corruption; hash verified). **Certified-engine load test: `unsupported architecture family 'qwen35' (fail closed; supported: qwen2, lfm2)`** — identical to the Qwen3.5-4B result. Qwen3.5 cannot run on the certified engine at any size.

## 5. Workstation-Grounded Truth law (addendum 3) — status matrix

| Law | Status | Evidence |
|---|---|---|
| Truth precedence + reconcile primitive (no averaging) | **IMPLEMENTED + TESTED** | `src/workstation/v0/grounding.mjs`; `scripts/stage4-grounding-tests.mjs` 12/12 (SUPERSEDED/CONFIRMED/UNVERIFIED, no-averaging) |
| W1 stale memory vs live (reporting layer) | **IMPLEMENTED + TESTED** | workers chat intent annotates superseded memories; battery W1 |
| W2 HEAD drift preflight | **IMPLEMENTED + TESTED** | `git.commit` refuses mutation against unrefreshable state; preflight attached to result; battery W2 + grounding test |
| W3 ownership drift | **IMPLEMENTED + TESTED** (Stage 3) | live assignment gate; stage3 battery 35/35 |
| W4 capability drift | **PARTIAL** | awareness marks UNAVAILABLE; no mutation-blocking preflight on capability state |
| W5 resource drift preflight | **PARTIAL** | Resource Admission governs model loads (Stage 2, admission-gated CLI); no general pre-invoke resource preflight |
| W6 failed fresh probe → UNKNOWN + last-known | **IMPLEMENTED + TESTED** | `grounding.lastKnown` (UNKNOWN + age + source); battery W6 |
| W7 false success → NOT_VERIFIED | **IMPLEMENTED + TESTED** | `git.commit` post-verification (VERIFIED/NOT_VERIFIED vs HEAD movement; no-op commit = honest failure); battery W7 |
| W8 restart refresh | **PARTIAL** | daemon boot re-probes engine/mesh live; no dedicated mission-state refresh gate |
| W9 worker-report mismatch | **IMPLEMENTED + TESTED** | `grounding.reconcileWorkerReport` (CONFIRMED/MISMATCH/UNVERIFIABLE); battery W9 |
| Battery W1–W9 adversarial classes | **IMPLEMENTED** | `scripts/stage4-battery.mjs` (9 tests; runnable against any admitted candidate) |

Architecture statement preserved in `grounding.mjs` header (implementation text, not marketing).

## 6. Regressions (all green)

stage3-assignment-tests **35/35** · s3-regression **72/72** · engine lib **34/34** · grounding tests **12/12** · daemon recycled with all changes; workers journey + W1 reconciliation verified live; production binding **unchanged** (1.2B; all candidate tests ran on bench port 8799).

## 7. BLOCKER (exact)

**No candidate authorized by the Stage 4 directives can be bound as Cipher's resident model on the certified runtime.**

- The certified engine — the only permitted resident-inference path (binary-hash gate, Stage 3 evidence) — fail-closes on every Qwen3.5 artifact: `unsupported architecture family 'qwen35' (fail closed; supported: qwen2, lfm2)`. Empirically proven for both the authorized 2B (hash-verified artifact) and the 4B.
- The LFM2.5-2.6B family (official and uncensored) loads but is role-fit rejected: compulsory reasoning traces make every response 70–110 s+ (or never completing) on the certified runtime, instruction-resistant to suppression. `RESIDENT_CANDIDATE_DEPRIORITIZED_ROLE_FIT`.
- The current binding (LFM2.5-1.2B Q8_0) remains production-bound and operational.

**Operator decision required (any one resolves the blocker):**
(a) authorize extending the certified engine with `qwen35` architecture support + re-certification (touches the frozen certified artifact — outside worker authority);
(b) authorize a `qwen2`-architecture uncensored candidate (runs on the certified engine as-is; would be a directive amendment since the named candidates are qwen35);
(c) accept the current 1.2B binding and close Stage 4 as KEEP-INCUMBENT.

## 8. Final state

Changes this phase: grounding layer (new), git commit preflight/verification, router W1 reconciliation, stage4 battery + grounding tests, evidence docs. Committed at the SHA recorded in the closing report; worktree clean.
