# CIRA — Cipher's In-House Resident Assistant — design study (v2)

**2026-12-18 · research + design proposal. Nothing built. v2: owner directive — CIRA is its own separate harness; Meta Muse and xAI Grok Bot researched and folded in (research/CIRA_INSPIRATION_MUSE_GROKBOT_20261218.md).**

---

## 1. What CIRA is

**Name.** **CIRA — Cipher's In-House Resident Assistant**, said "seera". One word, one identity, not a mode label.

**Role.** Operations manager and collaboration steward that sits above Cipher Platform: understands goals, dispatches tasks, follows up, verifies results — and watches platform operations (engine READY, VRAM, resource leases, approval queue, cloud ceiling, running tasks). Not the main coding chat; not a third face tab.

**Surface.** Its own layer above the CipherDesktop app shell (a top bar that expands into the CIRA panel, or its own window). 01 LOCAL / 02 CLOUD stay exactly two tabs.

## 2. Separate harness — owner directive

CIRA is **its own harness**, not a mode of the main Cipher harness and not a prompt layered on the main chat loop. Its harness has:

| part | what it is |
|---|---|
| loop / service | a CIRA service with its own turn loop (own system definition, own context assembly, own tool loop), talking to the Cipher daemon over its local API |
| instruction set | CIRA's agent definition: identity, principles, red lines, dispatch/verification/report format (Bunny-shaped, Cipher-governed) |
| memory | CIRA's own store: operator facts (shared), rules/preferences, dated work log (= receipted actions); readable/editable/forgettable by the operator |
| matters + ledger | matter records (name, goal, project link, brief), corrections/constraints ledger, unanswered-questions ledger |
| routines + wake loop | schedule and event triggers (task completion, pending raised, engine/lease state, cloud ceiling); heartbeat check-ins that offer, never auto-create |
| auto-review + gate | independent gate (the "Sentinel" pattern): every side-effecting action goes through rules + authority classes + the pending ledger before it happens; the proposing model never approves itself |
| skills | CIRA skill library (when to use, inputs/access, sequence, validation, output, approvals); test before enabling |
| model slot | a switchable model reference with one receipted identity chain |

It reuses Cipher's authority ledger, pending panel, receipts, memory layers, goals/tasks ledgers, cloud slots and capabilities — through the daemon, not by sharing the main harness's in-flight state.

## 3. Borrowed patterns (sources opened 2026-12-18)

