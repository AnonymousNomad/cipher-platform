# PLATFORM RESEARCH — ROUND 4, 2026-12-07

Scope: **the Agent Workstation** — giving the model a machine of its own, stocked with compilers,
debuggers, language servers, a browser and developer tools, so the laptop carries the load the model
cannot carry in its weights. Plus the three things the owner asked about alongside it: ultra-reasoning
sub-agents, continuous learning from mistakes, and a built-in browser.

Rounds 1–3 covered harness effects, verification, context management, constrained decoding, serving
engines, architecture, MCP scale, memory, cloud routing, evaluation, sandboxing, multimodal,
orchestration, the context engine, Covert offloading, metacognition and skills. **This round does not
re-derive any of it.** Where round 3 already answered something, this document cites it and moves on.

**Nothing in this round was measured on this machine.** Every figure is a published finding from the
cited source.

---

## 0. How to read the provenance labels

| label | meaning |
|---|---|
| OPENED | I fetched the page this session and read the text the claim comes from. |
| SEARCH-SNIPPET | Only the search result text was seen. The page itself was not opened. |
| SECONDARY | A vendor blog or wiki compiling other people's results. Numbers are not first-hand. |
| LOCAL | Evidence from this repository or this machine. Outranks any web claim about this box. |
| NOT VERIFIED | Recorded as a claim, not established. |

---

## 1. Naming the idea — you are describing something that already has a name

The owner asked for help wording this. The idea is sound and it is not new; it has three names in the
2026 literature, and each one names a different layer of the same thing.

| layer | the name | what it means |
|---|---|---|
| the machine | **agent environment engineering** | the resources, constraints and interfaces that shape agent behaviour |
| the surface | **agent-computer interface (ACI)** | a purpose-built interface over that machine, shaped for a model rather than a human |
| the spine | **verification layer** | deterministic gates at each specification level, with a controller that enforces every verdict |

**The one-sentence definition to use:**

> The workstation supplies **facts and verdicts**; the model supplies **judgement**.

That is the sharpest form of “the laptop carries the load the model doesn't have to”. The model never
has to know whether the code compiles, what a symbol resolves to, whether the test passes, or what the
page actually rendered — the machine answers, deterministically, and the model decides what to do about
it. Everything in this round is a consequence of that sentence.

**Vocabulary worth adopting:** *affordance* (what the environment makes possible), *tool surface* (the
set of actions the model can actually invoke), *gate* (a zero-cost deterministic check), *judge* (an
optional model-based check), *verdict* (the output of either), *workstation* (the whole machine).

---

## 2. Your laptop metaphor is right — and the literature says the interface must not be a human's

**SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering** (arXiv 2405.15793, v3).
OPENED. This paper is the direct ancestor of the idea, and its opening sentence is the owner's own
metaphor:

> Just as humans benefit from powerful software applications, such as integrated development
> environments, for complex tasks like software engineering, we posit that **LM agents represent a new
> category of end users with their own needs and abilities**, and would benefit from specially-built
> interfaces to the software they use.

> SWE-agent's custom agent-computer interface (ACI) **significantly enhances an agent's ability to
> create and edit code files, navigate entire repositories, and execute tests and other programs**.

Measured: pass@1 of **12.5% on SWE-bench** and **87.7% on HumanEvalFix**, against a previous best of
3.8% for non-interactive LMs. The ACI offers a small set of simple actions for viewing, searching and
editing files, uses **guardrails to prevent common mistakes**, and gives the agent **specific, concise
feedback about a command's effects at every turn**. The paper's central claim is that an ACI tailored
for LMs outperforms interfaces designed for humans — the Linux shell included.

**Pushback number one, and it is the important one.** A seasoned engineer's laptop is built for a
seasoned engineer. A terminal, a file manager, a debugger UI and a browser tab bar are all shaped for
a human hand and a human eye. The evidence says the machine should be the same and the *interface*
should be different: few actions, guardrails on the common mistakes, and feedback that says what the
command actually did. So the answer to “give it a laptop like mine” is **yes to the machine, no to the
human interface** — build the tools, then build a model-shaped surface over them.

---

## 3. The workstation is a large machine behind a small tool surface

This is the finding that most changes the shape of the idea, and it cuts against the obvious reading of
“pack it with everything”.

### 3.1 Tool count actively costs a small model accuracy

From a vendor page compiling several studies (**Reduce the tool surface**, mahalsystems.ai).
SECONDARY — the underlying studies were not opened, so treat the numbers as reported, not verified.

