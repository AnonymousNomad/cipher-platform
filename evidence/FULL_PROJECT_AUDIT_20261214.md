# Cipher Platform — full top-to-bottom audit

Date: 2026-12-14. Status: **CORRECTED AUDIT / IMPLEMENTATION PAUSED.**

## 1. Why this audit replaces the earlier Monday evaluation

Nomad rejected the earlier Monday evaluation as incomplete. He was right. It omitted the model programme
and several carried requirements. The later D100 lineup inventory was itself only a first correction:
the canonical registry has **37 entries**, not merely the three rows in the certification store.

This audit reconciles the master goal, AGENT_NOTES, D01–D100, the phase evidence, the model registry,
the current repositories, and the public backup. It does not authorize implementation, downloads,
engine work, a model swap, or a release. An independent verifier was assigned the same evidence set;
its findings are integrated in the final section before this audit is presented for permission to continue.

## 2. Verified current baseline

| fact | current evidence | honest boundary |
|---|---|---|
| Product | clean at `c79b5f14ff6f1cef2031858e1677f6895bca2346` | Includes the D95 TPS fix and the other current product work |
| Public backup | `main` `54ccc2042246d9a87c157b6ca1138d334c873c50`; `planning` `25341127108078b4b5d6a010522a6f40daffcd3d` before this audit | Main is a one-commit clean snapshot; legacy secret-bearing branches/tags remain local |
| Engine repository | `59b3f76`, dirty with multiple lanes' modified/untracked work | D91 dossier builder work is present but not isolated or committed; no reset or bundled engine source is claimed |
| Latest full suite | **1,549 / 1,475 / 68 known fail / 6 skipped**, zero failure-set delta against 1,548 | Not all green; model assets and live-engine dependencies are visible in the failure set |
| Latest installed artifact | 881 files / 18,893,309 B, SHA-256 `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff` | Directory tree plus external dependencies, not a self-contained installer |
| Clean install / installed turn | **6/6** clean install and **20/20** installed assessment; real answer survives reload and daemon restart | Same host and external artifacts, not a fresh-machine or public-release proof |
| Serving evidence | accepted revision `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d`, authority `nomad`, MEASURED / matches_serving_model true | **role_qualification_count is 0**; this is not a lineup or role-promotion proof |
| Current install WIP | manifest validates **19 required dependencies**; manifest contracts **2/2** and certification-source contracts **2/2** | No orchestrated install run claimed; files remain uncommitted and work is paused |

## 3. The model programme — complete current registry reconciliation

### 3.1 Three rows in the certification store are not the whole model programme

`E:\CipherHome\state\model-certifications.json` has three tiers:

- `cipher`: Gemma-4 E4B ultra-uncensored-heretic Q4_K_M, certification battery **4/4**. D91 separately
  verifies accepted measured serving for this exact artifact, with **zero role qualifications**.
- `cipher-forge`: Qwen3.5-4B Q4_K_M, historical certification battery **4/4**. The declared artifact is
  **missing on disk**, so the current model-swap and r3n candidate checks fail. A historical battery is
  not a presently servable model.
- `cipher-omni`: LFM3-Omni-2B Q4_K_M, certification battery **4/4**. Phase 5 proves a real identity
  switch from E4B to this artifact. Its registry scope remains R7 text only; multimodal coverage is not
  established by that text certification.

### 3.2 Canonical registry count — measured in this audit

A fresh enumeration of `src/models/registry.mjs` against the live filesystem is preserved in
`evidence/model-registry-audit-20261214.json`:

| state | count |
|---|---:|
| present, size matches the declaration | **7** |
| present, size does not match the declaration | **2** |
| missing on disk | **20** |
| no file named / research or hosted route | **8** |
| **total** | **37** |

No digest was recomputed for this audit; byte presence is not qualification. Each entry's declared
`qualification_scope` and `runtime_scope` is preserved in the JSON rather than flattened into “qualified”.

### 3.3 Present with matching size — seven entries

1. **cipher (E4B)** — current measured resident; accepted D91 evidence, but no role qualification.
2. **cipher-deep** — Gemma-4 12B agentic Q3_K_M; declared **PRESENT_UNVERIFIED**, not the measured Slot A winner.
3. **cipher-forge-distill** — present, but declared **NOT_CERTIFIED / unsafe as agent brain**. It is not a
   substitute for the missing cipher-forge model.