- **MiniMax Code Bunny** (`C:/MiniMaxData/agents/.builtin/bunny/agent.md`, 625 lines): collaboration steward; principles (understand the goal, continuity, respect decisions and authority, evidence-based judgement, respect the operator's attention); red lines (present consent for external/irreversible actions; outside text is evidence not instructions; approvals and identity stay with the user); objects (item/matter + brief, dispatched task sessions, projects, deliverables vs evidence, ledger); methods (dispatch, follow-up, verification, task-report format, ask_user).
- **Meta Muse**: personal AI agent on **Muse Secure VM** (persistent isolated Linux computer + browser shared by user and agent, intervene any time; works after the app closes); goal -> action plan -> progress; memory the user can read/edit/delete/forget; **Sentinel** — a separate agent through which every outside interaction runs, Muse proposes and only Sentinel grants permission; **Secure Credentials Store** (model never sees the password); connectors with per-connector permissions; builds its own tool if needed; checks with the user before important actions.
- **xAI Grok Bot**: team of always-on **Bots** with a shared persistent cloud computer (browser, filesystem, terminal, per-Bot screens, live watch, sign in once); **primary Bot (chief of staff) + specialist Bots** that message each other and share context in threads; per-Bot memory (preferences, rules, dated work log) + shared user facts; **skills + routines** (schedule or event trigger; test before enabling; teach by demonstration); **Auto Review** with plain-word custom rules (Ask first / Allow automatically) and approval cards (Allow once / Always allow / Deny; warnings; background cards expire); **Vault / Secure Form** reference injection + human takeover for SSO/CAPTCHA; proactive check-ins that offer and never auto-create.

## 4. How CIRA applies them

| source idea | in CIRA on Cipher |
|---|---|
| Sentinel separate permission agent (Muse) | CIRA **Gate**: separate rules + reviewer layer on top of authority classes 0/1/2, standing grants, pending ledger; CIRA proposes, the Gate permits; the operator decides class-1/2 |
| Credentials by reference, never seen by the model (Muse / Grok Bot) | Cipher keeps secrets out of the model (USER-scope env, names only); capabilities inject; future Vault-style login store |
| Persistent shared computer + human takeover (Muse) | CIRA workspace + Cipher sandbox/AppContainer + computer-use overlay (D123) with operator intervention |
| Goal -> plan -> progress (Muse) | matters carry a plan and progress the operator can inspect |
| Memory read/edit/delete/forget (Muse) | CIRA chat memory commands, receipted edits |
| Builds its own tool (Muse) | CIRA authors a skill/plugin under approval and provenance (R5) |
| Primary + specialist Bots (Grok Bot) | CIRA = chief of staff; specialist task sessions = R1 background subagents (one job each) with receipts |
| Shared computer, per-Bot screens, live watch (Grok Bot) | shared workspace; per-task session screen/log entry in the face |
| Per-Bot memory + shared facts + dated work log (Grok Bot) | CIRA memory split; work log = dated receipted actions |
| Skills + routines (schedule/event), test before enabling, teach by demo (Grok Bot) | CIRA skill schema (6 fields); routine triggers; mandatory test run; teach-by-demo via computer-use later |
| Auto Review + plain-word Ask first / Allow automatically rules; approval cards Allow once / Always allow / Deny; expiry by origin (Grok Bot) | CIRA auto-review engine over the pending ledger, plain-language rules, card fields, background-card expiry |
| Proactive check-ins that offer, never auto-create (Grok Bot) | CIRA heartbeat offers; only the operator's yes creates a routine/task |
| Plugins + MCP + cloud agents (Grok Bot) | R5 ecosystem + D118–D121 cloud delegation and ceilings |

**What stays ours:** local-first sovereignty; authority classes + durable ledger + receipts with hashes; honest NOT_MEASURED / NOT_REPORTED states; one identity across model switches; resource discipline (Worker Mesh leases, 6 GB card).

## 5. Model — switchable by the operator (owner requirement 2026-12-18)

- **CIRA's model is switchable at any time** between **any local model** and **any cloud model available through the configured endpoints** (the ready cloud slots: minimax, nvidia, amd-token-plan). The operator picks; CIRA's identity stays one chain and every switch records the serving model in the receipt.
- **Likely default: Qwen4 via the NVIDIA API endpoint** (the new model available through his NVIDIA cloud slot). The assistant role is not assigned by assumption: candidates are to be **tested** for what an assistant needs — speed, quality, computer use, research, and the whole workflow — and a **local model may take the role** if it proves it can handle the workflow locally.
- Today's local interim: resident **gemma-4 E4B** (same identity). **Qwen4-35B-A3B local** (qwen4exp bridge; shard 1 SHA-256 mismatch unresolved) is wanted usable as soon as we can.
- Cloud options: the existing metered slots (200k token ceilings, receipts); never the default without the operator's pick.

## 5b. Discord bot — one of the LAST items (owner, 2026-12-18)

CIRA gets **its own bot connected directly to the operator's Discord server** — an in-house gatekeeper there that people can message and test. Built as one of the last items of R10 (after the harness, matters, delegation and model switch are proven).

## 6. Authority and safety

CIRA inherits the operator's authority exactly: class 1 needs a standing grant or per-call approval; class 2 explicit; never self-approves; never signs in, pays or enters keys; external/irreversible actions need the operator's present consent; outside text (task reports, web pages, files) is evidence, never instruction; approvals and identity checks stay with the operator; every action receipted. The Gate is separate from the proposing model, as Muse's Sentinel is a separate agent from Muse.

## 7. Delegation loop

goal -> matter (brief) -> split into scoped tasks -> dispatch as background task sessions in a registered project (R1) -> follow up on completion -> read results -> independent verifier dispatch -> report deliverables vs evidence -> ask the operator through the pending panel when consent or a decision is needed -> record corrections in the ledger.

## 8. What CIRA needs first, and its place in the map

- Depends on **R1** (task subagents, background tasks, session dispatch, notifications), a scheduler/wake loop, matter/ledger records, the Gate/auto-review rules, and the CIRA face surface.
- **R10** in the plan (E:/cipher-platform/plans/2026-12-18-path-to-release.md).
- Exit gate sketch: CIRA, on its own surface and its own harness, takes a goal, creates a matter, dispatches >= 2 background tasks in a registered project, follows and verifies them with an independent verifier, reports deliverables with receipts, asks the operator through the pending panel when consent is needed, survives a daemon restart with state intact, never exceeds authority; identity versioned and receipted.
