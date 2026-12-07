# Professional IDE Landscape and the Covert / Cipher Gap Register

> **Identifier collision, recorded 2026-12-05.** This register and
> `docs/research/2026-12-05-competitor-refresh.md` use the SAME ids (G11..G14) for
> DIFFERENT gaps. This file's G11 is installability; the refresh's G11 is a per-resource
> permission rule language. This file has no G15; the refresh does.
> `docs/design/2026-12-02-sovereign-harness-design-brief.md` maps phases with THIS file's
> numbering, while the finish-line plan asks for "G11 to G15", a range that exists only in
> the refresh. This register is deliberately NOT renumbered, because the design brief and
> this file's own JSON reference these ids. Every reference must name the register.
> Judgement of the refresh's five gaps: `docs/audit/2026-12-05-gap-judgement-g11-g15.md`.

**Status:** RESEARCHED 2026-12-02. Landscape facts come from each product's own documentation (primary sources). "What we have" comes from this repository's actual source tree, not from a description of it.

---

## 1. The landscape, from primary sources

| product | form | local-model path (primary source) | agent / context features we must contend with |
|---|---|---|---|
| **Zed** | native editor | Five explicit model access paths, one of which is **Use a Local Model**; edit prediction has its own separate provider slot; External Agents and Terminal Threads own their own model access (https://zed.dev/docs/ai/llm-providers) | Zed Agent, Inline Assistant, git commit generation, thread summaries, edit prediction |
| **Cline** | IDE extension + CLI + TUI + Cline Desktop + ACP (https://docs.cline.bot/cline-overview) | documented model access with local providers | Plan and Act mode, **checkpoints**, subagents, **agent teams**, MCP, hooks, skills, plugins, rules, scheduling, auto-approve, multi-root workspaces, Jupyter notebooks, memory bank |
| **Continue** | IDE extensions + CLI (https://docs.continue.dev) | explicit Ollama / LM Studio providers with YAML configuration | model **roles** (chat / edit / autocomplete / embeddings / rerank), MCP servers, rules, plan mode, a published "run without internet" guide, self-hosting guide |
| **OpenCode** | terminal TUI (https://opencode.ai/docs) | provider + model catalogue from models.dev, with Ollama / LM Studio / vLLM pages | agents, skills, plugins, MCP servers, **permissions**, **policies**, **snapshots**, **compaction**, web search, references, attachments, formatters |
| **Aider** | terminal pair programmer, git-native (https://aider.chat/docs) | provider pages for Ollama, LM Studio and any OpenAI-compatible endpoint | repo map, architect/editor split, lint and test integration, watch mode, image and web-page input |
| **Cursor** | editor | the API-keys page documents BYOK; **no local-model provider path was observed on that primary page** - local-model support is therefore **UNVERIFIED** from primary documentation | multi-file agent edits, model routing, credit-metered Auto mode |

**What the landscape agrees on:** every serious product separates *model selection* from *model capability*, keeps an explicit permission or approval layer, and - the three open-source leaders - treats sessions as recoverable state (snapshots, checkpoints, compaction).

---

## 2. What Covert Coder and Cipher Platform actually have today

Grounded in the source trees, not in intent:

**Covert Coder** (`E:\covert-nightshift-integration\browser\src`) has: a standalone IDE shell (`desktop/`, `shell/`, `cockpit/`), a real editor stack (`editor/groups.ts, host.ts, editor-status.ts, lsp-providers.ts, lsp-bridge.ts, search.ts, models.ts, languages.ts, views.ts`), terminals with a session-close policy, panels for **models, memory, skills, security, workflow, verification, terminal, command-centre**, BYOK and provider modules, a resident module, chat with model selection, and the silent same-device authority service (`services/authority.ts`).

**Cipher Platform** (`E:\pc-manager\src\ui\desktop`) has three surfaces - **CHAT** (index.html), **WORK** (work.html) and **DSH** (dsh.html) - with a command-centre capability chip, a plan-of-record with approve/modify/reject, an execution timeline, a Covert workbench integration restricted to a four-GET read contract, host/resource telemetry and an event stream.

**What neither has:** a shared harness that both surfaces drive, per-model measured behaviour, any scored model comparison, and - most importantly - a write path in the IDE.

---

## 3. Gap register

Severity is the cost of leaving the gap open for the operator's stated goal ("the best platform ever developed for running local models for software engineering with a local assistant, uniquely different, cloud-compatible").

| id | area | landscape has (source) | we have | the gap | measurable acceptance | severity |
|---|---|---|---|---|---|---|
| **G1** | harness | every product routes models through one configurable layer (Zed access paths, OpenCode /models, Continue roles) | model **selection** only (chat/model-selection.ts, services/registry.ts, panels/models.ts) | no shared, model-independent harness driving both products, and no per-model score | one scored run per model per role on one instrument, with raw evidence retained | **critical** |
| **G2** | agency | Aider edits and commits; Cline edits with approval; Zed edits | the IDE is **read-only**: `callApproved()` refuses with `COVERT_MUTATIONS_DISABLED` before any network activity | the local assistant cannot act at all | a scoped edit mission writes exactly one named file, passes a named test, and emits a receipt with the file hash | **critical** |
| **G3** | reversibility | Cline checkpoints; Aider is git-native | none | an agent write could not be undone | restore-to-previous-content byte equality after a deliberately failed edit | **critical** |
| **G4** | tools | MCP server configuration in Cline, Continue, OpenCode | no MCP module anywhere in the browser tree | the IDE cannot mount operator tools | a configured MCP server's tools appear in the command centre with an honest health state | high |
| **G5** | local first | Zed has a dedicated edit-prediction provider; Continue has an Autocomplete role | none | no offline completion on the operator's 6GB card - our strongest local differentiator is missing | acceptance rate on recent edits from this repo, measured fully offline | high |
| **G6** | delegation | Cline subagents and agent teams; OpenCode agents | Cipher has Claw and the DS-41 delegation route; the **IDE** has none | delegation exists on one product, not across the loop | a delegated subtask returns a receipt naming the delegate, artifacts and hashes | high |
| **G7** | session state | OpenCode snapshots + compaction; Cline checkpoints | none | long sessions cannot be resumed or bounded | resume a 200-turn session within the same context budget with zero lost receipts | high |
| **G8** | measurement | DSH ships `llm-replay` (see the DSH mining note) | raw evidence is captured, but not replayable | a result cannot be re-scored without re-running the model | an identical tool-call sequence replays with no model call | high |
| **G9** | own computer | none of the landscape products claim it as a contract | the laptop panel exists (`panels/cipher-laptop.ts`) but nothing defines what a model actually receives | the operator's central idea is currently a display, not a contract | a model answers a live-workspace question only from the supplied context and names the source it used | **critical** |
| **G10** | local agent surface | - | **no Droid**: no design, no backend, no states, no variants | the operator-named local agent does not exist | design-first, then a real create-observe-correct-save-reload-reuse loop with a clean negative control | high |
| **G11** | installability | every product ships an installer and a working first run | installation readiness unproven: three persistent Cipher suite failures and six `NOT_TESTED` skips | "usable" is unproven | clean-install run with zero unexplained skips and an evidence file | high |
| **G12** | cloud | Cline, Continue, OpenCode all reach hosted models | Cipher has a DSH integration (a foreign harness) but **no harness-driven cloud surface** | the cloud tab the operator asked for does not exist | a cloud-model turn emits the same evidence schema as a local turn, in the same UI | **critical** |
| **G13** | instrumentation | LM Studio and Aider surface tok/s; providers expose latency | no per-turn TTFT / tok/s / token ledger in the platform | speed and cost claims cannot be made from our own runs | every turn records TTFT, tok/s, tokens, exit codes and receipt id | high |
| **G14** | sovereignty | Continue publishes a "run without internet" guide | sovereignty is asserted, not verified for the IDE | no egress proof | a full IDE mission under network capture shows zero external connections | high |

---

## 4. The differentiated position

Three things no product in the landscape does together:

1. **One harness, three surfaces.** The landscape splits: Cursor/Windsurf/Zed are IDE-with-agent; OpenCode/Aider/Codex are terminal-with-agent; Cline/Continue are extension-with-agent. We are building **one harness** driving a standalone IDE (Covert Coder) and a command centre (Cipher Platform CHAT / WORK / CLOUD), so a capability learned in one is usable in the other.
2. **Role assignment by measurement, not by marketing.** Vendor tables become *hypotheses*. Our own scored runs decide which model does what, and a failing model is demoted automatically (see cloud-model-capabilities.md for the first two role tables and their named measurements).
3. **The own computer as an inspectable contract.** The local assistant is physically present in the IDE, sees a declared, revocable, observable subset of the real machine, and the operator can read exactly what it saw. Nobody else ships that as a contract; they ship a chat box that can sometimes read a file.

That third pillar is the one to build first, because it is the hardest to copy and the most honest expression of "sovereign".

---

## 5. What is NOT established

- Cursor's local-model stance: **UNVERIFIED** from primary documentation (the API-keys page showed no local provider path; a secondary source asserts none exists).
- The comparative quality claims of the secondary sources used for orientation were **not** used as evidence here.
- Every "gap" is a gap **against our current source tree**; the tree is dirty and moving, so this register is valid as of 2026-12-02.
- No claim is made that closing these gaps is easy. G2 and G3 are the hard ones: they are the write path, and every write path we add must respect the approval matrix that already exists.