4. **cipher-omni** — text-certified and used in the identity-switch proof; not full multimodal qualification.
5. **north-mini-code** — present at 10,480,001,120 B, but **PHASE_A_REAL_BLOCK_ONLY**, R7 dispatch/serving
   not implemented. Its RED gate remains; weights were not read.
6. **internvl3-2b** — present with its projector, with mixed declared V1/V2/V3/V4/V5 outcomes and CLI
   admission not wired in the registry. It is not a generally qualified vision organ.
7. **gemma4-12b-official** — present, **PRESENT_UNVERIFIED**, declared VRAM-unsuitable; not an accepted alternative.

### 3.4 Two size/record conflicts that must be corrected before use

- **gemma4-12b-hauhaucs** — registry declares 4,441,902,742 B and **TRUNCATED_NEVER_USE**, while the
  actual file is **7,381,381,760 B** and the 2026-12-07 session records that exact completed length and
  calls the older short completion line false. This is an owner-approved uncensored candidate, but the
  current registry still forbids it. **Do not load it or silently flip the flag.** Establish full-file
  identity and correct the stale record with evidence, then run placement/role/dossier qualification.
- **lfm25-recovery** — declared 1,246,253,888 B, actual 453,693,440 B. Historical qualification does
  not make the present artifact identical to the one measured before.

### 3.5 Missing or unresolved entries that matter to the approved programme

- **cipher-forge** — missing despite its historical certification; needs artifact recovery or a corrected record.
- **DeepSeek-Coder-V2-Lite** — owner-approved, but absent and **NOT_TESTED**; no download, renderer, role
  battery, licence completion or dossier acceptance exists.
- **“the G”** — the session explicitly records gpt-oss / Gemma ambiguity. It remains unresolved and must
  not be silently replaced by gpt-oss-20b or any Gemma.
- **glm4-9b-0414** — declared executed but not fully qualified; the declared C: artifact is absent. The
  session's “find a GLM” item therefore remains open.
- **gemma4-e4b-stock** — absent; an earlier claim that a stock E4B was available was wrong.
- **qwen25-coder-3b**, **lfm3-1.7b**, **lfm25-2.6b-official**, **lfm25-2.6b-uncensored**,
  **qwen35-2b-uncensored**, **smollm2-360m**, **qwen25-coder-1.5b**, **qwen25-coder-0.5b**,
  **lfm25-thinking**, **lfm25-qad**, **mini-coder-4b-q4**, **mini-coder-4b-q8**, **phi3-mini**,
  **qwen3-4b-minimax-m21-coder**, **qwen35-4b-q5**, **whiterabbitneo-v3-7b** — all absent. Historical
  roles remain records, not available local choices.
- **glm4-9b-0414-iq4xs**, **davidau-lfm25-8b-a1b**, **davidau-lfm25-24b-a2b**, **ministral-3-8b**,
  **deepseek-r1-distill-qwen-1.5b**, **deepseek-coder-1.3b** — unnamed/research entries, not candidates
  with an artifact to qualify.
- **minimax-m3.1-flash** and **kimi-k3.1-pro** — hosted routes only, not local candidates. Their hosted
  identifiers and live runs remain unverified.

### 3.6 Approved, proposed, and open research remain separate

Owner-approved in the 2026-12-07 session: DeepSeek-Coder-V2-Lite, the ambiguous “the G”, and the
12B HauhauCS uncensored model. Proposed but not approved: Slot A/C, LFM2.5-8B-A1B, Google QAT 12B and
other vision/audio candidates. North Mini Code, GLM, MiniMax variants, newer/community DeepSeek,
conditional Qwen quality review, and the wide architecture/lab re-sweep remain open. The first lineup
was partly approved; there is no final revised lineup.

## 4. Phase-by-phase truth, including what earlier summaries left out

### Phase 1 — baseline

**Done.** Planning corpus and evidence ledger exist. This audit is a correction to the record, not a new
baseline or a claim that every older “MET” means the entire phase's programme is finished.

### Phase 2 — model server

**Proven:** loopback/token auth, streaming, telemetry, killed-client governed receipt durability,
throughput at real platform depth, and loud device reporting.

**Still open:**
- Prefix reuse at real depth is **NOT ESTABLISHED**; the repeat prompt was not byte-identical and r7's
  `reused_tokens: 0` is not a reliable measurement.
