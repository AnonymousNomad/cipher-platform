# Sovereign Harness Design Brief - Cipher Platform, Covert Coder, the Cloud Surface and the Own-Computer Contract

**Status:** DESIGNED (research-grounded) and PARTLY BUILT. Phases 2 and 3 and the Surface B slice are implemented with dated evidence paths in section 11 and section 13; everything else here is design. Nothing in this brief claims owner acceptance. The Surface B section was re-evidenced against its final source at 2026-12-03 12:57Z after three visual defects were caught by eye and one measurement gap was closed.

**Date:** 2026-12-02

**Author:** minimax

**Scope of this brief:** the unified harness architecture, the model-shaped adapter design, the CIPHER / CLOUD surface, the own-computer context contract, the real-agent Droid contract, the gap-register-to-phase mapping, and the end-game plan.

**Supersedes nothing.** It is the input to the advisor checkpoint the operator asked for: 'once I get you a checkpoint just discuss everything design harness and the whole overall game plan... maybe it needs to be rebuilt better or optimized... we need to ground everything in research first'.

---

## 1. Product boundaries (operator-approved, not open for drift)

| product | what it is | what it is NOT |
|---|---|---|
| **Cipher Platform** | nomad's MiniMax-Code-class command centre for local and cloud models. Surfaces: CHAT, WORK, CLOUD. | Not the IDE. Not a DSH runtime. |
| **Covert Coder** | a separate, standalone VS Code-class IDE, built against the approved reference UI (C:\CipherProtect\ui-design-deepseek\_reference-command-center.png). | Not a view inside Cipher Platform. Not the blue resident dashboard. |
| **Covert Engine** | the in-process local model runtime that hosts our own GGUF models. | Not a cloud provider. Not a harness. |
| **CIPHER / CLOUD** | a distinct cloud-model surface inside Cipher Platform, driven by our own unified harness as a provider adapter. | Not DeepSeek's DSH runtime. DSH is MIT reference material, mined and reimplemented. |

Three distinct user experiences, one shared harness, one model registry, one evidence format. The Cipher 00C COVERT WORKBENCH panel stays a read-only integration module with exactly four GETs (health, workspace, git status, LSP status). It is not a second IDE.

---

## 2. The unified harness

The harness is the product. The surfaces are views onto it. Every surface can drive a mission; every mission produces the same evidence; every observation can be replayed and scored.

### 2.1 Kernel: a schema-declared capability bus

DSH's best idea, reimplemented rather than vendored: every capability is a plugin with a declared schema, so adding one never touches the core. Our kernel has six registries:

1. **Model registry** - every model (local GGUF or cloud) with its exact identifier, licence tag, serving path, variant, and measured role score.
2. **Context sources** - what a model can see, each with a declared scope, a grant, and an expiry (the own-computer contract).
3. **Tool registry** - every callable tool with a schema, a capability class, and an approval requirement.
4. **Policy registry** - one policy file per capability class: approval matrix, sandbox rules, filesystem observation rules.
5. **Mission registry** - goal, rounds, steps, with re-entrancy and resumability.
6. **Evidence registry** - append-only receipts, checkpoints and replays.

No plugin may reach the network or the filesystem except through a registry entry. That single rule is what makes the sovereign claim auditable rather than rhetorical.

### 2.2 The mission loop

goal -> round -> step -> tool call -> observation -> step state.

A round is the unit of resumability and of budget. A step is the unit of evidence. The loop is re-entrant: a mission interrupted at any step can be resumed from the last checkpoint with the same context budget and zero lost receipts. (Adopted pattern: goal round driver plus session checkpoint policy from the DSH mining note.)

### 2.3 Context contract (the own-computer core)

This is the operator's central idea and the hardest to copy. It must be a contract, not a display.

A context source declares: the capability it exposes, the exact scope (paths, git refs, process filters, resource selectors), the read/observe/write class, the grant (who approved it, when, for what mission), and an observability record. The model receives a projection of the declared scope and nothing else. The operator can read exactly what the model saw, with the same text the model received.

Minimum source set for the first implementation:

- **Workspace projection** - the declared subtree, its file list, and content of named files.
- **Git projection** - branch, HEAD oid, change count, and diffs of declared paths.
- **Process projection** - the filtered process list with pid, parent, command line and resource use.
- **Resource projection** - CPU, RAM, GPU, VRAM from the product's own hardware endpoint, with the sampling time.
- **Terminal projection** - the active terminal's command history and current screen.
- **Session projection** - the conversation, plan of record, and prior receipts.

Acceptance for the contract (measurable, not descriptive): a model answers a live-workspace question only from the supplied projection and names the source it used; a question about an undeclared path is refused with UNKNOWN and the refusal is receipted; the operator can display the exact context payload for any turn; a revoked grant removes the source from the next projection and the removal is recorded.

### 2.4 Approval matrix and authority

Capability classes: read, observe, write-file, write-process, network, credential, model-swap, provider-change, production-restart, install. Each class has a default decision and a receipt obligation. Local refusal happens BEFORE network activity (the COVERT_MUTATIONS_DISABLED precedent). No self-approval, no pairing ritual, no manual token: the same-device session is an invisible offer, a one-use proof, and a Bearer exchange.

### 2.5 Evidence format (raw, never summarised)

Every turn records: model id and variant, role, every tool call with full arguments and outcome, exit codes, approval events, TTFT, tok/s, token counts, context payload hash, receipt id, and the state transition it caused. A later grader must be able to re-score without re-running the model. Counts and summaries are projections, not the record.

### 2.6 Replay

A recorded tool-call sequence replays with no model call. Replay is what makes a score reproducible, a regression detectable, and a closed loop honest. (Adopted pattern: llm-replay.)

### 2.7 Learning loop

