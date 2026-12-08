# PLATFORM RESEARCH — ROUND 3, 2026-12-07

Scope: the Context Engine, the harness, and Covert-engine offloading — plus metacognition and the
Developer's Way SOP / sub-SOPs as skills. Round 1 covered harness effects, verification, context
management, constrained decoding, serving engines, architecture and MCP scale. Round 2 covered
memory, cloud routing, evaluation, sandboxing, multimodal and orchestration. **This round tests the
owner's thesis directly: the model is not everything, the infrastructure around it carries real
weight.**

**Nothing in this round was measured on this machine.** Every figure is a published finding from the
cited source. Where a figure came from a paper's body rather than its abstract, it says so.

---

## 0. How to read the provenance labels

| label | meaning |
|---|---|
| OPENED | I fetched the page this session and read the text the claim comes from. |
| SEARCH-SNIPPET | Only the search result text was seen. The page itself was not opened. |
| SECONDARY | A wiki, blog or news page citing a primary source. Numbers are not first-hand. |
| LOCAL | Evidence from this repository or this machine. Outranks any web claim about this box. |
| NOT VERIFIED | Recorded as a claim, not established. |

---

## 1. The thesis is measured, not merely plausible

Two 2026 papers put numbers on exactly the claim the owner has been making.

### 1.1 A harness built by a stronger model nearly doubles a weaker one — with no parameter updates

**AI4AI at Test-Time: Strong-to-Weak Capability Transfer via Harnesses** (arXiv 2608.12307, Aug 2026).
OPENED. The question is whether capability transfer can happen at test time instead of training time.
A stronger *builder* model constructs an inference-time harness for a weaker *target* model. Four
Theory-of-Mind benchmarks; the builder uses 5% of the data as a validation set and refines its harness
over multiple rounds; the final harness is then evaluated on the full test set.

> average target-model performance rises from **0.49 to 0.91** — nearly double, with no parameter updates.

The mechanism analysis matters more than the number:

> the gains come primarily from **offloading unstable model reasoning into deterministic code**,
> **benchmark-specific routing**, and **strict answer-format enforcement** — rather than from
> encouraging the target model to reason more extensively or sample more broadly.

Three further findings from the same abstract: builder-model reasoning effort improves harness quality
**monotonically**; platform effects are modest relative to the builder's own capability; and **weaker
target models receive the largest gains.**

**What this means for Cipher.** The owner's instinct is not a hunch — it is the reported mechanism.
And the gain is largest where the model is weakest, which on a 6 GiB card is precisely his situation.
Two consequences follow. First, asking the resident model to think longer or sample wider is *measured
not to be* where the win is; the win is in code the model does not have to execute. Second, the harness
is a buildable artifact with a quality of its own — a better-built harness is better, monotonically.

### 1.2 One frozen 8B model in three roles roughly doubles task completion

**Three Roles, One Model: Role Orchestration at Inference** (arXiv 2604.11465, Apr 2026, v2). OPENED.
Qwen3-8B on AppWorld, on a single 24 GB GPU, under full precision and 4-bit quantisation, with no
additional training compute.

| configuration | raw model | scaffolded |
|---|---|---|
| FP16 task goal completion | 5.4% | **8.9%** |
| AWQ (4-bit) task goal completion | 3.0% | **5.9%** |
| difficulty-1 tasks, FP16 | 15.8% | **26.3%** |
| difficulty-1 tasks, AWQ | 5.3% | **14.0%** |

> On full-precision inference, the scaffolded 8B model **surpasses DeepSeek-Coder 33B Instruct (7.1%)**
> from the original AppWorld evaluation.

The scaffolding is a three-tier pipeline deploying the *same frozen model* in three distinct roles:

1. a **summarisation** model that preserves critical artifacts — tokens, credentials, API responses —
   while compressing dialogue history;
2. the **main agent** model, which reasons over the compressed context;
3. an **isolated correction** model that reviews and revises the agent's code output **without access
   to conversation history**, which is what breaks repetitive failure loops.

**What this means for Cipher.** A 4B model that cannot hold a long tool-use trajectory is not
therefore useless on tool-use tasks — the trajectory is a context-management problem, and the
summariser's job is artifact preservation, not prose compression. Note what the summariser is
explicitly told to keep: **tokens, credentials, API responses**. Those are exactly the items a naive
compaction destroys, and losing them is what turns a recoverable session into a dead one.

---

## 2. What the runtime should own — the offload list

Taken from the AI4AI mechanism analysis (§1.1), the only source in this round that decomposes *why* a
harness helps rather than reporting that it does.

| offload target | why it works | Cipher status today |
|---|---|---|
| unstable reasoning → deterministic code | the model stops re-deriving arithmetic, parsing and state it cannot hold | the deterministic scorer, replay-without-a-model-call and the approval matrix are already this shape |
| task-specific routing | a router is cheaper and more reliable than a model deciding where to go | the six registries are designed for it; see §7.2 for why the model must *not* do this job |
| strict answer-format enforcement | the output shape stops being a source of failure | Q4 already constrains shape after the decision, never the decision |

