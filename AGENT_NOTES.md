# AGENT_NOTES.md — Cipher Platform

Read this first, every turn, before any tool call in this project.

## What this project is
Cipher Platform: Nomad's own equivalent of MiniMax Code, running his own models locally.
Project root: E:\cipher-platform. Separate product from Covert Coder — never merge them.

**Architecture, owner's decision 2026-12-07: Cipher Platform ships INSIDE Nomad OS.** Nomad OS is a
complete operating system (not an app) inspired by Parrot OS and Hack The Box, for video game
development, software engineering and cybersecurity operations. Cipher is software inside it, packed
with its own runtime engine and local models. The OS is what gets built; this repository is the engine
room. **Two tabs only — 01 LOCAL and 02 CLOUD.** Chat and work are the same tab; talk / plan / build are
composer modes, never tabs. The Parrot-style terminal aesthetic covers the whole app face.

## Current operator directives — 2026-12-10

- The Developer's Way SOP is loaded and binding at all times.
- Work one deliverable at a time. Do not run parallel research or test lanes.
- Measure RAM, GPU VRAM, disk and competing Godot work before any test. If headroom is insufficient, request resource admission through the Worker Mesh rather than competing for the machine.
- On 2026-12-09 the owner accepted the rendered face in the questionnaire. This unblocks the visible LIVE control; it does not prove a live cloud turn.
- On 2026-12-09 the owner authorised a loadable whisper model and the sherpa-onnx KWS runtime. BOTH are now installed and measured (2026-12-11): the whisper model is publisher-hash-verified, and sherpa-onnx 2.0.4 with a zh-en Zipformer 3M model and the keyword list @HEY_CIPHER lives under E:/CipherModels/sherpa. The product probes the KWS runtime by RUNNING it, on both C: and E:.
- Resource baseline measured 2026-12-10: 8.02 GB RAM free, 5.42 GB VRAM free, no Godot process; C: had only 1.57 GB free, so later runtime downloads belong on E: after size checks.
- On 2026-12-10 the owner renamed the Advisor to **DELEGATION MODE** and widened it: local models and cloud models
  communicate and work together on one project, with graduated levels and governed checkpoints. The reviewer
  is the **cloud tier** (NVIDIA, AMD Token Lab, MiniMax) so the local cache is never evicted.
- The owner also asked for a Cipher-native resident assistant inspired by the MiniMax Code Bunny mode, with its
  own harness and OpenClaw/Hermes-class abilities, backed by a cloud model (MiniMax M3.1 Flash).
- The design for both is written and NOT built: research/CIPHER_DELEGATION_MODE_DESIGN_20261210.md and
  research/CIPHER_OVERSEER_DESIGN_20261210.md.
- Standing instruction from the owner on 2026-12-10: do not drift from the project, verify everything, run
  actual tests, never trust the code, always verify it.
- The product cloud route is still the deterministic in-process fixture. The owner keys live in MiniMax Code
  config.yaml as LITERALS under provider ids minimax, amd-token-a, nvidia, nvidia-2, provider-9aa06b and
  nvidia-3, and the product sees no CIPHER_CLOUD_* name yet. The bridge is by NAME and only the owner can
  do it: point the MiniMax Code config at the product CIPHER_CLOUD_* names and set those variables once.
  NEVER read, print, log, hash or copy a key value out of the MiniMax Code config.
- LIVE QUALIFIES as of 2026-12-11 (D72): the wake-word runtime is installed and measured, and the product probes
  it by RUNNING the engine. THE MICROPHONE IS NOT YET LISTENING: no continuous capture loop feeds the
  detector, so a wake word has never been detected from a live microphone.

## The active lane
**The original whole-platform goal — restored by Nomad on 2026-12-15.** Build Cipher Platform on the working implementation in E:/pc-manager under CIPHER_MASTER_GOAL_20261208.md and the phase exit gates. DEEP RESIDENT is abandoned by owner decision; its design records are preserved but no implementation, acquisition or weight edit is active. The separate Cipher program weights repository and session remain read-only and are never steered.

D109 is now classified as a measured E4B baseline, NOT_ROLE_QUALIFIED, by evidence/d109-e4b-baseline.json and evidence/phase-03-d109-e4b-role-baseline.md. Product HEAD is 9e421978aac5173b411c0a5a782b309c725e50a7 on feature/plum-circuit-r5-hands; only untracked D108/D109 measurement artifacts are present. The next implementation lane is unfinished Harness Sync work: executable qualification/role batteries, placement-aware evidence and longitudinal scoring. Do not repeat completed D108/D109 measurements or promote unmeasured models.

The model-lineup lane that was active on 2026-12-07 produced `research/LINEUP_2026-12-07.md`
(first lineup, partly approved) and `research/SESSION_RECORD_2026-12-07.md`. That session ended
`aborted / user-stop` with the revised lineup still **pending**. Do not re-derive what it recorded.

## Research index — read before researching anything
| file | covers |
|---|---|
| `research/SESSION_RECORD_2026-12-07.md` | machine budget, runtime facts from source, architectures in llama.dll, what is on disk, licences, open work |
| `research/LINEUP_2026-12-07.md` | the first lineup, partly approved |
| `research/q01` … `research/q15` | fifteen answered engineering questions, each with a threat matrix and provenance labels |
| `research/PLATFORM_RESEARCH_ROUND1_20261207.md` | harness effects, verification leverage, context management, constrained decoding, serving engines, platform architecture, MCP scale |
| `research/PLATFORM_RESEARCH_ROUND2_20261207.md` | memory, cloud routing, evaluation, sandboxing, multimodal, orchestration |
| `research/PLATFORM_RESEARCH_ROUND3_20261207.md` | context engine, harness and Covert offloading, role orchestration, pre-execution scaffolding, SOP-as-instructions, skills governance, metacognition, speculative decoding, KV cache |
| `research/PLATFORM_RESEARCH_ROUND4_20261207.md` | the Agent Workstation: environment engineering, agent-computer interface, tool-surface size, verification layer, reasoning sub-agents, artifact-level learning, browser trust, LSP and DAP, RAM cost |
| `research/PLATFORM_RESEARCH_ROUND5_20261207.md` | UI and interaction design: terminal-as-exemplar, command surface, trajectory reading, consequence-oriented approval, confirmation cadence, latency as a design variable, alert fatigue, verdict-not-confidence, provable trust claims, accessibility |
| `research/PLATFORM_RESEARCH_ROUND6_20261207.md` | settings surface and the four clocks, inference controls, reasoning-depth rule, the ten MiniMax Code conversation affordances, Rewind, approval scope |
| `research/PLATFORM_RESEARCH_ROUND7_20261207.md` | cloud-tab economics: the three endpoints priced from public pages, cache-read at 1/16 of input, and what public price cannot decide |
| `research/PLATFORM_RESEARCH_ROUND8_20261207.md` | **WITHDRAWN — premise rejected by the owner. Do not act on it.** |
| `research/PLATFORM_RESEARCH_ROUND9_20261207.md` | installability, packaging and updates |
| `research/PLATFORM_RESEARCH_ROUND10_20261207.md` | local small-model throughput: the benchmark inversion at real depth, the flag dependency order, quantisation as a file-size lever, prefill |
| `research/PLATFORM_RESEARCH_ROUND11_20261207.md` | the always-on local voice assistant: hot-word engines, the four-stage pipeline, the authority problem |
| `research/PLATFORM_RESEARCH_ROUND12_20261208.md` | the voice pipeline's engineering — speech-to-text, text-to-speech, the stage budget and its levers — and the daemon contract: approval transport, live model switch, test double, service abstraction |
| `research/CLOUD_ENDPOINT_REGISTRY_20261208.md` | the three cloud endpoints, verified; supersedes the 2026-12-07 registry |
| `contracts/cloud-endpoints.json` and `contracts/cloud-endpoints.md` | the machine-readable endpoint contract and the key drop-in instructions |
| `research/PLATFORM_RESEARCH_ROUND13_20261208.md` | the three limits the harness states about itself: egress beyond one process, user-space path boundaries, idempotency versus exactly-once |
| `research/PLATFORM_RESEARCH_ROUND14_20261208.md` | MiniMax Code itself: two-stage compaction, Advisor, Steer/Queue, Side Chat, Compact, Fork, the reasoning ladder's two hidden costs, model pairing, Goal, permissions |
| `research/HARNESS_INSPECTION_20261208.md` | the harness inspection and verdict: 174 of 174 contract tests, what is solid, what is weak, three corrections |

**Two findings that must not be re-derived.** (1) The certified engine is pinned to llama.cpp
**b11946**; multimodal through `libmtmd` needs **b11960+**, so the vision/audio gap is a library
version, not a missing capability. (2) The engine's architecture gate admits only
`lfm3 | lfm2 | qwen2 | qwen35 | gemma4`; every other family needs both a gate widening and a
byte-exact renderer, because `llama_chat_apply_template` does not evaluate Jinja and silently falls
back to ChatML.

**Round 3 findings that must not be re-derived either.** (3) Self-rated confidence carries no
information about correctness — AUC 0.488–0.543, mean 0.512, across nine open-weight models from 1B
to 9B — so no router, gate, retry policy or escalation rule may be built on it; use the scorer, the
tests and the receipts instead. (4) Very small models frequently fail to retrieve or select the correct
skill, so the harness routes tools and skills and the model never chooses. (5) Retrieved instructions
beat retrieved passages (MedQA +10.6 points against +3.9) and few-shot examples taken from a stronger
teacher *lower* accuracy, so the SOP corpus is instruction-shaped: background knowledge, procedure and
common mistakes. (6) 26.1% of community-contributed skills contain vulnerabilities, so skill
provenance must gate capability through a four-tier model.

**Round 4 findings that must not be re-derived either.** (7) The interface over the machine must be
shaped for the model, not for a human — a purpose-built agent-computer interface beats the Linux
shell (SWE-agent, arXiv 2405.15793). (8) A workstation is a **large machine behind a small tool
surface**: one unnecessary related tool took six models from 98.2% to 63.5% on questions they could
answer unaided, and a single code-execution surface tied a rich tool set on pass rate at lower cost.
(9) Compiler, tests, LSP diagnostics and debugger are **gates the controller enforces**, not tools the
model uses; only verification outcomes write memory; an agent halts by declining rather than by
exhaustion (VReAct, arXiv 2609.31937). (10) Discussion-based multi-agent orchestration does not hold for
small models — independent generation plus selection does (SLM-MUX, ICLR 2026) — and planning degraded
performance once verification was present. (11) The browser needs contextual least privilege between
the DOM and the context, with labels that can only decrease in privilege (Prismata, arXiv 2607.08147).

**The Agent Workstation, in one sentence:** the environment supplies facts and verdicts; the model
supplies judgement.

**Open, and it is the first measurement to run:** what the workstation actually costs in RAM on this
machine. Every figure in round 4 section 9 comes from someone else's hardware (about 1 GB pyright, about
2.5 GB tsserver, 245 to 740 MB headless Chromium). On a 16 GB box where spilled layers are the scarce
resource, this decides how much of the workstation fits at all.

**Round 5 findings that must not be re-derived either.** (12) An approval prompt that shows only the
next step is a cumulative authorization failure; the fix is four principles — restate intent, bind to the
exact action, compose the cumulative consequence, keep every claim checkable — with artifact lineage
supplying the evidence (arXiv 2611.28454). (13) The face shows **verdicts, never confidence**: round 3
measured self-rated confidence at AUC 0.488–0.543, and MARC separately forbids conflating capability
with confidence or displaying a band without its target. (14) **Declining is a first-class outcome**,
rendered as a completed result with reason and receipt, never as an error (VReAct; MARC's ABSTAIN
action). (15) Steering from the interface is a real lever on small models — up to 34pp of task-completion
gain from automated drift prevention across a 0.8B–9B ladder (AgentGUI, preliminary). (16) Alert fatigue
is learned disregard of the display: rank the timeline, keep absence as its own state, and remove any
panel that cannot change anything.

**Round 6 findings that must not be re-derived either.** (17) **Every setting carries a clock** —
load-time, session-start, per-turn, or never — and the clock is shown next to the control. A control
that costs a model reload says so before it is touched. (18) **Reasoning level is session-start only**,
shown next to the model because the two together are the cache key; there is no "think harder" control
anywhere, and per-turn depth variation happens through a steering line that costs nothing. MiniMax
Code's own documentation states this as a rule: prefix cache binds to Model + Reasoning Level, and
switching mid-thread forces a full recompute of the history — which on this box is Q2's full prefill.
(19) **Sampling is exposed per-turn and every value goes in the receipt; greedy is forced on scored
probes, never offered.** (20) **Rewind is the missing affordance**: conversation and files rewind
together, each affected file is listed Restore / Delete / Skip, and **conflicts are skipped, never
overwritten**. (21) **Approval scope narrows**: each allow covers one call, and manual approval stays for
delete, overwrite, upload and outbound messaging.