The loop compounds through explicit, auditable, reversible persistence: verified corrections, memories, skills and capabilities become versioned artefacts the harness can reload. No gradient training is proposed or implied anywhere in this programme; our own first-party model is built by programming its weights analytically, under the programme mandate.

Every learned artefact carries: the observation that produced it, the evidence hash, the scope it applies to, a confidence, and a supersession chain. Nothing is learned silently.

---

## 3. Model-shaped adapters

The harness is not model-neutral in behaviour; it is model-neutral in mechanism. Each model gets an adapter that amplifies its documented strengths and structurally patches its documented weaknesses. Weaknesses are patched by orchestration, never by extra prompt sentences.

### 3.1 Role table (hypotheses with named measurements)

Vendor tables justify a hypothesis. Only our own scored runs promote a model into a role. A model that fails its role check is demoted automatically.

| role | primary candidate | hypothesis basis | measurement |
|---|---|---|---|
| Terminal mission | Kimi K3.1 Pro | Terminal-Bench 4.0 65.7 vs M3.1 Flash 38.1 on the identical instrument (a 27.6 point gap) | terminal mission success rate with verified exit codes |
| Tool/automation | MiniMax M3.1 Flash | Automation-Bench 62.8, BankerToolBench 76.2 lead its comparison set | tool-call schema validity and bounded tool-loop completion |
| Long-horizon agentic | Kimi K3.1 Pro | Kimi Code Bench Long-horizon 61.2, Agents' Last Exam 43.2 | multi-round mission completion and tool-recovery rate |
| Long-context reading | MiniMax M3.1 Flash | 1M context, LOCA-Bench 256K 60.3 | context utilisation at a known byte offset |
| Existing-code work | Kimi K3.1 Pro | SWE Marathon 51.7, DeepSWE 75.5 | contract-test pass rate on scoped diffs |
| Computer-use / audit | MiniMax M3.1 Flash | OSWorld 2.0 61.7, CyberGym 82.2 | offline audit scored by a second model plus a deterministic check |
| Judge | never the same model that produced the work | Agents' Last Exam 29.6 (M3.1 Flash), PostTrain 36.5 (K3.1 Pro) | separate judging arm |

### 3.2 Structural weakness patches

- **M3.1 Flash, terminal weakness (38.1):** the harness forbids open-ended terminal missions for this role - at most 8 commands, a pre-declared command plan, and a mandatory exit-code check after every command. An unchecked command is a harness error, not a model result.
- **M3.1 Flash, refactor weakness (23.0):** every refactor request is scoped to a named file list and a named test command.
- **K3.1 Pro, whole-program weakness (Program Bench 31.5):** never the sole author of a program from a one-line spec; it extends and reviews, and an executable recomputation gate is required for numeric or scientific claims (Terminal-Bench-Science 38.1).
- **K3.1 Pro, latency:** the Highspeed variant is a separate serving path, tagged per turn. Speed claims are only valid A B A B interleaved inside one session.

### 3.3 The local tier

Neither M3.1 Flash nor K3.1 Pro is a local candidate on the operator's hardware (GTX 1060 6GB, 16GB RAM): K3.1 Pro is 2.8T total / 104B activated; M3.1 Flash is a multimodal MoE published in mxfp8. Both are the cloud tier. The local tier is our own GGUF models on Covert Engine. This boundary is a hardware fact and it is the cleanest possible justification for the two-tier design.

### 3.4 Licence and supply discipline

Both models ship custom licence tags (minimax-community, kimi-k3.1-pro), not OSI licences; the full licence texts were not fetched and must be read before any redistribution, embedding or commercial packaging. Hosted API identifiers are UNVERIFIED and must not be hard-coded. Neither model is asserted to be reachable on the operator's provider route without a paid subscription; a credential check is a separate authorisation.

---

## 4. CIPHER / CLOUD - a provider adapter, not a foreign runtime

DSH is MIT. We take the patterns worth keeping (13 enumerated in the mining note), make them ours, and discard the rest (6 enumerated). We reimplement rather than vendor: no attribution debt, no release-cadence coupling, no vendored dependency at acceptance time.

The cloud surface is a tab inside Cipher Platform that runs on our harness with one capability flag: execution local or remote. If the two paths diverge anywhere else - context contract, approval matrix, receipt format, learning loop - the loop is not closed and nothing compounds.

Concretely:

- Rename and re-point the shipped dsh.html / dsh.js / design-dsh-ui.css surface to CIPHER / CLOUD and onto our harness. A rename plus a re-architecture, not a rewrite and not a deletion.
- The DS-41 live consult evidence (artifacts/dsh-integration-20261128.json and the live capture) stays as history.
- CIPHER / CLOUD mirrors the local platform: model selection, the same command centre, the same plan of record, the same receipts. A cloud mission and a local mission must be visibly the same instrument.
- Bidirectional delegation: a local model may delegate a bounded subtask to a cloud model and vice versa, under the same approval matrix, with the delegation receipt naming the other side and carrying its hashes.

---

## 5. The real-agent Droid - contract before code

The operator named a local agent and rejected a decorative one. A decorative Droid is exactly what a glyph in an empty band is. Therefore the Droid is specified first, and the specification is falsifiable.

A real Droid is an agent that:

1. has real inputs (a named context projection, not a scripted animation),
2. produces findings that reference their source,
3. proposes actions that are routed through the approval matrix like any other action,
4. shows provenance (which receipt, which evidence hash),
5. has explicit failure states (no finding, blocked, refused, failed, stale),
6. is state-driven (animation is a projection of state, never the source of state),
7. persists its variant across reload, and the variant is the operator's choice, not a surprise,
8. is proved by a real-daemon loop: create, observe, correct, save, reload, reuse - plus a clean negative control where nothing is wrong and the Droid must say so.

Acceptance is the loop's evidence, not the animation. A Droid that looks alive but cannot cite a receipt is decorative, and the gate must fail it.

---

## 6. Gap register to phases