**What must not be offloaded.** Q4's authority hazard stands and this round reinforces it: strict format
enforcement that makes a refusal unrepresentable is an authority problem wearing a formatting costume.
AI4AI's gains came from enforcing the *answer format* on benchmark tasks — not from forcing a tool
call out of a model that wanted to decline. The approval matrix stays after decoding.

---

## 3. Role orchestration on one warm slot — the cost line

Three Roles is the most attractive idea in this round and the most expensive on this box. Q3 decided
**one warm slot, continuous batching off, a separate probe slot**. Q2 measured that prefix reuse is
worth more than almost any other optimisation available here — turn 3 with 150 reused tokens, CPU
776.9 ms against GPU 103.8 ms, a **7.5x reuse-TTFT speedup** — because prefill is where the GPU wins
hardest.

Role orchestration means three different system prompts. Every role switch is a prefix change, and a
prefix change is a full prefill. So the design consequence is not “add roles”, it is:

1. **Fix each role prompt as a stable prefix and never mutate it.** Q2's `TurnSpec { stable, tail }`
   model already expresses this: the role prompt and tool schemas live in `stable`, volatile content
   is appended to the tail.
2. **Make role switches rare and predictable.** A role that fires on every turn is a role that pays a
   prefill on every turn.
3. **The isolated corrector is the expensive one and the valuable one.** Its defining property is that
   it has *no* conversation history. That is not a limitation to optimise away — it is the mechanism
   that breaks repetitive failure loops, because the loop is in the history. Give it the artefact and
   the check, not the transcript.
4. **Report the reused-token count on every response**, per Q2, so the cost of a role switch is visible
   rather than absorbed silently.

**Nothing here is measured on this box.** The AppWorld result is a 24 GB card running an 8B model.
Whether a three-role pipeline pays for its prefills on a 6 GiB card with a 4B resident is an open
measurement, not a plan.

---

## 4. Pre-execution scaffolding beats mid-trajectory repair

### 4.1 FORST — fix the drift before the run, not during it

**Foundation First: Stabilizing SLM Agents via Pre-execution Logical Scaffolding** (Lee, Bang, Yang,
Choi; REALM 2026, the Second Workshop for REsearch on Agent Language Models;
aclanthology.org/2026.realm-1.11). SEARCH-SNIPPET — the ACL Anthology page text as returned by search;
the PDF was not opened.

> Small language models frequently suffer from **stochastic drift** — a phenomenon where minor logical
> deviations cascade into irrecoverable trajectory failures.

> mitigating initial logical drift is **vastly more effective than mid-trajectory interventions**.

FORST injects predefined expert anchors as **fixed pre-computed KV-cache states**, and reuses the KV
cache so the structured anchor prefix is not re-prefilled every time. Evaluated on MCPEval; the
abstract claims competitive or numerically higher performance than frontier models with a latency
reduction on edge-device platforms.

**What this means for Cipher.** This is the strongest argument in the round for Q3's slot-persistence
item. Anchor reuse only pays if the cache survives: across turns, across role switches, and across a
client restart. Q3 already lists persisting the warm slot across a restart as work; FORST says that is
not a nicety, it is the substrate the technique stands on. It also argues against building elaborate
mid-trajectory recovery — retry loops, reflection passes, self-critique — as the primary failure
handler. Put the structure in front of the run.

### 4.2 CAST — compile the specification, do not rewrite the prompt

**From Monolithic Prompts to Scaffolded Execution for Memory Agents with Small Language Models**
(Yang, Bang, Choi, Lee; Findings of EMNLP 2026, pp. 20471–20498;
aclanthology.org/2026.findings-emnlp.968). SEARCH-SNIPPET.

The diagnosis: existing memory-agent prompts are monolithic specifications written for high-capacity
LLMs, overloading a single inference with many requirements while leaving necessary intermediate
operations implicit. For an SLM that creates two bottlenecks — **prompt complexity** and **logical
incompleteness**.

CAST segments the original prompt into fixed, semantics-preserving main tasks, then synthesises and
places auxiliary scaffolding tasks that produce **reusable intermediate artifacts**; a
trajectory-feedback step then adapts those scaffolds to the target SLM. At inference time only the
target SLM executes the compiled procedure. Across two memory-agent frameworks on LoCoMo and
MemoryAgentBench it beats monolithic prompting, prompt optimisation and reasoning-based baselines,
with a better quality-latency trade-off than unconstrained reasoning.

> **adapting memory agents to SLMs requires restructuring execution, not merely rewriting prompts.**

**What this means for Cipher.** The owner's own doctrine — the Developer's Way, verify first, research
before implementation, execute, preserve, verify results, report truthfully — is a monolithic
specification written for a high-capacity reader. CAST says the way to give it to a 4B model is to
compile it into fixed main tasks plus auxiliary tasks that emit reusable artifacts, then adapt the
compilation to the model. That is a concrete harness feature: **a scaffold compiler whose output is a
versioned artifact with a digest**, exactly like a battery in Q8's dossier substrate. A scaffold
qualified for one model is not a scaffold qualified for another, which is the same rule Q7 already
applies to quantisation.