**Round 10 findings that must not be re-derived either.** (22) **A short benchmark inverts its own
conclusion at real length** — measured by one builder on one card: CUDA +20% on a short prompt and 45%
slower at 64K tokens, speculative decoding +25% and −12%, n-gram lookup +400% and −34%, a draft model
+29% and −43%. No throughput claim is accepted without the context depth it was measured at. (23) The
flag order is a **dependency chain, not a checklist**: size the model, then GPU layers, then MoE offload,
then context, then KV type, then speculative decoding, then multi-GPU — and a rebuild can move speed as
much as a flag. (24) Decode on this card is **bandwidth-bound, so it is a file-size problem**: the resident
12B at Q4_K_M measured 4.94 tok/s through 192 GB/s. Drop model size before going below 4 bits; i-quants do
more arithmetic per weight and can be smaller and slower on Pascal, which is still unresolved and still
wants a measurement.

**Round 11 findings that must not be re-derived either.** (25) The hot word exists so the expensive stages
are not always running, it runs locally, and the resident model must never be the thing that is always
listening. (26) **Voice adds seconds, not milliseconds** — one build report measured ~3.4 s of
speech-to-text on a Pi and said the wake word took longer than everything else combined, costing a week
more than estimated. (27) **"Listen" is a new capability class** and is not in the approval matrix; an
always-on detector is visible and stoppable or it does not ship.

**Round 12 findings that must not be re-derived either.** (28) Audio cannot reach the model on the
certified engine — multimodal input needs b11960+ and the engine is pinned at b11946 — so speech-to-text
is **mandatory**, not a preference. (29) The metric for a spoken turn is **final-transcript latency, not
throughput**; a streaming recognizer beats a faster batch model. (30) On one measured machine Piper was
**8.7 to 9.3 times faster** than Kokoro-82M and Kokoro ran below real time, so Piper is the default voice
here and Kokoro needs measured headroom. (31) **Voice mode is its own session** with its own
model-and-reasoning pair, so finding 18 survives and no per-turn reasoning override exists. (32) **No
second resident model for voice** — a handoff evicts and reloads, which is slower, not faster. (33) The
microphone is **gated off while the platform speaks**, or the hot word can fire on Cipher's own voice.
(34) One always-on process with thin clients; do not build a second one, and the tray is a interface onto
it. (35) **The approval path is in the wire protocol from day one** — a transport that cannot carry a tool
decision makes every gated tool hang and auto-deny. (36) A late click must not resolve the wrong prompt;
that is what `confirm_id` is for. (37) A **daemon-shaped test double is infrastructure** from the first
client phase, not a later nuisance. (38) A scheduler without an executor is a plan — no scheduling surface
before one job kind runs end to end. (39) Anything proactive is **cheap-first and intention-gated**: zero
tokens on a quiet day.

**Standing decision, owner's answer 2026-12-07 — the UI base.** The base is
`references/ui-benchmark-face.png` (the instrument face) **combined with** the terminal design in
`references/ui-terminal-chat.png` and slash-command interaction of the kind code apps and environments
use. The terminal reference contributes the prompt grammar and reading order; **its colours must not be
copied** — Cipher uses its own palette. He has already answered this; do not ask again.

**Open, and it belongs to the redesign rather than to research:** the face itself. Round 5 produced
requirements and evidence, not a design.

**Design proposals v1–v5, 2026-12-07 — v5 is the latest.** `design/ui-proposal-v5-20261207.html` and
`design/ui-proposal-v5-20261207.png`. v1–v4 are superseded and kept, not deleted.

**Stop gate, 2026-12-07 — FAILED, and the work stopped.** The owner authorised one more attempt with
a gate: stop if the top bar drifts more than 20 per channel. v5 measured **51.44** on the top-bar brand
and **31.36** on the chips. Cause identified: his brand is a crest image (`/assets/icon-256.png`) that
I do not have, and I substituted a CSS orb. The shell stylesheet `design-chat-ui.css` is also still
missing.

**RESOLVED 2026-12-07 — the source was never missing, only misnamed.** The real face is
`design-20261204\instrument-20261204\cipher-run-instrument-v3.html` in the session workspace: a
physically modelled instrument (brushed anodised plate with a 3–19% value range, recessed wells with
machined chamfers, light pipes that spill, a glass-tube pulse, corner screws) set in **Bahnschrift at
87.5% stretch**. Its own palette is `--cyan:#63d0e6 --violet:#b992ff --red:#ff6b7f --copper:#e58e55
--plate:#13171b`, with the law **cyan is structure, violet is the living edge, copper asks for the
operator, red is fault, grey is unknown**. v6 is that file with **only** the THINKING AND EXECUTION
block replaced by a terminal conversation. Measured drift against the approved image: top bar **2.46**,
left **3.10**, right **3.25**, footer **2.62**, centre **9.58** — and the centre is the intended change.
Five earlier rebuilds from the picture measured 17 to 51.

**Never rebuild from a picture again. Edit the source.**

**Scope correction, owner, 2026-12-07 — read this before researching the engine.** The Covert engine is
**his own engine** (`covert-engine.exe`). The ggml and llama DLLs in `E:\covert-engine-r7` are its
**backend**, not the engine, and **the backend is not a research subject in this programme.** Round 8
researched an upgrade path for it on an assumption that was never checked with him; it is marked
WITHDRAWN and no work depends on it. **Unsloth is also out** — the owner believed it was a runtime
engine, it is a backend, and he directed it be disregarded. Do not raise either again.

**Round 9, 2026-12-07:** `research/PLATFORM_RESEARCH_ROUND9_20261207.md` — installability, packaging
and updates: desktop installers not containers, the manifest → download → SHA-256 → atomic-replace
update cycle, pull-based transport, and a clean-install gate that redirects the user environment to a
temporary directory and keys its evidence to the artifact hash.

**Applied 2026-12-07 to v6, on the owner's word.** Two tabs only — `01 LOCAL` (active) and `02 CLOUD`,
replacing the source's 01 CHAT / 02 WORK / 03 CLOUD. And a **COMPOSER** panel at the foot of the centre
column: the Parrot prompt line, **one mode dropdown** (`MODE BUILD ▾` — clicking it lists PLAN and
TALK, so the composer stays uncluttered), and in the same box the **MODEL** selector
(`gemma-4-e4b-it ▾`) and the **REASONING** selector (`high ▾`). The reasoning block carries a
`READ THE FULL REASONING ▾` affordance. **Open question, not resolved:** the face's own caption says
"the raw chain of thought is not stored", which contradicts the owner's 2026-12-07 requirement to read
the model's internal reasoning. Flagged, not silently changed. Drift after the change:
left **3.11**, right **3.25**, footer **2.62** — the three regions not touched, flat. Top bar moved
2.46 → **4.17** and centre 9.58 → **9.93**, both of which are the intended edits. **The model and
reasoning values shown are sample readings, not live.**

**Design proposal v3, 2026-12-07.** `design/ui-proposal-v3-20261207.html` and
`design/ui-proposal-v3-20261207.png`. v1 and v2 are superseded and kept, not deleted.

**The owner rejected v2.** It flattened the base's palette to grey and changed far more than the
conversation. **v3's rule is: change only the conversation.** Everything else is rebuilt from
`references/ui-benchmark-face.png` — the full violet / cyan / amber palette, the coloured panel headers
and accent bars, the violet italic captions, the `/api/...` hints, the step cards, the bottom-left
signature block and the footer. Only THINKING AND EXECUTION and the composer are new: a terminal
conversation whose box lines are **not** one colour (cyan-dim headers, bright cyan elbow and `$`, white
commands, violet model turns, a purple-tinted reasoning inset, amber tool commands, dim output). Two
tabs only — 01 LOCAL and 02 CLOUD — and talk / plan / build are composer modes, never tabs.

**Lesson, so it is not repeated:** he asked for one area changed and got the whole face rebuilt. When he
names a part, change that part and leave the rest byte-for-byte close to the reference.
Owner's corrections applied: **two tabs only** (01 LOCAL, 02 CLOUD); **talk / plan / build are composer
modes, never tabs**; the **Parrot terminal skin covers the conversation only** — the transcript and the
composer — while every other panel stays the instrument design; approved panel names kept
(MISSION / CURRENT / ACTIVITY / AUTHORITY left; OBJECTIVE, step cards and THINKING AND EXECUTION centre;
ENGINE PULSE / MODEL IDENTITY / LIVE METRICS / APPROVAL / MEMORY SUBSTRATE right) with a plain-language
subtitle under each. Its rules: the heartbeat line
and the dot beside CIPHER are the **only** elements that change colour with model state; selection
(step, tab, goal) is carried by brightness and geometry, never hue; every panel feeds a decision; the
approval card composes the cumulative consequence and carries a receipt. **It is a proposal, not an
approved reference** — `references/` holds the approved ones and was not touched.

**Open, one command, needs his word:** which flags the pinned b11946 build actually exposes. The
current llama.cpp docs use `--spec-type`; `q05` cites `--lookup-cache-dynamic`. Unresolved until the
binary's own help output is read.

**Open question, logged 2026-12-07 on the owner's word: which MCP server Cipher mounts first.** An earlier
session note claimed a decision to make Godot the first adapter, in `src/delegation/`, behind the
six-registry gate. **The repository has no record of it** — `src/delegation/` does not exist and the word
Godot appears nowhere in `E:\cipher-platform`. It is therefore NOT a settled decision. Per D03, MCP server
selection is a platform-mechanism question whose answer belongs with Covert Coder, which is deferred.

Before 2026-12-09 nothing was downloaded. The owner has since authorised the two voice components named in Current operator directives; everything else still requires his word before download.

## Cloud endpoints — configured 2026-12-08, verified (revised the same day)

**Two corrections to what follows.** The credential variables are the product's own `CIPHER_CLOUD_*` names,
not the vendor names first written here — `src/cloud/providers.mjs` reads the product's. And MiniMax stays
on the **OpenAI-compatible** surface, where thinking arrives as `reasoning_content`; the parameter notes
below were written for the Anthropic surface and hold in substance, since `temperature` is fixed at 1 and
`top_p` at 0.95 on both. **Every slot is off by default and needs a spend ceiling before a call; neither
was changed.**

The owner asked for the three endpoints to be set up so he can drop his keys in. They are configured as
a contract. **No credential is present on this machine** — all three variables were absent from user,
machine and process scope when checked — and nothing in the repository holds a key value.

| id | base URL | protocol | credential variable | base URL provenance |
|---|---|---|---|---|
| `nvidia` | `https://integrate.api.nvidia.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_NVIDIA_KEY` | OFFICIAL |
| `amd` | `https://api.tokenlab.amd.com/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_AMD_PLAN_KEY` | SECONDARY, corroborated, **not AMD-official** |
| `minimax` | `https://api.minimax.io/v1` | OpenAI Chat Completions | `CIPHER_CLOUD_MINIMAX_KEY` | OFFICIAL |

**Measured on this machine:** all three are reachable. NVIDIA's model list answers **without a key**
(HTTP 200, 32 models), AMD and MiniMax return 401 unauthenticated. NVIDIA model discovery therefore works
before any key exists.

**Facts that constrain the platform, from MiniMax's own documentation:** seven parameters including
`temperature`, `top_p`, `top_k` and `stop_sequences` are **ignored** on the Anthropic surface, so a receipt
must record that sampling was not honoured rather than claim a value took effect; `max_tokens` counts
thinking tokens; M4 and M3.1-Flash always think and `disabled` returns 400; `output_config.effort` is a
real five-step ladder; `tool_choice` supports only `auto`; and the full `response.content` including
thinking blocks must be appended in multi-turn tool conversations.

**Two MiniMax key kinds exist and are not interchangeable** — a pay-as-you-go API Key, and an M Plan
Subscription Key. Which one goes in `MINIMAX_API_KEY` decides what turns are billed against. That is the
owner's call, not a technical one.

**Still open:** his contracted rates, quotas and rate limits on all three; AMD's base URL against AMD's
own documentation, which one authenticated call closes; and NVIDIA's free-tier terms, which phase 7's
entry gate says to re-read.

## The master goal

Written 2026-12-08: `C:\Users\Grey_\OneDrive\Documents\MiniMax\cipher platform\CIPHER_MASTER_GOAL_20261208.md`.
It carries the pasteable objective, the order of work, the done-conditions per phase, and the calls made
on his behalf so he can correct individual lines. **Revision 2 was written after the harness inspection.**