Full register with sources: docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md (G1..G14). Mapping to the end-game phases:

| phase | gap ids | outcome | gate |
|---|---|---|---|
| **2 - shared harness and model registry** | G1, G8, G13 | one harness, one registry, one evidence format, replayable | one scored run per model per role on one instrument, raw evidence retained |
| **3 - CIPHER / CLOUD surface** | G12, G6 | cloud surface on our harness, bidirectional delegation | a cloud turn emits the same evidence schema as a local turn, in the same UI |
| **4 - own-computer contract and the write path** | G2, G3, G5, G9, G14 | scoped edits with checkpoints, the context contract, offline completion, egress proof | a scoped edit writes exactly one named file, passes a named test, and emits a receipt with the file hash; a full mission under network capture shows zero external connections |
| **5 - the Droid** | G10 | a real local agent | create, observe, correct, save, reload, reuse with a clean negative control |
| **6 - full acceptance** | G4, G7, G11 | MCP tools, resumable sessions, installable product | clean-install run with zero unexplained skips and an evidence file |

The Cipher WORK Surface B reconstruction (WB-01..WB-08) is a separate, dedicated implementation slice with its own RED composition controls, because it is an approved-reference target rather than a capability gap.

---

## 7. End-game plan

**Phase 2 - harness and registry.** Build the kernel, the registries, the evidence format and replay. No UI work. Gate: one scored run per model per role on one instrument, with raw evidence, and a replay that reproduces the tool-call sequence with no model call.

**Phase 3 - CIPHER / CLOUD.** Rename and re-point the existing surface onto the harness. Gate: the same evidence schema and the same approval matrix on a cloud turn and a local turn, and a delegation receipt in each direction.

**Phase 4 - the own computer and the write path.** Context contract, scoped edits with checkpoints, offline completion on the 6GB card, egress proof. This is the sovereignty core. Gate: the acceptance criteria in section 6, each with a receipt.

**Phase 5 - the Droid.** Per section 5. Gate: the create, observe, correct, save, reload, reuse loop with a clean negative control.

**Phase 6 - full acceptance.** MCP tools, session resumability, installation readiness. Gate: a clean install with zero unexplained skips.

Throughout: the operator's visual-quality standard applies to every surface. A green gate is never visual acceptance; the image is read by eye against an approved reference.

---

## 8. Evaluation protocol and the standing instruments

This brief is subordinate to two standing operator instruments and does not restate or replace them:

1. **Programme mandate (program the weights, never conventional training).** Nothing in this design proposes gradient training. The harness is the instrument set around a first-party model whose weights are programmed analytically.
2. **The north-star charter as an instrument.** Every evaluation arm carries its class label (the A/B/C/D/E taxonomy), NOT_EVALUATED semantics are preserved exactly, the four drift questions are answered with evidence, and the control requirements are met. The charter text itself lives in the pcore programme tree, outside this lane's scope and behind the standing path exclusion, so this brief is reconciled to it structurally and must be checked against the charter verbatim before any weights-programme proposal is approved. It is not paraphrased here because paraphrasing an instrument is how it drifts.

Evaluation rules that apply to every arm: role assignment is measured, never assumed; a vendor benchmark justifies a hypothesis and never a promotion; a model may not judge its own work; raw evidence is recorded, not summaries; exploratory measurement is reported even when it misses a comparator, and promotion requires the full pre-registered gate set with no partial-evidence promotion.

---

## 9. Explicit non-goals

- No paid or subscription service; no download; no cloud dependency in the local default path. AMENDED 2026-12-07 (owner decision D02 - credits are not a blocker): the blanket "no paid or subscription service" prohibition is withdrawn. What still holds is that the local default path must never require a paid, subscription or credit-bearing service, and must never depend on the cloud. The "no download" clause is unchanged and its scope is left exactly as written.
- No vendored DSH runtime, no DSH name on our surface, no DeepSeek model plumbing inside Cipher.
- No decorative Droid, no manufactured visual density, no faked panels to close a reference gap.
- No production restart, model or weight load, provider change, deployment, installation or credential change without separate authorisation.
- No branch switch, merge, cherry-pick, reset, stash, clean, blanket staging, commit or history rewrite.

---

## 10. Decisions taken (each with its rationale and what would reverse it)

These four were open. They are now decided, with the reasoning, so the operator can correct a line rather than fight a plan. The advisor checkpoint (2026-12-02) established that none of them blocks Phase 2, so Phase 2 was built first and these are the standing answers for the phases that follow.

1. **Write path scope - DECIDED: the scoped single-file edit with a named test comes first (G2), and the checkpoint/restore mechanism (G3) is built alongside it, not after it.** Rationale: a workspace-scoped write without checkpoints is the irreversible path, and reversibility is a product requirement rather than a later refinement. What would reverse it: the operator deciding reversibility is best proven by shipping the broader write path first, in which case G3 is promoted ahead of G2 and Phase 4 starts with the checkpoint engine.
2. **Cloud tier access - DECIDED: CIPHER / CLOUD ships first as a harness-complete surface against a deterministic fixture/replay provider, and the real credential path stays a separate authorisation.** Rationale: the fixture/replay provider is deterministic and needs no credential, so the harness-complete surface is the thing that is actually tested; the hosted model identifiers stay UNVERIFIED until a credential path exists. AMENDED 2026-12-07 (owner decision D02 - credits are not a blocker): cost is not the reason for this decision and is not a constraint on the cloud lane; the real credential path remains a separate authorisation, not a budget question. What would reverse it: the operator authorising a provider path he already holds, which turns the scored runs from NOT_RUN into measured runs.
3. **Surface B sequencing - DECIDED: the approved Surface B reconstruction runs before Phase 4.** Rationale: building the own computer into the current diverged layout guarantees a rebuild of the surface the operator has to approve. What would reverse it: the operator deciding the own-computer work is worth more as the driver of a new layout.
4. **Droid placement - DECIDED: one Droid, surfaced in both, with one authority.** The Droid is a Cipher Platform entity (Cipher owns the machine and the context contract) and it appears in Covert Coder when it is acting there, under the same receipt. Rationale: two Droids would mean two authorities and two truths; one surface would hide it from the command centre that observes it. What would reverse it: the operator deciding the Droid is strictly an IDE-local agent.