---

## 5. Knowledge as procedures, not passages — the SOP finding

**Instruction Retrieval at Inference Time for Small Language Models** (arXiv 2510.13935). OPENED.

The argument: facts are tied to parameter count, so small models fail on expert problems that need
specialised knowledge *and* multi-step procedures. Fine-tuning writes knowledge into parameters and
must be repeated per model and per domain. A retrieved passage leaves the model to find the relevant
fact and apply it alone. Instruction retrieval instead distils a teacher's expertise into a corpus of
instructions **tailored so that a small model can follow them**:

> for each cluster of a domain's problems, the teacher writes one instruction with the background
> knowledge the cluster depends on, a procedure for that kind of problem, and the common mistakes
> made on it.

The corpus is built once per domain and needs no teacher at runtime. At inference a frozen small model
retrieves the nearest instructions and follows them, with no fine-tuning.

**The measured comparison on MedQA:**

| approach | mean accuracy change |
|---|---|
| retrieved instruction corpus | **+10.6 points** |
| retrieved textbook passages | +3.9 points |
| few-shot examples from the same teacher | **lowers it** |

Error analysis: **only the background knowledge fixes the questions a small model always gets wrong.**

**What this means for the Developer's Way SOP and the sub-SOP skills.** This is the most directly
actionable finding of the round for the owner's own doctrine, and it says four specific things:

1. **Distil into instructions; do not dump documents.** Retrieved raw prose moved MedQA by 3.9 points.
   Instructions written for a small model to follow moved it by 10.6.
2. **Every SOP entry needs background knowledge, not only steps.** Steps alone are what a passage
   already is. The background is the part that fixes what the model always gets wrong.
3. **Every SOP entry needs its common mistakes.** The corpus format has three parts and the third is
   the failure modes.
4. **Do not add few-shot examples taken from a stronger teacher.** Measured to *lower* accuracy on this
   task. A small model shown a large model's worked examples is not helped.

**NOT VERIFIED:** the claim that a 14B with retrieved instructions surpasses GPT-4o zero-shot on MedQA
and MMLU Law appears in the paper's body, not its abstract. It was not confirmed this session.

---

## 6. Context engineering is now a discipline with stated criteria

### 6.1 Five production criteria

**Context Engineering: From Prompts to Corporate Multi-Agent Architecture** (Vishnyakova;
arXiv 2603.09619, Mar 2026, v2). OPENED. Single-author preprint.

> proposes five context quality criteria: **relevance, sufficiency, isolation, economy, and provenance**,
> and frames context as **the agent's operating system**.

| criterion | as stated |
|---|---|
| relevance | the agent is given only what is necessary for the current step |
| sufficiency | the context contains everything needed for a decision without guesswork |
| isolation | in multi-agent systems, each sub-agent sees only its own context |
| economy | minimum tokens and context reassemblies while preserving quality |
| provenance | every element is traceable to its source: which system, when, at what trust level |

The paper places context engineering above prompt engineering and below **intent engineering**
(organisational goals, values and trade-off hierarchies encoded into agent infrastructure) and
**specification engineering** (a machine-readable corpus of policies and standards), as a cumulative
pyramid in which each level subsumes the previous one.

Two honesty notes. The author states the taxonomy is **“working, not canonical, the industry has not
yet developed a unified standard.”** And the economy criterion leans on a vendor figure: Manus (2025)
reporting roughly a **10x cost difference between cached and uncached tokens** in their production
scenario. Treat the 10x as one vendor's number, not a law.

**What this means for Cipher.** The design brief's context contract — a source declares the
capability, the exact scope, the read/observe/write class, the grant and an observability record, and
the model receives a projection of the declared scope and nothing else — already satisfies **isolation**
and **provenance** by construction. What is missing is a stated **economy** budget (a number, per turn
shape) and a **sufficiency** check (a named test that the context held everything the decision needed).
Those two are cheap to add and are the two the contract does not currently name.

### 6.2 Progressive context disclosure is now an industry default

**Thoughtworks Technology Radar, Volume 35, November 2026** — progressive context disclosure moved to
**Adopt**, last updated 4 Nov 2026. SEARCH-SNIPPET.

> a context engineering technique for providing information to LLMs on demand. The system bootstraps
> the LLM with essential context and allows the LLM's responses or user input to trigger the loading
> of additional data.

> moving progressive context disclosure to Adopt because the practice is **nearly universal in serious
> applications**, although it takes many forms.

**What this means for Cipher.** The mechanism is exactly what MCP tool schemas and agent skills do —
the schema and the skill body stay out of the context until the turn needs them. That is my reading of
the Radar entry, not a quotation from it. The practical consequence: a tool list loaded whole into
every turn is the thing this practice exists to stop, and it also collides with Q2 — tools are fixed
per session because changing the tool list costs a full prefill.

---

## 7. Skills — two findings that change the plan

### 7.1 A quarter of community skills are vulnerable, so provenance must gate capability

**Agent Skills for Large Language Models: Architecture, Acquisition, Deployment, Security**
(arXiv 2602.12430, Feb 2026, v4 revised Jun 2026). OPENED.

