# PLATFORM RESEARCH — ROUND 5, 2026-12-07

Scope: **UI and interaction design for a local-first agent platform.** This was the largest uncovered
gap after four rounds, and it is P0-B in the plan amendment — the face has to exist before the finish
line.

Rounds 1–4 covered harness effects, verification, context management, constrained decoding, serving
engines, architecture, MCP scale, memory, cloud routing, evaluation, sandboxing, multimodal,
orchestration, the context engine, Covert offloading, metacognition, skills, and the Agent Workstation.
**This round does not re-derive any of it.** It converts what those rounds proved into interface
requirements, and it adds the interaction-design research that did not exist.

**Nothing in this round was measured on this machine.**

---

## 0. How to read the provenance labels

| label | meaning |
|---|---|
| OPENED | I fetched the page this session and read the text the claim comes from. |
| SEARCH-SNIPPET | Only the search result text was seen. The page itself was not opened. |
| SECONDARY | A vendor blog or page compiling other people's results. Numbers are not first-hand. |
| LOCAL | Evidence from this repository or this machine. Outranks any web claim about this box. |
| NOT VERIFIED | Recorded as a claim, not established. |

---

## 1. The decision this round is built on

**Owner's answer, 2026-12-07:** the base is `references/ui-benchmark-face.png` — the instrument face —
**combined with** the terminal design in `references/ui-terminal-chat.png` and **slash-command
interaction of the kind code apps and environments use.**

What each reference contributes, and what must not be copied:

| reference | contributes | must not be copied |
|---|---|---|
| `ui-benchmark-face.png` (1440x900) | the instrument structure: three tabs, mission list, objective card, six-step pipeline, thinking-and-execution timeline, engine pulse, model identity, live metrics, approval card, memory substrate, footer claim | nothing — this is the base |
| `ui-terminal-chat.png` (1920x1200) | the prompt grammar (`┌─[operator@…]` / `└──╼ $`), the dense text-stream reading order, the side-panel tab pattern | **the colours.** It is an OpenChat surface with green accents. Cipher uses its own palette. |

**The one sentence for the redesign:** the face is an instrument; the terminal is how you drive it.

That is not a stylistic preference. It has a research basis, and it is the next section.

---

## 2. The terminal is the exemplar, not a legacy artifact