---

## 11. Evidence index

- docs/research/2026-12-01-harness-and-ide-research/cloud-model-capabilities.md - MiniMax M3.1 Flash and Kimi K3.1 Pro identifiers, licences, architecture, vendor tables, strengths/weaknesses, and the role hypotheses with named measurements.
- docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md - the landscape table from primary docs, our real position from the source tree, the 14-entry gap register, the differentiated position, and what is not established.
- docs/research/2026-12-01-harness-and-ide-research/dsh-reference-mining.md - DSH verified facts, reconstructed architecture, 13 keep and 6 discard items, the legal position, and the CIPHER / CLOUD provider-adapter architecture.
- artifacts/covert-phase1-live-20261202/acceptance-record.json - the Phase 1 bounded acceptance record for the D8 lane (PARTIAL).
- artifacts/covert-phase1-visual-review-20261202/surface-b-review-run-f.json - the Surface B visual review (VISUAL_ACCEPTANCE_NOT_GRANTED; WB-01..WB-08).
- artifacts/covert-phase1-2026-12-02T18-00-09-924Z/report.json - the real isolated-daemon acceptance report (PASS_PHASE1_LIVE_ACCEPTANCE).
- docs/research/2026-12-01-harness-and-ide-research/xai-grok-build-own-computer-research.md - the xAI/Grok own-computer analogue re-verified against current official sources (Grok Build, Apache-2.0), with the keep, differentiate and reject lists.
- src/harness/ - the Phase 2 substrate: the six registries, the default policy matrix, the raw evidence format, the replay, the own-computer context contract and the model-shaped structural patches. It binds to the existing workstation tool bus rather than duplicating it.
- tests/harness-kernel-contract.test.mjs - the Phase 2 contract, proven RED before the implementation existed and GREEN after at 14/14.
- scripts/harness-phase2-instrument.mjs and artifacts/harness-phase2-2026-12-02T20-31-40-562Z/report.json - the Phase 2 instrument: one run per model per role on one instrument, the replay proof with zero model calls, and the negative controls. The provider was a deterministic fixture, so model_result is NOT_A_MODEL_RESULT and the real-model gate is NOT_RUN.
- src/harness/service.mjs - the Phase 3 harness seam: the single execution path that both the HTTP cloud route and the broker cloud specialist enter, carrying the delegation receipt, the mission receipt and the own-binding replay.
- src/cloud/contract.mjs, src/cloud/projection.mjs and src/cloud/routes.mjs - the cloud route contract (method-exact), the read-only projection of harness state onto the surface, and the route layer that owns the Cipher-owned route kinds.
- src/ui/desktop/cloud.html, src/ui/desktop/cloud.js and src/ui/desktop/design-cloud-ui.css - the CIPHER / CLOUD surface: the third Cipher Platform face, a one-screen instrument rather than a conversation, with no motion of its own.
- src/delegation/cloud-adapter.mjs - the cipher-cloud delegation route. The identity that actually runs is fixture/cloud-tier, never a hosted candidate, and the route reports its own implementation_reason when it is not an implementation specialist.
- tests/cloud-surface-contract.test.mjs (9/9), tests/cloud-delegation-parity.test.mjs (10/10) and tests/cloud-live-console-scope.test.mjs (13/13) - the Phase 3 contracts. Each was proven RED before its implementation existed.
- scripts/cloud-phase3-instrument.mjs and artifacts/cloud-phase3-2026-12-03T02-02-25-506Z/report.json - the Phase 3 instrument: phase3_gate PASS with provenance_ok, 9/9 negative controls refused as required, delegation proven in both directions and a replay with 0 model calls. The provider was a deterministic fixture, so model_result is NOT_A_MODEL_RESULT and the real-model gate is NOT_RUN.
- scripts/verify-cloud-ui-live.mjs, scripts/lib/console-scope.mjs and artifacts/cloud-ui-live-2026-12-03T02-22-43-591Z/report.json - the live browser capture: PASS_CLOUD_UI_LIVE with 22/22 checks true, an empty product console scope, the one deliberate refusal echo attributed by exact URL and exact status with a declared cardinality, and the delegation list proven scroll-reachable.
- artifacts/cloud-phase3-2026-12-03T00-58-37-506Z/report.json and artifacts/cloud-ui-live-2026-12-03T00-58-49-696Z/report.json - the superseded Phase 3 artefacts, retained as history. They predate the route-table truth fix, so their route table listed cipher-code twice.
- docs/design/2026-12-03-surface-b-command-centre-plan.md - the focused design and implementation plan for the Surface B slice (7,311 bytes, SHA-256 `1de807104635ba0b9a5fd6bbac150d6cd172a37b1d6cb4d4df8571c7f8ff0622`).
- src/ui/desktop/{work.html,command-centre.js,design-command-centre.css,design-work-ui.css} - the Surface B command centre: the three states, the renderer that binds each region to its named route, the composition stylesheet, and the retained stylesheet whose engine-chip lamp variants this slice had to add. Final hashes: `work.html` 26,133 bytes SHA-256 `813fd925a77fe605b88d88f492bfdc543c4eb5727045d269794a3dacd7c08c59`; `command-centre.js` 48,747 bytes `11dcfc9334c541c815a9fd8df63bb8528aad8765d8e1c8753e48c86eb52bf6c3`; `design-command-centre.css` 9,319 bytes `3ae370f81c6aeafcc4de06fe7a1c16aaa6dc626ca8144feb94c32e14ae80dbff`; `design-work-ui.css` 40,163 bytes `0325454ed97793a1257e1a76e055cc5f05a8001d0b18cee9f7176a8c3191557c`.
- tests/surface-b-composition-contract.test.mjs (17/17, 14,214 bytes, SHA-256 `73e8aeb8c3513e2a7eb2c0d0132c4fc9a751e0884fe06c877a33d250d8e7b75a`) and tests/surface-b-live-verifier-contract.test.mjs (8/8, 7,385 bytes, SHA-256 `a7264ffb5fcf3489270fc95eadadd2042824d18f377e34fd95ef556e971eb3cf`) - the two RED-first contracts for this slice.
- scripts/verify-surface-b-live.mjs (54,111 bytes, SHA-256 `fc9b1f7e986d260a74f3b7620146b79f4058b66d8a0bf19db3802fed4ed41f88`), scripts/lib/text-integrity.mjs (3,722 bytes, `81b7113371c8f172d8a0d0913b412d974f078ee864e531ffe9325eafaccf18d2`), scripts/lib/objective-note.mjs (2,268 bytes, `4784b48fe2cd827a65d4655c3c79932f89c0e69cdcc57faf929eee7ab25c750a`) and artifacts/surface-b-live-2026-12-03T12-25-37-807Z/report.json - the live browser capture: PASS_SURFACE_B_LIVE with 34/34 checks true (91,973 bytes, SHA-256 `03eecea0e77c44f4d25c5e266996955bff81bb21c369cf77d9a661c6ee81454c`), with the RUN, RESOURCES and RECORD captures beside it. The two library probes are the rendered-geometry instruments behind the text-integrity and objective-note gates.
- scripts/capture-surface-b-session.mjs (18,835 bytes, SHA-256 `43134cfbc7fb0b16371d13911dd679c21088a66b4fa91dc1dce33036f8b2f885`) and artifacts/surface-b-synthetic-session-2026-12-03T12-26-01-127Z/report.json - the labelled synthetic-session capture with zero executed steps (18,059 bytes, SHA-256 `631ed53452c652b2685600846e7c25c8d0e86d1a9bae8e3e9ded0a6b59338749`), with `objective-note.png` (2,916 bytes, `35e0c83ce740a820ad7426e45b542491d3539d641d517f6e09a65e60cadf7cd9`) the exact rectangle the capture measured. It is not the gate artefact.
- artifacts/surface-b-live-2026-12-03T09-44-30-705Z/ and artifacts/surface-b-synthetic-session-2026-12-03T09-45-26-332Z/ - the SUPERSEDED Surface B evidence set, retained as history. It predates the truncated-verdict fix, the engine-chip binding and the placeholder fix, so it does not describe the final source and must not be presented.