> recent empirical analyses reveal that **26.1% of community-contributed skills contain vulnerabilities**,
> motivating our proposed **Skill Trust and Lifecycle Governance Framework** — a four-tier, gate-based
> permission model that maps skill provenance to graduated deployment capabilities.

The survey organises the field along four axes: architectural foundations (the SKILL.md specification,
progressive context loading, and the complementary roles of skills and MCP); acquisition (RL with skill
libraries, autonomous discovery via SEAgent, compositional synthesis); deployment at scale (the
computer-use agent stack, GUI grounding, OSWorld and SWE-bench); and security.

**What this means for Cipher.** The approval matrix already classes capabilities — read, observe,
write-file, write-process, network, credential, model-swap, provider-change, production-restart,
install. The missing half is the *other* axis: **where the skill came from** decides which capability
classes it may ever reach. A first-party SOP written in this repo and a skill downloaded from a
community library are not the same kind of object and must not hold the same grant. Four tiers,
gate-based, provenance to capability. That is a small amount of code on top of a structure he already has.

### 7.2 Very small models cannot choose their own skills — so the harness must route

**Agent Skill Framework: Perspectives on the Potential of Small to Medium Language Models in
Industrial Environments** (arXiv 2602.16653, v4). OPENED. A large-scale empirical study across models
from **270M to 80B**, on two open-source classification tasks: an insurance-claim task on proprietary
data, and a set of Python programming problems.

> **very small models frequently fail to retrieve or select correct skills**, substantially limiting
> their usefulness in the evaluated skill-augmented settings, while **larger 30B–80B models gain
> substantial benefits** from skill augmentation.

The paper also reports a deployment-oriented metric worth borrowing: **VRAM time occupancy (GB·min)**
across models under evaluation settings.

**This is the most consequential finding of the round for Cipher's architecture.** The resident model
is a 4B-class Gemma. If skills are selected by the model, the evidence says selection will fail
frequently — not occasionally. The harness must own routing: the mission declares what it needs, the
registry resolves it, the model executes against a fixed tool set. Q4 already says tools are fixed per
session because changing them costs a prefill; this finding says the *choice* should never have been
the model's job in the first place. It also means the SOP-as-skills plan should be judged by how
reliably the harness can land the right SOP, not by how well the model can pick one.

**The uncomfortable corollary:** the models that benefit most from skills are 30B–80B, which is not
what a 6 GiB card runs. On this box the skill layer has to earn its place by being deterministic,
because the model's contribution to it is the weakest part of the system.

### 7.3 A skill is a lifecycle-managed artifact with a test, not a document

**Dynamic Agent Skills: A Lifecycle Survey and Taxonomy of Evolving Skill Libraries**
(arXiv 2607.10113, Jul 2026). OPENED. A 124-paper audit set covering 2023–2026.

The survey synthesises dynamic skill systems as **“lifecycle-managed, verified, evolving artifact
stores”** and identifies an **eight-stage lifecycle**: evidence acquisition, proposal,
verification/admission, storage, retrieval/composition, maintenance, distillation/portability, and
governance. It adds a six-sense taxonomy for the structurally different artifacts that papers all call
“skills”, plus a skill-record schema and a ten-operator vocabulary for comparing library updates.
Evidence-graded, with explicit caveats: **admission and repair are repeatedly important.**

**SkillFoundry: Building Self-Evolving Agent Skill Libraries from Heterogeneous Scientific Resources**
(arXiv 2604.03964, Apr 2026). SEARCH-SNIPPET.

> SkillFoundry converts repositories, APIs, scripts, notebooks, documentation, databases and papers
> into validated agent skills — reusable packages that encode **task scope, inputs and outputs,
> execution steps, environment assumptions, provenance, and tests**.

It organises a domain as a knowledge tree, mines high-value branches, extracts operational contracts,
compiles them into executable packages, then expands, repairs, merges or prunes through closed-loop
validation. **71.1% of mined skills differ from existing libraries** such as SkillHub and SkillSMP, and
the mined skills improve coding-agent performance on **five of six MoSciBench datasets**.

**What this means for Cipher.** His own repository is exactly the heterogeneous resource SkillFoundry
describes: 33 research files, 24 scripts, q01–q15, the design brief. The lesson is the package
definition — scope, inputs, outputs, steps, environment assumptions, provenance **and tests**. A skill
without a test is a document. And the lifecycle adds two stages the current plan does not name:
**maintenance** (repair or prune stale entries) and **governance** (provenance and rollback). Both are
already implied by the brief's versioned, auditable, reversible artefacts with a supersession chain —
but neither is currently a named stage with an owner.

**No gradient training appears anywhere in this evidence.** Skill libraries, scaffolds and instruction
corpora are all artifacts with digests, admission gates and rollback. That is consistent with the
programme mandate: the model is programmed and the surrounding artifacts are versioned, not trained.

### 7.4 An existing open skill library, as a reference point