## The harness — inspected 2026-12-08

**Verdict: the mechanism is solid, one layer is weak, and it needs adjustments rather than an advance or a
rebuild.** Full evidence in `research/HARNESS_INSPECTION_20261208.md`.

Measured this session: 17 harness contract test files, **174 tests, 174 pass, 0 fail**, 81.4 seconds, exit
code 0, working tree clean before and after. `E:\pc-manager` declares no dependencies. The harness is 19
files and 151,315 B — exactly what the 2026-12-07 note recorded, so that note described this code.

**Solid:** the six registries with validators; the default policy failing closed; approvals bound to
`pending_id` + `tool_id` + `args_sha256`; the context contract with grants, revocation receipts and
`UNKNOWN` for an undeclared scope; raw evidence carrying both the requested and the actual model; replay
with zero model calls; the egress guard; one path policy whose check compares real paths; the scoped write
path with a checkpoint, one named file and a named test.

**Weak, in order:** the dossier is not wired — **zero** references anywhere in `src`, which I re-checked
myself — while the role table the harness actually serves from is a static hypothesis table; the producer
and daemon pin CPU and the environment key cannot express a Vulkan run; there is no `listen` capability
class; the egress proof covers one process while missions spawn children; exactly-once is process-level; the
path boundary is user-space; and the orchestrator is one 206 KB live file.

**Three things I told him that were wrong:** D12 is withdrawn, D15 is rescoped, and the credential names in
the contract I first wrote would have been invisible to his product.
## Voice and sensors — what actually exists (read 2026-12-08)

**Rounds 11 and 12 were written without reading this code, and are wrong in their premises.**

`src/capabilities/audio.mjs` — push-to-talk, whisper.cpp CLI preferred, ffmpeg DirectShow capture to 16 kHz
mono, base.en and tiny.en models plus a Silero VAD candidate, audio mode **OFF by default**, cooperative
cancel, `local_only: true` on every refusal, and `conversation_start()` returning a truthful
`CONVERSATION_NOT_IMPLEMENTED`.

`src/capabilities/voice.mjs` — Piper neural as the primary offline TTS at `C:/CipherModels/tts/piper`,
Windows SAPI as the emergency fallback, health probed from disk and never assumed.

`src/voice/loop.mjs` — a voice state machine with `enableAlwaysReady()` ("operator action, never
automatic"), `disableAlwaysReady()`, `mute()`, `bargeIn()`, and `wake_suspended_for_tts` so Cipher's own
speaker cannot self-trigger. Its law: **transcript is not intent, and awareness is not authority.**

`src/engine/admission.mjs` — the organs model: brain, vision, audio. "This laptop cannot hold them all at
once, so organs are lazy-loaded, resource-admitted, and released when idle. Identity, memory and
authority live above this layer and are NEVER part of an organ." The vision organ is observe-only, with
per-request Resource Admission enforced inside the CLI.

**The sensor surface is wider than the microphone**, and it is gated on the workstation bus with a
class: camera with a privacy indicator, screen capture, desktop UIA mutation, ADB device control
including install and reboot, a browser, and Godot.

**Two defects found while reading it.** (a) `admission.mjs` `tts()` reports `windows-sapi`, while
`capabilities/voice.mjs` reports Piper neural as primary — the inventory understates the real backend.
(b) `voice.mjs` plays each utterance by spawning PowerShell `Media.SoundPlayer.PlaySync()`, so every
spoken sentence costs a process spawn, which is the exact per-sentence cost round 12 flagged for Windows.

## The full suite — measured 2026-12-08, and what it does and does not prove

Run against an **empty scratch `CIPHER_HOME`** so the owner's live state could not be touched:

| result | value |
|---|---|
| tests | 924 |
| pass | 802 |
| fail | **116** |
| skipped | 6 |
| duration | 340 s |
| exit code | 1 |
| working tree after | clean |
| node processes after | 11, the same as the baseline |

**This does not mean 116 defects.** The decisive comparison: the harness contract files passed **174 of
174** against the real home earlier the same session, and six of them appear in this run's failures —
`harness-delegation-counterpart`, `harness-local-machine-context`, `harness-local-provider`,
`harness-review-capabilities`, `harness-tier-exclusion-contract`, `harness-write-binding-contract`. Same
code, different home. **Resolved 2026-12-08: the failures were caused by this agent, not by the product.**

**The cause.** The verification commands assigned a scratch path to a variable named `$home`. In
PowerShell `$HOME` is a read-only automatic variable, so the assignment failed and `CIPHER_HOME` was set
to the operator's profile root. `config.mjs` refuses that path with `CIPHER_HOME_UNSAFE`, so every test
that imports it threw. That is why the same six harness files failed both in the 161-file run and in an
isolated 17-file run, and why they pass when the home is set correctly.

**The corrected result.** The same 17 harness files, with `CIPHER_HOME` set to a real scratch directory:
**174 tests, 174 pass, 0 fail, 21.6 s.**

**The profile root was not polluted by these runs.** Nothing Cipher-shaped at `C:\Users\Grey_` was
modified in the last three hours. The `state` directory there is dated 2026-12-03, which matches the
documented 2026-12-03 incident, not today. The home-guard did its job.

**The scratch home never existed.** The first run reported `cipher-verify-home` as created and later
missing. It was never created, for the same reason.

**What IS established (2026-12-08, read from the test sources):** every `home` variable in the suite is a
fresh `fs.mkdtempSync` temporary directory, and every `CIPHER_HOME` reference sets it to a scratch path.
**No test binds to `E:\CipherHome`.** The `fs.rmSync(home, { recursive: true, force: true })` calls in
`boot-guard`, `browser-egress-contract`, `continuity-route-boundary`, `delegation-local-project-evidence`,
`harness-pending-execute-route-contract`, `http-credential-hardening`, `http-refusal-contract`,
`http-same-device-bootstrap` and `execution-trace` therefore target scratch the test itself created.
**The suite cannot delete the operator's live home.**

**Two verification attempts were blocked by the local safety policy and did not run:** a recursive copy of
`E:\CipherHome` to a scratch path, and a re-run of the 17 harness files with a changed working directory.
Neither produced a result, and neither is reported as one.

The named failures cluster into four environmental classes: tests that need the **resident engine** (which
is not running — the owner stopped it and ports 8788/8799 are not listening), tests that need **real
CipherHome content**, tests that need a **running daemon or a browser**, and tests that need the **DSH
external runner**.

**What is still unproven:** how many of the 116 are environmental and how many are real. That needs one
more run against a home with realistic content. The safe way is to copy `E:\CipherHome` minus `bin` to a
scratch path and point `CIPHER_HOME` at the copy — realistic content, live state untouched.

Durable log: `C:\Users\Grey_\AppData\Local\Temp\cipher-fullsuite.log`, 299,978 B. The scratch home was
created by this run and no longer exists; this agent did not delete it.




## Lessons from phase 5 — 2026-12-08 (read before probing anything live)

1. **Name the subject from the primary source.** A probe that waits on `/api/engine`'s `supervisor.model`
   waited 480 s and failed: after a swap the engine served `9f8d30e9…` while that field still named the E4B.
   The live engine's own digest (`model_identity.sha256_observed`) matched against the roster is the only
   thing a run should be named from. (The field itself was fixed; the discipline stands.)
2. **A scratch home must carry the evidence records the gate consults.** `state/model-certifications.json`
   lives in the operator's home. Without a COPY of it, the certified gate refused `cipher-omni` with
   `MODEL_HASH_MISMATCH` — an artifact of isolation, not a property of the model. Copy, never author, and
   hash the copy into the evidence.
3. **The bare "who are you" never reaches a model.** `src/router.mjs` answers it with a static string. Any
   run that must show a MODEL holding the identity has to use a phrasing that does not match that pattern.
4. **In this harness, shell commands carrying JavaScript with braces and quotes inside a double-quoted string
   break the parser.** Put the code in a script file and run the file.

## Lessons from phase 6 — 2026-12-08 (read before touching the cloud tier)

1. **A secret redactor must cover the whole payload at ONE exit, and its test must echo the secret in every
   field a provider controls.** Field-by-field redaction covered the reply text and the tool arguments and
   missed the model list, so a provider that echoed the key as a model id put it into a discovery receipt.
2. **A provider can answer 200 with an error inside the body, or with no choices at all.** A transport that
   reads 2xx as success records an empty answer as a model result.
3. **A rate limit, a usage limit and an empty balance are different answers.** Classify them from the
   provider's own documented codes, carry a retry-after, and let the receipt say NOT_RUN when no model
   answered. Reading them as one failure tells the operator to retry when retrying cannot help.
4. **The cloud tier's client files do not exist** (`src/ui/desktop/cloud.html`, `cloud.js`,
   `design-cloud-ui.css`, `cloud-task.mjs`). 17 cloud tests fail on them by design until phase 7 builds them.

## Lessons from phase 7 — 2026-12-08 (read before rendering anything)

1. **A capture must wait for the panel to settle, not for a fixed delay.** The first telemetry read waits for
   a counter sample; a capture taken early shows NOT MEASURED for a machine that can measure.
2. **`references/ui-benchmark-face.png` is a JPEG with a .png name.** A PNG decoder cannot read it; the
   browser can, and both images must come from one origin or the canvas read is refused as tainted.
3. **A headless screenshot with a virtual-time budget never fires on a page that holds an SSE lane open.**
   Drive the browser over the DevTools protocol instead: it also lets the page's own rectangles be measured.
4. **Never iterate a third time on a picture that did not change.** Two rounds on the metrics panel changed
   nothing; the diagnosis went into the evidence instead.

## Out of scope for this lane — do not do these
- Runtime and engine work: DLL archaeology, chat-template probing, architecture gates, placement
  flags, KV-planner analysis. Engine limits are COST LINES in the lineup, never research tasks.
- Starting or stopping any engine process without his explicit instruction in that turn.
- Re-deriving a finding that already exists in research/ or SESSION_RECORD_2026-12-07.md.
- Downloading anything beyond the whisper.cpp base.en model and sherpa-onnx KWS runtime explicitly authorised by the owner on 2026-12-09. The whisper model is downloaded and hash-verified; KWS is authorised but not yet installed.

## Standing decisions — do not re-open without a new instruction
D01 the own runtime advances; cutover on a named benchmark (D07)
D02 Harness Sync
D03 plan before building
D09 a blocker is a work item until proven otherwise
D10 the runtime is his; engine limits are cost lines, never research tasks

## Pre-flight check
Before any tool call, state in one line which deliverable it serves.
If it serves none, do not run it.

## Hard operating rules — non-negotiable (the Developer's Way, made enforceable)

These are not guidance. Breaking one is a defect in the work, not a style choice.

**R1 — Verify first.** No claim about a file, a process, a count or a state without a tool result from
THIS session that shows it. A compaction summary, a memory note or my own recollection is not a tool
result.

**R2 — A count is a measured fact.** Never write "every", "all" or "each" about a set I did not
enumerate in this session. State the count and the exceptions in the same sentence.

**R3 — A provenance label is a claim about what I did.** OPENED means I fetched the page and read the
text the claim comes from. SEARCH-SNIPPET means I saw only the search result. SECONDARY means someone
else's summary. Never promote one to another — in a document, or in a summary of a document.

**R4 — Never summarise a document more confidently than the document.** Before summarising a source
table, count it. The table is the truth; my sentence about the table is a claim about the table.

**R5 — Verify results by looking.** A render is not verified until I have read the image. A process is
not stopped until I have checked it is gone. A file is not written until I have read it back.

**R6 — Never weaken a check to manufacture success.** If a check fails, report the failure and the
evidence.

**R7 — When the owner names a part, change that part.** Changing more than the named part is a defect.
(2026-12-07: he asked for the conversation changed; v2 rebuilt the whole face and was rejected.)

**R8 — No deletion without a named go.** Ambiguous words are not a go.

**R9 — When caught, name the exact claim and the exact evidence.** A general apology is not a
correction.

### The failure that produced these rules — 2026-12-07

In the round 3, 4 and 5 summaries I wrote "I opened the arXiv abstract for every paper that had an ID"
and "I opened the primary source for all four papers that had an arXiv ID". The audit against the source
tables: round 3 had **12** sources with an arXiv ID and I opened **10**; round 4 had **9** and I opened
**6**; round 5 had **7** and I opened **3**. The documents themselves are correctly labelled and contain
no overstatement — the lie was in my summaries of them. **Count the table before describing it.**