---

## 12. What this brief is not

It is not an implementation. It is not an acceptance. It is not owner approval. The product remains PARTIAL: the operator has not re-accepted the corrected Covert shell, owner visual acceptance of the Surface B capture is UNGRANTED, and installation readiness is unproven.

State at 2026-12-03 12:57Z: the Phase 2 substrate exists in code (src/harness/); the Phase 3 CIPHER / CLOUD surface exists on top of it - the harness seam (src/harness/service.mjs), the cloud route and projection (src/cloud/), and the third desktop surface (src/ui/desktop/cloud.html, cloud.js and design-cloud-ui.css); and the Surface B slice exists on the Cipher WORK side - the approved two-state command centre in (src/ui/desktop/work.html, command-centre.js, design-command-centre.css and design-work-ui.css), with its own RED-first composition contract, its own live-verifier contract, two rendered-geometry probes and its own live browser capture. The Phase 3 instrument is green with phase3_gate PASS and the Phase 3 live capture is green with PASS_CLOUD_UI_LIVE at 22/22 checks, both against a deterministic fixture provider with the real-model gate NOT_RUN. The Surface B composition contract is green at 17/17, the live-verifier contract at 8/8, and the live capture at PASS_SURFACE_B_LIVE with 34/34 checks true on the sanctioned isolated ports (Cipher 8797, Covert stub 8796), with a labelled synthetic-session capture beside it and the complete RUN, RESOURCES and RECORD surfaces inspected by eye. None of that is the platform and none of it is owner acceptance: the operator has not re-accepted the corrected Covert shell, owner visual acceptance of the Surface B captures is UNGRANTED, WB-07 (the Covert first-run overlay) is out of scope for the Surface B slice and still open, the write path is unbuilt, the Droid is still a view rather than an agent, installation readiness is unproven, and Phases 4, 5 and 6 have not started.

---

## 13. Surface B - the approved command centre (IMPLEMENTED, GATED, INSPECTED; OWNER ACCEPTANCE UNGRANTED)

**Status at 2026-12-03 12:57Z.** This section records the slice that closed the WB-01..WB-08 divergence on the Cipher WORK side, re-evidenced against its FINAL source after three visual defects were caught by eye and one measurement gap was closed. It is a record of a built and measured surface. It is not an acceptance, and it does not close the Covert lane.

### 13.1 The interface is a two-state pair

The operator two approved reference images are ONE interface in TWO states: `01 RUN` and `02 RESOURCES`. Both references ARE the Cipher WORK interface. WB-04 INTENT stands and its `03 RESOURCES` index does not. The product nav stays `01 CHAT / 02 WORK / 03 CLOUD`; WORK carries the reference state pair in its top bar; the retained section stack becomes the visually subordinate `03 RECORD` state, with its pre-existing scrolling behaviour preserved.

### 13.2 The laws the surface is built on