**Scientific Agent Skills** — github.com/vhasili/scientific-agent-skills, a fork of a collection
created by K-Dense, described in arXiv 2609.00065. SEARCH-SNIPPET. **163** ready-to-use scientific and
research skills, packaged both as an Agent Skills collection and as a portable Agent Plugins package
(plugin.json + skills/).

**NOT VERIFIED:** the licence. The round-three working note recorded it as MIT; the search text does
not confirm that and I did not open the licence file. Do not rely on MIT until it is read.

---

## 8. Metacognition — measured, and it fails

This is the section that most directly contradicts what the owner asked me to research. He named
metacognition as a subject; the 2026 evidence says the model's own metacognitive signal is not usable
as a control signal, and says so with numbers.

### 8.1 Self-rated confidence is a coin flip

**Verify the Signals First: The Declarative–Behavioural Gap in Metacognitive Monitoring of LLM Agents**
(Ricky J. Sethi, Fitchburg State University and Worcester Polytechnic Institute; Workshop on *Who
Verifies the Agents?*, NeurIPS 2026). SEARCH-SNIPPET — the paper's own text as returned by search;
the PDF was not opened.

Design: 9 open-weight models, 1B–9B parameters, prospective. Each model first declares how well it
expects its confidence to predict its correctness, and the declaration is then tested against behaviour
on 1,155–1,188 binary-choice trials per model (198 graduate-level GPQA items x 3 answer pairs x 2
presentation orders).

> all nine models described it as weakly or moderately predictive; measured discrimination was
> **uniformly weak — AUC 0.488–0.543, mean 0.512**, item-clustered bootstrap.

An AUC of 0.512 is indistinguishable from chance. The models are not slightly miscalibrated; their
stated confidence carries essentially no information about whether they are right.

### 8.2 Accuracy and metacognitive sensitivity are inversely ranked

**The Metacognitive Monitoring Battery** (arXiv 2604.15702, Apr 2026, v2). OPENED. Grounded in the
Nelson and Narens (1990) metacognitive framework, applying human psychometric methodology to LLMs.
524 items across six cognitive domains — learning, metacognitive calibration, social cognition,
attention, executive function, prospective regulation — pre-registered on OSF for tasks T1–T5, with T6
added as an exploratory extension. After every forced-choice response, dual probes adapted from Koriat
and Goldsmith ask the model to KEEP or WITHDRAW its answer and to BET or decline. Applied to **20
frontier LLMs, 10,480 evaluations**.

Three findings, in order of weight:

1. **Accuracy rank and metacognitive sensitivity rank are largely inverted.** A model that answers
   more correctly is not thereby better at knowing when it is wrong — the relationship runs the wrong
   way. Calibration cannot be inferred from accuracy, and a benchmark score says nothing about it.
2. **Retrospective monitoring and prospective regulation appear dissociable** (r = .17, 95% CI wide
   given n = 20; the paper says exemplar-based evidence is the primary support). Knowing what you know
   and deciding to stop are different capacities, and they do not move together.
3. **Scaling on metacognitive calibration is architecture-dependent**: monotonically **decreasing** for
   Qwen, monotonically **increasing** for GPT-5.4, and **flat for Gemma**.

**What this means for Cipher — four rules.**

1. **Never build a router, gate, retry policy or escalation rule on the model's self-rated confidence.**
   AUC 0.512 is the measured floor across nine open-weight models. Use deterministic signals: the
   scorer, the tests, the receipts, the approval matrix. The platform already has them.
2. **Do not assume a better model is a better self-assessor.** The ranks are inverted. This kills a
   common design move — “when we get a stronger model, let it judge its own work” — before it is built.
3. **For Gemma, the resident family, calibration is flat under scaling.** A larger Gemma will not buy
   metacognitive calibration. That is a real, citable input to the resident-model question, and it is a
   negative one.
4. **A “do you know?” prompt is not a “should you stop?” control.** Monitoring and regulation dissociate.
   If the platform wants a stop condition, it needs its own deterministic stop condition, not a
   self-report.

**Provenance warning on this whole section.** Both sources are weaker than the rest of the round: one
is a NeurIPS *workshop* paper, the other a preprint with a wide confidence interval at n = 20. The
conclusion is not “metacognition is useless” — it is that **self-report has not been shown to work, and
the two instruments built to measure it are the ones reporting the failure.** A platform that gates on
deterministic evidence is not making a conservative choice; it is following the only evidence available.

---

## 9. Engine-level levers — what the runtime can do to the tokens themselves

### 9.1 Speculative decoding: Q5's conclusion is now independently confirmed

**An Empirical Study of Speculative Decoding for Small Language Models** (Mainardi, Sandikci,
Vanschoren; EACL 2026 long paper, pp. 5483–5497; aclanthology.org/2026.eacl-long.255).
SEARCH-SNIPPET. A main-conference long paper — the strongest source in this subsection.

Five distinct method categories across three model families, at 1–2B parameters:

> **drafting overhead, rather than draft quality, becomes the primary bottleneck** fundamentally
> limiting acceleration of small models.

> traditional **independent drafting fails completely** due to the suboptimal architecture of available
> drafters, while **self-drafting** methods achieve meaningful acceleration only when employing
> sufficiently efficient draft modules. In contrast, **retrieval-based methods with negligible
> computational overhead yield consistent gains.**