**Terminal Is All You Need: Design Properties for Human-AI Agent Collaboration** (De Masi, University of
Geneva; poster at the CHI 2026 Workshop on Human-AI-UI Interactions Across Modalities, CUCHI '26).
SEARCH-SNIPPET.

> While research on AI agents focuses on enabling them to operate graphical user interfaces, **the most
> effective and widely adopted agent tools in practice are terminal-based.** We argue that this
> convergence is not coincidental.

Three design properties, each grounded in HCI theory:

1. **representational compatibility** between the agent and the interface — the agent's actions are
   expressed in the same medium the human reads;
2. **transparency of agent actions within the interaction medium** — what the agent did is visible
   *where the work happens*, not in a separate window;
3. **low barriers to entry** for the human participant — no new vocabulary, no new gesture set.

> terminal-based tools satisfy them by default, and **any modality, including graphical and spatial
> interfaces, must be deliberately engineered to achieve them.**

> Rather than a legacy artifact, **the terminal serves as a design exemplar whose properties any
> agent-facing modality must replicate.**

**What this means for Cipher.** The owner's instinct to combine the instrument face with the terminal
design is exactly right, and for a reason that is not aesthetic: a terminal satisfies the three
properties by default, and a graphical instrument face satisfies none of them automatically. So the
redesign has a testable obligation — for every panel in the face, ask: does the agent's action appear in
the medium the human is reading (property 2), is it expressed in a form the human already reads
(property 1), and does it cost the human anything new to learn (property 3)? A panel that fails all
three is decoration, and on a dense dark face it is worse than decoration — it is noise that trains the
operator to ignore the display (section 8).

**Provenance warning.** A workshop poster, single author, position paper. It is an argument, not a
measurement.

---

## 3. The input is a command surface, not a textarea

**AI prompt input UI design patterns for 2026** (AYDesign). SECONDARY — a vendor design blog, no study
behind it. It is included because it names the convention the owner asked for, not because it proves
anything.

> the AI prompt inputs that win in 2026 are **not textareas, they are command surfaces**: starter
> prompts, slash commands, mention-style context, model and mode pickers, attachment chips, and live
> feedback all woven into a single input.

The slash palette specifically: typing a slash triggers an inline menu of commands the user can run —
change model, attach a file, summarise a document, switch modes. The page names seven patterns and
treats the slash palette as the one for surfacing actions and modes.

**Precedent in a local-LLM interface.** **Open WebUI** (arXiv 2510.02546). SEARCH-SNIPPET. The paper
describes the model selector as central to the design: it supports simultaneous interaction with
multiple models, including private models over APIs, and it allows **downloading local models by
searching within the selector.**

**What this means for Cipher.** Three concrete obligations:

1. **The composer carries modes and actions, not just text.** Cipher has three tabs (CHAT, WORK,
   CLOUD), a local and a cloud tier, a warm slot and a probe slot, and at least three roles. Every one
   of those is a mode the operator must be able to set without hunting through a menu. The slash palette
   is where that lives.
2. **The model selector is a first-class control, not a dropdown decoration.** On this platform the
   model identity is load-bearing — Q7 says a role score earned at one quantisation does not transfer to
   another, and the engine gate admits only five families. The selector must show the artifact profile,
   the quantisation and the placement, not just a name.
3. **Context references must be explicit.** Round 3's context contract says the model receives a
   projection of the declared scope and nothing else, and the operator can read exactly what the model
   saw. Mention-style context references are the interface for that: the operator names what enters the
   projection, and can read it back.

---

## 4. Reading the trajectory is a cost, and it can be cut

**AgentGUI: An Interface for Observing and Steering Long-Running AI Agents** (arXiv 2607.26300, accepted
to EMNLP 2026 System Demonstrations). OPENED.

The problem statement is the most useful sentence in the paper for this platform:

> A long-running agent leaves behind a messy transcript of interleaved reasoning steps, tool calls, and
> file accesses. For a human, supervising the agent's actions can get non-trivial, and **spending time
> studying agent traces partly defeats the time-savings promised by delegation.**

AgentGUI is a locally hosted GUI for observing and steering agents across multiple concurrent,
long-running sessions, with three features: rich agent trajectory visualisation, manual and automated
steering, and integration across agent frameworks (it unifies trajectories from the open-source Hermes
agent and from Claude Code in one interface).

Two results:

- **A controlled user study shows a statistically significant reduction in the time it takes to
  identify key elements from agent traces — 38% faster, p = 0.023.**
- **In a preliminary experiment, automated drift prevention raises the task completion rate of small
  local agents by as high as 34 percentage points across a 0.8B to 9B model ladder (N = 50 runs per
  model).**

**The second result is the one that matters most for Cipher.** A 0.8B-to-9B ladder is exactly the
resident's range. Round 3 recorded FORST's finding that small models suffer stochastic drift and that
pre-execution structure beats mid-trajectory intervention; round 4 recorded the 0.8B-to-9B behaviour
collapse on chained steps. This paper puts a number on **steering from the interface layer**: up to 34
points of completion, on small local models, from drift prevention. That is the same class of lever as
the harness — and it lives in the UI, not the engine.

**What the base image already gets right.** The reference face separates THINKING from tool calls and
says so in the panel — *"Written by the model. It is separate from tool calls. The raw chain of thought
is not stored."* That is exactly the interleaving problem the paper names, solved at the source. It
also carries a FILTERS row (ALL / TOOLS / GATES) and an ACTIVITY panel that says *"This route answered
nothing, so this panel has no edge."* Suppressing an empty panel instead of showing a zero is the right
instinct, and section 8 explains why it is load-bearing rather than tidy.

**Provenance warning.** EMNLP System Demonstrations track, not a main research paper. The 38% figure is
a controlled user study; the 34pp figure is labelled preliminary by the authors.

---

## 5. Approval: the next step is not the risk — the cumulative consequence is

**When a Permitted Action Completes a Forbidden Workflow: Designing Consequence-Oriented Approval for
LLM Agents** (arXiv 2611.28454; under review at AAAI). OPENED.

> Tool-using language-model agents increasingly ask people to approve consequential actions, yet **an
> approval prompt shows only the next step.** A request to send a file to an approved recipient can look
> harmless even when that file was assembled, several steps earlier, from data the user said must never
> leave.

The paper names this a **cumulative authorization failure** and argues it is an interaction design
problem as much as a security problem:

> The evidence a reviewer needs is spread across the trajectory, and **listing it in time order leaves
> the reviewer to reconstruct the causal chain.**

The proposed interface, the **Cumulative Consent Ledger (CCL)**, rests on four design principles:

1. **restate the user's intent**;
2. **bind the review to the exact action**;
3. **compose the cumulative consequence**;
4. **keep every claim checkable**.

A trusted monitor that tracks **artifact lineage** supplies the evidence.

**The human study:** between-subjects, 80 participants, 960 approval decisions. CCL was associated with
fewer unsafe approvals than an evidence-matched chronological log (**24.2% against 32.5%**), higher
comprehension, and faster decisions — **although the adjusted difference in unsafe approvals remained
uncertain: -7.9 points, 95% CrI [-19.7, 3.8].**

**The system evaluation is the stronger result.** The monitor detected **89.2% of 120 violating
checkpoints**, and when used as an **execution gate** it reduced executed unsafe effects from **43.3% to
5.0%** for one agent, at a small cost to benign completion.

**What this means for Cipher — and it changes the approval card.** The base image's approval card reads
*"Delete 2.1 GB of incremental build cache?"* with APPROVE and DENY. That is a next-step approval, which
is precisely the shape this paper says fails. Four changes follow:

1. **Restate the intent.** The card should carry the mission's own words — what the owner asked for —
   not only the action. The base image already has this partially: it says *"It cannot finish the run
   without this."* That is a consequence, but it is the consequence of the *next step*, not the
   cumulative one.
2. **Bind to the exact action.** Name the path, the scope and the class from the approval matrix
   (read, observe, write-file, write-process, network, credential, model-swap, provider-change,
   production-restart, install). Round 3's four-tier provenance model also belongs here: what the acting
   component is allowed to reach.
3. **Compose the cumulative consequence.** What has this run already touched, and what will this action
   complete? This is the part the chronological log cannot do. It needs **artifact lineage** — which the
   dossier substrate and the evidence format already imply, but which no current panel exposes.
4. **Keep every claim checkable.** Each statement on the card must point at a receipt. The platform's
   rule is that every meaningful action leaves a receipt; the approval card is where that becomes
   visible.

**The honest reading.** The human-study effect is uncertain — the credible interval includes zero. The
monitor-as-gate result (43.3% to 5.0%) is a system evaluation on one agent, not a general claim. What
is solid is the *diagnosis* and the *four principles*; the effect sizes are not established.

---

## 6. Confirmation cadence: intermediate beats confirm-at-end

**When Should Users Check? Modeling Confirmation Frequency in Multi-Step Agentic AI Tasks**
(arXiv 2510.05307v4). SEARCH-SNIPPET.

The paper surveys how existing agents present activity and finds two dominant patterns: each step is a
clickable node linked to its screenshot, or the agent's activity and reasoning are visually embedded
with a sliding progress bar through the log. Its observation about confirmation is the sharp one:

> While these UI patterns allow users to inspect what the agent has done, **confirmation mechanisms are
> exceedingly rare**, given the low accuracy rates of current agents and the high cost of errors.

From a formative study the authors identify a dominant **Confirmation–Diagnosis–Correction–Redo (CDCR)**
pattern: participants handled agent errors by reviewing the execution history, diagnosing, correcting and
redoing. They then build a decision-theoretic model that identifies periodic confirmation points which
minimise total expected task completion time while ensuring correctness, and validate it against a
confirm-at-end baseline:

> **81% of participants (39 of 48) preferred the intermediate confirmation strategy** over the
> confirm-at-end baseline, across three domains.

**What this means for Cipher.** The base image is already built this way, and it is worth naming why.
The six-step pipeline strip — PROFILE, MEASURE, PATCH, TEST, VERIFY, REPORT — with step 5 highlighted,
a PAUSE and a STOP beside the objective, and an approval card at the gate, is **intermediate
confirmation**. The evidence says that is the right default and that confirm-at-end is the wrong one.

Two additions follow:

1. **The cadence should be a decision, not a habit.** The paper's model chooses confirmation points to
   minimise expected completion time under a correctness constraint. Cipher has the inputs for that:
   round 4's verdict layer knows which step carries a deterministic gate, and Q3 knows what a pause costs
   in prefill. A gate that can be checked for free is a good confirmation point; a pause that forces a
   full prefill is an expensive one.
2. **Correction needs an affordance, not only diagnosis.** CDCR ends in *redo*. The base image has PAUSE
   and STOP but no visible path from a wrong step back to a re-run of that step. Q2's prefix-reuse model
   makes a targeted redo affordable in principle — the stable prefix survives — but nothing in the face
   exposes it.

---

## 7. Latency is a design variable, not only a cost

**The Impact of Response Latency and Task Type on Human-LLM Interaction and Perception** (ACM,
DOI 10.1145/3772318.3790716). SEARCH-SNIPPET.

A controlled experiment varying time-to-first-token across **2, 9 and 20 seconds**, over two
taxonomy-driven knowledge task types (Creation and Advice).

> participants who experienced **2-second latencies rated the LLM's outputs less thoughtful and less
> useful** than those who experienced 9- or 20-second latencies.

> Participants attributed delays to AI deliberation, though long waits occasionally shifted this
> interpretation toward frustration or concerns about reliability.

> **latency is not simply a cost to reduce but a tunable design variable with ethical implications.**

Behaviour was robust to latency while varying by task type — Creation tasks elicited more frequent
prompting than Advice tasks.

**What this means for Cipher — and it cuts against the instrument face's instincts.** The base image
displays *412 ms first token* beside *28.4 tokens per second* as the headline of ENGINE PULSE, and the
panel copy says *"Alive and answering."* This evidence says a fast first token is not automatically a
good thing: on knowledge tasks, speed was read as shallowness. Three consequences:

1. **Do not optimise the face for the appearance of speed.** Showing deliberation — the plan, the gates,
   the verdicts — is not padding; it is what the operator uses to judge thoughtfulness. Round 4's verdict
   layer and round 3's role orchestration both produce visible work that a 4B at 51.4 tok/s would otherwise
   hide.
2. **The 12B's 4.94 tok/s is not automatically a reason to reject it.** Perceived quality may not track
   speed the way intuition says. That is an input to the resident decision, not a decision.
3. **Long waits need a different signal than short ones.** The paper found that long delays sometimes
   flipped from deliberation to frustration and reliability concern. The face therefore needs a
   distinction between *working* (a real gate is running, with a name and an estimate) and *stalled*
   (nothing is happening). The ECG line's own copy already gestures at this — *"Nothing is decoding right
   now, so the line is flat between beats"* — and that distinction deserves to be first-class rather than
   a caption.

**Provenance warning, and it is a real one.** This is a study of chat LLMs on knowledge tasks — Creation
and Advice — not of agentic tool use, and not of a dense instrument interface. The direction is
interesting enough to design against; the magnitudes do not transfer.

---

## 8. Alert fatigue: the density is the risk, not the detail

**Connectedness, Cognitive Load, and Human-AI Oversight in Cyber Operations** (arXiv 2610.02384).
OPENED.

The paper's framing is that oversight should be a **joint function of model-side risk and an
environment-derived estimate of operator capacity**, computed from telemetry the platform already
produces. Its warning is the part that applies here:

> An AI affordance, a high-volume stream of machine-generated alerts and reasoning traces, meets a human
> limitation, bounded working memory under environmental stress, and the pair produces a failure pattern:
> **alert fatigue and learned disregard of the display.**

The scale of the failure in the domain it studies:

> Security operations center teams receive an average of **4,484 alerts per day, cannot action 67% of
> them, and report that 83% are false positives** (Vectra AI 2023); analysts rationally learn to ignore
> alert classes that benign local behavior explains.

**What this means for Cipher.** The instrument face is exactly a high-volume stream of machine-generated
traces plus telemetry. The failure mode is not that the operator cannot read it — it is that the operator
learns to stop reading it, and then the one panel that mattered is skipped along with the twenty that did
not. Four rules follow:

1. **Rank, do not dump.** The timeline is a ranked queue of what needs attention, not a log. Round 4's
   verdict layer gives the ranking for free: a failed gate outranks a passing one, a decline outranks a
   pass, an approval request outranks everything.
2. **Absence is its own state, never a zero.** The base image already does this — *"This route answered
   nothing, so this panel has no edge"* and *"EVENTS: NONE REPORTED"*. This is one of the platform's own
   standing rules and the face should keep it everywhere, including metrics. A memory panel showing 0
   records and a panel showing nothing are different statements.
3. **A panel that cannot change anything should not be on the face.** The reference image has one:
   ACTIVITY says filters are ALL / TOOLS / GATES and events are NONE REPORTED, so the panel carries no
   information. Every panel needs a decision it feeds.
4. **The operator's own load is a signal.** The paper's method estimates cognitive load non-invasively
   from platform telemetry. Cipher already has CPU, memory, disk, network and session tempo. Whether to
   surface anything from that is a design choice, not a requirement — but the principle that oversight
   capacity is a variable, not a constant, is worth holding.

**Provenance warning.** The alert-volume figures are a vendor statistic (Vectra AI 2023) quoted inside
the paper, in a security-operations domain. The mechanism — learned disregard under volume — is what
transfers, not the numbers.

---

## 9. Confidence, abstention and what may honestly be displayed

**MARC: A Control and Uncertainty Disclosure Profile for Generative Models and Agents**
(IETF Internet-Draft draft-c4tz-marc-02, May 2026, category info, independent submission). OPENED.

MARC defines a small set of interoperable control metadata for generative models and agentic systems.
Three of its rules are directly usable as interface requirements.

**Rule 1 — capability and confidence are different fields, and must not be conflated.** MARC separates
**pre-decision capability assessment** from **post-decision answer confidence**, and states that the
post-answer confidence value:

> MUST NOT be treated as identical to pre_capability.

**Rule 2 — a confidence band only means something if its target is preserved.** MARC defines canonical
bands (low, medium, high) and permits localising the visible text, but requires the semantics to be
preserved. Critically, for an action that does not produce a candidate answer, the band describes
**direct-answer suitability under current conditions** —

> It is **not a claim about the grammatical correctness or helpfulness** of the clarification, refusal,
> or escalation text.

**Rule 3 — abstention is a first-class action with its own disclosure.** MARC defines a bounded primary
action set: **ANSWER, CLARIFY, RETRIEVE, TOOL, DELIBERATE, ABSTAIN, ESCALATE.** Tool use is treated as a
controlled action rather than a default fallback. If the selected action is anything other than ANSWER,
the confidence target should be direct-answer suitability unless a deployment policy says otherwise.

**What this means for Cipher — and it converges with two earlier rounds.**

1. **Cipher should not display a confidence band at all, and round 3 says why.** Round 3 measured
   self-rated confidence at AUC 0.488 to 0.543 across nine open-weight models from 1B to 9B, and round 3
   also found accuracy rank and metacognitive sensitivity rank largely inverted. A band built on that
   signal is decoration with a number on it. What the face shows instead is the **verdict**: the
   deterministic gate result from round 4's verification layer, with its receipt. A verdict is not a
   confidence and must never be styled as one.
2. **MARC's capability/confidence split is the interface form of round 3's dissociation.** Round 3 found
   retrospective monitoring and prospective regulation dissociable (r = .17). MARC encodes the same split
   as two fields. Cipher's face should therefore show *what this component is able to reach* (the
   capability classes from the approval matrix) separately from *whether the last step passed* (the
   verdict). They are different questions and the operator will misread them if they share a gauge.
