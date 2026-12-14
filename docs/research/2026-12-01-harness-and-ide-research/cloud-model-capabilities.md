# Cloud Model Capabilities mapped to Measurable Harness Behaviour

**Status:** RESEARCHED 2026-12-02. Primary sources only. Every number below is quoted from the vendor's own model card or release post; every claim of ours is marked as such and is **not** yet measured on our instrument.

**Scope correction that matters for the architecture:** neither model in this brief is a *local* candidate on nomad's hardware. Kimi K3.1 Pro is a 2.8T-total / 104B-activated MoE. MiniMax M3.1 Flash is a multimodal MoE with a 1M-token context published in mxfp8. On a GTX 1060 6GB with 16GB RAM they are **the cloud tier of our harness**. The local tier stays our own GGUF models on Covert Engine. This is a hardware fact, and it is the strongest argument for the operator's "distinct cloud tab inside Cipher Platform, driven by our own harness" instruction.

---

## 1. MiniMax M3.1 Flash

### 1.1 Exact identifiers and licence

| item | value | state |
|---|---|---|
| model repo | `MiniMaxAI/MiniMax-M3.1-Flash` | VERIFIED |
| licence tag | `minimax-community` (custom, not an OSI identifier) | VERIFIED |
| official release post | https://www.minimax.io/blog/minimax-m31f (2026-10-19) | VERIFIED |
| official code page | https://code.minimax.io/tools/m3.1-flash | VERIFIED (title only) |
| paper | arXiv 2606.13392 | VERIFIED (model card) |
| hosted API model id | not confirmed from an official API model list | **UNVERIFIED - do not hard-code** |

### 1.2 Architecture (official)

Native multimodal MoE (`minimax_m3_vl`), text / image / video input, **1M-token context**. Three changes over M3: sparse attention throughout (the first three full-attention layers replaced), quantization-aware training over routed experts and attention paths, and **DSpark** speculative decoding replacing the earlier EAGLE-like MTP approach. The draft head ships with the release.

### 1.3 Measured strengths (vendor table, MiniMax M3.1 Flash column)

Automation-Bench v1.0.6 **62.8**; BankerToolBench **76.2**; CyberGym 82.2; OSWorld 2.0 61.7; DeepSWE v1.1 73.7; NL2Repo-Bench 61.2; LOCA-Bench 256K 60.3; BabyVision with tools 91.0; CharXiv RQ 82.5; GDP.pdf AA 20.8; HLE without tools 43.4.

### 1.4 Measured weaknesses (same table)

- **Terminal-Bench 4.0: 38.1** - below DeepSeek V4.1 Flash (42.3), far below Opus 5 (51.8).
- **SWE Refactor Bench: 23.0** - GLM-5.3 10.4, Opus 5 31.0. Weakest of the compared set on refactoring existing code.
- PostTrain Bench v1.1 39.3; Agents' Last Exam 29.6 (GPT-5.6 Sol 32.2); Terminal-Bench is also the weakest cell relative to its own peer group on the agentic-with-shell axis.

### 1.5 Harness mapping (measurable behaviour)

