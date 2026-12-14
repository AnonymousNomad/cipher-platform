# CIPHER PLATFORM — ONE SURFACE, WITH A LOCAL / CLOUD SWITCH

Written 2026-12-05 by minimax. Second version. The first version was wrong about what already exists, and section 2.5 records the correction.

Answers the operator's request: just LOCAL and CLOUD like MiniMax Code, no chat tab, no work tab, no three tabs, everything in one app — plus the research and the pushback he asked for.

---

## 1. The short version

You are right that three tabs is wrong. You are wrong about which axis to cut on.

**LOCAL and CLOUD should be a switch on the model selector, not a surface.** The surface stays one. The switch changes which models are offered; it changes nothing else — not where you are, not what you were doing, not the state of your work.

The reason is in your own goal: your local models and your three cloud endpoints must work the same project, in both directions, with receipts. A tab forbids that. A switch is what makes it possible.

And the evidence is already in your own interface: the chat surface carries a breadcrumb reading CHAT / LOCAL. The model-source state already exists on the surface. It just never got a switch.

---

## 2. What I researched

### 2.1 How MiniMax Code actually implements it

I read the application's own model-access component rather than guessing from the interface.

- File: resources/resources/model-access-host/host-entry.mjs, 85,044 bytes, unpacked on disk.
- **It contains zero occurrences of the word local and zero of cloud.**
- What it contains is pure endpoint plumbing: baseUrl, endpoint construction, transport, provider data-transfer objects, failure references.

That is the finding. In MiniMax Code, local versus cloud is **not a second engine**. It is a presentation grouping of providers over one access path. A subagent failure earlier in this session reported provider custom_provider:nvidia-2, which corroborates it: bring-your-own-key providers travel the same road.

What I could not read: the renderer. The application bundle is locked by the running process and its asar header changed between two reads about a minute apart, so extracting the interface source was not reliable. I did not guess, and this document makes no claim about how that toggle looks.

### 2.2 What Cipher already has — the interface

src/ui holds **five parallel generations**: root, circuit, constellation, desktop and nextgen.

The served route is src/http-server.mjs line 100 — a request for / maps to desktop/index.html.

The desktop generation exposes three surfaces. Read directly from index.html lines 76 to 80:

    <nav class="lx-nav" aria-label="Surfaces">
      <a href="/desktop/index.html" aria-current="page"><i>01</i>CHAT</a>
      <a href="/desktop/work.html"><i>02</i>WORK</a>
      <a href="/desktop/cloud.html"><i>03</i>CLOUD</a>
    </nav>

And immediately above it, on line 75, a breadcrumb: CHAT / LOCAL.

The breadcrumb pattern is SURFACE / STATE, and it is not uniform:

| File | Line | Breadcrumb |
|---|---|---|
| desktop/index.html | 75 | CHAT / LOCAL |
| desktop/cloud.html | 38 | CLOUD / HARNESS |
| desktop/work.html | none | no breadcrumb element |

So the chat surface already declares a model-source state, the cloud surface declares the execution seam instead of a model source, and the work surface declares nothing. The state slot exists; the control does not. That is the gap this design fills.

### 2.3 What Cipher already has — the cloud tier is built, not stubbed

This is the part my first draft got wrong, and it changes the cost of the recommendation.

src/cloud holds eight modules, 46,338 bytes: contract, meter, projection, provider, providers, routes, state, transport. Measured on 2026-12-05 by the record in docs/design/2026-12-05-cloud-tab-dsh.md:

- 49 new tests, all green
- canonical suite 1169 tests, 1164 pass, 0 fail, 5 skipped, 221,510 ms
- live verifier 30 of 30 on an isolated scratch daemon
- 191 of 191 across the cloud, harness and surface neighbours

The record also states what that work fixed: the seam had been recording network_egress NONE, credits_spent 0 and real_model_gate NOT_RUN as constants for every provider, so a real metered model would have produced a receipt that lied in three fields. All three are now read from the provider that actually ran.

The CLOUD providers panel **already lives in the mission seat, not the centre grid** — measured reason: a seventh centre card would break the one-screen law the live verifier enforces.

What is not done, and must not be forgotten: **real_model_gate is still NOT_RUN, and the rate table is empty**, so a real call would record its tokens and report cost as NOT_REPORTED until verified rates are supplied. No real model has ever answered the cloud surface.

### 2.4 What was already decided and accepted

The owner-accepted design of 2026-11-19 — nextgen/OWNER_ACCEPTANCE-20261119.md, accepted in full — defines three surfaces: A Chat, B Work, C Companion. Its integration law is to EVOLVE the existing interface with the approved identity preserved.