3. **Declining needs its own display, not an error state.** Round 4's VReAct result is that an agent
   halts by declining rather than by exhaustion. MARC makes ABSTAIN a primary action. The face must
   render a decline as a completed, legitimate outcome with its reason and its receipt — not as a red
   failure. Q4's authority principle says the same thing from the decoding side: a refusal must be
   representable.

**Provenance warning.** This is an **independent submission** Internet-Draft, category informational. It
is not an IETF consensus document and not a standard. Its value here is that it names the distinctions
cleanly; it carries no authority.

---

## 10. Oversight should build justified confidence, not trust

**Rasoi: Visual Diffs for Evaluating Structural Changes Made by Coding Agents** (arXiv 2611.16293,
Nov 2026). SEARCH-SNIPPET.

> as agents take on larger changes, **developers can lose track of how the codebase is evolving.**

Rasoi is a design probe that maps how a codebase's architecture evolves after each agent-made edit,
letting developers inspect which architectural elements and relationships were added, modified or removed
**across multiple levels of abstraction**. Deployed in a week-long study with **12 developers working on
their own codebases** across varied domains.

Three findings: visual diffs helped developers see whether changes stayed within scope; they surfaced
unexpected restructuring and regressions; and they helped developers understand how modified parts
related to the system as a whole. The paper's own conclusion is the line that matters for design:

> the value of oversight tools for coding agents lies **less in making developers trust the agent and
> more in helping developers feel confident** [in their own assessment].

**What this means for Cipher.** This is a design target for the diff and gate view: the goal is not to
make the operator trust the platform, it is to let the operator reach a justified conclusion quickly.
That is the same standard the platform already applies to itself — a green gate is never visual
acceptance, a cache hit is measured and never asserted. Applied to the interface, it means:

- a diff view shows **scope** (what the run was allowed to touch) against **effect** (what it did touch);
- a passing gate shows the **check that ran**, not a green tick;
- a receipt is reachable from every claim the face makes, in one action.

**Provenance warning.** A design probe with 12 participants over one week, on their own codebases. The
findings are qualitative and directional.

---

## 11. The trust claim has to be provable

The base image's footer asserts **NOTHING HAS LEFT THIS MACHINE**, and the bottom-left reads *"THIS
MACHINE - NO CLOUD TIER RUNNING."* That claim is the platform's strongest promise and its most fragile
one, because the same face has a **03 CLOUD** tab. A secondary source states the requirement plainly:

**When should an AI product process work locally?** (nielskaspers.com, 5 Dec 2026). SECONDARY — a
practitioner essay, no study.

> Local execution is not automatically private or better; **it earns its place when the boundary is
> clear, the capability still works, and a user can inspect what crosses it.**