| harness behaviour | why this model | how we measure it |
|---|---|---|
| **Default tool-execution / automation role** | Automation-Bench 62.8 and BankerToolBench 76.2 lead its comparison set | **tool-call schema-validity rate** and **bounded tool-loop completion rate** on our own fixture suite |
| **Long-context reading role** | 1M context, LOCA-Bench 256K 60.3 | **context-utilisation at 256K**: answer a question whose answer sits at a known byte offset in a repo snapshot |
| **Computer-use / security-review role** | OSWorld 2.0 61.7, CyberGym 82.2 | offline audit tasks scored by a second model plus a deterministic check, never by this model alone |
| **Weakness patch - terminal** | Terminal-Bench 4.0 38.1 | the harness forbids open-ended terminal missions for this role: **<= 8 commands per mission, a pre-declared command plan, and a mandatory exit-code check after every command**. An unchecked command is a harness error, not a model result. Measured as **terminal mission success with verified exit codes** |
| **Weakness patch - refactor** | SWE Refactor Bench 23.0 | every refactor request is scoped to a named file list and a named test command; measured as **contract-test pass rate on scoped diffs** |
| **Never the judge** | Agents' Last Exam 29.6, PostTrain 39.3 | the judging role is a separate arm; a model may not score itself |
| **Speed instrumentation** | DSpark speculative decoding is part of the release | every turn records TTFT and tok/s for the exact serving path. Speed comparisons are only valid inside one session (the operator's A B A B rule) |

---

## 2. Kimi K3.1 Pro

### 2.1 Exact identifiers and licence

| item | value | state |
|---|---|---|
| model repo | `moonshotai/Kimi-K3.1-Pro` | VERIFIED |
| licence tag | `kimi-k3.1-pro` (custom) | VERIFIED |
| official release post | https://www.kimi.com/en/blog/kimi-k3-1-pro | VERIFIED |
| NVIDIA NIM | `moonshotai/kimi-k3.1-pro`, vendor id `kimi-k3.1-pro`, release 11/04/2026 | VERIFIED |
| sibling variant | **Kimi K3.1 Pro Highspeed**, 2-3x the speed of K3.1 Pro | VERIFIED |
| hosted API model id | not confirmed from the official API model list | **UNVERIFIED - do not hard-code** |

Moonshot describes K3.1 Pro as **open-weight**, with full weights released by Nov 4 2026, and states that cyber-related data was removed from both training stages for the open-weight release while general-purpose coding tasks were retained.

### 2.2 Architecture (official)

MoE, **2.8T total / 104B activated**, 93 layers (1 dense), 896 experts with 16 selected per token plus 2 shared, attention composition 69 KDA + 24 Gated DSA, attention hidden 7168, 96 heads, DSA index head dim 128, DSA index heads 32, DSA index top-k 2048, latent MoE dim 3584, per-expert hidden 3072, vocabulary 160K, **context 1 048 576**, vision encoder MoonViT-V2 (401M), MXFP4 weights / MXFP8 activations, modalities **Text and Image** (no video in the official spec).

### 2.3 Measured strengths (vendor table, Kimi K3.1 Pro max column)

**Terminal-Bench 4.0: 65.7** (Claude Opus 5.5 66.4, GPT-6 Astra 58.2, DeepSeek V4.1 Flash-1017 42.3, GLM-5.3 41.8). Kimi Code Bench 3.0 Long-horizon 61.2 (K3 55.95). SWE Marathon v1.1 51.7. DeepSWE v1.1 75.5. Agents' Last Exam 43.2. Automation-Bench-AA 73.3. HLE-Full with tools 70.0. BrowseComp 92.1. OSWorld V2.1 79.6. BenchCAD with tools 92.7. GDPval-AA v2.1 Elo 1846. OfficeQA Pro v2 64.4 (vendor-stated state of the art).

### 2.4 Measured weaknesses (same table)

- **Program Bench: 31.5** - Claude Opus 5.5 65.0, GPT-6 Astra 50.0. The clearest gap: whole-program generation from scratch lags frontier proprietary models badly.
- **Terminal-Bench-Science 0.1: 38.1** - Claude Opus 5.5 66.4, GPT-6 Astra 68.1.
- PostTrain Bench v1.2 36.5 (Opus 5.5 44.6). BenchCAD without tools 72.8.

### 2.5 Harness mapping (measurable behaviour)

| harness behaviour | why this model | how we measure it |
|---|---|---|
| **Primary terminal-mission role** | Terminal-Bench 4.0 **65.7 vs M3.1 Flash 38.1 on the identical instrument - a 27.6 point gap** | terminal mission success rate with real exit codes. This single contrast is the load-bearing proof that a model-shaped harness is worth building |
| **Primary long-horizon agentic role** | Kimi Code Bench 3.0 Long-horizon 61.2, Agents' Last Exam 43.2, Automation-Bench-AA 73.3 | multi-round mission completion; **tool-recovery rate** (retries a failed tool instead of abandoning) |
| **Existing-code role** | SWE Marathon 51.7, DeepSWE 75.5, Program Bench 31.5 | route extend / review / debug here, never "write the whole program from a one-line spec" |
| **Weakness patch - scientific** | Terminal-Bench-Science 38.1 | never the sole author of an experiment or numeric proof; an **executable recomputation gate** is required (the harness reruns the computation and compares). Measured as science-task pass with independent recomputation |
| **Latency tier** | Highspeed variant at 2-3x | every turn records which variant served it; speed claims are only valid A B A B in one session |
| **Screenshot-grounded work** | Text+Image input | the "own computer" surface can send the workstation image; measured as **screenshot-grounded task success** (the model must name the window it is looking at) |

---

## 3. Cross-model harness rules derived from the above

1. **Role assignment is measured, never assumed.** A vendor table justifies a hypothesis to test on our instrument; it never promotes a model into a role.
2. **Weaknesses are patched structurally, not by prompting.** Our own history says a constraint added to a prompt can prime the behaviour it forbids, and that the correct repair belongs in orchestration. So "M3.1 Flash is weak at terminals" becomes a bounded command budget in the harness, not an extra sentence in the prompt.
3. **Every turn is recorded raw**: model id, variant, role, every tool call with arguments and outcome, TTFT, tok/s, token counts, exit codes, approval events, and the receipt id. A later grader must be able to re-score without re-running.
4. **A model that fails its role check is demoted, not argued with.** The role table is regenerated from the last scored run.
5. **One instrument, many arms.** Local models and cloud models run the same harness, the same context contract, the same approval matrix, the same evidence format - that is what makes the closed loop real.

---

## 4. Licence and supply findings (operator-relevant)

- Both models ship **custom licences** (`minimax-community`, `kimi-k3.1-pro`), not OSI-approved open source. We consume them as hosted APIs, so no weight redistribution is needed - but the licence text must be read before any redistribution, embedding or commercial packaging. Full licence texts were **not fetched** in this pass.
- Neither model has a confirmed free route on nomad's own provider path. Under the standing "no paid or subscription services" rule they belong in the **cloud tab**, never in the local default path.
- Kimi K3.1 Pro at 2.8T/104B-active is far outside the local tier. M3.1 Flash is not a 6GB local candidate either. **The local tier remains our own GGUF models** - this is the clearest possible boundary for the harness design.

## 5. What is NOT established

- Hosted API model identifiers for both models - **UNVERIFIED**, do not hard-code.
- The exact terms of either custom licence - not fetched.
- Any statement about how these models perform *in our harness*. All role assignments above are **hypotheses with a named measurement**, not results.
- Whether either is reachable on nomad's provider route without a paid subscription - not checked; a credential check is a separate authorisation.