- Warm-slot evidence covers readiness and exit verdicts, not an explicit statement that a client restart
  did or did not require a fresh prefill. Treat “warm restore” as **bounded**, not a complete slot-restore API.
- The i-quant-on-Pascal comparison is unresolved and requires measurement.
- The own-runtime D07 cutover benchmark remains separate governed work; it is not completed by r7 serving
  and is not reopened as backend research in this audit.
- Ledger appends are synchronous but not fsynced; process-death durability is proven, machine-crash
  durability is a separate accepted boundary.

### Phase 3 — Harness Sync and model qualification

**Proven:** dossier identity/read path, tamper refusal, adapter change on dossier change, onboarding
permission units, unknown-file start gate, serving labels, and D91 measured E4B evidence.

**Still open:**
- **No actual probe battery or L3 longitudinal scorer exists.** A permission can authorize a probe, but no
  executable battery was produced by that work.
- CPU pins remain in the engine producer/daemon. GPU placement cannot be scored honestly until those are
  removed and re-probed with a preserved owner/lane history.
- `fair-helix-v1.source.json` is missing; that battery cannot be reproduced. Real tool-call,
  long-context and placement batteries remain unmeasured.
- **role_qualification_count is 0** for the accepted resident. D91 is serving evidence, not role promotion.
- Scored probes still need explicit greedy sampling, exact placement identity and battery receipts; a generic
  chat turn is not a substitute for that controlled evidence.
- Unmeasured models are labelled rather than silently blocked. Whether to block them is an operator policy
  decision, not something this audit decides.
- The complete model programme in section 3 remains unfinished.

### Phase 4 — harness core and context engine

**Proven:** durable idempotency across real server processes, mission resume with no duplicate receipts,
window policy, checkpoint-gated cold counting, thinking-inclusive output ceiling, conversation
affordances and persistence, inline-tool correction, and fixture-only delegation review.

**Still open:**
- **Approval binding across a second transport is not started.** The real endpoint fixture records
  UNKNOWN_TOOL rather than a real tool side effect; the durable claim is the backstop, not a claim of a
  completed real-world action.
- A live tool output larger than 256 KiB has not been produced to prove actual archiving. A chat run that
  archived zero does not close this half.
- Semantic Compact is not accepted and current reduction is not verified. D86's 24-token result is
  historical; restored comparison was 4,418 → 4,448. Four extractive-index variants are rejected.
- D1 fixture review is not a hosted reviewer. D2 HANDOFF and D3 PARALLEL are unbuilt, including the
  cross-process path claim, shared base, authored merge point and checkpoint refusal.
- Full private chain-of-thought is not exposed: current evidence is summary-only with
  `private_reasoning_observed: false`. The old UI requirement to read internal reasoning conflicts with
  a caption saying it is not stored; this is an operator disclosure/design decision, not a completed feature.

### Phase 5 — memory, identity and skills

**Proven:** a real E4B → LFM3-Omni engine reload held one identity hash in a transcript; identity-chain
units, memory-layer provenance/grants, and skill read/review tests exist.

**Still open:**
- `POST /api/identity` still writes `identity/identity.json` in place with **no receipt and no version**.
  The receipted path is `/api/identity/append`; closing or migrating the legacy writer is an owner decision.
- The chain does not govern the persona file, and no live identity change across a model switch is shown.
- Skill **authoring is not built**. Read/review exists; product activation and an author path are not proven.
- Memory-layer declaration is exported, but broad product integration is not established by the unit tests.
  The semantic layer is undeclared, the live research directory was empty, and the live persona was not migrated.
- The model's receipt answer in the switch run was discarded by the guard; identity persistence is proven,
  model understanding of that receipt is not.

### Phase 6 — cloud and delegation

**Proven:** fixture/schema parity, whole-body redaction, typed limits, loopback gate tests, and unauthenticated
NVIDIA catalogue discovery.

**Still open:**
- No live provider turn, same-UI live parity, observed provider cost, or hosted delegation review exists.
  All four slots still need the operator's own credential and ceiling.
- AMD's base URL is not AMD-official in the evidence; its points/rate/extension terms include snippets and
  third-party material rather than an opened official page. MiniMax key kind, quotas and production terms
  remain operator/billing decisions.
- M4 has no published licence text in the master record; M3.1-Flash's Community License is a precedent,
  not a substitute. M4 and M3.1-Flash are not silently cleared for packaging.