| finding | number |
|---|---|
| four task-level tools beat both 8–10 single-purpose tools and one catch-all tool | — |
| six diagnosis tools ranked the true cause first more often than all 24 | **82.8% vs 78.0%**, on a quarter of the tokens |
| one related but unnecessary tool, on questions the model could answer unaided | pooled answer rate **98.2% → 63.5%** across six models |
| growing the list from 8 to 128 tools | **12.3 to 17.5 points** lost across 21 model configurations |

The page also reports that deferring tools behind a search step cuts tokens per turn from 233.3k to
12.6k with 1,500 extra tools at constant success — **but only if search returns every tool the task
needs.** An agent handed an incomplete set succeeded on 2 of 39 tasks against 26 with the needed tools,
and a weaker model lost 14.9 to 27.8 points driving discovery itself.

**That last clause is decisive for Cipher.** Deferral behind search requires a model that can drive the
search. Round 3 already established (arXiv 2602.16653) that very small models frequently fail to
retrieve or select the correct skill. So the deferral pattern that works for a frontier model is the
pattern that breaks on a 4B.

### 3.2 A single code-execution tool ties a rich tool set on pass rate, at lower cost

**When Does Restricting a Coding Agent to a Single Tool Surface Help?** (arXiv 2607.10569).
SEARCH-SNIPPET. An integrity-clean three-arm ablation — baseline, bash-only, code-only — on synthetic
computation tasks and SWE-bench Mini modification tasks, holding model, harness and prompts fixed,
across two agents (Claude Code and OpenAI Codex CLI).

> restricting the agent to a single execute_code MCP tool is **cheaper than — or statistically tied
> with — its cheapest tool-rich rival in three of four cells**, with **pass rates statistically tied
> within each cell**.

The lone exception is SWE-bench with Claude Code, where code-only was directionally costlier; a
conditional-cost analysis localises that gap to failure cost on doomed-run trajectories, not to a
per-edit tax on successful runs. Two implications are drawn:

> the cheapest tool surface is **jointly determined by task regime and agent design** rather than by
> either axis alone, and **the headline cost signal lives in cache-adjusted cost — not pass rate, which
> is invariant across surfaces at the model sizes we evaluate.**

**Pushback number two.** A workstation is not a long tool list. The measured shape is a **large
machine behind a small tool surface**: many capabilities underneath, a handful of task-level actions on
top, and pass rate that does not improve when the surface grows. The obvious implementation of “pack it
with everything” — thirty IDE primitives exposed as thirty tools — is the version the evidence says
not to build. One coherent execute-code surface over a real machine is a legitimate and cheaper shape.

This also confirms round 3's rule from a second direction: the harness routes, the model does not
choose. A large tool surface is exactly the condition under which a 4B chooses badly.

---

## 4. The workstation's real job is verdicts, not tools

**Verification as an Architectural Layer for LLM Agents — VReAct** (arXiv 2609.31937v2, Oct 2026,
cs.SE). OPENED. The diagnosis of the current pattern is exact:

> LLM agents built on the ReAct pattern **concentrate four responsibilities in a single model**:
> selecting a strategy, choosing each action, formatting it, and judging whether the result is adequate.
> Nothing outside the generative loop can reject its output, so **an agent that cannot progress does not
> report failure; it runs until an external budget terminates it.**

VReAct adapts the software-engineering V-model: specification levels descend from requirements to
individual steps, **each level paired with a dedicated verifier**; a **deterministic controller enforces
every verdict**; and **only verification outcomes write memory**. A rejection therefore localises the
level that introduced the fault, and:

> **an agent halts by declining rather than by exhaustion.**

Each verifier separates a **zero-cost deterministic gate** from an **optional LLM judge**, so the
contribution and cost of each can be measured independently.

Pilot results — MuSiQue four-hop stratum, 8B backbone, 47 executions, five configurations sharing one
executor, tool set and scorer, differing only in verification components:

- the two **unverified** configurations answered **none of ten** questions, every run ending at a step
  cap or provider token limit;
- the **verified** configuration without a planner answered **eight of ten** and **abstained on the
  rest**;
- **deterministic gates produced eight of the nine observed corrections at zero marginal cost**;
- and — the line that should stop a designer in their tracks — **planning degraded performance once
  verification was present.**

**What this means for Cipher.** This is the spine of the workstation. The compiler, the test runner,
the language server's diagnostics and the debugger are not tools the model uses — they are **gates**
the controller enforces. That is why the workstation is worth building: it converts “the model thinks
it is done” into “the machine says it is done”. Three consequences follow:

1. **The controller, not the model, enforces every verdict.** A model's opinion about its own output is
   not a verdict. Round 3 measured that self-report is a coin flip (AUC 0.488–0.543); this paper builds
   the architecture that does not need it.
2. **Only verification outcomes write memory.** That single rule turns the learning loop into something
   auditable — and it is the rule that keeps continuous learning inside the programme mandate, because
   a verdict is an artifact with a hash, not a gradient step.
3. **Declining is a first-class outcome.** An agent that cannot progress must be able to say so. This is
   the same authority principle Q4 already states — a refusal must be representable — now stated as a
   termination rule.

**Provenance warning.** Independent researcher plus one co-author, a pilot study, 47 executions, one
benchmark, and the abstract says plainly that the results **characterise termination behaviour, not
accuracy**. The numbers are striking and the design is sound; the effect size is not established.

---

## 5. “Ultra reasoning sub-agents” — the evidence splits three ways

The owner named this as “ultra reasoning sub agents like OpenAI uses”. That is two separate things, and
the evidence treats them differently. Take the naming first, because it is exact.

### 5.1 What OpenAI actually ships

**Subagents**, ChatGPT Learn documentation (learn.chatgpt.com/docs/agent-configuration/subagents).
SEARCH-SNIPPET — vendor product documentation, not research.

- ChatGPT Work and Codex run subagent workflows by **spawning specialised agents in parallel** and
  collecting their results in one response.
- Intelligence levels can include **Light, Medium, High, Extra High and Max**, depending on the model.
- The `model_reasoning_effort` values include **`ultra`** (“use for the deepest reasoning when the
  selected model supports it”), `max`, `xhigh`, `high`, `medium`, `low`.
- **A subagent inherits the parent agent's model and reasoning effort unless configured.**
- The documented practice: start subagents at the parent's model and effort, then **raise the effort for
  a subtask that needs deeper investigation, or lower it for a quick scan**.

So the mechanism is: parallel specialised agents, each with its own model and reasoning-effort budget,
results collected once. Note what that costs on a single 6 GiB card with one warm slot (Q3): parallelism
of the kind that page describes is not available. Sub-agents on this box are **sequential**, and each
one is a prefix change, which Q2 says is a full prefill.

### 5.2 Sub-agents that talk to each other do not work for small models

**SLM-MUX: Orchestrating Small Language Models for Reasoning** (ICLR 2026; Harvard, Georgia Tech,
Stanford). OPENED — I read the method section.

> The assumptions that language models can correct each other's answers behind existing orchestration
> methods **do not hold for SLMs**.

The paper's own framing of the alternatives it beats — Self-Consistency, Mixture-of-Agents,
LLM-Debate, Multi-Agent Verification, Agent Forest — is that discussion-based orchestration is the
wrong shape:

> our intuition is that **we do not need to let SLMs discuss with each other**. Instead, we can develop
> a simple rule-based method that estimates the confidence of each model's answer and then selects the
> final output from the model with the highest confidence.

SLM-MUX runs an independent generation phase (each model produces candidates alone), then selects.
Reported gains over existing orchestration methods: **up to 13.4% on MATH, 8.8% on GPQA, 7.0% on
GSM8K**, with no model training. The model-selection search maximises union accuracy while **penalising
overconfident contradictions**.

**Pushback number three, and it lands directly on the phrase “ultra reasoning sub-agents”.** A panel of
sub-agents that critique and debate each other is the version that does not work at this scale. A panel
of sub-agents that **answer independently and are then selected between** is the version that does.
Whether that is worth building here depends on the cost line: it needs a *pool* of models, and on one
warm slot a pool means swapping weights, which is a cold load each time.

**A caution about the selection rule.** SLM-MUX selects on a rule-based confidence estimate over
candidate answers. Round 3 measured that *verbalised self-rated* confidence is a coin flip on small
open-weight models (AUC 0.488–0.543). These are not the same instrument, but the distinction is exactly
where a design error would be made: **read the estimator before adopting the pattern.** Do not assume
either that it is the same thing round 3 disproved, or that it is safe because it is not.

### 5.3 Thinking longer is not where the gain is

Three independent lines, all pointing the same way:

- **Round 3, AI4AI (arXiv 2608.12307):** harness gains came from offloading reasoning into
  deterministic code, routing and format enforcement — explicitly **not** from encouraging the target
  model to reason more extensively or sample more broadly.