1. A CARD NAMES THE EXACT ROUTE IT READS.
2. A MISSING VALUE RENDERS AN EXPLICIT STATE AND NEVER A PLAUSIBLE NUMBER.
3. A PRE-READ PLACEHOLDER MUST NOT ASSERT A CONCLUSION - it reads `READING <route>`.
4. A READING THAT EXISTS MUST NOT RENDER AS ABSENT - the inverse honesty failure is also a failure.
5. THE GATE LADDER IS EVIDENCE-BOUND - a gate reads as evaluated only when a recorded plan step names it and the goal attempts for that step supply the verdict. Position is never evidence.
6. A BOUNDED LIST MUST NAME WHAT IT LEFT OUT.
7. A READING IS BOUND TO ITS NAMED SIGNAL, NOT TO A LOOSE TEXT SEARCH.
8. AN INTERNAL SCROLL IS EVIDENCE, NOT AN EXCUSE. THE COMPOSITION MUST BE ONE VIEWPORT.
9. THE SAMPLE STAMP IS THE BINDING MARKER - bound to browser-received response bodies, restricted to responses before the DOM read, requiring the latest such response.
10. AN ANSWERED ROUTE IS NOT A REFUSAL.
11. THE HONESTY DIAGNOSTICS MUST BE BOUND TO THE RENDERED SAMPLE - one timestamped DOM snapshot after a quiet settle, captured response bodies, an ambiguity window, and `UNBOUND` with a reason instead of a default true.
12. THE FIELD UNIT HOME IS A READING, NOT A LABEL - bound to `/api/status`. The static `E:\CipherHome` literal was removed at the cause; an unreadable route renders `HOME NOT REPORTED - /api/status`.
13. THE STATE RADIOS MUST LEAVE THE LAYOUT BUT STAY KEYBOARD-REACHABLE.
14. THE COMMAND-CENTRE VIEWS ADD NO MOTION and neutralise the inherited motion.
15. THE SLICE ADDS NO MUTATION CONTRACT - PAUSE and STOP render disabled, the APPROVAL panel links to the RECORD state, and every read is a same-origin GET.
16. A VERDICT THAT CANNOT BE READ IS NOT A VERDICT - text integrity is measured as rendered geometry, never inferred from the DOM string.
17. TWO VISIBLE REGIONS OF ONE COMPOSITION MUST NOT CONTRADICT EACH OTHER - the topbar chip and the ENGINE PULSE card read the same route and must agree, and the fault state must not wear the live green.
18. A PRE-READ PLACEHOLDER MUST NOT ASSERT A CONCLUSION AND MUST NOT WEAR THE LIVE LAMP - it reads `READING <route>`.
19. A DOM STRING IS NOT A PIXEL - a reading-bearing element is measured on screen (rectangle, size, colour, clipping) before it is accepted, and any inspection crop is taken at the measured rectangle rather than at an approximate one.

### 13.3 What was built

- `docs/design/2026-12-03-surface-b-command-centre-plan.md` - the focused design and implementation plan for this slice (NEW, 7,311 bytes, SHA-256 `1de807104635ba0b9a5fd6bbac150d6cd172a37b1d6cb4d4df8571c7f8ff0622`).
- `src/ui/desktop/work.html` - REBUILT to carry the three states and the declared route on every region; the engine chip markup now reads `READING /api/engine` in the `eng na` state instead of asserting `CHECKING` (26,133 bytes, SHA-256 `813fd925a77fe605b88d88f492bfdc543c4eb5727045d269794a3dacd7c08c59`).
- `src/ui/desktop/command-centre.js` - NEW: the renderer that binds each region to its route and renders explicit states, including `renderEngineChip()` which owns the topbar chip from the same `/api/engine` response the engine card reads (48,747 bytes, SHA-256 `11dcfc9334c541c815a9fd8df63bb8528aad8765d8e1c8753e48c86eb52bf6c3`).
- `src/ui/desktop/design-command-centre.css` - NEW: the composition, the one-viewport rule, the motion neutraliser and the scoped verdict-wrap override that leaves the retained record stack untouched (9,319 bytes, SHA-256 `3ae370f81c6aeafcc4de06fe7a1c16aaa6dc626ca8144feb94c32e14ae80dbff`).
- `src/ui/desktop/design-work-ui.css` - the retained stylesheet, extended with the `.eng.err` (fault) and `.eng.na` (unknown) lamp variants the retained chip never had (40,163 bytes, SHA-256 `0325454ed97793a1257e1a76e055cc5f05a8001d0b18cee9f7176a8c3191557c`).
- `tests/surface-b-composition-contract.test.mjs` - NEW, 17 cases: every region and card declares its route, the state switch exists, the retained record stack survives, the process renderer binds the product route fields, the home label is bound rather than static, the gate verdict is readable, the engine chip is bound and its fault state is not green, and the pre-read placeholder asserts nothing and wears no live lamp.
- `tests/surface-b-live-verifier-contract.test.mjs` - NEW, 8 cases: the live verifier may not compare the DOM against a payload fetched after the render, it must measure rendered text rather than the DOM string, and both it and the session capture must measure the plan-of-record note.
- `scripts/verify-surface-b-live.mjs` - NEW: the live browser verifier (54,111 bytes, SHA-256 `fc9b1f7e986d260a74f3b7620146b79f4058b66d8a0bf19db3802fed4ed41f88`).
- `scripts/capture-surface-b-session.mjs` - NEW: the labelled synthetic-session capture (18,835 bytes, SHA-256 `43134cfbc7fb0b16371d13911dd679c21088a66b4fa91dc1dce33036f8b2f885`).
- `scripts/lib/text-integrity.mjs` - NEW: the rendered-geometry probe behind the text-integrity gates (3,722 bytes, SHA-256 `81b7113371c8f172d8a0d0913b412d974f078ee864e531ffe9325eafaccf18d2`).
- `scripts/lib/objective-note.mjs` - NEW: the rendered-geometry probe behind the objective-note gates (2,268 bytes, SHA-256 `4784b48fe2cd827a65d4655c3c79932f89c0e69cdcc57faf929eee7ab25c750a`).

### 13.4 The gate