- Overseer is **designed, not built**: its own harness, bounded observation, memory/skill proposals,
  heartbeat, escalation and face remain unimplemented. D1 hosted review is the first missing stage.

### Phase 7 — client

**Proven:** base face owner acceptance, per-region drift, real composer/model turn, transcript persistence,
LIVE card layout and reversible control, and the corrected TPS display.

**Still open:**
- The LIVE card is **not separately owner-accepted**. TALK / PLAN / BUILD are inert and need meaning or removal.
- No proof was found for **Rewind** moving conversation and files together with Restore / Delete / Skip and
  conflict skipping, or for the cumulative-consequence approval card required by the plan.
- Reasoning/model selectors and session-start reasoning presentation are not proven as live product behaviour.
  Sample readings in design proposals are not evidence.
- Same-device silent authentication is required; no pairing page should be invented to bypass it.

### Phase 8 — environment and egress

**Proven:** write containment, loopback/external network refusals with controls, a bounded local mission
with no observed external destination, and requester-bearing TCP/UDP Security evidence for one spoken run.

**Still open:**
- Sandboxed processes inherit the host environment, including any credential in it. Three methods failed;
  **D49 forbids a fourth variation of that method**. A sandboxed build is not proven end to end.
- Default-on terminal sandboxing and whether builds/tests should run sandboxed are operator decisions.
- No threat-model statement was found in the current UI source. The required “model may be wrong or
  steered; no adversary races the checker” presentation is therefore **NOT VERIFIED**, not assumed complete.
- Adaptive-run route context is unresolved, so adaptive NO NETWORK CALL is **NOT VERIFIED**. Other
  protocols are **NOT VERIFIED**. Nomad declined a new Security audit; it is not re-asked here.
- ETW/context attribution, PID reuse and live child coverage must remain in every future proof.

### Phase 9 — LIVE and voice

**Proven:** KWS/STT/TTS runtimes, visible LIVE control, always-on listener, file-seam spoken turn,
physical adaptive stop, complete stage timings, and bounded TCP/UDP Security evidence.

**Still open:**
- No human wake, human-triggered turn, or noisy-room human accuracy. Synthesised 6/7 wake and 0/10 ordinary
  utterances are not human accuracy. Bare “Cipher” does not wake and remains an owner decision.
- The current `admission.mjs tts()` still reports **windows-sapi** while Piper is primary, and
  `voice.mjs` still spawns PowerShell for playback. Both defects from the master plan remain unfixed.
- Recognizer sharing with the resident card and Piper first-audio latency with the model loaded are not
  established comprehensively. CUDA 12 + cuDNN 9 on GTX 1060 is **NOT VERIFIED**.
- A separate voice-session model-and-reasoning pair is not proven. Current voice turns use the resident
  route; no second voice-resident or per-turn reasoning override is claimed.
- KWS training-data and `en.phone` provenance still block redistribution despite the publisher's Apache-2.0
  declaration and the runtime licence reading.

### Phase 10 — integration and record

**Proven:** hash-keyed clean install, real installed model turn, measured serving, persistence, and the
public source backup.

**Still open:**
- The operator-install orchestrator has not run. The manifest is WIP, not an installer or a general release.
- External model/engine/voice/dossier dependencies are not bundled; copied evidence has **5 source refs /
  0 archive refs**, so self-contained evidence portability is not proven.
- No product LICENSE, no packaged installer, and no CI claim exists. Public visibility is not an open-source
  licence or redistribution clearance.
- The **86 C: temp directories / 1,812,134,612 bytes** remain cleanup candidates; nothing was deleted.

## 5. Machine measurements still owed

| measurement | state |
|---|---|
| Resident throughput at real context depth | **MEASURED** for E4B, not for the lineup |
| i-quant on Pascal | **NOT MEASURED** |
| Cold start and warm-slot behaviour | Partially measured; no complete restore/prefill proof |
| Workstation RAM cost on the 16 GB host | **NOT MEASURED** — notes still carry other machines' figures |
| Original 86 unclassified suite failures | Superseded by later classified suites; latest is **68 known failures**, not zero |
| Recognizer latency | Measured for KWS/STT file paths; full microphone/loaded-resident behaviour remains open |
| Recognizer sharing a 6 GiB card with the resident | **NOT ESTABLISHED** |
| Piper first-audio latency with resident loaded | **NOT ESTABLISHED** as a complete operator-path measurement |
| Human hot-word accuracy in a noisy room | **NOT MEASURED** |
| CUDA 12 + cuDNN 9 on GTX 1060 | **NOT VERIFIED**; CUDA 12.6.85 / sm_61 is a different, proven own-runtime recipe |
| Observed cost per cloud turn | **NOT MEASURED** — no live provider turn |
| First-party read-only workspace MCP selection | Not selected or proven in the current source; MCP choice remains a platform/Covert boundary, not silently Godot-first |
| b11946 exposed flags / speculative decoding | Not revalidated; parked behind the engine boundary, never reopened as backend research |

