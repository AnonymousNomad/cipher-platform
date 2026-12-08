# PLATFORM RESEARCH — ROUND 1, 2026-12-07

Everything below is a published finding from the cited source. **Nothing here was measured on this
machine.** Per the project's invariant, a published number justifies a hypothesis and never approves
a change.

---

## 1. The finding that should reorder the whole plan

**Harness design moves weak models more than model choice does.**

*Beyond the Model: Demystifying Harness Effects in Software Engineering Agents* (arXiv 2609.32459)
evaluated mini-SWE-agent and OpenCode with ten models from Qwen and DeepSeek across SWE-bench Pro,
ProgramBench and GitTaskBench, then built NanoHarness to isolate five components. Its findings:

- **"Complex harnesses provide diminishing marginal gains on SWE-style issue repair as model
  capability improves"** — but for weak models the harness is doing the work.
- **"Harness gains come less from adding more scaffolding or spending more tokens, and more from
  regulating how agents explore and act in repositories."**
- **"Structured tool use and task-specific subagents provide the most stable improvements, while
  context compression and generic subagents can hurt repository-generation performance."**

**What this means here.** The `MODEL_ROLE_TABLE` being all `HYPOTHESIS_NOT_SCORED` is a smaller
problem than it looks. The lever is the harness, and the two components that reliably help are
**structured tool use** and **task-specific subagents** — not generic subagents, not compression.