- **Making Small Language Models Efficient Reasoners** (ICML 2026). SEARCH-SNIPPET. The finding is that
  the post-SFT small model **fails to determine the optimal stopping point of its own reasoning**,
  producing verbose and repetitive output. Temperature scaling to control the stopping point beats s1's
  budget forcing, and a length-regularised method improves token efficiency by about 50% with minimal
  accuracy loss. The lesson for an “ultra” setting on a 4B: **the model cannot stop**, so the budget
  must be enforced from outside.
- **VReAct (§4):** once verification was present, **adding a planner made things worse.**

### 5.4 What does work: spend compute on sampling and selection, not on monologue

**Test-Time Scaling Makes Overtraining Compute-Optimal** (arXiv 2604.01411, COLM 2026). OPENED. T2
scaling laws jointly optimise model size, training tokens and number of inference samples under a fixed
end-to-end budget, and find that when inference cost is accounted for, **optimal pretraining decisions
shift radically into the overtraining regime**, well outside standard pretraining scaling suites.

The premise it builds on, cited in the paper: allocating more inference compute to smaller models via
repeated sampling can match or exceed the performance of larger ones (Snell et al. 2024; Brown et al.
2025).

**The honest reading for Cipher.** Repeated sampling plus a **deterministic selector** is the sanctioned
way to spend extra compute — pass@k needs something to choose k from, and the workstation's gates are
exactly that. But the compute-optimal configuration this paper identifies is a heavily *overtrained*
small model, which is not what a quantised off-the-shelf GGUF is. And on this box, at the measured
decode rates, “ultra” is expensive: 51.4 tok/s burst on the resident E4B and **4.94 tok/s** on the 12B.
An ultra setting is a real decision with a real price, not a free quality dial.

### 5.5 The recommendation, stated plainly

1. **Do not build debating sub-agents.** Not supported at small-model scale, and VReAct found planning
   itself harmful once verification exists.
2. **If sub-agents are built, make them independent and selected, not conversational.** Budget for the
   weight-swap cost first, because one warm slot is the binding constraint.
3. **Never let the model decide how long to think.** Enforce the budget outside the model; small models
   demonstrably cannot find the stopping point.
4. **Spend the extra compute where a gate can judge it.** Sampling is only worth paying for if something
   deterministic can pick the winner.

---

## 6. How much does the harness actually move the needle? — the honest correction

Round 3 reported large harness effects on accuracy (0.49 → 0.91 on Theory-of-Mind; roughly double on
AppWorld). This round's strongest coding-specific source says something narrower, and both are true.

**The Scaffold Effect in Coding Agents: Harness Choice as a Hidden Variable in Coding-Agent Evaluation**
(Golev; KDD 2026 Agentic AI Evaluation workshop). SEARCH-SNIPPET. Qwen 3.6 Plus and MiniMax M2.5 across
three open-source harnesses — Goose, Open-Code, OpenHands-SDK — on a stratified 50-task subset of
Terminal-Bench Pro, 300 trials.

> Harness choice induces up to a **40x difference in tokens per solved task**, while paired within-model
> pass-rate differences remain **0–8 percentage points** (95% paired-task bootstrap CIs include zero
> except for the largest gap).

The paper also cites the Terminal-Bench 2.0 result for Claude Opus 4.5: **52.1% with one harness and
57.8% with another, while consuming 256.9M versus 3.9M input tokens** — a 65x token difference for a
5.7-point accuracy gain. And it names a cost that token accounting misses: **no-action turns are a
per-task wait tax, not just a token tax.**

> model name alone is an incomplete comparison unit: **harness–model pairs determine real-world cost,
> latency, and oversight burden.**

**The synthesis, and it refines the owner's thesis rather than merely confirming it.** The harness moves
**cost by one to two orders of magnitude** and **accuracy by a few points** on coding benchmarks, while
on long-horizon agentic benchmarks (round 3) it moves accuracy by up to a factor of two. So:

- On **long, multi-step, stateful work**, the environment is worth more than the model. That is where
  the workstation earns its build cost.
- On **short, well-specified coding tasks**, the environment mostly buys cost, latency and oversight —
  and those are real, but they are not the same claim.

**Provenance warning.** Workshop paper, single author, 300 trials, 50-task subset, two models. The
direction is credible and it matches the cost structure of this box; the magnitudes are not established.

---

## 7. Continuous learning and learning from mistakes — artifact level only