## Evidence rules
Label every claim: RESEARCHED / WRITTEN / IMPLEMENTED / TESTED / VERIFIED / OWNER-ACCEPTED /
BLOCKED, plus NOT VERIFIED, NOT_TESTED, PRELIMINARY, MEASURED.
A green gate is never visual acceptance.
Never read, print, log, hash or store a provider key value. Name the variable, never the value.

## Off limits — never touched
- C:\Users\Grey_\OneDrive\Documents\MiniMax\Cipher program weights\ and its research session
- E:\Cipher (holds Cipher.vhdx, not opened)
- E:\CipherHome\state\llama-api-key
- the token VALUE in %LOCALAPPDATA%\covert-engine\token
- E:\models\north-mini-code\ weights — metadata only, tensor data never read
- E: and L: are his working disks: never freeze them, never lecture him about them

## How to work with Nomad
Push back with evidence. Never agree just to be helpful. Never manage his moods.
He decides; I do the work and report. No permission questions on engineering choices.
When a question is needed, use the ask_user panel and WAIT — do not keep working alongside it.

## The visible LIVE control — measured 2026-12-11

- The face carries ONE LIVE card, in the **LEFT** rail below AUTHORITY. It was first built in the RIGHT rail and
  the real render measured that placement as broken: the right rail needed 871 px of a 780 px column, MEMORY
  overlapped the footer and ran past the viewport. The right rail is 91% full; the left rail is 63% full with a
  ~300 px void. Moving the card into that void keeps 11 of the 15 accepted regions identical in rectangle and
  drift delta. **Do not move it back into the right rail without re-measuring the fit.**
- The card shows MODE, CAPTURE and a plain-language note, plus TURN LIVE ON/OFF. It never claims continuous
  capture: CAPTURE reads NO CONTINUOUS CAPTURE, or ONE-SHOT RECORDING ACTIVE when a one-shot recording really is
  active, or CAPTURE NOT REPORTED when the route reports no capture projection. Nothing is hard-coded to false.
- Measured in a real browser against the real daemon: OFF → ARMED in 1,007 ms → OFF in 1,019 ms.
- **The microphone is still not listening.** No continuous capture loop feeds the wake detector. ARMED is a mode.

## The composer's chat path was broken until 2026-12-11

- **The shipped client could not send a turn.** `src/ui/desktop/app.js` posted `{ message, mode }` to
  `/api/chat`; the operator chat route accepts only `message` (and `delivery` while a turn is live) and refuses
  every other key with **400 INVALID_MESSAGE**. Every turn typed into the accepted face was refused.
- **Why it survived:** nothing had ever driven a turn THROUGH THE CLIENT. The client work measured the face and
  its drift; the API work called the route directly. The phase-10 acceptance run is the first thing that types
  into the shipped composer and sends it.
- **The fix is in the client, not the route.** The route's contract is deliberate, and the product has no
  talk/plan/build concept — the operating profile is only `personal` and `developer`. `send()` posts
  `{ message }` only. `tests/desktop-chat-contract.test.mjs` drives the shipped module and was observed RED with
  exactly `mode` before the fix.
- **The gap it leaves:** the composer's TALK / PLAN / BUILD buttons now move a highlight and nothing else. They
  are a control that cannot change anything. **That is the operator's call** — give the modes a meaning in the
  turn, or take the control off the face. The agent did not invent a meaning.
## The compaction fires live — and its trigger is an estimate (2026-12-11)

- **MEASURED:** a real turn whose estimated prompt was 6,082 tokens crossed the 4,377 checkpoint; the receipt
  says `compaction_ran: true` and `rot_reached: true`, and the turn STILL answered. Until this, the compaction
  had only ever been trigger-tested.
- **The defect it exposed:** the engine's own count for that prompt was **3,696 tokens** — it FIT — while the
  platform estimated 6,082, which is 1.65× the truth and above the rot threshold. **The checkpoint, the rot
  state and the compaction trigger all read a character-based estimate that can be nearly half again wrong.**
  **FIXED 2026-12-11: the estimate is now CALIBRATED** against the engine's own count of the previous turn
  (`src/harness/prompt-estimate.mjs`): the factor went from 1.65x over-stated to 5.3% under, and the false rot
  crossing is gone. **Only a COLD first turn with no prior measured pair for that model/home is
  uncalibrated**: the store persists across conversations, proved by a fresh-process contract test (6/6).
  The corrected probe used the supervisor endpoint and valid GET controls: all four returned 200, while
  every candidate tokenize/count POST route returned 404. No exact pre-call token-count path is implemented.
- **Still unmeasured:** the ARCHIVING half — a live turn that really produces a large tool output. A chat turn
  has none, so the compaction ran and correctly archived nothing (`compaction_archived: 0`).
## The thinking-inclusive output ceiling — enforced live 2026-12-12

- A real turn with `CIPHER_CONTEXT_WINDOW=256` and reasoning enabled refused an incomplete answer with
  `THINKING_INCOMPLETE`. The receipt shows ceiling **64**, thinking **69** (estimated from text), output
  **0**, used **69**, `over_ceiling: true`, `OUTPUT_CEILING_EXCEEDED`. All six live checks passed.
- The first two runs returned HTTP 500 because `approxTokens(rThinking)` passed a STRING into a helper
  that expects messages. A new regression reproduced the exact `(messages || []).reduce is not a function`
  stack; the fix passes `[{ role: 'assistant', content: rThinking }]`. Focused contracts pass **16/16**.
  The valid full suite from the product root is **1,508 tests / 1,434 pass / 68 fail / 6 skipped**,
  with an EMPTY per-file failure-set delta against the baseline and no thinking/ceiling failure.
- Evidence: `evidence/phase-04-output-ceiling-defect.md` and `phase-04-output-ceiling-live.json`.
  The product fix and its test remain uncommitted.

## The always-on wake listener — measured 2026-12-11

- **LIVE now arms a real listener.** `src/voice/wake-listener.mjs` captures short windows, runs the local
  keyword spotter on each one and hands a detection to the turn. It LISTENS; it does not think: nothing in it
  transcribes, calls a model or touches the network.
- **The gates are not optional.** It runs only while the operator has LIVE on, it suspends while Cipher is
  SPEAKING (`wake_suspended_for_tts`), a detection runs ONE turn, and every window is deleted after use.
- **Measured:** HEY_CIPHER detected and “The capital of Portugal is Lisbon.” spoken through a FILE capture
  seam. The latest run (2026-12-12) timed STT 3,270 ms, THINK 11,443 ms (governed), TTS 1,792 ms, total
  16,516 ms. The earlier schema-2 ZERO_EXTERNAL_DESTINATIONS verdict is SUPERSEDED; use the schema-3
  re-analysis and its stated limits. The real microphone was measured separately — 3 windows, 0 detections.
- **Still unmeasured:** a human voice waking it on this machine, and hot-word accuracy for human speech. Over a
  SYNTHESISED corpus (18 utterances) the detector fired on **6 of 7** “Hey Cipher” utterances and on **0 of 10**
  ordinary ones; the keyword list defines the wake as `HEY_CIPHER`, so a bare “Cipher” does not fire — a design
  question, not a failure.
- **The old egress verdict was a FALSE POSITIVE, corrected 2026-12-12.** It counted TCPIP 1370 ROUTE LOOKUPS
  as destinations, treated ETW context pids as owners, and missed that all 50 TCPIP 1300 connection-table events
  in the mic trace were a 0.052 ms start-of-trace dump whose owner is in the message's `PID = N` field. The
  corrected analyser (`cipher-phase08-mission-egress/3`) attributes an owner only from the connection table or
  from pointer AND both endpoints; route lookups stay separate and their process ids are CONTEXT, never proven
  requesters. Re-analysis of the saved mic trace attributed 39 owners, detected both named controls and found
  NO external connection owned by the tree. Pid 16152 was alive at the final snapshot; only its 1.42 s
  network-event span is measured, NOT its lifetime. PowerShell `$PID` is read-only: using `$pid` as a function
  parameter emptied the analyser's attribution table, now renamed and guarded against an empty clean zero.
- **Live child coverage is now measured, not inferred.** The tree watcher publishes each child immediately and
  records GONE; the socket sampler records every watched set with a timestamp. The fresh mic run covered **4/4**
  KWS children over 54 watch passes; the spoken wake run covered **3/3** over 60. TCPIP 1033 supplies live TCP
  owner pids and 1169 supplies owner-tagged UDP sends, with a named UDP control detected. No parsed external
  wake TCP/UDP send was attributed to the tree; the observed `23.61.255.164` connection resolved to outside
  owner 15292. The external route lookup has no owner-bearing chain.
  Matching destination and constrained source is NOT enough: a source IP is host-wide, not a unique socket
  identity. The interim clean verdict was rejected. **NO NETWORK CALL is NOT VERIFIED; phase 9 stays open.**
- **The remaining proof needs requester-bearing events.** Microsoft Security 5156 carries ProcessID,
  application, direction, source/destination addresses and ports. This host has Filtering Platform
  Connection auditing OFF and zero 5156 events. WFP ETW flow events 1039/1040 have endpoints but no
  process owner, so they cannot substitute. The proposed smallest unblocking action is one temporary
  audited LIVE run with No Auditing restored afterwards; the admin host-policy change needs his approval.
  Evidence: `evidence/phase-09-requester-audit-requirement.md` (D80).
  The first approved preflight enabled and restored No Auditing without starting the engine, but found no
  match because Security time filters need LOCAL time and this host's XML ProcessID is DECIMAL. Both are
  fixed and validated against retained events (4 curl records). The renewed approved run then passed:
  637 Security events read, 58 relevant, named TCP and UDP controls detected, ZERO external TCP/UDP
  attempts in the tree, 3/3 KWS live coverage, and No Auditing independently restored. **TCP/UDP NO-CALL
  is VERIFIED; other protocols are NOT VERIFIED.** Current receipt: `phase-09-requester-audit-egress.json` (immutable Security-specific restoration, D94).
- **The loop must yield to the event loop.** It once awaited resolved promises only, and starved every timer
  in the daemon — which would have hung the daemon's own HTTP server.
- **Near silence is not speech.** MEASURED: three seconds of silence transcribes as the confident word “you”
  (rms −90.3 dB) while speech sits at −17.3 dB. The audio is measured first and a near-silent window is
  refused with `NO_SPEECH_IN_AUDIO`.
- **The card tells the truth:** CAPTURE reads `WAKE DETECTOR LISTENING` while the loop runs, and the note says
  the microphone is open for the wake detector only.
## Wake-word licence — RESEARCHED 2026-12-12

- `pkufool` states in the publisher issue that the model licence is **Apache-2.0**. The runtime licence
  and section-4 redistribution obligations are read. The local package has no licence/notice/readme
  files, and the ModelScope reader extracted no licence text, so the declaration is cited to the issue.
- Training-data and `en.phone` provenance is not established. **Commercial packaging or redistribution
  is NOT CLEARED** until those terms and the required notices are recorded (D84;
  `evidence/phase-09-kws-licence.md`).

## Conversation-affordance persistence — measured 2026-12-12

- Side chats and forks persist in `state/conversation-affordances.json` (bounded to 32 of each,
  sanitized, atomic write). The main durable chat log remains authoritative; a restored session is never
  LIVE. Manual Compact checkpoints also persist; resident-context reduction is measured separately in D86.
- Fresh-process contracts: side chat, fork and Compact checkpoint restore with no live turn; interrupted
  queue/steer items are dropped and recorded (`INTERRUPTED_STATE_DROPPED`), and a 100-item fork restores
  with identical count and digest. Affordance and session contracts pass **27/27** (D85). Full suite:
  **1,517/1,443/68**, no per-file failure-set delta. Final process inventory: 0 attributable processes.

## Manual Compact resident-context reduction — measured 2026-12-12

- One Compact archives older durable rounds into ONE lossless JSON file, preserves a control receipt and the
  latest two rounds, and never rewrites the visible durable chat. Synchronization uses durable UUIDs and a
  compacted-through cursor, not timestamps or positions. Retained long replies rehydrate from the durable log.
- Both resident routes use the compacted history; the archive receipt survives relevance filtering. Focused
  contracts pass **37/37**. Full suite: **1,527 tests / 1,453 pass / 68 fail / 6 skipped**, with ZERO added,
  removed or cause-changed failures against the 1,517-test baseline (D86).
- A real first-and-only-call comparison after fresh-daemon restoration measured **4,444 → 4,420 prompt tokens**
  (24 fewer), with zero unrelated trimming and clean process teardown. The compacted reply contained a
  tool-shaped JSON payload instead of a clean summary: **answer quality is NOT ACCEPTED**. This is a verified
  context reduction, not whole-feature answer-quality acceptance. Evidence: `evidence/phase-04-manual-compact.md`.

