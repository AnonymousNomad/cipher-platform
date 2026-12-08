# PLATFORM RESEARCH — ROUND 2, 2026-12-07

Round 1 covered harness effects, verification, context management, constrained decoding, serving
engines, architecture and MCP scale. **This round covers the six gaps round 1 named.** Every figure
is a published finding from the cited source; nothing here was measured on this machine.

---

## 1. Memory — the bitter lesson applies, and Cipher's shape is already right

A survey of **3,283 papers from 2023 to 2026** found agent memory research grew from 91 papers in
2023 to 2,233 in 2026, and memory turned from a feature into infrastructure that agents call, write
to and defend. Its conclusion:

> "The approaches with the strongest evidence are simple: keep the raw history, spend effort on
> retrieval, version facts that change, and bind every record to its origin at write time."

And the number that decides the design:

> **"Retrieval over the raw history, BM25 and a full context often match elaborate memory systems.
> The retrieval method moves accuracy by 20 points and the write strategy by 3 to 8."**

**Knowledge graphs and continuous LLM consolidation are contested. Deletion on request is unsolved.**
One rare paper measured a live multi-tenant service and published its negative results: tenant
isolation held, but **sub-tenant scope was bypassed by direct GET-by-id requests with agent
credentials**, and a synchronous near-duplicate gate discarded a contradicting record before the
asynchronous contradiction detector could evaluate it.

A second source states the same lesson harder: five-tier cognitive taxonomies, custom ontologies,
hand-tuned decay formulas and reflection pipelines running after every turn are **"losing to
something far plainer: durable files and append-only logs, strong on-demand search, disciplined
long-context compaction, and eval-driven loops."**

**Two production rules worth adopting verbatim:**
- **"The hot path should read from long-term memory and never write to it synchronously."** Writes
  belong on a background path at session boundaries.
- **Retrieval degrades in production for a counterintuitive reason:** not because search is bad, but
  because irrelevant past state keeps outranking fresh context. **It is a ranking problem, not an
  embedding problem.**

**What this means for Cipher.** `src/memory.mjs` already has forms, consolidation states,
supersession, staleness, retrieval and a skip log — that is the shape the evidence endorses, and
`helix-adapter.mjs` already does budgeted deterministic recall. **Do not build** knowledge graphs,
continuous LLM consolidation, or decay formulas. Move writes off the hot path. The reported
frontier numbers are 92.5 LoCoMo and 94.4 LongMemEval at ~6,900 tokens per query.