The owner asked for continuous learning, the ability to create skills, and learning from mistakes.
Most of the 2026 literature on this is training-based, which the programme mandate rules out. The useful
question is therefore: **what is the strongest evidence for learning that never touches the weights?**

### 7.1 The lesson becomes a system prompt, not a gradient step

**Training Language Agents to Learn from Experience** (arXiv 2605.20477, May 2026, Cambridge).
SEARCH-SNIPPET. The diagnosis of the current state is the useful part:

> current reflection-based methods can only self-correct **within a single task instance**. Whether such
> experience can be distilled into reusable lessons that improve performance on **future unseen tasks**
> remains unclear.

It defines **In-context Training (ICT)**: a reflector model observes trajectories collected by an actor
model and **generates system prompts** intended to improve the actor's performance on future unseen
tasks. A trained reflector outperforms an untrained baseline on most held-out task families on ALFWorld
and MiniHack, with some generalisation beyond the training benchmark.

**The part that transfers to Cipher is the untrained baseline, not the RL pipeline.** The artifact shape
is exactly right: a trajectory becomes a **prompt artifact**. The training half is out of scope.

### 7.2 The rule that makes it auditable

From VReAct (section 4), the rule that matters more than the reflection method:

> **only verification outcomes write memory.**

Combined with round 3's skill lifecycle — eight stages: evidence acquisition, proposal,
verification and admission, storage, retrieval and composition, maintenance, distillation and
portability, governance — the learning loop for Cipher is fully specified without a single weight
update:

1. **Evidence** — a trajectory plus the **verdict** the workstation produced, never the model's opinion
   of its own output.
2. **Proposal** — a reflector turns that evidence into a candidate artifact: a prompt fragment, a skill,
   a scaffold change.
3. **Admission** — a deterministic gate accepts or rejects it. Round 3's four-tier provenance model
   decides what it is allowed to reach.
4. **Storage** — versioned, with a digest and a supersession chain.
5. **Retrieval** — selected by the harness, never by the model (round 3, arXiv 2602.16653).
6. **Maintenance** — repair or prune. Round 3's lifecycle survey says admission and repair are
   repeatedly the stages that matter.
7. **Governance** — provenance and rollback.

**What is off the table:** everything in this literature that learns by updating parameters — RL on
reflections, GRPO length control (ICML 2026), self-training on sampled traces, and any form of
distillation into the model. That is not a limitation of the research; it is the mandate.

**What is genuinely unsolved:** whether an untrained reflector can produce lessons that transfer across
tasks. The Cambridge paper trained the reflector to get that result. Nobody has shown it works with a
frozen 4B reflector. Treat cross-task transfer as an open question, and build the admission gate so a
bad lesson can be rejected cheaply.

---

## 8. The browser is the biggest authority hazard on the workstation

A browser is the one workstation component that reads content written by strangers and treats it as
input. Round 2 recorded the sandbox ladder; this round adds the web-specific layer.

**Prismata: Confining Cross-Site Prompt Injection in Web Agents** (arXiv 2607.08147). OPENED.

> Cross-Site Scripting proved that mixing trusted and untrusted content is dangerous, even on benign
> pages. Agents resurface this risk by **interpreting natural language as instructions**, allowing
> third-party and user-generated content to hijack the agent via prompt injection.

The paper names the agent-side analogue **Cross-Site Prompting (XSP)**: indirect injections placed on an
otherwise benign site that manipulate the victim's web agent. Its defense enforces **contextual least
privilege** — constraining both what the agent sees and what it can do — through three mechanisms:

- **dynamic trust derivation** — permission labels inferred from page structure, with **structural
  confinement guarantees** so that labels can only decrease in privilege and mislabelings are bounded;
- **mechanical confinement** — enforcing those labels by redacting content and restricting capabilities;
- **no developer annotations required**, so it works across the long tail of websites.

It operates as a transparent layer between the agent and the browser, intercepting each page's rendered
DOM and passing a restricted observation to the agent. Reported to substantially reduce attack success
across published web-agent attacks, including adaptive variants, while preserving benign task utility.

**What this means for Cipher.** The browser cannot be a tool the model drives freely. It needs a
**trust layer between the DOM and the context**: what the page says is data, never instruction; what the
agent may do is scoped to the task; and a label can only lose privilege, never gain it. That last
property is the one to copy — it makes a mislabeling a bounded failure instead of a privilege
escalation. Note also the interaction with Q4's authority principle: untrusted content must not be able
to make a refusal unrepresentable or a tool call mandatory.

---