RED-first, then GREEN, at every step of this slice. The composition contract went RED on the missing home binding before the fix (case 14), then RED on the truncated verdict (case 15), then RED on the contradictory engine chip (case 16), then RED on the live-lamp placeholder (case 17) - each RED proven by temporarily reverting the fix, because a case that failed to apply would have produced a false RED proof. It is 17/17 on the final bytes. The live-verifier contract went RED on its own wrong assertion - `gate.trim().endsWith('true,')` is true for a legitimate `... === true,` expression - and was rewritten to compare the gate VALUE expression; it then gained the rendered-text case (case 6) and the objective-note cases (cases 7 and 8), the latter proven RED at 8 tests / 6 pass / 2 fail before the wiring existed. It is 8/8 on the final bytes. Both contracts were re-run on the exact bytes recorded above at 2026-12-03 12:55Z, exit 0 each.

Live capture: `artifacts/surface-b-live-2026-12-03T12-25-37-807Z/report.json` (91,973 bytes, SHA-256 `03eecea0e77c44f4d25c5e266996955bff81bb21c369cf77d9a661c6ee81454c`) - verdict `PASS_SURFACE_B_LIVE`, 34/34 checks true, `failure: null`, at 2026-12-03T12:25:59.894Z. The PRODUCT console scope is empty (0 entries, 0 page errors); the one negative-control entry is the deliberate 401 `/api/goals` refusal echo, attributed by exact URL and exact status with a declared cardinality. The honesty readings are bound to the rendered sample (`strip_traceable`, `memory_ok`, `pulse_ok`, `chip_ok` all true). The field-unit home gate compares the rendered text with the home the process actually ran on (`L:\CipherScratch\surface-b-2026-12-03T12-25-37-807Z`, `ok: true`). The engine chip agrees with the engine card (`UNREACHABLE` in both, chip class `eng err`), the rendered text carries no truncated element and 6 of 6 gate verdicts readable, and the plan-of-record note is measured visible and readable. The acceptance ports were the sanctioned Cipher 8797 and Covert stub 8796, free before the run and released after it. Captures: `surface-b-run.png` (318,297 bytes, SHA-256 `94490860165121c98f531f4016e33fceedc5d57833de3f2c0394652c1fb4eef8`), `surface-b-resources.png` (279,518 bytes, SHA-256 `8243ebc1aa78df119d163af1c5c4689f672c5c420c528c31efbe8a55060868ae`), `surface-b-record.png` (186,739 bytes, SHA-256 `a2ac5997c146e3af70a9afd79d654fa184beb698d5758d2c529c00a4bbe12719`). All three complete surfaces were read by eye at full frame, and the gate ladder, the engine badge and the plan-of-record note were then read again at 4x, 5x and 6x from their measured rectangles.

### 13.5 The labelled synthetic session

The populated composition is a LABELLED SYNTHETIC SESSION and is filed separately from the gate artefact: `artifacts/surface-b-synthetic-session-2026-12-03T12-26-01-127Z/report.json` (18,059 bytes, SHA-256 `631ed53452c652b2685600846e7c25c8d0e86d1a9bae8e3e9ded0a6b59338749`), verdict `CAPTURED`, label `SYNTHETIC_SESSION - operator-authored plan of record; ZERO EXECUTED STEPS; no model contacted; NOT a restored session, NOT a real mission, NOT the gate artefact`. The goal and the approved plan were created through the product own operator routes (`POST /api/goals`, `POST /api/goals/:id/plan/approve`); the plan steps are operator-authored because no model run is authorised; `execution: {steps_executed: 0, attempts_recorded: 0, model_contacted: false}`, so every gate honestly reads `NOT EVALUATED - NO ATTEMPT RECORDED`. The capture also measures the rendered text integrity of the composition (0 truncated elements; 6 of 6 gate verdicts readable at 123/123 by 20/20) and the plan-of-record note (`PLAN OF RECORD - 3 ACCEPTANCE CRITERIA` at rectangle x 911.83, y 223.59, 169.17 by 8 px, colour rgb(88,117,133), 7 px, visible, in viewport, not clipped). Captures: `surface-b-synthetic-session-run.png` (352,472 bytes, SHA-256 `d063f55cd4e3a5e1e8a653286c256adb3ca256f1d20daa2ef54c44f100d5e916`) and `objective-note.png` (2,916 bytes, SHA-256 `35e0c83ce740a820ad7426e45b542491d3539d641d517f6e09a65e60cadf7cd9`). Ports free before and released after; console 0 entries, 0 page errors.

### 13.6 Defects found in this slice and fixed at the cause