> A local-processing claim needs a **proof path**. At minimum, tell users what is processed locally,
> **when the boundary changes**, and how they can verify it.

**What this means for Cipher.** The footer claim must become conditional and checkable rather than
absolute:

1. **State the mode.** The claim is true in a local turn and false in a cloud turn. The face must show
   which tier is live, always, and the footer must change with it. Round 2's routing work and the three
   cloud endpoints are what make this necessary.
2. **Name the boundary.** What crosses it, in which class. Round 2's egress allowlist and round 4's
   contextual least privilege are the mechanisms; the face is where the operator reads them.
3. **Make it verifiable.** A claim the operator can check — a network counter, a capture run, an
   evidence file — is worth more than a slogan. The base image already shows NETWORK at 20,119 B/s; that
   is the raw material for a verifiable claim rather than an absolute one.

**Note on wording.** *"NO CLOUD TIER RUNNING"* is already a conditional statement, and it is the better
of the two lines. *"NOTHING HAS LEFT THIS MACHINE"* is the one that will eventually be false.

---

## 12. Accessibility: the instrument face must survive an override

**W3C Accessibility Guidelines (WCAG) 3.0**, working draft dated 26 Feb 2026. SEARCH-SNIPPET. Two
candidate guidelines bear directly on a dark instrument surface.