## 9. What the workstation costs on this laptop

This is where the idea meets 16 GB of RAM and a 6 GiB card. None of these figures are from this machine.

| component | reported cost | source | label |
|---|---|---|---|
| pyright (Python language server) | about 1 GB RAM, 0.4 s per check | hermes-agent-lab.com | SECONDARY |
| tsserver (TypeScript language server) | about 2.5 GB RAM | hermes-agent-lab.com | SECONDARY |
| native checkers replacing them (ty, tsrs) | about 20 ms warm edit, a quarter to half the memory | hermes-agent-lab.com | SECONDARY |
| headless Chromium, one page | 245 to 432 MB | context.dev, measured 24 Nov 2026 | SEARCH-SNIPPET |
| headless Chromium, five pages | peaked about 740 MB | context.dev | SEARCH-SNIPPET |
| language servers left idle across sessions | kept running for the whole client session, one per git worktree | oraios/serena issue 2250 | SEARCH-SNIPPET |

Three things follow for this box:

1. **The dev-tool layer competes with the model for RAM.** Q1's whole problem is that GPU layers are the
   scarce resource and the rest spills to system memory. A 2.5 GB tsserver and a 740 MB browser are not
   free — they are layer placements. This is a **measurement to run**, not an assumption, and it is the
   kind of question Q14 already exists to answer.
2. **Language servers must start on demand and shut down when idle.** A per-worktree server that never
   exits is exactly the failure the serena issue describes, and on 16 GB it is worse than on a
   developer's 64 GB desktop.
3. **Prefer a checker that answers inside the write's own result.** The same source reports a checker
   that returns a verdict in about 20 ms as part of the edit result, instead of a few tool calls later.
   That is the ACI principle again — concise feedback about what the command actually did — and it also
   saves tokens and prefills.

**The budget rule to adopt:** the workstation gets a **RAM budget per session**, visible in the UI, and
a component that exceeds its share is shut down and reported — never silently swapped, and never allowed
to push layers off the GPU. The same honesty Q3 already demands for probe queueing applies here.

---

## 10. The developer tool layer — what LSP and DAP actually give the model

Two protocols do most of the work the owner described, and both exist because they solve the same M-by-N
problem: one client protocol, many language backends.

**LSP — static facts about code.** Qwen Code documents native Language Server Protocol support
(qwenlm.github.io, last updated 13 Nov 2026). SEARCH-SNIPPET. Servers are configured in `.lsp.json` and
exposed through a single unified `lsp` tool providing: **go-to-definition, find all references, hover
(documentation and type info), diagnostics (errors and warnings), code actions (quick fixes and
refactorings), and call hierarchies.** It is marked experimental. A second implementation,
pi-lsp-extension (Sep 2026), does the same job for a different agent.

**DAP — runtime facts about a program.** The Debug Adapter Protocol is Microsoft's open JSON-based
standard; adapters translate it to GDB, LLDB, Delve, debugpy or js-debug (forkbench.com, Oct 2026).
SEARCH-SNIPPET. The agent-shaped use is headless:

> instead of guessing why a test failed, it **pauses on an exception, reads every variable in the failing
> frame, and fixes the real cause**.

**Why these two are the highest-value components on the workstation.** They answer the questions a 4B
cannot hold in its weights: what does this symbol resolve to, who calls it, what type is it, what did
the compiler reject, what is in the failing frame. And they belong in the **verification layer** (section
4), not in the tool list — diagnostics are a zero-cost deterministic gate, and a debugger's job here is
to localise a fault, not to let the model explore.

**Provenance warning.** All three sources are vendor documentation or blogs, not research. The
capabilities are standard and real; no performance claim from them should be adopted as a platform
default. Round 3's rule applies: a vendor number justifies a hypothesis, it never approves a change.

**Where the load has to be carried.** A practitioner comparison (ml.ai, SLM versus frontier).
SECONDARY, and the numbers are reported rather than verified — but the shape is the useful part:

| task shape | small model | frontier |
|---|---|---|
| narrow classification and extraction | matches or beats after fine-tuning | strong zero-shot, paid per call |
| single tool calls and routing | roughly equivalent (best open-weight 96% vs 98%) | equivalent |
| branching and multi-source reasoning | falls off a cliff above two chained steps | also unreliable (51%, 42%) |
| long-horizon planning, 8 to 12 constrained steps | 0 to 16% | ahead, but only 10% |
| large-codebase coding | best 30B coders about 50% on SWE-bench Verified | 80.8% reported |