## Inline-tool recovery and semantic Compact — follow-up 2026-12-12

- Uncommitted legal inline tool payloads now return `INLINE_TOOL_INTENT` instead of being published; the
  resident requests a standalone call or plain prose. Explicit refusals and operator suggestions never execute.
  Archive-control messages also survive the window fitter. Focused contracts: **42/42**. Affected: **126/127**
  with only the pre-existing missing-circuit fixture. Full suite: **1,532 / 1,458 / 68 / 6**, zero failure-set delta.
- Extractive archive-index variants were rejected after live first-call reductions of -41, -38, -1 and -2
  tokens. The D86 absolute-path receipt was restored, but its earlier 24-token reduction was NOT reproduced:
  the restored comparison was 4,418 → 4,448 with multi-call/last-call controls false. **Current reduction is
  NOT VERIFIED and semantic summarization is NOT ACCEPTED.** No more receipt variants were attempted.
  Evidence: `evidence/phase-04-inline-tool-recovery.md`; final process inventory found no test/live process or listener.

## Fixture delegation review — wired and live-verified 2026-12-12

- D0 remains OFF by default. D1/ASK wraps both resident routes with `runWithDelegation`; the reviewer is the
  declared no-egress `fixture/cloud-tier`, never a hosted model. Before acting, stuck, every approach-change
  correction, and work-believed-done are wired. Full durable conversation uses `allChatTurns()`, with tool,
  error and control items. Mission objectives and review receipts do not persist transcript text.
- Contracts: **14/14** delegation/advisor, **214/215** affected with only the known missing-circuit fixture.
- Real resident D1: before_acting and work_believed_done reviews passed, main model unchanged, fixture
  provenance `NOT_RUN / NOT_A_MODEL_RESULT / NONE`, prompt-free review receipts and clean teardown
  (`evidence/phase-04-delegation-live.json`). Full suite: **1,539 / 1,465 / 68 / 6**, with ZERO added,
  removed or cause-changed failures against the 1,532-test baseline; final process and listener inventories
  are empty. No hosted-cloud or packet-level no-network claim is made.

## Adaptive utterance capture — measured 2026-12-12

- `captureUtterance` uses ffmpeg silence detection with a bounded maximum and a clean `q` close. File
  inputs run at real time (`-re`), initial silence does not end capture, natural short pauses survive,
  and source EOF is `source_end`, not `max_duration`.
- `runWakeTurn` replaces the fixed 3-second follow-on with adaptive capture (max 8 s, 900 ms silence),
  restores the governed router handler, and falls back to the detected window with the failure named.
- Focused voice contracts pass **23/23**. The product-route wake run using the FILE seam passed all six
  checks: answer present, governed THINK, TTS ran, spoken output, coherent CAPTURE and truthful file
  source. Spoken answer: “The capital of Portugal is Lisbon.” Total 18,574 ms. Full suite:
  **1,514/1,440/68**, no per-file failure-set delta. Final process inventory: 0 attributable processes,
  0 test browsers, no active trace. A separate REAL-microphone adaptive probe measured `stopped_by:
  silence` at **1.0010625 s** under a 2 s cap on the Realtek microphone, all six checks passing and no
  ffmpeg left (D83). **No human speech or human-voice wake has been measured.**
- **Egress is NOT clean for the adaptive run**: an external route lookup remains unresolved as ETW
  context, so no network call is NOT VERIFIED. Do not promote the adaptive feature into a clean-egress claim.

## Browser-instrument teardown — the lesson (2026-12-11)

- `edge.kill()` kills only the PARENT Edge process. Its children survive and keep the debug port.
- A count taken from `tasklist` cannot see a command line, so an `edge_after` figure from it is an artefact of
  the instrument, not a fact about the machine. The render receipt once said 14, the layout probe said 0 while
  15 profile-owned processes survived.
- Every browser instrument now kills and counts **only** the processes whose command line carries its own profile
  path, and the render receipt carries `edge_after_owned`. Before any browser run, check the profile-matched
  processes and the instrument ports: a stale browser on the same port makes the next run attach to the wrong one.

## Gated cold prompt counting — implemented and live-verified 2026-12-13

- A cold model/home attempts at most one `maxTokens: 1` count per operator turn, and only when the raw estimate crosses the compaction checkpoint. Ordinary cold and warm calibrated turns do not pay for it. The exact value is scoped to its own model-call step, never reused for a later tool round. Refusal preserves the old estimate/fitting path; thinking-incomplete responses retain usage. The shared calibration guard rejects extreme extrapolation ratios without discarding the exact count for an unchanged prompt.
- The historical 9,000-character case measured raw 6,082 against exact/real **3,695** (factor 0.608): compaction **false**, rot **false**, no trimming. The count cost **19,373 ms**. The warm turn made no count: raw 3,936, calibrated 2,393, actual 2,526. Calibration persists raw characters versus actual tokens, not exact-versus-exact.
- Focused **19/19**, affected **59/59**. First full suite exposed five displaced scripted fixtures; those fixtures now model the count explicitly without changing the production gate. Final full suite: **1,547 / 1,473 / 68 / 6**, ZERO failure-set delta against the 1,539-test baseline. Final process/listener inventories are empty.
- The corrected 70,000-character control returned `CONTEXT_EXCEEDED` with no usage, so this is not a universal tokenizer route and the fallback remains required. Extra generation is receipted. Semantic Compact, current reduction, hosted cloud and human wake are not claimed. Evidence: `evidence/phase-04-cold-count.md` and `full-suite-delta-after-cold-count-v3.json`.

## Phase 10 revalidation — measured 2026-12-13

- Current artifact: **859 files / 18,529,909 bytes**, tree SHA-256 `e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e`. Corrected clean install passes **6/6**; the first 60-second LIVE-instrument timeout is preserved. LIVE status is qualified with no missing runtime.
- Real source-tree browser acceptance answered “The capital of Portugal is Lisbon.” through `/api/chat` 200, with one exchange and persistence across reload and daemon restart. Engine pulse settled from REPLYING to IDLE in **4,792 ms**, proving polling lag rather than a persistent stuck state. Assessment **13/13**, engine hold 200, owned Edge 0, no engine/daemon/listener left.
- Clean install boots the copied artifact; acceptance uses the source tree. **A model turn from the installed artifact is NOT PROVEN.** Owner acceptance, live cloud, hosted review, human wake and Phase-10 closure are not claimed. Evidence: `evidence/phase-10-revalidation-20261213.md`.

## Owner-accepted measured resident evidence — measured 2026-12-13

- Nomad accepted revision `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d` with authority `nomad`. `verify-promotion` is fully resolvable with five refs and zero role qualifications.
- Real `/api/engine` and `/api/chat` both emit **MEASURED / matches_serving_model: true** for the exact resident artifact. Live proof **6/6**, engine hold 200, no engine/daemon/listener left. Production launcher binds the accepted dossier paths and takes effect on the next ordinary lifecycle; no production restart was performed.
- Builder now preserves missing measurements as `null / NOT_MEASURED`, never a fabricated zero; real zero stays measured. Crate **50/50 twice**, product dossier **14/14**, launcher-related **15/15**. KV exposure remains a named gap; template identities remain distinct.
- Worker Mesh `cipher-platform` is registered in JSON and SQLite; live mutation admission is ALLOWED. Full suite: **1,548 / 1,474 / 68 / 6**, ZERO failure-set delta against the 1,547-test baseline. Product and engine trees remain uncommitted. Evidence: `evidence/phase-03-serving-measured.md` and `phase-03-serving-measured-live.json`.

## Adaptive-egress audit renewal — owner declined (2026-12-13)

- The 05:57 adaptive run and the earlier 02:33 Security run are distinct; the earlier TCP/UDP proof does not close the adaptive route-context gap. Nomad selected **Leave No Auditing unchanged** in `ask_06359de75d6359881b289910`; no new privileged run was started.
- The requester wrapper now accepts explicit run and receipt paths and records the derived analysis path. Isolated routing contract **1/1**, adaptive focused contracts **11/11**. The accidental mock overwrite of the old receipt was restored exactly and subsequent runs proved its hash unchanged. No Auditing remains active, with zero instrument listeners, voice/engine processes or active trace.
- **Adaptive NO NETWORK CALL remains NOT VERIFIED.** Evidence: `evidence/phase-09-adaptive-egress-readiness.md` and D92.

## Installed-artifact model turn — verified 2026-12-14 UTC

- D93 supersedes D90's remaining model-turn gap for the named artifact. Current tree: **881 files / 18,892,805 bytes**, SHA-256 `37990e945b50e454082380a3bddee48bb42df9d9b129182049194f3485f7cb75`. Clean install **6/6**; source and installed copy still match after the run.
- A real browser/model turn ran from the installed copy, not `E:\pc-manager`. `/api/chat` 200 answered “The capital of Portugal is Lisbon.” One exchange survived reload and daemon restart. Evidence is **MEASURED / matches_serving_model: true** for the accepted revision; assessment **20/20**. Usage **2,047 → 7**, TTFT **9,456.0767 ms**, one completed model call, zero dropped events.
- Engine hold 200, owned Edge 0, ports closed and engine gone. The screenshot was agent-inspected, not newly owner-accepted. Copied dossier verification resolves but has **5 source refs / 0 archive refs**, so a self-contained evidence bundle is NOT PROVEN. External model/runtime artifacts and packaged-installer shape remain outside this claim. Evidence: `evidence/phase-10-installed-artifact-20261214.md`.

## Security evidence provenance restored — D94 (2026-12-14)

- D80's original Security run and bounded analysis are restored under `phase-09-requester-audit-wake.json` and `phase-09-requester-audit-egress.json`; both match their Git blobs from `70306f3` exactly. The wrapper now points to those immutable files. The later adaptive receipts are unchanged.
- Security evidence contract **1/1**: 637 events read, 58 relevant, TCP/UDP controls detected, zero external tree attempts, 3/3 KWS coverage, No Auditing restored. Other protocols and the adaptive run remain NOT VERIFIED; no new audit, engine, microphone or trace ran.
- Whole-goal reassessment: `evidence/phase-10-master-gate-reassessment-20261214.md`. Live cloud, LIVE-card/mode owner decisions, human wake and adaptive/all-protocol coverage remain open. Evidence: `evidence/phase-09-security-evidence-restoration-20261214.md`.

## Engine Pulse TPS projection — D95 verified 2026-12-14

- Root cause: `/api/turn` publishes `tps` / `tps_source`; the client read internal-only `engine_tps`. One binding now reads `turn.tps`. Regression red actual NOT MEASURED, then focused **6/6** and related **37/37**.
- Real source browser shows **7.6 tok/s**, measured serving evidence and clean persistence. Full suite **1,549 / 1,475 / 68 known fail / 6 skipped**, zero failure-set delta against 1,548. Product files remain uncommitted by explicit owner decision in `ask_b7526cbcb38d25a0504936ff`; no staging, commit or push occurred.
- Post-change artifact **881 files / 18,893,309 bytes**, SHA-256 `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff`: clean install **6/6**, installed real turn **7.5 tok/s**, assessment **20/20**. Generic assessment scope claims are now NOT_EVALUATED where the instrument cannot judge; instrument contracts **2/2**. Evidence: `evidence/phase-07-tps-projection.md`.

## GitHub backup — prepared locally 2026-12-14 (D97)

- Nomad explicitly authorized repo creation, necessary commits and push. Product backup commit `c79b5f14ff6f1cef2031858e1677f6895bca2346` is clean. Publication branch `github-main` is no-parent snapshot `54ccc2042246d9a87c157b6ca1138d334c873c50` of the exact tested tree; legacy branches/tags are excluded because deleted historical artifacts contain real channelToken values.
- Target is one public `cipher-platform` repo with `main` = current product snapshot and `planning` = planning history. No open-source licence is selected. No models, runtime binaries, operator-home state or MiniMax config are included. Secret values were never emitted; no current file exceeds 50 MB. D98 records public repo creation; push awaits interactive GitHub authentication.
- Covert Coder is the NEXT companion IDE project after Cipher Platform; it and Cipher program research remain untouched. C: cleanup candidates measured at **86 directories / 1,812,134,612 bytes**, untouched. Evidence: `evidence/github-publication-preflight-20261214.md`.

## Public backup and Monday readiness evaluation — D99 (2026-12-14)

