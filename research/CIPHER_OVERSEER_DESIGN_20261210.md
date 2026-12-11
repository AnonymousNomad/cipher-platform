# Cipher Platform — the cloud Delegation mode, and a Cipher-native resident assistant: research and design

**Date:** 2026-12-10
**Status:** RESEARCHED and DESIGNED. **Nothing in this document has been built.** The owner directive for
this stretch was: research the reference behaviour and plan the platform side before writing code.

## 0. What the owner asked for

1. The Advisor reviewer is the **cloud tier**: the NVIDIA endpoint, the AMD Token Lab key and the MiniMax
   platform key, all of which the owner has already set up inside MiniMax Code.
2. The cloud tier is what makes the Advisor work: the local models keep their cache because the review
   happens in a different provider, not by swapping the resident.
3. Research the **Bunny** beta mode inside MiniMax Code, and whether there is a place in Cipher for
   something like it: a resident assistant with its OWN harness, monitoring everything, with the abilities
   of OpenClaw and Hermes AI, backed by a cloud model (MiniMax M3.1 Flash).
4. Research first, plan it, then build it.

## 1. Research findings

Provenance labels follow the project rule: OPENED means the page was fetched and read; SECONDARY means
vendor text seen through the search index but not fetched directly.

### 1.1 MiniMax Code Advisor — OPENED

Source: agent.minimax.io/docs/code/agents/advisor.md, read 2026-12-10 (Global region index).

- The advisor gives the main model a **reviewer**. The main model hands the **whole conversation** to an
  advisor model at key moments and continues with the advice. The main model still delivers the result.
- It is in **Beta**, on the desktop app v3.1.18 and later, for local conversations.
- The main model **decides when to consult**. The documented points are: before it starts the real work,
  when it gets stuck, and when it believes the task is done.
- The advisor checks progress **against the original request**, points out risks, and says how the main
  model can verify them right now.
- The advisor has **its own effort and its own context window**, set independently of the main model.
- The operator is told, in a notice, that **the full conversation including tool results and images is
  sent to the advisor model**. That is a stated egress fact, not an implementation detail.
- The advisor model is chosen in the composer model menu, per conversation; a conversation can select None;
  a global switch in Settings turns the whole feature on and off.
- The documented pairing advice: **a fast model works, a strong model checks** — M3.1 Flash as the main model
  and M4 as the advisor.

### 1.2 Model Pairing — OPENED

Source: agent.minimax.io/docs/code/get-started/model-pairing.md, read 2026-12-10.

- **Role split:** M4 does the thinking (planning and pre-commit review); M3.1 Flash does the work
  (scouting and implementation). When the main session uses M4, built-in Auto subagents run on Flash.
- **Escalation ladder:** raise the reasoning level first, switch the model last. Add the advisor for targeted
  backup. Switch the main model to the strong one only when needed.
- **Cache rule:** the prompt cache binds to model AND reasoning level, so flipping back and forth mid-run
  forces a full-history recompute. Hand off conclusions in a fresh session; use Side Chat for quick side
  questions; set a cheaper model for Compact.

### 1.3 Bunny — OPENED, CHANGELOG ONLY

There is **no Bunny product page**: agent.minimax.io/docs/code/agents/bunny.md returns Page Not Found, and
the Global documentation index has no Bunny entry. What exists is in the changelog
(agent.minimax.io/docs/changelog.md, read 2026-12-10):

- `mcode --bunny` starts straight into the **Bunny main conversation**, optionally with an initial task.
- It turns the **Bunny switch** on for that process regardless of the distribution default, and it never
  rewrites config.yaml. It applies to the interactive TUI only; exec and acp reject it.
- It is a **distribution capability** (Bunny-capable distributions), not a global setting.
- It combines with the model, advisor, session and TUI-mode flags.
- Bunny has a **send_to_user** tool, and the changelog records a fix to that tool for malformed parameters
  from third-party models, and to background-task status forwarding.

**What that means:** Bunny is a resident assistant agent in MiniMax Code — its own conversation, its own
switch, its own channel back to the operator — shipped per distribution and documented only in the
changelog. Cipher has no equivalent, and the owner wants one that goes further.

### 1.4 Hermes Agent — SECONDARY

Source: the vendor page text returned through the search index (hermes-agent.nousresearch.com), not fetched
directly.

- An **open source agent platform and harness**, MIT licensed, from Nous Research.
- Three named parts: the **agent runtime**, **persistent memory** plus a skills system it loads on demand and
  writes as it learns, and **real tool use** (60+ built-in tools plus any MCP server).
- **Parallel subagents** with their own conversation, terminal session and toolset; the chat receives their
  summaries.
- The same harness runs locally or as a managed cloud runtime, with a desktop front end.

### 1.5 OpenClaw — SECONDARY