**Graphical object contrast sufficient** — for each part of a graphical object that conveys information,
check that the part meets a minimum contrast ratio against adjacent colours. On the base image this
applies to the ECG line, the pipeline strip's active-step marker, the six step indicators, and the tab
underline: all of them convey state through colour on a dark field.

**Text colour adjustable** — the foreground and background colour of text can be adjusted without losing
content or functionality. The draft's own test procedure is explicit: adjust to a high-contrast
light-on-dark theme and check nothing is lost, then adjust to a high-contrast dark-on-light theme and
check nothing is lost.

**What this means for Cipher.** Two obligations, and they are cheap if designed in now:

1. **State must never be carried by colour alone.** The VERIFY step is currently distinguished by a
   violet border; it also needs a shape, a label or a position change that survives a monochrome
   rendering. The same applies to the active tab and the approval state.
2. **The face must survive a forced high-contrast theme in both directions.** A dense dark instrument
   face is exactly the layout that breaks under an override, because its hierarchy is carried by
   low-contrast greys on near-black. This is a design constraint on the redesign, not a later fix.

**Provenance warning.** WCAG 3.0 is a **working draft** and the document states the final requirements
will differ. Treat these as the direction of travel, not as a compliance target. WCAG 2.2 remains the
published standard; nothing here has been checked against it.