Q5 already decided, from its own sources: no draft model on a 6 GiB card, lookup / prompt-n-gram
instead, gated per task type, off for scored probes. **This paper is independent confirmation of the
family choice**, reached by a different route and on a different model scale. It does not measure this
box and it does not change Q5's decision — it removes the worry that Q5 was reasoning from a small,
unrepresentative set of sources.

**The current llama.cpp flag surface** (github.com/ggml-org/llama.cpp/blob/master/docs/speculative.md;
SEARCH-SNIPPET, official documentation):

```
--spec-type [none|draft-simple|draft-eagle3|draft-dflash|draft-dflash2|draft-dspark|draft-lilicorr|draft-mtp|ngram-cache|ngram-simple|ngram-map-k|ngram-map-k4v|ngram-mod]
--spec-draft-n-max N      # tokens to draft, default 3
--spec-default
# env: LLAMA_ARG_SPEC_TYPE
```

ngram-simple is described as “the simplest self-speculative approach with minimal overhead”,
searching token history for the last matching n-gram and drafting the following m tokens. EAGLE-3
reads the target model's hidden states and therefore reaches higher acceptance than a standalone draft
model of the same size.

**NOT VERIFIED — and this is an open question, not a footnote.** Q5 cites `--lookup-cache-dynamic`
from the llama-server(1) manpage. The current docs use the `--spec-type` naming above. **Which of
these the pinned b11946 build exposes is unknown.** It must be read from the binary's own help output.
That is a single command and it needs his word, because it touches the engine.

**MTP.** Per a secondary source (aiwiki.ai), llama.cpp merged multi-token-prediction support on
16 May 2026 (PR 22673); the PR author reported roughly **75% steady-state acceptance at 3 draft tokens**
on Qwen3.6 27B and 35B-A3B, describing it as more than a 2x speedup, with prompt processing typically
slower because of device-to-host embedding transfers. Google released **separate MTP drafter
checkpoints for Gemma 4**, claiming up to 3x. SECONDARY — a wiki citing a PR author and a vendor. The
*existence* of draft-mtp is confirmed by the official docs; none of the numbers are first-hand.

### 9.2 KV cache: the finding that reframes the model-size question

**KV-Kaizen: Learning Context-Adaptive Cache Compression Choices** (arXiv 2609.37988, Sep 2026, v2).
OPENED.

The paper rejects eviction — discarding tokens is a one-off decision that may prove detrimental later —
and compresses without evicting. A learned selector produces, from the context, a **per-layer** cache
configuration toward an overall budget, along three axes:

- **depth** — share one cache across layers;
- **precision** — cache at fewer bits;
- **rank** — truncate the low-rank latent cache representations.

> these interventions taken independently and uniformly over all layers limit achievable compression
> because they degrade accuracy. Crucially, **composing them locally and adaptively to the context can
> instead preserve accuracy** while achieving large memory savings.

The selector runs **once, before pre-fill**. Results: a **32x smaller decode-time cache on a 14B model
while preserving accuracy**; a **4x cache size reduction incurs no accuracy degradation from 7B
parameters up**; and — the line that matters most here —

> **a compressed model is more accurate than a smaller uncompressed one with the same cache size.**

**What this means for Cipher.** At a fixed cache budget, prefer the larger model with a compressed
cache. That bears directly on the 4B-resident versus 12B-quality-seat question. It is also a 2026
research result with a *learned* selector, not a flag on the pinned engine, and it says nothing about
Pascal or about a 6 GiB card. It is a hypothesis generator. It does not settle the resident decision.

**The benchmark that disciplines all of the above.** **Benchmarking KV-Cache Optimizations across
Task Quality and System Performance for Long-Context Serving** (arXiv 2607.05399). OPENED. KIVI,
TurboQuant, SnapKV and CaM, on Llama-3.1-8B-Instruct and Mistral-7B-Instruct-v0.3, across LongBench-style
multi-document QA, single-document QA, few-shot learning and summarisation, measuring task quality,
mean output throughput, mean time-to-first-token and realised compression ratio.

> **the compression ratio alone is a poor predictor of end-to-end performance.** KIVI4 provides the
> most stable quality across models, SnapKV delivers the strongest long-context throughput, and CaM
> yields large gains on selected QA workloads but exhibits substantial workload sensitivity in both
> quality and realised compression ratio.

**Consequence for Q7.** Q7 sets q8_0 as the default KV type at roughly 53% of f16. This benchmark says
the KV type is a per-workload decision, not a default, and that the number to watch is throughput and
TTFT — never the ratio. That is a measurement to run, not a change to make.

**Two more KV results, for completeness.**

- **OAMP-TQ: Ultra-Low-Bit TurboQuant KV Cache Compression for Small Language Models** (NeurIPS 2026,
  SLM-Agents workshop). SEARCH-SNIPPET. Two-level OAMP-TQ — 2-bit TurboQuant inliers with 4-bit
  outliers — **reduces KV cache memory by 45% over the 4-bit baseline** with comparable quantisation
  time and strong Needle-in-a-Haystack accuracy. The one-level variant quantises inliers to 2-bit and
  keeps 5–10% of outlier channels in FP16, but gives only **15%** reduction and drops NIAH recall from
  **98.8% to 88.6%**. The naive version is the one that breaks, and by ten points of recall.