Read that table against the workstation: **single tool calls are fine, chaining is where it collapses.**
That is precisely the gap the environment has to close, and it is why round 3's finding that the harness
moves long-horizon accuracy most is the one that matters for this platform.

---

## 11. What this round changes for Cipher

### Changes, ranked by evidence strength

1. **Build the machine, but give it a model-shaped interface.** The ACI result is the oldest and
   strongest evidence in this round: a purpose-built interface beats a human interface. Same compilers,
   same debuggers, same language servers — a different surface, with guardrails and per-turn feedback
   about what a command actually did. (arXiv 2405.15793, OPENED.)
2. **Keep the tool surface small and task-level; keep the machine large.** One unnecessary related tool
   took six models from 98.2% to 63.5% on questions they could answer unaided, and a single code-execution
   surface tied a rich tool set on pass rate at lower cost. A workstation is not a long tool list.
   (SECONDARY and SEARCH-SNIPPET respectively — the direction is consistent across both.)
3. **Treat compiler, tests, LSP diagnostics and debugger as gates the controller enforces, not tools the
   model uses.** VReAct's architecture — dedicated verifier per specification level, deterministic
   controller, memory written only by verification outcomes, halting by declining — is the spine.
   (arXiv 2609.31937, OPENED, pilot study.)
4. **The browser needs a trust layer between the DOM and the context.** Contextual least privilege,
   labels that can only decrease in privilege. A sandbox alone does not cover cross-site prompting.
   (arXiv 2607.08147, OPENED.)
5. **No debating sub-agents; if sub-agents, make them independent and selected.** Discussion-based
   orchestration is measured not to hold for small models, and planning degraded performance once
   verification was present. (SLM-MUX, OPENED; VReAct, OPENED.)
6. **Never let the model choose its own reasoning budget.** Small post-SFT models cannot find the
   stopping point and produce verbose, repetitive traces. Enforce the budget outside the model.
   (ICML 2026, SEARCH-SNIPPET.)
7. **Give the workstation a RAM budget per session and shut down idle language servers.** About 1 GB for
   pyright, about 2.5 GB for tsserver, 245 to 740 MB for headless Chromium — all on a machine where
   spilled layers are the scarce resource. Measure before adopting. (SECONDARY and SEARCH-SNIPPET.)

### Does not change

- **Round 3's rules all stand.** No confidence-based routing; the harness routes skills and tools; the
  SOP corpus is instruction-shaped; skill provenance gates capability.
- **The engine pin.** Nothing in this round touches b11946, and the flag-surface question is still open.
- **The resident-model decision.** This round adds no measurement on this box. It adds a capability map:
  single tool calls are roughly at parity, chaining is where small models collapse.
- **The programme mandate.** The whole learning loop in section 7 is artifacts, digests, admission gates
  and rollback. No gradient step appears anywhere in it.

---

## 12. Corrections, tensions and open questions

### A tension with round 3, resolved

Round 3 recorded that verbalised self-rated confidence is a coin flip on small open-weight models
(AUC 0.488 to 0.543). This round found orchestration work that selects answers by confidence, and a
paper reporting that on **post-2025 proprietary frontier models** verbalised confidence has become the
better signal than log-probabilities, reversing the pre-2025 preference (arXiv 2609.10996,
SEARCH-SNIPPET, up to 18 LLMs across SummEval, AggreFact and HelpSteer2).

**These do not contradict each other, and the resolution is the rule:** the confidence literature is
**model-class dependent**. A recipe that works for a frontier judge is not evidence for a 4B. Cipher's
rule stands unchanged — no verbalised-confidence gating on the resident model — and the general lesson
is: **do not port a frontier-model recipe to a small model on the strength of a frontier-model result.**

### Open questions this round could not close

- **What the workstation actually costs in RAM on this machine.** Every figure in section 9 is from
  someone else's hardware. This is the first measurement to run, and it decides how much of the
  workstation fits.
- **Whether a frozen 4B reflector can produce lessons that transfer across tasks.** The evidence comes
  from a trained reflector. Untested at this scale.
- **What SLM-MUX's confidence estimator actually is.** It is described as a rule-based estimate over
  candidate answers. Read the estimator before adopting the pattern; do not assume it is either safe or
  the same thing round 3 disproved.
- **Whether a three-role or multi-model pipeline pays for its prefills on one warm slot.** Round 3 left
  this open and this round does not close it.
- **LSP and DAP integration cost on the pinned engine and the existing harness.** The design brief's six
  registries are the right home for them; the wiring does not exist.