---

## 13. What this round changes for Cipher

### Changes, ranked by evidence strength

1. **The approval card stops being a next-step prompt.** Cumulative authorization failure is an
   interaction-design problem, and the fix is four principles: restate intent, bind to the exact action,
   compose the cumulative consequence, keep every claim checkable. The monitor-as-gate result — executed
   unsafe effects from 43.3% to 5.0% — is the strongest number in this round. (arXiv 2611.28454, OPENED;
   the human-study effect size is uncertain.)
2. **The face shows verdicts, never confidence.** Round 3 measured self-rated confidence at AUC 0.488 to
   0.543; MARC separately requires that capability and confidence never be conflated and that a band
   without its target is not displayed. Cipher has deterministic gates — show those, with receipts.
   (MARC, OPENED, informational draft.)
3. **Declining is a first-class outcome on the face.** VReAct's agent halts by declining rather than by
   exhaustion; MARC lists ABSTAIN among its primary actions. A decline renders as a completed result
   with reason and receipt, never as an error state.
4. **Steering from the interface is a real lever on small models.** AgentGUI reports up to 34 percentage
   points of task-completion gain from automated drift prevention across a 0.8B to 9B ladder, and 38%
   faster identification of key elements from traces. This is the same class of win as the harness, and
   it lives in the UI. (arXiv 2607.26300, OPENED, demonstrations track; the 34pp figure is labelled
   preliminary by its authors.)
5. **Every panel must feed a decision.** Alert fatigue is learned disregard of the display. Rank the
   timeline by what needs attention, keep absence as its own state, and remove panels that cannot change
   anything. The base image already does this in two places; make it a rule.
6. **Intermediate confirmation stays, and gets a redo path.** 81% of 48 participants preferred
   intermediate confirmation over confirm-at-end. The pipeline strip is right. What is missing is the
   Correction-Redo half of the CDCR pattern — a way to re-run one step without losing the stable prefix.
7. **The footer trust claim becomes conditional and checkable.** Which tier is live, what crosses the
   boundary, and how the operator verifies it. "NO CLOUD TIER RUNNING" is the better line;
   "NOTHING HAS LEFT THIS MACHINE" will eventually be false.
8. **State is never carried by colour alone, and the face survives a forced high-contrast theme in both
   directions.** WCAG 3.0 draft direction; cheap now, expensive later.

### Does not change

- **The engine pin, the resident-model question, and every q-note conclusion.** This round is interface
  only. It contributes one soft input to the resident decision: perceived quality may not track speed
  the way intuition says, so 4.94 tok/s is not automatically disqualifying.
- **Round 3's rules.** No confidence-based routing or display; the harness routes tools and skills; the
  SOP corpus is instruction-shaped; provenance gates capability.
- **Round 4's architecture.** The verdict layer, the small tool surface, the browser trust layer and the
  workstation RAM budget all stand. This round decides how they are shown, not whether they exist.
- **The programme mandate.** Nothing here involves training. Every requirement above is an artifact, a
  layout rule or a disclosure rule.

---

## 14. Corrections, tensions and open questions

### One finding that pushes against the base image

The latency study says faster first tokens were rated **less** thoughtful and less useful on knowledge
tasks. The base image leads ENGINE PULSE with a 412 ms time-to-first-token and the copy *"Alive and
answering."* That is a real tension and it should be resolved by design rather than by deleting the
panel: show what is being deliberated — plan, gate, verdict — so that a slow turn reads as work rather
than as a stall. The panel's own caption already draws the distinction (*"Nothing is decoding right now,
so the line is flat between beats"*); make that distinction structural.

**Caveat, and it is a strong one:** the study measured chat LLMs on Creation and Advice knowledge tasks,
not agentic tool use on a dense instrument face. Direction, not magnitude.

### Open questions this round could not close

- **What the face should look like, concretely.** This round produces requirements and evidence, not a
  design. The redesign itself is the next deliverable and it must be judged against the base image, not
  against this document.
- **Whether the operator's own load should be surfaced.** The cyber-operations paper estimates cognitive
  load non-invasively from platform telemetry. Cipher has the raw material. Whether to show anything
  from it is an open design choice with a real downside — more telemetry is exactly what section 8 warns
  about.