Sources: [openchamber.dev — agent memory research](https://openchamber.dev/blog/agent-memory-research/) · [developersdigest.tech — The Bitter Lesson for AI Agent Memory](https://www.developersdigest.tech/blog/the-bitter-lesson-for-ai-agent-memory-2026) · [gmicloud.ai — agent memory architecture](https://www.gmicloud.ai/en/blog/agent-memory-architecture-working-session-and-long-term-memory-in-production) · [mem0.ai — State of AI Agent Memory 2026](https://mem0.ai/blog/state-of-ai-agent-memory-2026)

## 2. Cloud routing — the classifier must run BEFORE inference, not after

An IEEE paper (INDIACom 2026) built a hybrid framework routing by confidence score and cost-latency:
**78% cost reduction versus cloud-only, 97.8% accuracy, 86% local query execution.**

The production pattern is a **three-pillar routing layer**: data sensitivity (server-side PII
detection), task complexity, and estimated token count — behind a unified gateway with model
aliases, fallback chains and failure budgets.

**The sharpest form, from ComplianceGate (arXiv 2606.31163):**

> "A trained encoder classifier sits before any decoder inference, evaluating each query for
> complexity and data sensitivity, then routing it to an appropriately sized dense model in the
> appropriate geographic location. **PII-containing queries route to local endpoints before any LLM
> computation begins, making data residency violations structurally impossible.**"

The classifier runs sub-10ms; the routing layer runs on CPU and performs no model computation.

**What this means for Cipher.** The cloud tab needs a **pre-inference classifier**. A decision made
after the model starts thinking is not a privacy control. His existing law — every provider OFF
until he enables it — fits this exactly. Context: **56% of enterprises are running or planning
production AI inference on a private cloud** (Broadcom, 2026).

Sources: [ieeexplore.ieee.org — Hybrid Local-Cloud LLM Architecture](https://ieeexplore.ieee.org/document/11525699) · [arxiv.org/pdf/2606.31163v1 — ComplianceGate](https://arxiv.org/pdf/2606.31163v1) · [sitepoint.com — Hybrid Cloud-Local LLM guide](https://www.sitepoint.com/hybrid-cloudlocal-llm-the-complete-architecture-guide-2026/) · [techtarget.com — self-managed and hybrid LLM deployments](https://www.techtarget.com/news/strategies-for-self-managed-and-hybrid-llm-deployments/876454/)

## 3. Evaluation — and the number that tells him where his resident actually sits

**Terminal-Bench 2.0** (ICLR 2026): 89 tasks in real terminal environments, each with a unique
environment, a human-written solution and comprehensive tests. The headline:

> **"Frontier models and agents score less than 65% on the benchmark, with smaller models scoring
> around 15%."**

**Terminal-Bench 4.1** (Nov 2026) keeps 66 tasks and hardens the verifiers for correctness and
resistance to reward hacking. Pass/fail only, no partial credit, pass@1. Current top: Copilot Fusion
71.2%, Opus 5.5 65.8%, Fable 5.2 65.8%, Gemini 4 Carbon 64.5%, GPT-6.2 Astra 62.1%.

**How to write a good task** (arXiv 2604.28093, from a year of reviewing Terminal-Bench tasks):

> **"A prompt is designed to help the agent succeed; a benchmark is designed to find out if it
> can."**

Good tasks are **adversarial, difficult and legible**. The named failure modes: AI-generated
instructions, over-prescriptive specifications, clerical difficulty, oracle solutions that assume
hidden knowledge, tests that validate the wrong things. The v2.0 authors also **screened tasks with
an adversarial exploit agent that hunts for ways to cheat the verifiers.**

**What this means for Cipher.** Two things. First, his resident is in the **~15% class** — that is
the honest expectation to set, not a failure. Second, his own fault-injection walkthrough with an
instrument and a falsifier is already the right instinct; what it lacks is the adversarial exploit
agent.

Sources: [arxiv.org/pdf/2601.11868v1 — Terminal-Bench](https://arxiv.org/pdf/2601.11868v1) · [arxiv.org/html/2604.28093 — What Makes a Good Terminal-Agent Benchmark Task](https://arxiv.org/html/2604.28093) · [klu.ai/benchmarks/terminal-bench-4](https://klu.ai/benchmarks/terminal-bench-4) · [snorkel.ai — Terminal-Bench 4.1 Leaderboard](https://snorkel.ai/leaderboard/terminal-bench/)

## 4. Sandboxing — the NVIDIA red-team checklist, and a vector he already has

The 2026 consensus: **shared-kernel container isolation is not sufficient for untrusted AI agent
code, and LLM-generated code must be treated as hostile.** The isolation ladder runs containers →
gVisor → microVMs (Firecracker ~125 ms, Kata) → confidential computing. The default answer for
untrusted code is **a microVM with its own guest kernel, the agent loop running OUTSIDE the
sandbox, secrets outside too, and egress through an allowlist.**

**The NVIDIA AI Red Team guidance (Jan 2026) is the actionable part.** It names **indirect prompt
injection as the primary threat** to coding agents that execute tools with user-level permissions,
and lists the vectors:

> malicious repositories, pull requests, git histories with prompt injections, `.cursorrules`,
> **CLAUDE/AGENT.md files that contain prompt injections**, and malicious MCP responses.

Its **mandatory** controls:
- **Block network egress to unknown destinations**
- **Block file writes outside the active workspace**
- **Block all writes to agent configuration files or extensions**

Recommended beyond mandatory: sandbox the entire IDE and all spawned functions, use virtualization to
separate the sandbox kernel from the host kernel, prevent reads from files outside the workspace,
require **fresh manual approval for every action that violates default-deny policies**, and use
secret injection to limit credential exposure.

**What this means for Cipher.** His containment module already refuses caller-supplied roots and
routes every scope through one mechanism — that clears two of the three mandatory controls. **The
third is a live gap: his own `AGENTS.md` files are an injection vector, and nothing blocks a write
to them.** He should be measured against that list.

Sources: [developer.nvidia.com — Practical Security Guidance for Sandboxing Agentic Workflows](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk/) · [tembo.io — AI Agent Sandbox](https://www.tembo.io/blog/ai-agent-sandbox) · [taskade.com — AI Agent Sandboxes](https://www.taskade.com/blog/ai-agent-sandboxes) · [ericmjl.github.io — How to sandbox AI agents in 2026](https://ericmjl.github.io/autolearn-knowledge-graph/Raw-Sources/how-to-sandbox-ai-agents-in-2026-firecracker-gvisor-runtimes-isolation-strategies)

## 5. Multimodal — this contradicts the project's own record, and in his favour

llama.cpp handles multimodal through **`libmtmd`**, supported by `llama-mtmd-cli` and by
`llama-server` through the OpenAI-compatible `/chat/completions` API. It supports **image and
audio**; audio is "highly experimental and may have reduced quality."

Local files use `-m model.gguf --mmproj file.gguf`; `-hf` downloads the model and its matching
projector together; `--no-mmproj` loads an `-hf` model as text-only.

**The decisive version fact:** Liquid AI's documentation states **LFM3 requires llama.cpp v0.8.0
(b11960) or later** for multimodal. The `mtmd` C API is `mtmd_init_from_file()`,
`mtmd_tokenize()`, `mtmd_helper_eval_chunks()`, then the normal `llama_sampler_sample()` loop.

Supported vision: Gemma 3 (4b/12b/27b), SmolVLM, Pixtral 12B, Mistral Small 3.1 24B, Moondream2,
Qwen2.5-Omni. Audio: Ultravox 0.5, Voxtral-Mini-3B, Qwen2-Audio / SeaLLM-Audio (poor results).

**What this means for Cipher — and it corrects the project's record.** `SESSION_RECORD_2026-12-07.md`
states *"No --mmproj flag → no vision or audio through r7, although mtmd.dll ships the projectors."*
The real constraint is the **pinned library version**: the certified engine is **b11946**, and
multimodal needs **b11960+**. `mtmd.dll` already ships. So this is a library-version gap, not a
missing-capability gap — considerably smaller than recorded.

**The same source shows how much of llama.cpp the wrapper is hiding.** The upstream CLI exposes
`--swa-full` (default **false**), `-fa/--flash-attn [on|off|auto]`, `--cpu-mask`, `--cpu-range`,
`--prio`, `--poll`, `--threads-batch`. **The certified wrapper exposes none of these.**

Sources: [llama.cpp docs/multimodal.md](https://android.googlesource.com/platform/external/ggml-org/llama.cpp/+/refs/tags/studio-2026.1.3-rc01/docs/multimodal.md) · [docs.liquid.ai — Vision & Audio](https://docs.liquid.ai/deployment/on-device/llama-cpp/multimodal) · [freakyjolly.com — llama.cpp Vision](https://freakyjolly.com/llama-cpp-vision/) · [llama.cpp tools/cli README](https://android.googlesource.com/platform/external/ggml-org/llama.cpp/+/refs/tags/studio-2026.1.1/tools/cli/README.md)

## 6. Orchestration — the missing primitive is a shared task list, not more subagents

Microsoft's Agent Framework documents five patterns that have become the common reference:
**Sequential, Concurrent, Handoff, Group chat, and Magentic** — a manager that dynamically
decomposes a goal, delegates parts and assembles the results.

Macroscope's set adds the one that matters for a build pipeline: **fan-out / fan-in** — one task
produces outputs many tasks consume, then results merge.

The practical distinction, from Addy Osmani: **subagents** spawn specialised children and the parent
manages the dependency graph *manually*; **Agent Teams add the coordination primitives subagents
lack — a shared task list with dependencies.** His worked example is a parent decomposing into three
briefs where each child writes a report file and the third reads the first two.

Anthropic's 2026 trend report frames the shift as requiring task decomposition, agent specialization,
coordination protocols, **environments that show the status of multiple concurrent agent sessions**,
and version control that handles simultaneous agent-generated contributions.

**What this means for Cipher, and it must be read with round 1.** Round 1's harness research said
task-specific subagents help and **generic subagents can hurt**. So the pattern is not "more agents"
— it is role-specific briefs, written reports between them, and a shared task list with dependencies.
His delegation broker already has `mission-dispatch`; **the shared dependency list is the missing
primitive.**

Sources: [addyosmani.com — The Code Agent Orchestra](https://addyosmani.com/blog/code-agent-orchestra/) · [tembo.io — Multi-Agent Orchestration patterns](https://www.tembo.io/blog/multi-agent-orchestration) · [macroscope.com — Multi-Agent Orchestration for Coding](https://macroscope.com/content/multi-agent-orchestration-for-coding) · [claude.com — 2026 agentic coding trends](https://claude.com/resources/guides/2026-agentic-coding-trends-report/capability-trends-what-agents-can-do)

---

## 7. What rounds 1 and 2 together now establish

| Question | Answer, with evidence |
|---|---|
| What moves a weak model most? | **The harness**, not the model. Structured tool use + task-specific subagents. |
| What is the highest-return component? | **Verification.** 1.5–4x from recovering a failed tool call; 13–87% from verifying a solution. |
| What does context management do at a tight budget? | It matters **more**, not less. Structured summarization wins; recoverable elision is a trap. |
| How should tool calling be made reliable? | **Constrained decoding**, XGrammar with a 3–4B model. Cipher cannot do it at all today. |
| Which serving engine? | **llama.cpp** — offload control is what a 6 GB card needs. Concurrency is irrelevant with one slot. |
| How should memory be built? | **Raw history + strong retrieval + versioned facts + origin binding.** Not graphs, not LLM consolidation. |
| Where must cloud routing happen? | **Before inference**, on a classifier. After the model starts, it is not a privacy control. |
| Where does his resident actually sit? | **The ~15% class** on Terminal-Bench 2.0. That is the honest expectation. |
| What is the primary security threat? | **Indirect prompt injection**, including through his own `AGENTS.md` files. |
| What is the missing orchestration primitive? | **A shared task list with dependencies**, not more subagents. |

## 8. Still not covered after two rounds

| Area | Status |
|---|---|
| UI and interaction design for a local AI platform | **NOT COVERED** |
| What "number one platform" requires, feature by feature | **NOT COVERED** |
| Economics of the cloud tab in detail | **PARTIAL** — one cost-reduction figure, no model |
| Model selection for this exact hardware with licences | **COVERED by the owner's own research** |
| How the engine is extended or replaced (r7 cannot be patched) | **NOT COVERED** |