Source: the vendor page text returned through the search index (openclaw.ai), not fetched directly.

- A **local-first open source personal agent harness**: it lives on your machine, opens your files, drives
  your browser and runs the tools you already have, and you decide what it may touch.
- Memory and settings stay local by default; a hosted model receives the conversation and tool context it
  needs to answer, and nothing more.
- Its harness features are the ones the owner is pointing at: **persistent memory**, **persona onboarding**,
  **comms integration**, **heartbeats**, and **skills** such as /autoreview and /handoff.

### 1.6 Credentials — OPENED for the mechanism, MEASURED for this machine

Source: the MiniMax Code product reference account-models.md, section BYOK environment-variable
credentials, read 2026-12-10.

- MiniMax Code reads a key from the **process environment**. config.yaml holds a reference such as
  ${NAME} in custom_provider.<provider>.options.apiKey or minimax_api.apiKey, and the runtime resolves it
  from its own process environment at request time. The user sets the secret in the local launch
  environment; the desktop app keeps its own process environment, so a terminal change does not reach a
  running app.
- **Measured on this machine, names only, no value read or printed:** C:\MiniMaxData\config.yaml carries
  **five apiKey fields configured as literals**, under provider ids **minimax**, **amd-token-a**, **nvidia**,
  **nvidia-2**, **provider-9aa06b** and **nvidia-3**. The session environment exposes **no CIPHER_CLOUD_***
  name at all.

## 2. What the research changes about Cipher

### 2.1 The Advisor maps one to one. Only the reviewer was missing, and the owner has answered it.

Cipher already has the Advisor mechanism verified as a unit: four triggers, the whole conversation handed
over, the advisor own effort and context, the main model reported unchanged, and a reviewer that throws or
answers nothing produces a refusal rather than a silent pass. The MiniMax Code product behaviour matches
that mechanism almost exactly, which is strong evidence the unit is modelled on the right thing. What the
unit never had is a **reviewer**, and the owner answer — the cloud tier — resolves the one conflict that
existed: a local second tier would evict the resident and destroy the cache the Advisor exists to protect.
A cloud reviewer evicts nothing.

### 2.2 The credential bridge: the NAMES must match, and only the owner can do it.

Cipher reads the product own names, CIPHER_CLOUD_NVIDIA_KEY, CIPHER_CLOUD_AMD_PLAN_KEY and
CIPHER_CLOUD_MINIMAX_KEY. MiniMax Code reads whatever ${NAME} its config.yaml points at, resolved from its
own process environment. The keys therefore exist in two places that cannot currently see each other, and
the agent cannot bridge them: the platform rule is that a key value is never read, printed, logged, hashed
or stored, so copying a literal out of MiniMax Code config into the Cipher environment is forbidden by
the product own law, not merely by prudence.

**The recommendation, which the owner can execute in two minutes:** point MiniMax Code config.yaml at the
product names — custom_provider.nvidia.options.apiKey becomes ${CIPHER_CLOUD_NVIDIA_KEY}, and so on — and set
those three variables once in the launch environment. One variable per provider, then both products
read the same name and neither ever passes the other a value. It also removes five plaintext keys from a
config file. The product already ships the script that does the second half safely:
scripts/set-cloud-keys.ps1, which takes hidden input and writes nothing to disk.

### 2.3 In Cipher vocabulary, Resident is already taken.

The local model that answers turns IS the resident (src/resident.mjs). Naming the new assistant Resident
would collide with the product own core term, and the owner noticed the ambiguity himself. The new thing
needs a name of its own.

### 2.4 A cloud Overseer means egress by design, so its input must be bounded.

If the assistant runs on a cloud model, everything it observes leaves the machine. That is acceptable only
if what it observes is bounded, scrubbed and declared — exactly the rule the Advisor receipt already
states for the conversation it hands over. The design therefore gives the assistant the **same projection
contract a turn gets**, not the raw thread, and every outbound call carries an egress record.

## 3. Design — CIPHER OVERSEER

**The name I am proposing: CIPHER OVERSEER**, handle OVERSEER, agent id cipher_overseer. The local model
keeps the name Resident; the Advisor keeps the name Advisor. The word Decipher is a good wordplay and can be
the alias if the owner prefers it — the name is a label, not an architecture.

**What it is.** An always-on assistant with its own harness that watches the platform and keeps the work
aligned. It is inspired by Bunny (a resident assistant with its own conversation and its own channel back to
the operator) and goes further: it has the OpenClaw and Hermes class abilities — persistent memory, a
skills system it can load and write, real tools, heartbeats — and its brain is a cloud model, MiniMax
M3.1 Flash by the owner instruction.

**The three roles, which must not blur:**