- **SmallKV: Small Model Assisted Compensation of KV Cache Compression** (arXiv 2508.02751, Aug 2025).
  SEARCH-SNIPPET. **1.75–2.56x higher throughput than previous KV-cache compression methods**, using a
  small model for saliency-shift and marginal-information compensation. Note the baseline: *other
  compression methods*, not an uncompressed cache. And the paper reports that introducing the
  assisting SLM **increases decode latency** compared with H2O, while TTFT is notably lower. SmallKV is
  designed to compose with speculative decoding.

---

## 10. What this round changes for Cipher — and what it does not

### Changes, ranked by evidence strength

1. **Skill and tool routing becomes harness-owned, never model-chosen.** Evidence: 2602.16653, the
   only source here that measures the failure directly at the owner's model scale. The tool registry
   already exists; this says it must be the only path.
2. **A scaffold compiler with per-model adaptation, versioned like a battery.** Evidence: CAST
   (EMNLP 2026 Findings) plus AI4AI's monotonic builder-quality result. A scaffold qualified for one
   model is not qualified for another — the rule Q7 already applies to quantisation.
3. **Pre-execution anchors and warm-slot persistence.** Evidence: FORST (REALM 2026). Put structure in
   front of the run; persist the cache so anchors are not re-prefilled; do not build elaborate
   mid-trajectory recovery as the primary handler.
4. **The SOP corpus becomes instruction-shaped.** Background knowledge plus procedure plus common
   mistakes; retrieved by nearest question; **no few-shot examples from a stronger teacher**.
   Evidence: 2510.13935, with the strongest measured comparison in the round.
5. **No confidence-based anything.** No router, no gate, no retry policy, no escalation on self-rated
   confidence. Evidence: AUC 0.488–0.543 across nine open-weight models, plus inverted accuracy and
   sensitivity ranks in a 20-model battery.
6. **Skill admission needs a four-tier provenance-to-capability gate, and a skill needs a test.**
   Evidence: 26.1% of community skills vulnerable (2602.12430); SkillFoundry's package definition
   including tests and provenance.
7. **The context contract needs a stated economy budget and a sufficiency check.** Evidence: the five
   criteria in 2603.09619. Isolation and provenance are already satisfied by construction.

### Does not change