PROPOSALS.md section D, IDEAS CONSIDERED AND NOT USED, records a rejection: a separate modes tab on the PC was rejected, because Chat and Work are surfaces of one system and a third switch would fragment it.

There is also a branding law recorded on 2026-12-05: the surface is CIPHER / CLOUD, and the DSH mark must never appear on our surface.

### 2.5 The correction to my own first draft

My first version described desktop/cloud.html as a third surface that had been added and should be dissolved. That was incomplete in a way that mattered. The cloud tier behind it is built, tested and verified, and it is the part of the platform that is closest to your goal of real cloud endpoints with measured cost.

The recommendation in section 4 does not change. Its cost does: removing the tab means re-homing a view, not discarding a subsystem.

---

## 3. Pushback

### 3.1 Three tabs is wrong, and you are right about that

Three top-level tabs means three places to look for one project. Chat, Work and Cloud are not three activities — they are three views of one activity. You talk, you work, and sometimes the work needs a different model. Splitting them makes you lose your place to change a setting.

### 3.2 LOCAL and CLOUD is the wrong axis for a surface

LOCAL and CLOUD describe **where the model runs**. Chat and Work describe **what you are doing**. These are independent axes, and collapsing them is the mistake.

If LOCAL/CLOUD is a surface, then a task that starts on a local model and needs a cloud model to finish must leave the surface. The conversation, the work state and any pending approval go with you — or worse, they do not. Your goal says the two must work the same project in both directions with receipts. A tab forbids it.

There is a second cost. Two surfaces means two copies of everything: two places where an approval can be waiting, two places where a receipt lives, two state machines to keep in step. Every state-sync problem in the project becomes two problems.

### 3.3 The accepted design already forbade this, and it was right

PROPOSALS.md section D rejected a modes tab for exactly this reason. If I build a LOCAL/CLOUD tab I am reintroducing the rejected idea under a friendlier name, and the reason it was rejected has not changed.

The way to honour both your instruction and the accepted record is to make LOCAL/CLOUD a **control**, not a mode. A switch on the model selector is not a third surface, so section D is not violated, and the surface count drops to one, which is what you asked for.

### 3.4 Work does not need a tab either

You said it yourself: you should not need a tab to work or a tab to chat. The accepted design already says the interface is state-reactive. So Work should appear because the task state says there is work, not because a tab was clicked.

### 3.5 The tab count is not the real problem

Five interface generations exist and the served route points at one of them. Changing the tab count without deciding what happens to the other four produces a sixth generation, and the project gets harder to publish, not easier. I am not making that decision here.

### 3.6 The honest cost of my own recommendation

Dissolving the CLOUD tab means re-homing a verified view. But the provider layer is surface-independent: src/cloud knows nothing about which page renders it. So the tab can go without touching a single line of the built cloud tier.

---

## 4. The design

### 4.1 One surface

- One served route. A request for / renders the single surface.
- One conversation and one work state, visible together.
- Work appears as a panel driven by state. There is no tab to press.

### 4.2 The model selector carries LOCAL and CLOUD

- A two-state switch, LOCAL and CLOUD, with the feel you described from MiniMax Code.
- LOCAL offers the models running on this machine.
- CLOUD offers exactly three models, and these are the operator's own connections, not new ones:
  - **NVIDIA** — the NVIDIA API endpoint connection already configured inside this MiniMax Code app. Do not build a separate NVIDIA connection.
  - **MiniMax** — his API endpoint obtained through the MiniMax Developer Partner program.
  - **AMD Token Lab** — his existing token plan.
- This list is a standing operator directive of 2026-12-05. It is not a question to be re-asked.
- The breadcrumb that already reads CHAT / LOCAL becomes the visible state of that switch, and the cloud breadcrumb stops reading HARNESS and starts reading the chosen provider.
- Switching mid-task is allowed and is the point. A task can start on a local model and finish on a cloud model, and the receipt records which model answered which step, so lineage survives the switch.

### 4.3 What happens to the three existing surfaces