## 6. The 68 failures are not one class

The latest suite has **31 files with 68 failures**, and no added, removed or cause-changed failures against
the previous baseline. That is regression evidence, not production readiness.

- **Model/artifact reality:** `model-swap-identity` (3) and `r3n-model-binding` (2) include the missing
  Qwen3.5 artifact and candidate metadata. These must not be dismissed as retired UI noise.
- **Live-environment dependencies:** `runtime-identity` (2) fails with ECONNREFUSED; the L3 live-goal case
  waited through its defer budget because no engine was available. They are not proof of a broken live
  engine, but they are also not green acceptance evidence.
- **Retired surfaces and old contracts:** the three groups of 12 plus many single failures reference absent
  UI files or superseded surfaces. They remain classified, not deleted or weakened to make the suite green.
- **Other model/runtime assertions:** these require their own reading; the aggregate count must never hide
  a model or identity defect.

## 7. Licence, credential and product boundaries

- No product licence was selected. Public source backup does not grant a release or commercial packaging right.
- The licence gate covers every actual artifact: model licences and terms, MiniMax M4/M3.1 terms, DeepSeek
  and Gemma terms, LiquidAI's $10M threshold, KWS training-data/`en.phone`, and every external runtime's
  notices. FFmpeg's external GPLv3 text was read; external artifacts were not bundled.
- Cloud credentials were not available to this agent. Deliberate secret-rejection fixtures were distinguished
  from real historical channel tokens; only the clean no-parent product snapshot was published.
- Sandbox environment inheritance is a separate **read leak**, so a sandbox must not receive a daemon
  environment containing credentials and then be called safe for steered code.
- Covert Coder is next only after Cipher Platform and remains a separate companion IDE. Cipher program
  research/weights and North Mini Code weights were not touched. No gradient training, Unsloth path,
  engine-backend research or Covert merge was introduced.

## 8. Current WIP that must not be lost

- **Paused operator install:** `scripts/phase10-operator-manifest.mjs` and its test,
  `evidence/phase-10-operator-install-manifest.json`, plus edits to
  `scripts/phase10-acceptance-run.mjs`, `phase10-installed-product.mjs` and its test.
  Nineteen dependencies validate and focused contracts pass; **no orchestrated install run is claimed**.
- **Engine dirty tree:** D91 dossier builder change and its missing-measurement test sit beside other lanes'
  changes, including modified daemon/engine files and a deleted benchmark record. Do not reset, bundle or
  commit the whole tree as if it were one lane.
- **Planning raw logs:** untracked raw suite/focused logs and historical analyses are deliberately local,
  not rewritten to satisfy whitespace checks. The old `phase-09-wake-listener-wake-egress-v4.json`
  source+destination ownership shortcut is not authoritative; D79's strict rule stands.
- **Public backup:** `main` and `planning` exist and are verified. This audit and its model-registry JSON
  belong in the next planning commit, not in a rewritten product snapshot.

## 9. Records that must be read with their superseding evidence

- D90's “installed model turn NOT PROVEN” is superseded by D93 and D95's installed-turn evidence.
- D72/D76-era “microphone not listening” is superseded by the real always-on listener and adaptive capture;
  human wake is still unproven.
- D80's reused Security receipt filename was corrected by D94's immutable Security-specific restoration.
- D82-era fixed follow-on/no VAD text is superseded by D82/D83 adaptive capture and physical stopping.
- The old KWS “licence not stated” note is superseded only in part by D84's publisher-backed Apache-2.0
  declaration; training-data and `en.phone` provenance still block redistribution.
- D95/D96's uncommitted-product status was later superseded by Nomad's explicit D97 authorization and
  product commit `c79b5f1`. The public repo is public, not the private target once drafted.