- **The resident-model decision is not settled by this round.** Round 3 contributes one new positive
  input (KV-Kaizen: a compressed larger model beats a smaller uncompressed one at the same cache size)
  and one new negative (Gemma's metacognitive calibration is flat under scaling). Neither is a
  measurement on this box, and Q7 and Q1's placement work still govern.
- **The engine pin.** Every engine-level lever in §9 requires a build that exposes it, and b11946's
  actual flag surface is unverified.
- **Q2, Q3, Q4 and Q5.** All four conclusions stand. Round 3 strengthens Q5 (independent confirmation
  of the retrieval-based family) and Q3 (slot persistence is load-bearing, not optional). It
  contradicts none of them.
- **The programme mandate.** Nothing in this round involves gradient training. Scaffolds, skill
  libraries and instruction corpora are versioned artifacts with digests, admission gates and rollback.

---

## 11. Corrections to the round-three working notes

Recorded so the errors do not propagate into a plan.

1. **Gemma 4's MTP drafter is a separate checkpoint download, not built in.** The working note said
   Qwen3.6 and Gemma 4 both ship built-in drafters with no separate download. The source says Google
   released *separate* MTP drafter checkpoints for Gemma 4.
2. **`--spec-type` accepts more values than recorded, and the plain draft type is `draft-simple`.** The
   full list includes draft-dflash, draft-dflash2, draft-dspark, draft-lilicorr, ngram-cache,
   ngram-map-k, ngram-map-k4v and ngram-mod.
3. **OAMP-TQ's 45% belongs to the two-level scheme only.** The one-level scheme gives 15% and costs
   10.2 points of Needle-in-a-Haystack recall (98.8% to 88.6%).
4. **SmallKV is an August 2025 paper (arXiv 2508.02751), and its throughput win is against other
   KV-compression methods**, not against an uncompressed baseline. It also reports *higher* decode
   latency than H2O because of the assisting model.
5. **Instruction retrieval's verified headline is MedQA +10.6 points against +3.9 for retrieved
   passages.** The “14B surpasses GPT-4o zero-shot on MedQA and MMLU Law” claim is in the paper body
   and was not verified this session.
6. **“Two validation instruments both failed” in the metacognition paper was not verified this session**
   and is not carried into this document.

---

## 12. Still open after three rounds

- UI and interaction design for a local AI platform — **no research yet.**
- What a “number one platform” requires, feature by feature — **no research yet.**
- The economics of the cloud tab in detail — **partial, from round 2.**
- How the engine gets extended or replaced, given that r7 cannot be patched — **no research yet.**
- Which flags the pinned b11946 build actually exposes — **one command, needs his word.**
- Any measurement of §9 on this machine — **none.**

---

## 13. Sources

| # | source | label |
|---|---|---|
| 1 | [AI4AI at Test-Time: Strong-to-Weak Capability Transfer via Harnesses](https://arxiv.org/abs/2608.12307) — arXiv 2608.12307, Aug 2026 | OPENED |
| 2 | [Three Roles, One Model: Role Orchestration at Inference](https://arxiv.org/abs/2604.11465) — arXiv 2604.11465, Apr 2026 v2 | OPENED |
| 3 | [Instruction Retrieval at Inference Time for Small Language Models](https://arxiv.org/abs/2510.13935) — arXiv 2510.13935 | OPENED |
| 4 | [The Metacognitive Monitoring Battery](https://arxiv.org/abs/2604.15702) — arXiv 2604.15702, Apr 2026 v2 | OPENED |
| 5 | [Agent Skills for Large Language Models](https://arxiv.org/abs/2602.12430) — arXiv 2602.12430, v4 Jun 2026 | OPENED |
| 6 | [Dynamic Agent Skills: A Lifecycle Survey](https://arxiv.org/abs/2607.10113) — arXiv 2607.10113, Jul 2026 | OPENED |
| 7 | [Agent Skill Framework: Small to Medium Language Models in Industrial Environments](https://arxiv.org/abs/2602.16653) — arXiv 2602.16653, v4 | OPENED |
| 8 | [KV-Kaizen: Learning Context-Adaptive Cache Compression Choices](https://arxiv.org/abs/2609.37988) — arXiv 2609.37988, Sep 2026 v2 | OPENED |
| 9 | [Benchmarking KV-Cache Optimizations across Task Quality and System Performance](https://arxiv.org/abs/2607.05399) — arXiv 2607.05399 | OPENED |
| 10 | [Context Engineering: From Prompts to Corporate Multi-Agent Architecture](https://arxiv.org/abs/2603.09619) — arXiv 2603.09619, Mar 2026 v2 | OPENED |
| 11 | [Verify the Signals First: The Declarative–Behavioural Gap in Metacognitive Monitoring of LLM Agents](https://research.sethi.org/metacognition/src/sethi_2026-verifies_agents_neurips.pdf) — NeurIPS 2026 workshop | SEARCH-SNIPPET |
| 12 | [Foundation First: Stabilizing SLM Agents via Pre-execution Logical Scaffolding (FORST)](https://aclanthology.org/2026.realm-1.11/) — REALM 2026 | SEARCH-SNIPPET |
| 13 | [From Monolithic Prompts to Scaffolded Execution for Memory Agents with SLMs (CAST)](https://aclanthology.org/2026.findings-emnlp.968/) — Findings of EMNLP 2026 | SEARCH-SNIPPET |
| 14 | [An Empirical Study of Speculative Decoding for Small Language Models](https://aclanthology.org/2026.eacl-long.255/) — EACL 2026 long paper | SEARCH-SNIPPET |
| 15 | [OAMP-TQ: Ultra-Low-Bit TurboQuant KV Cache Compression for SLMs](https://neurips.cc/virtual/2026/loc/paris/171235) — NeurIPS 2026 SLM-Agents workshop | SEARCH-SNIPPET |
| 16 | [SmallKV: Small Model Assisted Compensation of KV Cache Compression](https://arxiv.org/html/2508.02751) — arXiv 2508.02751, Aug 2025 | SEARCH-SNIPPET |
| 17 | [SkillFoundry: Building Self-Evolving Agent Skill Libraries](https://arxiv.org/html/2604.03964) — arXiv 2604.03964, Apr 2026 | SEARCH-SNIPPET |
| 18 | [Progressive context disclosure](https://www.thoughtworks.com/radar/techniques/progressive-context-disclosure) — Thoughtworks Technology Radar Vol 35, Nov 2026 | SEARCH-SNIPPET |
| 19 | [llama.cpp speculative decoding documentation](https://github.com/ggml-org/llama.cpp/blob/master/docs/speculative.md) | SEARCH-SNIPPET |
| 20 | [Scientific Agent Skills](https://github.com/vhasili/scientific-agent-skills) — 163 skills, licence NOT VERIFIED | SEARCH-SNIPPET |
| 21 | Multi-token prediction (llama.cpp PR 22673, Gemma 4 drafter) — aiwiki.ai | SECONDARY |

**Local research this round builds on and does not re-derive:** q02-kv-prefix-reuse.md (prefix identity,
the 7.5x reuse-TTFT measurement), q03-scheduler.md (one warm slot, batching off, probe isolation),
q04-tool-call-grammar.md (constrain shape not decision; the authority hazard),
q05-speculative-decoding.md (no draft model on this card), q07-pascal-quantization.md (K-quants, q8_0
KV), q08-harness-sync-gaps.md (the dossier substrate and the CPU pins), q10-battery-fit.md (what the
batteries do and do not measure), q11-harness-improvement.md (the six registries, the context contract,
the approval matrix).