| Today | Becomes | Cost |
|---|---|---|
| desktop/index.html + app.js | the single surface | none |
| desktop/work.html + work.js | a state-driven panel inside it | re-home 25,557 bytes, plus command-centre.js at 75,440 |
| desktop/cloud.html + cloud.js | the CLOUD state of the selector | re-home 27,906 bytes |
| src/cloud/* (8 modules, 46,338 bytes) | unchanged | none |
| CLOUD providers panel in the mission seat | stays where it is | none |

Nothing is deleted. The cloud surface holds real content and that content moves; the machinery behind it does not move at all.

### 4.4 What does not change

- The approved visual identity and the token language: cyan, violet, red.
- The honesty rules in the accepted design.
- The Companion tablet surface stays a separate surface, because it is a different device and not a third mode.
- The harness, the checkpointed write path, the approval layer, the receipts, and the whole of src/cloud.
- The branding law: the surface is CIPHER / CLOUD and never DSH.
- nextgen/ is preserved as the identity source and the accepted design record.

### 4.5 Laws this design must obey

- Every cloud provider is OFF until you enable it, and no model can enable one or raise a ceiling.
- Every metered call has its cost measured. Today the rate table is empty, so cost would be NOT_REPORTED — that must be fixed before the cloud state is offered as working.
- Every reading on every surface is backed by real data.
- Nothing is presented as finished until it is. The cloud surface has never had a real model behind it.

---

## 5. What this costs

- Re-homing two views is real work: roughly 129,000 bytes of interface logic across app.js, work.js, command-centre.js and cloud.js, plus their markup and styles.
- The five interface generations remain. This design does not consolidate them and must not pretend to.
- The second unexplained slowness on the health route affects any surface and is not addressed here.
- Nothing here is implemented. This is a design, and it is labelled as one.

---

## 6. Decisions I have made, for you to correct

1. LOCAL and CLOUD is a control on the model selector, not a surface.
2. Work becomes a state-driven panel, not a tab.
3. The cloud surface becomes the CLOUD state of the selector; src/cloud is untouched.
4. There is one served route.
5. Companion stays a separate surface.
6. nextgen/ is preserved as the identity source.
7. Switching model source mid-task is a first-class operation with a receipt, not an edge case.
8. The cloud state is not offered as working until the rate table is populated and real_model_gate has run.

---

## 7. What I did not decide

1. **Whether to consolidate the five interface generations.** Preserving them keeps the history and the accepted record but leaves the project hard to publish. Consolidating loses the intermediate generations. This is bigger than the tab question and it is yours.
2. **Whether the approved 2026-11-19 visual identity is still the target**, given that the desktop generation has moved since. I have assumed yes, because the acceptance record says the integration law is to evolve the existing interface with the approved identity preserved.

---

## 8. Status

RESEARCHED: the MiniMax Code model-access component, the Cipher interface inventory, the served route, the built cloud tier and its test record, the accepted design record, the proposals record, the change history.

WRITTEN: this design, twice.

IMPLEMENTED: nothing.

TESTED: nothing.

VERIFIED: the measurements in section 2 were taken on this machine on 2026-12-05, except the cloud-tier test figures, which are quoted from docs/design/2026-12-05-cloud-tab-dsh.md and were not re-run. The claim about the MiniMax Code renderer was not verified and is not made.

---

## 9. The three cloud endpoints as they exist on this machine

Operator directive of 2026-12-05: use the NVIDIA API endpoint connections already inside this app, use his MiniMax endpoint from the MiniMax Developer Partner program, and AMD Token Lab is fine too. Measured from this app's own configuration, C:/MiniMaxData/config.yaml, 813 lines.

| Provider | Where it is configured | Base URL | State on 2026-12-05 |
|---|---|---|---|
| NVIDIA | config.yaml lines 251 and 710, providers nvidia and nvidia-2 | http://127.0.0.1:17865/v1 | **Proxy not running** — nothing listening on 17865 |
| AMD Token Lab | config.yaml line 187 | https://api.tokenlab.amd.com/v1 | configured |
| MiniMax (app service) | config.yaml line 4 | https://agent.minimax.io/mavis/api/v1/llm/v1 | configured, but this is the app's own service |

Three facts follow, and they change the wiring.

1. **The NVIDIA connection is a local compatibility proxy, not a direct endpoint.** Both NVIDIA providers point at 127.0.0.1:17865. The script is C:/MiniMaxData/tools/nvidia-openai-compat-proxy.cjs, 63,277 bytes, v7, last written 2026-12-02 19:48, with v3 to v7 and about twenty dated backups alongside it. Its upstream is integrate.api.nvidia.com. Cipher must therefore treat a loopback gateway as egress NONE and anything else as DECLARED, so a repoint can never silently hide an egress.
2. **The NVIDIA catalogue is large and already enumerated in the app's config** — minimaxai/minimax-m3.1-flash, google/gemma-4-31b-it, moonshotai/kimi-k3.1-pro, z-ai/glm-5.3-flash and a long nvidia/* list. Cipher should discover models from the provider's own catalogue rather than hardcode any of these, because drift is already measured.
3. **His MiniMax partner endpoint is not in this config.** The app's MiniMax provider points at agent.minimax.io/mavis, which is the application's own service. His partner-program endpoint is a different base URL with his own key. So of the three, this is the only one that is genuinely new wiring rather than a rebind.

Consequence for the design: Cipher's cloud tier binds to endpoints that already exist rather than creating parallel ones. It does not build a second NVIDIA connection.