Source: [arxiv.org/abs/2609.32459](https://arxiv.org/pdf/2609.32459)

## 2. Verification is the single biggest lever

The Holistic Agent Leaderboard (ICLR 2026) surveyed agent behaviour across benchmarks:

- **"When an agent successfully fixes a tool call or instruction following error in the middle of a
  run, it is between 1.5x and 4x more likely to succeed."**
- **"When agents use tools to verify candidate solutions — constructing unit tests, producing
  artifacts, cross-referencing search results — they are between 13% and 87% more likely to
  succeed."**

**What this means here.** A verification loop is not a nicety. It is the highest-return component in
the platform, and it costs nothing in model quality.

Source: [proceedings.iclr.cc — Holistic Agent Leaderboard](https://proceedings.iclr.cc/paper_files/paper/2026/file/a0928f924a344aaebbb7f6cd8d56e34c-Paper-Conference.pdf)

## 3. Context management matters MORE at a tight budget — and one approach is a trap

*An Empirical Study of Harness Design for Coding Agents* (arXiv 2609.20804) ran 176 matched settings
across five context-management strategies and four context-window budgets on SWE-bench Verified and
Terminal-Bench 2.1:

1. **Context management becomes increasingly valuable as the context-window budget tightens.**
2. **Structured summarization gives the strongest overall efficiency. Making elided content
   recoverable "adds machinery that models rarely use and yields no accuracy gain."**
3. Planning shifts from an accuracy scaffold for weaker models to a cost saver for stronger ones.
4. Predefined tools help models with weak bash; bash-capable models work fine bash-only at much
   lower cost.

**What this means here.** With one 6 GB card and a small model, context management is not optional —
it is where the budget pays. And **do not build recoverable elision**: the research says models
rarely use it and it buys no accuracy.

Source: [arxiv.org/abs/2609.20804](https://arxiv.org/abs/2609.20804?lid=sfDtdAkypYP9f523)

### 3.1 Repository context is a retrieval problem, and it has a benchmark now

- **Agent Retrieval Bench** (arXiv 2607.24882) isolates the *upstream* problem — which files should
  enter the model before it edits. Its result: **RepoMap wins BCY@8k**, Qwen3-Embedding-8B wins
  Recall@20, and **per-task winners still differ sharply**. No single retriever wins everywhere.
- **CodeNib** (arXiv 2607.25431) serves lexical, dense and structural views per commit. Across five
  models, **selected context policies preserve localization with 50–87% fewer trajectory tokens than
  paired grep/read.**
- Modal's repo-level guide states the consensus: **"Longer context can reduce retrieval pressure, but
  indiscriminately loading an entire repository can waste tokens and dilute relevant information."**

Sources: [arxiv.org/html/2607.24882v1](https://arxiv.org/html/2607.24882v1) · [arxiv.org/html/2607.25431](https://arxiv.org/html/2607.25431) · [modal.com — long-context models for repo-level RL](https://modal.com/resources/best-long-context-open-source-models-repo-level-rl)

## 4. Tool calling: constrained decoding fixes structure, not meaning — and the engine cannot do it

- **Constrained Decoding Eliminates Structural Failures in Small LLMs** (arXiv 2609.23742): CD
  eliminates all structural failures (schema validity **78.6–92.9% → 100%**) but leaves a
  scale-dependent semantic gap. **"The cheapest reliable configuration for structured output is
  XGrammar with a 3–4B model."**
- **StructureBench** (IJCAI 2026): constrained decoding guarantees syntactic validity but does not
  necessarily improve semantic accuracy, and **smaller models may degenerate under complex
  grammars**. For tool calling and schema-constrained JSON it does enable reliable on-device use.
- **Repair, Not Improvement** (arXiv 2608.13959): an enum constraint raises tool-selection accuracy
  **but lowers accuracy on the items where the correct answer is to abstain.** A constraint that
  makes the model always call something is a net loss.
- **XGrammar-2** (arXiv 2601.04426): tag-triggered structure switching, **6x tool-calling
  compilation speedup**, near-zero latency overhead, OpenAI Harmony compliance.

**What this means here — this is the sharpest finding of the round.** The certified engine **refuses
unknown parameters and has no sampling flags at all**, so **Cipher cannot apply grammar-constrained
decoding today through r7.** For a platform whose whole purpose is tool calling with a small local
model, that is a bigger gap than any model choice. It is an engine gap, and it is fixable.

Sources: [arxiv.org/html/2609.23742](https://arxiv.org/html/2609.23742) · [ijcai.org/proceedings/2026/267](https://ijcai.org/proceedings/2026/267) · [arxiv.org/html/2608.13959](https://arxiv.org/html/2608.13959) · [arxiv.org/html/2601.04426](https://arxiv.org/html/2601.04426)

## 5. Serving engines: for one user on one GPU, they are close

Measured on Qwen3.8-27B, RTX 3090, 20 November 2026:

| | Ollama | llama.cpp | LM Studio | vLLM |
|---|---|---|---|---|
| One request, 512-token answer | 43.5 tok/s | 43.8 tok/s | **65.8** (MTP on) | 43.5 tok/s |
| First word | 0.39 s | 0.27 s | 0.27 s | **0.12 s** |
| 32 concurrent, total output | 38.1 → 96.3 | 117.9 → **295.4** | 138.9 | **345.8** |

A second benchmark on an H100 found vLLM and SGLang scaled with load while **Ollama served 33 at 50
concurrent against 1,725** — but that is a concurrency story, and this platform has **one warm
slot**.

**What this means here.** The concurrency advantage of vLLM is irrelevant on a single-user, single-slot
box. What matters is **offload control**, and llama.cpp has the finest of any engine — which is
exactly what a 6 GB card with 16 GB of RAM needs. The engine choice is already right; the gap is
the wrapper's flag surface, not the engine family.

Sources: [homebrewserver.club](https://homebrewserver.club/ollama-vs-llama-cpp-vs-lm-studio-vs-vllm.html) · [winder.ai](https://winder.ai/vllm-vs-ollama-vs-sglang-llm-inference-comparison/) · [freakyjolly.com](https://freakyjolly.com/vllm-vs-llama-cpp-vs-ollama/) · [pragma-code.de](https://www.pragma-code.de/en/blog-vllm-vs-ollama-vs-llamacpp-local-llm-inference)

## 6. Platform architecture: the reference shape

The three-layer model that recurs across the field:

1. **Orchestration** — routes tasks, reacts to events
2. **Agent logic** — plan-execute-verify, model-agnostic by design
3. **Sandbox** — where code runs, isolated and disposable

And the security design worth copying, described from a production deployment: **all sandbox egress
goes through a per-sandbox proxy; a default-deny network policy applies to every sandbox; and
sandboxes only ever see placeholder strings for upstream credentials, with real values swapped in by
the proxy for specific hosts.**

The five-layer variant adds a **gateway** that authenticates users and manages access to models and
MCP servers, sitting between agents and everything they call.

Sources: [tembo.io — Self-Hosted Coding Agents](https://www.tembo.io/blog/self-host-coding-agent) · [sinatra.dev — self-hosted AI coding agents 2026](https://www.sinatra.dev/blog/self-hosted-ai-coding-agents) · [context7.com — self-hosted AI coding assistants](https://context7.com/guides/self-hosted-ai-coding-assistant) · [github.com/ombharatiya/ai-system-design-guide — OpenCode guide](https://github.com/ombharatiya/ai-system-design-guide/blob/main/09-frameworks-and-tools/10-opencoderguide.md)

## 7. MCP ecosystem scale

- **15,930 indexed MCP servers across four major registries**; 56 production-ready catalogued across
  10 categories
- Official support or documented integration across Anthropic/Claude, VS Code, GitHub Copilot,
  Amazon Q, OpenAI's Responses API, Google Cloud, AWS and Cloudflare
- The useful split is **three categories, not two hundred names**: data-connector servers, dev-tool
  servers, and orchestration frameworks
- **Dev tools is the densest category** — GitHub, GitLab, Cloudflare, Vercel, Stripe, Sentry,
  PagerDuty, Atlassian, Docker, Replit
- Anthropic's `modelcontextprotocol/servers` repo is **explicitly scoped to a small set of reference
  implementations**; the MCP Registry is the real catalog

Sources: [digitalapplied.com — MCP Server Ecosystem Tracker](https://www.digitalapplied.com/blog/mcp-server-ecosystem-tracker-50-servers-cataloged-2026) · [raw.ashitaorbis.com — MCP ecosystem 2026](https://raw.ashitaorbis.com/understanding-ai/wiki/mcp-protocol-ecosystem) · [cloudsufi.com — MCP landscape](https://www.cloudsufi.com/resources/articles/mcp-server-ecosystem-and-framework-landscape/) · [agenticweb.wiki — MCP](https://agenticweb.wiki/protocols/mcp/)

---

## 8. What this round did NOT cover — the honest gap list

| Area | Status |
|---|---|
| Agent memory systems — what actually works in production | **NOT COVERED** |
| Hybrid local/cloud routing for the cloud tab | **NOT COVERED** |
| Evaluation design — how to know the platform is good | **NOT COVERED** |
| Sandboxing and security in depth | **PARTIAL** — one reference design |
| UI and interaction design for a local AI platform | **NOT COVERED** |
| Model selection for this exact hardware, with licences | **PARTIAL** — covered by the owner's own research |
| Vision and audio through a GGUF runtime | **NOT COVERED** |
| Multi-agent orchestration patterns | **NOT COVERED** |
| Cost and economics of the cloud tab | **NOT COVERED** |
| What a "number one platform" actually requires, feature by feature | **NOT COVERED** |

This is round one of the research that was asked for. It is not the whole of it.