1. A STALE-SAMPLE DIAGNOSTIC IN THE VERIFIER. The verifier re-fetched `/api/workshop/telemetry` after the render and token-searched the raw JSON for the DOM numbers, so run 6 reported `honesty.strip_traceable: false` against a newer sample than the one on screen. The verifier now captures the browser-received `/api/memory` and `/api/engine` bodies, takes one timestamped DOM snapshot after a 1500 ms quiet settle, and derives traceability from the responses received at or before that read with a 400 ms ambiguity window. An unbound reading reports `UNBOUND` with a reason instead of defaulting true, enforced by the live gate `honesty_readings_are_bound`.
2. AN UNSANCTIONED-PORT CAPTURE. The first synthetic capture ran on ports 8795/8794, which are not in the sanctioned acceptance set, so it cannot be acceptance evidence. The ports were corrected to 8797/8796 with free-before and released-after probes; a hard-coded navigation URL survived the first edit and failed the next run, so every literal was changed and not only the environment. The two superseded runs are retained as history and are not presentable.
3. A STATIC PATH LABEL PRESENTED AS A READING. The subbar carried `E:\CipherHome` as a literal that nothing updated, so an acceptance run on a scratch home implied production state. It now reads `/api/status` and renders `HOME NOT REPORTED - /api/status` when the route is unreadable; RED-first as composition-contract case 14, and enforced live by `field_unit_home_is_bound_to_the_running_home`.
4. A VERDICT THAT WAS TRUNCATED ON SCREEN. The retained rule `.step .sb` carried `white-space:nowrap; overflow:hidden; text-overflow:ellipsis`, so the populated verdict `NOT EVALUATED - NO ATTEMPT RECORDED` was cut at the box edge while the DOM still held the whole sentence. Proven by a 4x crop of the capture, not by the report. RED-first as composition-contract case 15; the fix is a scoped override in the command-centre stylesheet that leaves the retained record stack untouched, and the live gates `no_truncated_text_in_command_centre` and `gate_verdicts_are_readable` now measure the RENDERED geometry through the new probe `scripts/lib/text-integrity.mjs`.
5. A CHIP THAT CONTRADICTED THE CARD IT SAT BESIDE. The topbar engine chip read `CHECKING` in the live green while ENGINE PULSE, MODEL IDENTITY and the ticker all read `UNREACHABLE` from the same `/api/engine` route - and the retained `.eng .dot` rule painted the lamp green unconditionally, with no fault variant at all, so even a correctly-labelled fault state wore the live green. RED-first as composition-contract case 16; the command centre now owns the chip through `renderEngineChip()` bound to the same `/api/engine` response the card reads, the fault state wears `.eng.err`, and the live gate `engine_chip_agrees_with_engine_pulse` compares the two readings.
6. A PRE-READ PLACEHOLDER THAT WORE THE LIVE LAMP. The static `CHECKING` markup was a green dot claiming a state before any state was read. RED-first as composition-contract case 17 - the case was temporarily reverted to prove the RED, because the first attempt failed to apply and a silent no-op would have produced a false RED proof; the placeholder now reads `READING /api/engine` and wears `.eng.na` in the unknown colour. The exact mechanism that left `CHECKING` in place was NOT isolated - the retained probe timing was not instrumented at that granularity - so that cause is not claimed.
7. A READING-BEARING ELEMENT THAT WAS NEVER MEASURED. The DOM proved the plan-of-record note held a string, but nothing proved it was on screen, whole, or true. The new probe `scripts/lib/objective-note.mjs` measures its rendered rectangle, colour, size and clipping, the live gates `objective_note_is_visible` and `objective_note_is_readable` were added, and the capture now fails on `OBJECTIVE_NOTE_ABSENT`, `OBJECTIVE_NOTE_NOT_VISIBLE`, `OBJECTIVE_NOTE_NOT_READABLE` or `OBJECTIVE_NOTE_CONTRADICTS_THE_PLAN`. RED-first as verifier-contract cases 7 and 8. The measurement found the note healthy in both states - see 13.7.

### 13.7 Honest observations, not defects

- The RESOURCES bottom row (PROCESS OWNERS, EGRESS, EVENT LOG) carries roughly the lower 60 percent of each card empty after the density pass. It is consistent across the row and is caused by fitting the third row into the viewport, not by a clipping defect.
- The RECORD state keeps the retained stack pre-existing scrolling behaviour, with `07 EVENT STREAM` below the fold.
- Run 6 `honesty.strip_traceable: false` was the verifier defect above and not a product reading.
- Runs 7 through 13 are retained history. ONLY the run of 2026-12-03T12-25-37-807Z and the synthetic capture of 2026-12-03T12-26-01-127Z describe the final source; every earlier Surface B run predates at least one of the home-label binding, the verdict-wrap override, the engine-chip binding or the placeholder fix, so none of them may be presented as the citable set.
- MY OWN READING METHOD FAILED ONCE. I read the synthetic full frame as showing `NO PLAN OF RECORD - THE GOAL LEDGER IS THE ONLY SOURCE` and took several approximate crops that landed on empty background, because the note sits at x 840-1081 in the live state and x 912-1081 in the synthetic state - outside the x-range I was cropping. The note was never defective. The advisor corrected the method: measure the element in the browser, then crop exactly that rectangle from the matching PNG. The measured rectangles were then cropped at 6x and read - the live note reads `NO PLAN OF RECORD - THE GOAL LEDGER IS THE ONLY SOURCE` and the synthetic note reads `PLAN OF RECORD - 3 ACCEPTANCE CRITERIA`, both legible and both agreeing with the DOM. A second misread - a small purple tile in MODEL IDENTITY that I took for a `Cipher gemma4` label - is the MODEL chip graphic reading `MODEL --`. A DOM string is not a pixel, and a pixel is not a defect until it is measured.
- The inspection crops are kept in a separate directory (`artifacts/surface-b-inspection-2026-12-03T12-27-30-000Z/`) so the authoritative artefact directories contain only the report and the surfaces themselves.

### 13.8 What is not claimed

Owner visual acceptance of these captures is UNGRANTED - the capture is evidence for the operator decision, not the decision. The operator has not re-accepted the corrected Covert shell either, so the Covert lane stays PARTIAL. WB-07 is out of scope for this slice and stays open. No model was loaded, no provider was contacted, no credits were spent, and the real-model gate is NOT_RUN. Installation readiness is unproven, and Phases 4, 5 and 6 are unbuilt.

The Worker Mesh receipt `d40fe818-60af-4f51-aa26-895120ccd613` (published 2026-12-03T10:15:25.327Z, verdict PARTIAL) is SUPERSEDED: it cites the run of 09-44-30-705Z and the synthetic capture of 09-45-26-332Z, both of which predate the three visual fixes and therefore do not describe the final source. The superseding receipt is `b604c356-319f-4e6b-8ea2-8819f6e9e2a5` (verdict PARTIAL, published 2026-12-03T13:55:23.846Z), published against the 12-25-37-807Z live run and the 12-26-01-127Z synthetic capture.

A green gate is not visual acceptance. It was exactly the difference between a green report and a readable screen that caught defects 4, 5 and 6 here, and it will catch the next one too.