---

## 13. Sources

| # | source | label |
|---|---|---|
| 1 | [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793) — arXiv 2405.15793, v3 | OPENED |
| 2 | [OSWorld 2.0: Benchmarking Computer Use Agents on Long-Horizon Real-World Tasks](https://arxiv.org/abs/2606.29537) — arXiv 2606.29537 | OPENED |
| 3 | [Verification as an Architectural Layer for LLM Agents (VReAct)](https://arxiv.org/abs/2609.31937) — arXiv 2609.31937v2, Oct 2026 | OPENED |
| 4 | [EurekAgent: Agent Environment Engineering is All You Need](https://arxiv.org/abs/2606.13662) — arXiv 2606.13662 | OPENED |
| 5 | [Test-Time Scaling Makes Overtraining Compute-Optimal](https://arxiv.org/abs/2604.01411) — arXiv 2604.01411, COLM 2026 | OPENED |
| 6 | [Prismata: Confining Cross-Site Prompt Injection in Web Agents](https://arxiv.org/abs/2607.08147) — arXiv 2607.08147 | OPENED |
| 7 | [SLM-MUX: Orchestrating Small Language Models for Reasoning](https://proceedings.iclr.cc/paper_files/paper/2026/file/77b874452cdb52ea04c15b33122969e9-Paper-Conference.pdf) — ICLR 2026 | OPENED |
| 8 | [When Does Restricting a Coding Agent to a Single Tool Surface Help?](https://arxiv.org/html/2607.10569) — arXiv 2607.10569 | SEARCH-SNIPPET |
| 9 | [The Scaffold Effect in Coding Agents](https://kdd-eval-workshop.github.io/agenticai-evaluation-kdd2026/assets/papers/74_The_Scaffold_Effect_in_Codi.pdf) — KDD 2026 workshop | SEARCH-SNIPPET |
| 10 | [Making Small Language Models Efficient Reasoners](https://icml.cc/virtual/2025/51795) — ICML 2026 | SEARCH-SNIPPET |
| 11 | [Training Language Agents to Learn from Experience](https://arxiv.org/html/2605.20477) — arXiv 2605.20477 | SEARCH-SNIPPET |
| 12 | [Rethinking Verbalized Confidence for LLM-as-a-Judge](https://arxiv.org/pdf/2609.10996) — arXiv 2609.10996 | SEARCH-SNIPPET |
| 13 | [Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) — ChatGPT Learn documentation | SEARCH-SNIPPET |
| 14 | [Language Server Protocol support](https://qwenlm.github.io/qwen-code-docs/en/users/features/lsp/) — Qwen Code docs, Nov 2026 | SEARCH-SNIPPET |
| 15 | [Debug Adapter Protocol for AI Agents](https://forkbench.com/blog/debug-adapter-protocol-dap-ai-agents) — forkbench, Oct 2026 | SEARCH-SNIPPET |
| 16 | [What headless Chromium costs to run](https://www.context.dev/blog/replacing-brittle-puppeteer-and-playwright-infrastructure-with-managed-web-data-apis) — context.dev, measured 24 Nov 2026 | SEARCH-SNIPPET |
| 17 | [Optional idle shutdown of language servers](https://github.com/oraios/serena/issues/2250) — oraios/serena issue 2250 | SEARCH-SNIPPET |
| 18 | [Reduce the tool surface](https://mahalsystems.ai/aot/optimizations/reduce-tool-surface/) — mahalsystems.ai | SECONDARY |
| 19 | [ty and tsrs replace pyright and tsserver](https://hermes-agent-lab.com/blog/hermes-lsp-native-checkers-guide/) — hermes-agent-lab | SECONDARY |
| 20 | [Small Language Model vs Frontier Model: When Each Wins](https://ml.ai/blog/small-language-model-vs-frontier-model) — ml.ai | SECONDARY |

**Local research this round builds on and does not re-derive:** q01-offload-planner.md (layer placement
on a 6 GiB card), q02-kv-prefix-reuse.md (prefix identity and the 7.5x reuse-TTFT measurement),
q03-scheduler.md (one warm slot, batching off, probe isolation, slot persistence),
q04-tool-call-grammar.md (constrain shape not decision, the authority hazard), q11-harness-improvement.md
(the six registries, the context contract, the approval matrix, the mission loop), q14-wsl2-cost.md
(memory cost beside a model server), and round 2 section 4 (the sandbox ladder), round 3 sections 1, 7
and 8.