- SSH authentication succeeded as `AnonymousNomad`. Public repo: https://github.com/AnonymousNomad/cipher-platform. Verified `main` = clean one-commit `54ccc2042246d9a87c157b6ca1138d334c873c50`; `planning` initially = `5fd164171578986f3206d4beca6efcedee2459e1`, then carries D99. Only those two branches are present; zero tags. Product remains clean at `c79b5f1`; legacy branches/tags stay local.
- Monday verdict: **local operator preview usable now; general public installer NOT READY**. D95 tree proves clean install 6/6, installed real turn 20/20 and measured serving, but external dependencies, evidence portability, licence/provenance, LIVE-card/mode acceptance, human wake, adaptive/all-protocol egress, live cloud, current compaction reduction, sandbox containment and 68 known failures remain explicit gates.
- Evidence: `evidence/github-publication-verified-20261214.md` and `evidence/phase-10-monday-evaluation-20261214.md`. C: candidates remain untouched; no goal completion is claimed.

## Model lineup is not one resident — D100 (2026-12-14)

- Nomad corrected the install lane: the model programme is a LINEUP, not only the current Gemma E4B. Current certification roster has THREE tiers: `cipher` E4B, `cipher-forge` Qwen3.5-4B and `cipher-omni` LFM3-Omni-2B, each with a 4/4 certification battery. D91 measured-serving acceptance covers only E4B and carries role_qualification_count 0; these evidence classes must not be conflated.
- Owner-approved 2026-12-07 directives remain: DeepSeek-Coder-V2-Lite, the ambiguous “the G” (gpt-oss / Gemma unresolved), and Gemma4-12B HauhauCS uncensored. Proposed-not-approved Slot A/C, LFM2.5-8B-A1B, Google QAT 12B and vision/audio candidates are not silently promoted. North Mini Code, GLM, MiniMax variants, newer DeepSeek, conditional Qwen and the wide re-sweep remain open.
- Inventory: `evidence/model-qualification-inventory-20261214.md`. Current resident install manifest validates 19 dependencies and contracts 2/2 + 2/2, but no orchestrated install run is claimed and it is NOT the whole model programme. No new download, engine test or architecture change was started.

## Full top-to-bottom audit — D101 (2026-12-14)

- Nomad rejected the initial Monday audit as incomplete and stopped implementation. Corrected audit: `evidence/FULL_PROJECT_AUDIT_20261214.md`; earlier Monday evaluation and the first D100 inventory are marked superseded entry points.
- Canonical registry enumeration: **37 entries — 7 present size-match, 2 size-mismatch, 20 missing, 8 unnamed/research/hosted**. `cipher-forge` is historically certified but absent; HauhauCS remains marked TRUNCATED_NEVER_USE despite later 7,381,381,760-byte completion evidence; lfm25-recovery also mismatches. Do not load or silently rewrite these records.
- Remaining explicit gates include actual role/probe batteries and CPU-pin removal, second approval transport, real >256 KiB archiving, identity-writer receipt, skill authoring, D2/D3 delegation, Overseer, Rewind/cumulative approval proof, private-reasoning disclosure, sandbox inheritance, human wake, adaptive/all-protocol egress, live cloud, self-contained install evidence, i-quant/prefix-reuse/workstation-RAM/CUDA-cuDNN measurements, licence/provenance and the 68 known failures. WIP is preserved; no orchestrated install run is claimed.
- D102 completes the required independent review; see below. Evidence: `evidence/model-registry-audit-20261214.json` and `evidence/FULL_PROJECT_AUDIT_20261214.md`.

## Full audit independently accepted — D102 (2026-12-14)

- First independent review returned FAIL with six findings; the second returned FAIL on one executed-markup taxonomy error. Those omissions are corrected, including the D28 workstation authority matrix, the 400-item trim gate, stale honest-record warning, D91 limits and D14/D16/D17/D29 owner decisions.
- Final taxonomy: **23 extraction-dependent + 1 executed markup + 12 seat/job + 5 model/candidate + 3 live-environment + 1 navigation + 21 legacy-surface + 2 page-inventory = 68**, across 31 files. Third independent review returned **PASS**, with zero per-file count discrepancies and no new material contradiction.
- Review record: `evidence/FULL_PROJECT_AUDIT_INDEPENDENT_REVIEW_20261214.md`. **PASS accepts the audit only; implementation remains paused until Nomad explicitly authorizes it.** No product source, model, engine, credential or host policy changed.

## Model artifact identity reconciliation — D103 (2026-12-14)

- Nomad explicitly resumed implementation. The first audit item corrected registry identity only; no model was loaded, swapped, downloaded, served or role-qualified.
- HauhauCS full-file identity: **7,381,381,760 B / SHA-256 59656d7494d6376ca97e9e20b64ea2e16cd97f12ec6d47bfccba91cb785b5134**. The interrupted record is preserved as superseded; current scope is PRESENT_UNVERIFIED. lfm25 preserves its certified 1,246,253,888 B / f6b981dc… pin and marks current 453,693,440 B / b2dbaec3… DO_NOT_USE. cipher-forge remains historically certified but DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE.
- TDD: 3 intended RED failures, related **49/49 GREEN**, known Qwen set unchanged **16/5**. Full suite **1,552 / 1,478 / 68 / 6**, zero failure-set delta against both direct and canonical baselines. Independent verifier `bg_bf78f1a2-ab73-4bdb-b7f7-b62019947bdc` returned PASS and independently ran registry contracts **7/7**.
- Product commit **9e421978aac5173b411c0a5a782b309c725e50a7**; public no-parent main snapshot **9ce42a192b6808b90321d6e77d6a5e86c5aab866** matches its tree. Legacy branches/tags stay local. Evidence: `evidence/phase-03-model-artifact-reconciliation.md` and `model-artifact-reconciliation-20261214.json`.

## “The G” retired as a transcription artifact — D104 (2026-12-14)

- Nomad clarified that “the G” was a talk-to-text error, **not a model name or intended qualification candidate**. Remove the phantom target from the active qualification queue; do not substitute gpt-oss or a Gemma under that label.
- DeepSeek-Coder-V2-Lite and HauhauCS remain separately approved candidates with their existing gates. gpt-oss-20b remains proposed-not-approved Slot C; named Gemma alternatives remain distinct. The original session record is preserved as history and D104 supersedes its ambiguous interpretation.
- Evidence: `evidence/model-lineup-clarification-20261214.md`; live inventory updated. No product source, model file, engine, download, serving configuration or credential changed. Final revised lineup/research remains open.

## DeepSeek roster sweep and the engine-bridge directive — D105 (2026-12-14)

- **Owner standing directive, saved verbatim in the sweep and durable memory:** our engine and infrastructure are ours. Architecture admission, renderers, placement and runtime adjustments are **bridges we build, never pseudo-blockers**. Hardware measurements guide engineering; they are not surrender. This reinforces D10's engine-limits-as-cost-lines rule and does not reopen aimless backend research.
- New V4.1-Flash-1214 research: official 552B MoE / ~475.25-GiB repository storage. Smallest complete GGUF set found is **215.841 GiB**, so current artifacts are not practical for this laptop. No small official distillation was found. NVIDIA's current 34-ID catalogue has zero DeepSeek IDs; AMD/MiniMax remain unverified. No download or provider change occurred.
- **DeepSeek-Coder-V2-Lite remains the practical owner-approved coding candidate.** Its full model licence was read: commercial use with conditions, redistribution notices and paragraph-5 restrictions, not MIT. **DeepSeek-OCR-2** is a proposed separate OCR candidate at 3.389B BF16 / 6.313 GiB, Apache-2.0; compatibility and performance remain NOT_MEASURED.
- Independent verifier `bg_ac37db02-f5b0-48f2-b4f5-e31408940fe9` returned **PASS**, independently recomputing all shard totals and source boundaries. Evidence: `research/DEEPSEEK_ROSTER_SWEEP_20261214.md`; live inventory updated. No product source, model file, engine or credential changed.

## Overnight delegated operations and resource discipline — D106 (2026-12-14)

- Nomad said he was going to bed and delegated continued engineering, administrator/operations work and necessary installation toward a finished, release-ready platform, with no rush and no need to wait for check-ins. Continue the existing lane responsibly; this is not authorization for credential access, destructive cleanup, weakened gates or unmeasured release claims.
- Two bounded research sweeps are running: GLM/MiniMax/vision-audio and Qwen/MoE coding. North metadata-only assessment is written at `research/NORTH_MINI_CODE_ASSESSMENT_20261214.md`: Phase A real block passed, Phase B whole-model serving remains unbuilt. No tensor bytes were read.
- Resource baseline at 2026-12-15T02:08:54Z: **4,811,382,784 B free RAM**, **5,077 MiB free VRAM**, **593,199,104 B free on C:**, **45,025,538,048 B on E:**, **22,191,226,880 B on L:**, zero Godot processes. C: is critically low; no large artifacts belong there. Keep heavy jobs serial and preserve machine usability.

## Final revised lineup independently accepted — D107 (2026-12-14)

- Two bounded source-required sweeps and North's metadata-only assessment are persisted, along with additional discovery-only leads from the 2,084-repository dataset. The final recommendation is `research/FINAL_REVISED_LINEUP_20261214.md`: **HauhauCS baseline → DeepSeek-Coder-V2-Lite bridge → licence-cleared compact challenger comparison**. Existing Omni/Whisper/Piper baselines precede new sensory downloads.
- Compact PROPOSED candidates: Ornith-1.5-9B Q3 (4.306 GiB, licence gate), OmniCoder-9B Q3 (4.306 GiB, Apache-declared), GLM-4-9B IQ4_XS (4.901 GiB, MIT but official role limitation). KAT/35B Ornith/GLM-4.7 are WATCH; Tiel/Holo/MiniCPM/LFM2.5 are REJECT-FOR-NOW for coding. LFM2.5-VL-450M and DeepSeek-OCR-2 are separate sensory proposals. MiniMax flagships and V4.1 are not practical local artifacts.
- GLM/MiniMax/sensory verifier `bg_3d099a93-b991-4889-9ee7-460498062271` initially failed only the LFM threshold wording; correction and re-review `bg_eef7fea2-e8a0-4822-b17b-ab36fc3240a0` returned **PASS**. Commercial use is allowed only while annual revenue **does not exceed US$10M**, including exactly US$10M. Errata were added to LINEUP and SESSION_RECORD.
- Qwen/MoE verifier `bg_8f2e4fb4-87bb-45dc-a266-8de2ed51d404` returned **PASS**, and final assembled-lineup verifier `bg_dfff5054-c18c-4c7a-8dce-7032cc85edef` returned **PASS** after correcting stale review metadata. All five review receipts are preserved in `evidence/FINAL_LINEUP_INDEPENDENT_REVIEW_20261214.md`. D107 is the accepted current recommendation, **not owner approval or model qualification**. Next: measure the approved HauhauCS baseline without downloading, then build the DeepSeek bridge if it earns selection.

## D108 honest GPU placement and HauhauCS baseline — engine committed, baseline partial (2026-12-15)

- Isolated `E:\covert-engine-gpu-placement` branch `cipher/gpu-placement` is committed at **b436a8e1356b54e897cb677720164b10bc9490b3**; the original dirty engine worktree was not reset or bundled. CPU remains default, explicit device selection is fail-closed, valid CLI flags override invalid environment values, and trailing `--device` is rejected.
- Expanded regressions: device selection **4/4**, engine library **9/9**, daemon CLI **3/3**, daemon integration **3/3**; diff check clean. Initial independent review failed two edge cases; focused re-review `bg_23df4819-c497-4e71-80ec-6017bc144e1d` returned PASS. The console test helper now uses `split_once` and preserves the full CRLF asset body without weakening its assertion.
- The owned r7 Gemma4 path ran the approved HauhauCS artifact without downloading under a MODEL lease. Hybrid-16 / ctx-2048 failed before READY with **0xC0000409** in Vulkan graph/warm-up; **zero role turns** and no identity response were obtained. Lease `af17fd28-b11f-45bf-814a-7d70d020700e` was released; port cleanup passed. This is not a role score or qualification. Next is a CPU-only r7 control under fresh admission, not a blind repeat.
- Evidence: `evidence/phase-03-d108-gpu-placement.md`, `evidence/d108-hauhaucs-hybrid16.log`, and `E:/pc-manager/artifacts/placement-series-2026-12-15T08-03-51-029Z.json`.


## D108 follow-up — HauhauCS hybrid-10 measured, not qualified (2026-12-15)