- **The confirmation cadence rule.** The evidence favours intermediate confirmation; the model that
  chooses *where* needs the gate costs and prefill costs, which are measurements this box has not made.
- **How much of round 4's workstation state belongs on the face.** RAM budget, idle language servers and
  the tool surface are all real, and every one of them is a panel. Section 8's rule — a panel must feed a
  decision — is the filter, and applying it is a design decision, not a research finding.
- **Nothing here has been checked against WCAG 2.2**, which remains the published standard.

---

## 15. Sources

| # | source | label |
|---|---|---|
| 1 | [AgentGUI: An Interface for Observing and Steering Long-Running AI Agents](https://arxiv.org/abs/2607.26300) — arXiv 2607.26300, EMNLP 2026 System Demonstrations | OPENED |
| 2 | [When a Permitted Action Completes a Forbidden Workflow (Cumulative Consent Ledger)](https://arxiv.org/abs/2611.28454) — arXiv 2611.28454, under review | OPENED |
| 3 | [MARC: A Control and Uncertainty Disclosure Profile](https://www.ietf.org/archive/id/draft-c4tz-marc-02.xml) — IETF Internet-Draft draft-c4tz-marc-02, May 2026, informational, independent submission | OPENED |
| 4 | [Connectedness, Cognitive Load, and Human-AI Oversight in Cyber Operations](https://arxiv.org/abs/2610.02384) — arXiv 2610.02384 | OPENED |
| 5 | [Rasoi: Visual Diffs for Evaluating Structural Changes Made by Coding Agents](https://arxiv.org/html/2611.16293) — arXiv 2611.16293, Nov 2026 | SEARCH-SNIPPET |
| 6 | [When Should Users Check? Modeling Confirmation Frequency in Multi-Step Agentic AI Tasks](https://arxiv.org/html/2510.05307v4) — arXiv 2510.05307v4 | SEARCH-SNIPPET |
| 7 | [Terminal Is All You Need: Design Properties for Human-AI Agent Collaboration](https://arxiv.org/html/2603.10664) — arXiv 2603.10664, CHI 2026 workshop poster | SEARCH-SNIPPET |
| 8 | [The Impact of Response Latency and Task Type on Human-LLM Interaction and Perception](https://dl.acm.org/doi/10.1145/3772318.3790716) — ACM, DOI 10.1145/3772318.3790716 | SEARCH-SNIPPET |
| 9 | [Code with Me or for Me? How Increasing AI Automation Transforms Developer Workflows](https://dl.acm.org/doi/full/10.1145/3772318.3790850) — CHI 2026, DOI 10.1145/3772318.3790850 | SEARCH-SNIPPET |
| 10 | [W3C Accessibility Guidelines (WCAG) 3.0](https://www.w3.org/TR/2026/WD-wcag-3.0-20260226/) — W3C working draft, 26 Feb 2026 | SEARCH-SNIPPET |
| 11 | [Open WebUI: An Open, Extensible, and Usable Interface for AI Interaction](https://arxiv.org/html/2510.02546) — arXiv 2510.02546 | SEARCH-SNIPPET |
| 12 | [AI prompt input UI design patterns for 2026](https://www.aydesign.ai/blog/ai-prompt-input-ui-design-patterns-2026) — AYDesign | SECONDARY |
| 13 | [When should an AI product process work locally?](https://nielskaspers.com/insights/when-should-an-ai-product-process-work-locally) — nielskaspers.com, 5 Dec 2026 | SECONDARY |

**Local evidence this round builds on:** `references/ui-benchmark-face.png` and
`references/ui-terminal-chat.png` (both written 2026-12-07 09:36), D03 (planning scope and the standing
rule that nothing is presented as finished that is not), q02 (reused-token counts must be reported),
q03 (probe queue state must be surfaced), q04 (a refusal must be representable), q11 (the context
contract: the model receives a projection of the declared scope and nothing else, and the operator can
read exactly what the model saw), round 2 (the egress allowlist and the three cloud endpoints), round 3
(no confidence-based anything; role and scaffold costs), round 4 (the verdict layer, halting by
declining, the workstation RAM budget, the browser trust layer).