| role | brain | job | authority |
|---|---|---|---|
| Resident | local model | does the work: builds, reads, runs | the operator, through the normal approval path |
| Advisor | cloud model, chosen by the operator | reviews the whole conversation at four moments | advises; never acts |
| Overseer | cloud model, M3.1 Flash by default | watches the platform and keeps the work aligned | observes and proposes; anything that acts is class 1 |

**The Overseer own harness.** Its own conversation, its own context window and its own memory, separate from
every turn. It reads the platform state through a bounded projection: the gate ledger, the task and mission
state, pending approvals, egress receipts, the decision log, and the turn truth layer. It never reads the
raw transcript unless the operator explicitly grants that scope, because a cloud model sees whatever it is
given.

**What it watches.** Phase gates that have not moved. Carried items whose owner has not acted. Egress
receipts that show a destination nobody declared. Approvals waiting longer than the operator expects. A
suite whose failure set changed. A turn whose receipt contradicts its own claim.

**Its abilities, in the OpenClaw and Hermes class, each with a gate:**

- **Persistent memory** — standing decisions and project conventions, written to the platform memory layers
  with scope, class, grant and provenance. The platform already has that layer.
- **Skills it can load and write** — the platform already has a skill read path with a four-tier provenance
  gate and a review that voids when the bytes change. The Overseer proposes skills; it does not enable them.
- **Tools** — read-only by default against the platform own evidence surfaces. Anything that writes, deletes,
  spends or sends is class 1 and waits for the operator.
- **Heartbeats and schedules** — a periodic check that reports drift, using the scheduler the platform already
  has for goals, not a second scheduler.
- **Escalation** — it can propose that the Advisor be consulted, or that a goal be opened, or that a gate be
  re-run. It cannot consult the Advisor on its own authority in v1.

**Its authority, stated once: observe by default, propose on request, act only with an explicit approval,
and never approve anything.** It cannot change a gate status, cannot enable a cloud slot, cannot raise a
spend ceiling, and cannot start or stop the resident engine.

**Its egress, stated once: every observation it receives leaves the machine, and every call it makes carries
the declared egress record.** The platform already measures egress with two instruments and a control; the
Overseer is measured by the same rule. This is the price of a cloud brain, and it is the owner decision, not
an implementation detail.

## 4. Design — the cloud Delegation mode (level D1)

- The reviewer is resolved from the platform own cloud slots: the operator picks a slot (NVIDIA, AMD Token
  Lab, AMD Token Lab plan 2, or MiniMax), and the Delegation mode uses that slot with its own effort and its
  own context, exactly as the unit already requires. The owner renamed the Advisor to DELEGATION MODE on
  2026-12-10 and widened it beyond review; the widened design is in
  research/CIPHER_DELEGATION_MODE_DESIGN_20261210.md, and this section covers the D1 ASK level of it.
- The main model is never switched: the reviewer is a different provider, so the local cache is untouched.
- The receipt carries the slot, the model, the effort, the context, the conversation item count and the
  egress record — so a turn says which model reviewed it and what left the machine.
- A slot with no credential, no enabled state or no spend ceiling is **refused with the reason**, and the
  turn continues without a review rather than pretending one happened.
- The four triggers are the owner set: before acting, when stuck, before changing approach, and when the work
  is believed done.

## 5. Open decisions, with my recommendation

1. **The name.** Recommendation: CIPHER OVERSEER, with Decipher available as an alias. It does not collide
   with Resident, and it says what the role does.
2. **What the Overseer may observe.** Recommendation: the bounded projection only. The raw thread stays on
   the machine unless the operator widens the scope deliberately.
3. **Its default brain.** Recommendation: MiniMax M3.1 Flash on the MiniMax slot, as the owner said, with
   NVIDIA and AMD as fallbacks the operator can switch to.
4. **May it act at all in the first version.** Recommendation: no. Observe and propose only; every action
   waits for the operator. That keeps the authority story honest while the harness is new.

## 6. Build plan, in order, nothing built yet

- **Stage 1 — the cloud Advisor.** Resolve the reviewer from the cloud slots, bind the effort and context,
  record the egress, refuse a slot that is not enabled. Blocked on the credentials and a ceiling per slot.
- **Stage 2 — the Overseer harness.** An always-on session with its own context, reading the bounded
  projection, producing observations and proposals with receipts. No abilities beyond observation yet.
- **Stage 3 — the abilities.** Memory writes, skill proposals, the heartbeat, the escalation paths — each
  behind the provenance and approval gates the platform already has.
- **Stage 4 — the face.** An OVERSEER panel in the operator column, copper like the approval card, showing
  what it observed, what it proposed and what is waiting.
- **Stage 5 — the acceptance.** The owner sees the Overseer do something useful without being asked, and
  decides whether it earns its place on the face.

Each stage carries its own evidence file and its own gate, in the ledger discipline the platform already
uses. Nothing here is built until the owner corrects this design.