- An invalid generated control (device=cpu with ngl=16) was preserved and excluded. Corrected CPU ngl=0 refused admission honestly: required **8,287,351,424 B** versus **7,339,433,984 B** free; no capacity was manufactured.
- Final hybrid-10 r7 probe reached READY and identity match, answered all four predeclared role prompts, and cleaned up its child port. Timings: load **83,506 ms**, warm-up **104,301 ms**, READY **194,197 ms**; decode **2.16–2.43 tok/s**. Static classifier **4/4 PASS**, but AGENT hit its 220-token cap and executable repair verification remains zero.
- Host free RAM fell to **971,218,944 B** during the run (0.89 GiB after), so hybrid-10 is **NOT_OPERATIONALLY_ACCEPTED** for repeated resident use and **NOT_ROLE_QUALIFIED**. All MODEL leases are released; no engine/listener remains. No DeepSeek bridge or promotion follows from this measurement.
- Final evidence: `evidence/phase-03-d108-gpu-placement.md` and `evidence/d108-hauhaucs-baseline.json` (raw report SHA-256 `1e3c445e2cae02bd7899989f3d6f79edd089e84ca66bf0b3fb52b52fb6878a24`).

---
## [2026-12-15 06:23] Actor: minimax
**Type:** checkpoint
**Status:** blocked
**Summary:** D109 E4B role baseline failed before READY; post-restart state recovered without evidence loss.
**Details:** D108 remains committed at b436a8e1356b54e897cb677720164b10bc9490b3 and planning at e0bcaff8ddac806eed0427ccfdc2a8d2fed7dfdf. D109 used the accepted E4B/r7 artifact at ctx=8192 with ngl=99, batch=256, ubatch=128 and the host-pinned embedding. It failed before READY with exit 0xC0000409 and GGML_ASSERT(ctx->mem_buffer != NULL), with zero role turns and port_closed_after=true. MODEL lease 65653e25-03d2-416e-9e14-fe6e9fa707d7 was released. The r7 executable and compared backend DLLs are byte-identical to the older known-good runtime copies. No engine process, selected listener or active lease remains after the laptop restart.
**Files:** E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json — raw failure report; E:/pc-manager/artifacts/d109-e4b-role-baseline-series.json — exact probe configuration; E:/cipher-platform/evidence/d109-e4b-role-baseline.log — probe summary.
**Next:** Capture the complete engine log for one identical controlled reproduction under a fresh MODEL lease; do not vary placement until the initialization failure is understood.
---

---
## [2026-12-15 06:37] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** The identical E4B/r7 configuration passed after restart with exact identity and four answered role prompts; AGENT remained capped.
**Details:** The D109 diagnostic reproduction used the unchanged accepted E4B/r7 artifact and placement, adding only full engine-log capture. It reached PASS_PLACEMENT_PROBE with identity_match=true, READY after 65,465 ms, load 59,758 ms, 3,652 MiB VRAM used and 5.59 GiB RAM free at READY. TOOL/CODE/AGENT/REFUSE all answered; AGENT reached its 384-token cap before complete verification, so this is a measured baseline, not role qualification. The earlier GGML_ASSERT failure is preserved as a distinct failed run and is not generalized into a model defect. MODEL lease f4a5bab2-be8b-4f31-905b-7f4770af7aab was released; port_closed_after=true.
**Files:** E:/pc-manager/artifacts/placement-series-2026-12-15T12-25-28-532Z.json — successful baseline; E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/report.json — raw replies and full-log path; E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json — preserved failed control.
**Next:** Classify and preserve D109 evidence. Nomad separately raised analytic weight-space programming for DeepSeek-Coder discipline; that idea is parked for discussion, not started as a new implementation lane.
---

---
## [2026-12-15 07:25] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** Exact pre-DeepSeek-WSP resume checkpoint generated from raw evidence and live repository state.
**Details:** The checkpoint preserves D108 completion, D109's failed and successful probes, role caps and static classifications, raw evidence hashes, current repository revisions/statuses, pre-existing install WIP, resource/process state and the read-only research boundary. D109 remains a measured baseline, not role qualification. The first D109 GGML_ASSERT failure remains unexplained and is not generalized. DeepSeek WSP is PARKED_DISCUSSION_ONLY with no artifact acquisition, weight edit, gradient training or contact with the separate research session. No new global skill was added under Nomad's catalog rule.
**Files:** evidence/DEEPSEEK_WSP_ENTRY_CHECKPOINT_20261215.md — human-readable return point; evidence/d109-resume-checkpoint.json — machine-readable custody record; scripts/d109-build-resume-checkpoint.mjs — reproducible generator; PARKING_LOT.md — WSP research idea.
**Next:** Commit and push this checkpoint, then return to D109 classification before opening any separate owner-directed DeepSeek WSP experiment.
---

---
## [2026-12-15 15:11] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** DEEP RESIDENT is the live owner-approved goal; its frozen-specification lane is open and the DeepSeek artifact is not present in the established stores.
**Details:** The live goal record supersedes the compacted summary's stale statement that DEEP RESIDENT was only proposed. COUNTERWEIGHT remains the first circuit inside the broader staged programme. Worker Mesh assignment.check for E:/cipher-platform returned ALLOWED / ACTIVE_ASSIGNMENT_MATCH for notes, evidence and design writes only. Repository HEAD is 92f52bc5b30853c99ea5d4ef34d5094910275adf; existing dirty scripts and untracked raw logs are preserved and will not be bundled. Artifact inspection found E:/models/deepseek-coder-v2-lite empty, no DeepSeek GGUF under E:/models or E:/CipherModels, and no targeted standard Hugging Face cache directories for the official or bartowski artifacts. This is not a claim that no file exists anywhere on every disk; it establishes that no usable copy was found in the established model stores. No download or weight/runtime change occurred. Worker Mesh measured 10,789,015,552 B free RAM, 622,170,112 B free on C:, 43,494,817,792 B free on E:, and zero active leases at 2026-12-15T14:58:55.962Z.
**Files:** AGENT_NOTES.md — current lane and recovery state; research/SESSION_RECORD_2026-12-07.md and evidence/model-qualification-inventory-20261214.md — read-only artifact provenance.
**Next:** Write and self-review the frozen DEEP RESIDENT specification and preregistered batteries, then present them for Nomad's written-spec review before invoking writing-plans.
---

---
## [2026-12-15 16:10] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** DEEP RESIDENT written specification and machine preregistration contract are ready for owner review; the foundation is not frozen.
**Details:** Wrote research/DEEP_RESIDENT_SPECIFICATION_20261215.md and contracts/deep-resident-preregistration-v1.json. The publisher artifact pin is 8,126,607,104 B / SHA-256 30f78fce33d19c4bf68c410cd6504d424346dfbe846b4d3df5558e0be078a2a1 at revision 8f248fa2072348f77a8bc37754e470de1f61866e. The contract fixes arms, case counts and strata, metrics, two experiment seeds, analytic overlay bounds, later-rung batteries, resource admission and terminal failure classes. Self-review corrected a circular acquisition-order statement and clarified measured placement, Nomad-approved Godot references, baseline-solvable denominators and selected-child cleanup. JSON parsing plus 26 semantic/gate-arithmetic checks passed. Specification SHA-256 bf8946c8c540f2be3222bfc12c5ebd98a2b3ab297aabac14f009af8b9e461efe; contract SHA-256 7bc1ccb2fd1109c5172439c8d260596e6397afb1f920b25117915b4b9d238af2. Actual case manifests do not exist yet, no baseline has run, and no artifact, runtime or weight was downloaded, built or edited. Future implementation remains DENIED / NOT_FOUND at E:/covert-engine-deep-resident and no worktree was created.
**Files:** research/DEEP_RESIDENT_SPECIFICATION_20261215.md — owner-review specification; contracts/deep-resident-preregistration-v1.json — machine-readable battery and gates; AGENT_NOTES.md — recovery state.
**Next:** Commit only these focused design records, then ask Nomad to review them and confirm the matched-random-control interpretation. Do not invoke writing-plans, acquire the artifact or implement before written approval.
---

---
## [2026-12-15 16:16] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** Focused DEEP RESIDENT review candidate committed locally; owner written-spec review is now the only open design gate.
**Details:** Commit 44d0e000acb3980da46d61c5f9b5eff225ae73e1 contains only AGENT_NOTES.md, research/DEEP_RESIDENT_SPECIFICATION_20261215.md and contracts/deep-resident-preregistration-v1.json. Cached diff check passed. Existing phase-10 script modifications and all raw logs remain untouched and unstaged. The commit is local and was not pushed. The matched-random-control clause is presented to Nomad as an explicit interpretation choice; PROGRAMME_ADMISSION remains a separate simpler-control value label and does not replace the goal's literal COUNTERWEIGHT thresholds.
**Files:** commit 44d0e000acb3980da46d61c5f9b5eff225ae73e1 — written-spec review candidate; AGENT_NOTES.md — this recovery entry.
**Next:** Wait for Nomad's written-spec decision and random-control interpretation. No implementation plan, case generation, model acquisition, runtime build or weight edit while review is pending.
---


---
## [2026-12-15 16:31] Actor: human
**Type:** decision
**Status:** done
**Summary:** Nomad approved the DEEP RESIDENT written specification and confirmed the matched-random-control interpretation.
**Details:** Through ask_6bdc540b50c20fd96d59e600 at 2026-12-15T16:25:15.356Z, Nomad selected “Random reproduces ≤10%” and “Approve with chosen rule.” Each matched random/scrambled control's signed improvement must therefore be no more than 10% of candidate improvement. Implementation planning is authorized. PROGRAMME_ADMISSION remains separate from the literal COUNTERWEIGHT gates.
**Files:** research/DEEP_RESIDENT_SPECIFICATION_20261215.md and contracts/deep-resident-preregistration-v1.json — approved design records; decisions/DECISION_LOG.md — D110.
**Next:** Record the approval, then invoke writing-plans. Do not implement, generate cases, download the artifact or edit weights under this approval alone.
---

---
## [2026-12-15 16:31] Actor: minimax
**Type:** update
**Status:** in-progress
**Summary:** Owner approval is being recorded without marking the experimental foundation frozen.
**Details:** Worker Mesh again returned ALLOWED / ACTIVE_ASSIGNMENT_MATCH for planning writes. Repository HEAD before the approval record is 44d0e000acb3980da46d61c5f9b5eff225ae73e1. Actual case manifests, implementation custody, runtime receipts and resource admission remain open. The future implementation path remains DENIED / NOT_FOUND and uncreated.
**Files:** AGENT_NOTES.md; decisions/DECISION_LOG.md; research/DEEP_RESIDENT_SPECIFICATION_20261215.md; contracts/deep-resident-preregistration-v1.json.
**Next:** Commit the focused owner-approval record and write the implementation plan under the writing-plans process.
---


---
## [2026-12-15 17:27] Actor: human
**Type:** decision
**Status:** done
**Summary:** Nomad rejected the upstream adapter approach and required direct analytic tensor construction.
**Details:** The inspected upstream low-rank adapter path was discarded before any plan file, adapter, runtime or weight edit existed. DEEP RESIDENT will instead dequantize selected original tensor values, apply a deterministic closed-form delta, and quantize the replacements into owned runtime buffers. No adapter is attached during inference. Every measured arm disables memory mapping; zero scale must reproduce the original quantized tensor bytes and the original GGUF digest remains pinned.
**Files:** decisions/DECISION_LOG.md — D111; research/DEEP_RESIDENT_SPECIFICATION_20261215.md and contracts/deep-resident-preregistration-v1.json — implementation mechanism clarified.
**Next:** Write the foundation/baseline implementation plan around direct tensor substitution, then obtain execution approval and isolated Worker Mesh custody before building.
---


---
## [2026-12-15 17:57] Actor: human
**Type:** decision
**Status:** done
**Summary:** Nomad abandoned the DEEP RESIDENT detour and restored the original whole Cipher Platform goal.
**Details:** Return to CIPHER_MASTER_GOAL_20261208.md and E:/pc-manager, preserving completed work and current artifacts. DEEP RESIDENT design records and D111 remain history only; no implementation, model acquisition or weight edit is active. D109 classification is the immediate recovery action before the unfinished Harness Sync implementation.
**Files:** decisions/DECISION_LOG.md — D112; AGENT_NOTES.md — restored active lane.
**Next:** Classify D109, then continue the original phase work without repeating completed measurements.
---