- `GATE_LEDGER.md` and phase closeouts contain historical “MET” labels beside explicit open work. Use the
  detailed gates: actual probe batteries, second transport, semantic-layer integration and the model lineup
  are not complete just because a narrow gate was met.
- `phase-05-memory-layers.md` and `phase-05-identity-chain.md` once said the model-switch gate was
  unreachable; `phase-05-model-switch.md` later proves it. Do not repeat the older blocked statement.
- `phase-04-closeout.md` and `GATE_LEDGER.md` predate live compaction firing and cold-count work.
  Current archiving and semantic-quality limits remain separate.

## 10. Ordered remaining work — no implementation authorized by this audit

### A. Record and model-programme corrections first

1. Correct the stale model records with evidence: HauhauCS completion/size, lfm25-recovery, and every
   missing certified artifact. Do not load or swap while a record says truncated/missing.
2. Settle the final lineup with Nomad, including the ambiguous “the G”, DeepSeek, GLM, MiniMax variants,
   North, Qwen quality bar and the remaining re-sweep. Keep approved, proposed and rejected entries distinct.
3. Produce and execute real role/placement batteries with fresh-process comparisons. Remove CPU pins in the
   proper engine lane, then measure and seek owner acceptance for exact artifact/profile/environment revisions.

### B. Close the harness and evidence architecture

4. Carry approval binding across a second transport and prove a real tool action, not just UNKNOWN_TOOL.
5. Implement the actual probe ladder and L3 longitudinal evidence; reconstruct the missing battery source.
6. Prove a real >256 KiB archive turn. Preserve current compaction fixes; do not repeat rejected variants.
7. Make evidence portable: resolve/archive the five original dossier source refs, then complete the paused
   operator-install orchestration and fresh-home installed acceptance.

### C. Finish operator-facing capability

8. Decide LIVE-card acceptance, TALK/PLAN/BUILD meaning or removal, bare “Cipher”, Rewind/cumulative
   approval presentation, and the private-reasoning disclosure contract. Then measure the real human wake.
9. Fix the two named voice defects: admission's SAPI label and per-utterance PowerShell playback.
10. Implement D1 hosted review with the operator credential/ceiling, then D2/D3 only after their artifact,
    merge and concurrent-claim gates. Build Overseer separately; its design is not an implementation.

### D. Close memory, cloud, sandbox and release gates

11. Decide the legacy identity-writer migration/receipt path; build skill authoring and prove memory-layer
    integration. Do not silently rewrite the live persona or semantic layer.
12. Run live cloud missions and observed-cost/schema-parity proof with the operator's credentials/ceilings.
13. Use a genuinely different sandbox method or carry the limitation; do not attempt D49's method again.
14. Resolve licence/provenance before redistribution. Keep the source backup distinct from any release.
15. Measure the remaining machine items in section 5, classify the 68 failures honestly, and reclaim C:
    space only with an exact named target and verified backup.

## 11. Decisions that belong to Nomad before those steps proceed

- Final model lineup and resolution of “the G”; correction of stale roster records; permission to take a warm
  slot for comparable model/probe measurements.
- Whether unmeasured models remain labelled-only or are blocked outright.
- LIVE card, composer modes, bare “Cipher”, Rewind/approval/Reasoning presentation, and private-reasoning disclosure.
- Legacy identity writer migration/receipt semantics; whether refusal-only governed actions need ledger receipts.
- Sandbox default for terminal/build/test, and acceptance of its current limitation if no new method is chosen.
- Cloud credentials, ceilings, delegation transcript/egress scope, key kind and hosted reviewer choice.
- Licence/commercial packaging intent and any exact file/deletion authorization for storage cleanup.

## 12. Accepted limitations that must not be “fixed” by repetition

- No fourth attempt at D49's sandbox environment-override method.
- No more extractive-index compaction variants against the short synthetic prompt.
- No engine-backend research, Unsloth implementation path, gradient training, or Covert/Cipher-program merge.
- No blanket Qwen exclusion: the current rule is the owner's conditional quality bar.
- No simulation of a human wake, cloud credential, provider cost, visual acceptance or public-release readiness.

## 13. Independent review and permission gate

An independent `verifier` subagent was assigned the full evidence set and asked to find omissions,
contradictions and unsupported claims. The runtime advisor also reviewed this work. Their findings are
integrated below before the owner is asked for permission to continue.

**Review status: PENDING at the time this draft was written. Implementation remains paused.**