---
## [2026-12-15 17:57] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** D109 is classified as a measured E4B baseline, not role qualification, with all raw identities reproduced.
**Details:** All six raw D109 artifacts match the checkpoint bytes and SHA-256 values. Wrote scripts/d109-classify-e4b-baseline.mjs, which validates both series reports, exact model identity, four role outcomes, reply hashes, the AGENT 384-token cap, the failed 0xC0000409 control and cleanup. Generation passed 43 checks; a second byte-exact reproduction passed 45 checks. D109 remains NOT_ROLE_QUALIFIED because AGENT capped, executable repair verification is zero and no owner-accepted measured dossier revision was produced. The initial failure remains NOT ESTABLISHED and is not a model-quality conclusion. No production restart, model swap, download, runtime execution or weight edit occurred.
**Files:** evidence/d109-e4b-baseline.json — deterministic classification; evidence/phase-03-d109-e4b-role-baseline.md — human record; scripts/d109-classify-e4b-baseline.mjs — reproducer; evidence/model-qualification-inventory-20261214.md — linked baseline; decisions/DECISION_LOG.md — D112.
**Next:** Commit this focused classification and goal-restoration record, then select the smallest unfinished Harness Sync implementation deliverable from the actual phase contracts.
---


---
## [2026-12-15 19:26] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** C: emergency cold-data move reclaimed 2.28 GB locally with full source/destination hash verification.
**Details:** Nomad selected L:/MEGAsync and explicitly approved moving locally now. The tranche of four completed phase-10 temp clones, opencode/aosp-virt-main.tar.gz, DR-20261206, DR-20261207, CipherBackup and CovertEvidence contained 11,772 files / 2,384,409,389 B. MOVE_COPY_VERIFY_PASS and independent DESTINATION_VERIFY_PASS completed before the nine literal sources were removed. C: free went from 272,183,296 B to 2,553,942,016 B, a measured net gain of 2,281,758,720 B. Final receipt measured 2,539,978,752 B after later background consumption. Manifest f08ffa2bcfa2b290611e1476b8867c4113ead6fe29e1d8c5c3ca955e869ab6de; removal receipt 879d800955f2e982f069a6f2279af1d2d71cf8495a083f53cccdd65ead6df9f9. HEAVY_CPU lease 94201824-1bdd-4493-8609-9f3e9716b286 was released. No active state, credentials, models, projects, toolchains or unrelated WIP were moved. C:/MiniMaxCode remains undecided and untouched.
**Files:** C:/NomadicLabs/StorageIncidents/C-EMERGENCY-MEGASYNC-20261215.md — measured recovery ledger; C:/NomadicLabs/StorageIncidents/tools/move-c-emergency-to-megasync.ps1 — reproducer; L:/MEGAsync/c-emergency-20261215/move-manifest.json and removal-receipt.json — verification evidence; decisions/DECISION_LOG.md — D113.
**Next:** MEGAsync must register L:/MEGAsync through Add sync before cloud-backed status can be claimed. Resume L3 Harness Sync review; keep the remaining storage candidates separate from product work.
---


---
## [2026-12-15 20:35] Actor: minimax
**Type:** checkpoint
**Status:** blocked
**Summary:** Independent review rejected the initial L3 implementation; correction is required before acceptance.
**Details:** The 46/46 focused result remains valid only for covered paths. Reviewer bg_1c5ba589-5e59-4f00-a11a-26e88291a461 found release-blocking redaction gaps, asynchronous history tampering, stale-lock ownership races, broad refusal classification, non-measured revision retention and short-write durability risk. The supplied review diff omitted the four tracked modifications because BASE..HEAD excluded the working tree. The pre-fix TAP suite was stopped and lease 91cb6a95-8503-4d32-943c-327147866017 released. Original implementer was resumed with every finding and required adversarial tests. No product commit or L3 completion is claimed.
**Files:** E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/task-1-review.md — independent FAIL; E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/progress.md — fix round 1; decisions/DECISION_LOG.md — D114.
**Next:** Review the corrected six-file implementation and new adversarial tests, rerun focused contracts, then run the full TAP suite only after the independent fix review passes.
---


---
## [2026-12-15 20:42] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** Storage recovery procedure and durable memory are saved; C: has 8.50 GB free and the original platform lane resumes.
**Details:** Nomad asked for the storage work to be remembered before returning to the project. Saved durable memory note extensions/ad_hoc/notes/note-7f2e16e21ab1d7afe58777a5c2bb5aa27ae8f403148b895db8952004fd7c3f02.md with the tranche, two-pass verification, evidence hashes, exclusions, lease release and MEGAsync limitation. Current measured free space is C: 8,504,926,208 B and L: 20,117,229,568 B. The copy at L:/MEGAsync/c-emergency-20261215 remains local-only until MEGAsync Add sync is configured and synchronisation is confirmed. No global skill was added.
**Files:** evidence/C_EMERGENCY_RECOVERY_CHECKPOINT_20261215.md — compact recovery checkpoint; AGENT_NOTES.md — this resume point; C:/NomadicLabs/StorageIncidents/C-EMERGENCY-MEGASYNC-20261215.md — full ledger; extensions/ad_hoc/notes/note-7f2e16e21ab1d7afe58777a5c2bb5aa27ae8f403148b895db8952004fd7c3f02.md — durable memory.
**Next:** Complete the L3 correction round and independent re-review, then run the full TAP suite. Do not reopen storage cleanup unless new evidence or the MEGAsync configuration changes.
---


---
## [2026-12-15 21:52] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** L3 correction tests are independently green; the scoped independent verdict is still pending.
**Details:** Corrected implementation uses canonical scrubSecretText, post-binder history revalidation, atomic tombstone writer transitions, explicit refusal scoring, measured-only identity IDs and complete durable writes. Controller reran 15/15 L3, 39/39 focused mission/dossier and 11/11 related resume/permission tests; implementer also passed 5/5 OS-contention stress and git diff --check. The six-file re-review diff is complete. The first re-review dispatch returned ROLE_MISMATCH because Verifier cannot write a report, so a fresh final-text-only read-only review was dispatched. No verdict has arrived; L3 is not accepted and the full TAP suite has not been started after the correction.
**Files:** evidence/phase-04-l3-fix-round1.md — correction evidence and pending gate; E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/review-round1-working-tree.diff — complete six-file review diff; AGENT_NOTES.md — this checkpoint.
**Next:** Read the scoped verdict and require every original finding ADDRESSED plus PASS/PASS. Only then run the full TAP suite and classify its failure set against D103's canonical 68-failure baseline.
---


---
## [2026-12-15 22:04] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** Independent L3 re-review returned PASS/PASS; the final full TAP regression is running.
**Details:** Scoped reviewer bg_9b4bf726-2040-4ca2-acda-cad46a49c612 marked all seven original findings ADDRESSED, with no new Critical/Important breakage or vacuous tests. Verdict: SPEC COMPLIANCE PASS and TASK QUALITY PASS. The six-file diff and 15/15, 39/39, 11/11 controller test results are preserved. Lease 4b2c1e55-8d47-419b-a0f2-ce347b7282e6 now covers the final full TAP suite. L3 remains uncommitted and is not accepted until the suite and canonical failure-set comparison complete.
**Files:** E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/task-1-fix-review.md — independent PASS/PASS; E:/pc-manager/.superpowers/sdd/phase-04-l3-longitudinal/progress.md — task review complete, full regression pending; evidence/phase-04-l3-fix-round1.md — verdict and remaining gate.
**Next:** Classify the full TAP suite and compare every failure with D103's canonical 68-failure baseline; then close L3 only if there is zero added, removed or cause-changed failure.
---


---
## [2026-12-15 22:43] Actor: minimax
**Type:** checkpoint
**Status:** in-progress
**Summary:** L3 independent review and full TAP regression both pass; one isolated live observation remains before evidence closure.
**Details:** Independent scoped review returned PASS/PASS with every original finding ADDRESSED. Direct TAP completed at 1,567 tests / 1,493 pass / 68 known fail / 6 skipped. A two-test classifier regression first proved absolute/relative Windows failure-name path forms differed, then canonicalization showed zero added, removed or cause-changed failures against D103. Full-suite lease 8b360ca0-7065-49fe-942c-023fb2a958af was released. L3 product files remain uncommitted. MODEL lease b3dc6c50-49b3-4719-a45b-e5e9731354cb now covers one isolated real E4B/r7 local mission and observation verification; production 8741 and its state are excluded.
**Files:** evidence/phase-04-l3-fix-round1.md — review and full-suite result; evidence/l3-full-suite-direct-classification.json — 68 failures; evidence/l3-full-suite-direct-delta.json — zero delta; scripts/phase04-suite-compare.mjs and phase04-suite-compare.test.mjs — classifier fix and regression; phases/phase-04-l3-live-proof.md — live acceptance brief; decisions/DECISION_LOG.md — D115.
**Next:** Verify the real mission's observation id, chain, identity and receipt hashes, stop the isolated daemon/engine, release the MODEL lease, then close L3 with its remaining limits stated.
---


---
## [2026-12-16T02:27:21.417Z] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** L3 live evidence loop is closed by a real local mission and separate stored-evidence verification; executable role qualification remains open.
**Details:** Real E4B/r7 run harness-run-4e167224-2717-4837-aa94-73068432a925 completed through local:covert-engine and wrote observation c8bc0a18aa4ed71117eff73491688d6ff852319460410ee2d57f476bb136b57d. Its run/receipt evidence hash is 8fa215eef1d1162ea75768c009b6216ae04dc3212d40aeeceb6b2237f9a88e9d. The observation has a valid null first link, COMPLETE outcome, NOT_EVALUATED semantic correctness, NONE eligibility effect and explicit NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED identity. Model SHA-256 f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc is unchanged before/after under the accepted Vulkan placement. Attempt 1 failed on the probe's acceptance alias; attempt 2's real mission succeeded but its verifier used the wrong call/identity fields. Both failed attempt records remain unchanged; the corrected verifier closed the stored real run without another model launch. Fresh checks: 17/17 probe+L3 tests, 21 independent raw-evidence checks and 22 generated-checkpoint audits. Ports 8772/8793 are closed, both MODEL leases were released and zero leases remain. No product commit or production action occurred. The architecture verdict is to retain the working harness and change only the r7 role bridge/executable battery next.
**Files:** evidence/l3-live-observation.json — attempts and separate verified closure; evidence/phase-04-l3-live-proof.md — human log; evidence/phase-04-l3-live-checkpoint.md — generated checkpoint with opened literature and architecture verdict; evidence/phase-04-l3-role-gate-literature.json — opened sources; phases/phase-04-l3-live-proof.md — measured amendment; skills/l3-live-observation-proof/SKILL.md — project-local procedure; scripts/phase04-l3-live-checkpoint.mjs — checkpoint generator; decisions/DECISION_LOG.md — D116.
**Next:** Finish the remaining Harness Sync permission/read-path and placement-aware serving contracts; keep the PENDING coding entry ineligible. Harness Sync and the whole platform remain incomplete.
---


---
## [2026-12-16T13:03:12.503Z] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** The real E4B/r7 role-coding-v2 battery and deterministic evidence closure are complete; the result remains MEASURED/PENDING and NOT_ROLE_QUALIFIED.
**Details:** The canonical one-case battery ran through the fail-closed r7 bridge with exact model, runtime and placement identity. The uncapped answer used literal SEARCH:/REPLACE: syntax rather than the required marker grammar, so the AppContainer oracle returned UNPARSED/PATCH_INVALID, applied nothing and ran no pre/post-fix test. The qualification aggregate is correct=0, unparsed=1, total=1. Bundle/result digest 351c11cfc379cc1ea1f1643cc07e1e34671216c1c1a76552cd3252c482dde34a staged revision 94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306 with accepted=false and verification=PENDING; current.json and the accepted source remain at D91 revision 0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d. Independent read-only audit bg_c527232d-1b33-42a1-8dc5-c7d5d202ce7c returned PASS. The checkpoint generator's failing-first module-not-found state and later newline/NUL escaping failure were preserved and repaired without weakening the contracts; all 4 tests now pass, generation performs 104 checks, and --check reproduces both checkpoint files byte-for-byte. A project-local procedure was added; no global skill was registered. The raw scratch token-file path was not opened, read, hashed, copied or included in generated outputs. No model rerun, inference, owner acceptance, production action, product commit or engine commit occurred during this closure.
**Files:** evidence/phase-04-role-coding-v2-checkpoint.json and .md — deterministic real-evidence checkpoint; evidence/phase-04-role-coding-v2-literature.json — opened sources; scripts/phase04-role-coding-v2-checkpoint.mjs and .test.mjs — reproducer and tamper contracts; skills/r7-role-battery-proof/SKILL.md — project-local procedure; E:/pc-manager/artifacts/role-coding-v2-20261216T015826Z — preserved raw run and staging; decisions/DECISION_LOG.md — D117.
**Next:** Implement the smallest failing-first product read/serving contract that selects only appropriately ACCEPTED measured revisions with exact artifact/environment identity and refuses hypotheses, unmeasured entries and this PENDING candidate. Keep all existing product/engine WIP uncommitted and leave the later whole-platform phases ordered.
---

