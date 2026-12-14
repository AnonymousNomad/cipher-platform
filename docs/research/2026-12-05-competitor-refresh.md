# Competitor refresh - 2026-12-05

Status: RESEARCHED 2026-12-05 from primary sources - each product's own site and documentation,
and its own repository metadata. Every fact below carries its source and was read on that date.
Nothing here is a claim about our own products beyond what this repository's own tests and audit
records state.

## 1. Corrections to the 2026-12-02 register

Three entries in docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md
are wrong or stale today. They are corrected here rather than silently edited.

| entry | 2026-12-02 claim | what the primary source says today | source |
|---|---|---|---|
| Continue | read-only / deprecated | NOT archived, last push 2026-12-03, 36,620 stars, Apache-2.0, repository description now 'open-source coding agent'; the docs list Agent, Chat, Autocomplete, Edit, MCP servers, Rules, Prompts, Model Roles, plan mode and a 'How to Run Continue Without Internet' guide | api.github.com/repos/continuedev/continue; docs.continue.dev |
| Void | deprecated | The repository IS archived (archived: true), last push 2026-06-02, 28,689 stars, Apache-2.0 - but voideditor.com still offers a beta download, so the site is stale rather than the product | api.github.com/repos/voideditor/void; voideditor.com |
| Tabby | self-hosted competitor | The repository is not archived but has had no push since 2026-06-30 (33,946 stars, licence NOASSERTION, description still 'Self-hosted AI coding assistant'); the company homepage is now a services page about inspecting agent runs and delivering improvements, with a 15 Nov 2026 post about beating ClickBench | api.github.com/repos/TabbyML/tabby; tabbyml.com |

Consequence: Continue is a live competitor, not a dead one. Void is dead as a codebase. Tabby is
dormant as a codebase and repositioned as a company.

## 2. What changed in the live competitors

### OpenCode v2 - the permission and reversibility model

Sources: opencode.ai/docs/permissions and opencode.ai/docs/snapshots, read 2026-12-05.

Permissions are ordered rules of action, resource and effect, where effect is allow, deny or ask:

- The last matching rule wins. Lower-priority configuration is loaded first, global rules next,
  agent rules last.
- If no rule matches, the effect is ask.
- An operation that touches several resources is denied if any rule denies it; otherwise it asks
  if any rule asks; otherwise it is allowed.
- Matching is whole-value: * is any run of characters including /, ? is exactly one character,
  everything else is literal. Backslashes are normalised to slashes and matching is
  case-insensitive on Windows.
- A shell pattern ending in * also matches the command without arguments, so 'git status *'
  matches both 'git status' and 'git status --short'.
- Built-in actions: read, edit, glob, grep, shell, subagent, skill, question, webfetch, websearch,
  generate_image, external_directory, <server>_<tool> for MCP tools,
  opencode_list_mcp_resources, opencode_read_mcp_resource, execute.

Snapshots are the reversibility layer:

- /undo stages a rollback, restores the affected files and puts the removed prompt back in the
  composer; /redo cancels the staged rollback; an earlier message can be reverted to.
- A snapshot is taken immediately before each model step and again when the step reaches a
  recorded success or failure. Capture is best effort.
- Scope is the session's active directory inside a Git worktree: tracked files and non-ignored
  untracked files up to 2 MiB each. Not git-ignored files, not files outside the active
  directory, and not git metadata or side effects such as commits, branches, databases or
  processes.
- Filesystem snapshots require a Git repository; outside one, /undo rolls back conversation
  history only.
- Snapshots live in a separate internal Git object database under the OpenCode data directory.
  Capture does not create commits, move branches or change the index. The documentation warns
  that this directory is sensitive local data.

Product shape: desktop app, terminal, mobile app and SDK; 200+ providers through Models.dev
including local models; several agents in parallel on one project; plugins, MCP servers, custom
agents, skills and custom commands.

### Zed - plans, parallel threads, diff review

Sources: zed.dev/pricing, zed.dev/ai and zed.dev/docs/ai/agent-panel, read 2026-12-05.

- Personal is $0 forever and includes unlimited use with your own API keys or external agents
  such as Claude Agent and Codex CLI.
- Pro is $10 per month: unlimited edit predictions, $5 of tokens included, usage-based billing
  beyond that.
- Business is $30 per seat per month: org-wide AI model policies, data governance controls,
  unified spend visibility and role-based access control; order forms at 25+ seats.
- The Agent Panel runs multiple threads at once, each with its own agent, context window and
  conversation history, grouped by project in a Threads Sidebar. A thread can be started from a
  summary of the current conversation, terminal threads exist, and model access includes local
  models and ACP-integrated external agents.
- Agent work is reviewed in an editable unified diff, and changes are accepted or rejected
  before they are committed.

### Kilo - a desktop app is now generally available

Source: kilo.ai, read 2026-12-05.

- The site states that Kilo Desktop is generally available, that agents run side by side in one
  window, and offers installers for macOS, Windows and Linux.
- 500+ models with zero markup: frontier, open weight, or your own keys. Surfaces are VS Code and
  other Open VSX editors, JetBrains and a CLI.

### Roo Code - shut down

Source: api.github.com/repos/RooCodeInc/Roo-Code, read 2026-12-05.

Repository archived: true, last push 2026-05-15, 24,231 stars, Apache-2.0. Secondary sources
(excellent.so, cloudparts.dev and the kilo.ai comparison page) report that the extension, cloud
and router were shut down on 15 May 2026, that the last release was 3.54.0, that the team moved to
a cloud agent called Roomote, and that the README points to a community fork and to Cline. The
archive state and the last push are primary; the shutdown date and release number are not.

### OpenHands - the closest analogue to Cipher Platform

Sources: openhands.dev and api.github.com/repos/OpenHands/OpenHands, read 2026-12-05.

The site describes it as the open platform for agentic software development, with products Agent
Canvas, Cloud, Agent Control Plane and SDK. The repository is active (last push 2026-12-05), with
94,900 stars under MIT. Teams is sold as a 30-day free trial and an Enterprise tier exists.

### Lapce - no agent

Secondary source only (editors.dev, read 2026-12-05): Lapce 0.4.6 dated 20 Nov 2026, Apache-2.0,
Rust and Floem, AI assistant not listed, remote development documented as SSH-key only, not yet
1.0. Not verified at lapce.dev.

## 3. What this means for the gap register

New or sharpened gaps. Each carries the evidence that would close it.

| id | gap | why it is sharper today | acceptance |
|---|---|---|---|
| G11 | No per-resource permission rule language in the IDE | OpenCode v2 lets an operator write 'ask before shell, allow git status and git diff, deny git push' as ordered rules with a default of ask. Our authority model is class-based - a model-supplied approval cannot authorize a class-1 action and a trusted operator entry can - which is stronger on the class axis but does not express per-command rules. | an operator writes an allow/deny/ask rule for one command shape, and a test proves a matching and a non-matching command are treated differently |
| G12 | No undo for an agent write in the IDE | OpenCode snapshots are scoped, best-effort and need a Git repository; Zed reviews an editable unified diff before commit. Cipher's write path is stricter than both on integrity - expected hash, all-or-nothing hunks, contained roots - but there is no user-facing undo. | after a deliberately failed edit, a restore returns byte-identical content and the receipt names the restored hash |
| G13 | No parallel agent threads in the IDE | Zed runs several threads with separate context, Kilo Desktop runs agents side by side, OpenCode runs several sessions on one project. Cipher has seats and delegation with lineage; Covert has none. | two IDE threads run concurrently on one project without sharing a context window, each with its own receipt |
| G14 | No summary-seeded thread | Zed's New From Summary bounds a long conversation without losing it. Our context budget is a fixed instruction stack. | a 200-turn session continues from a summary inside the same budget with zero lost receipts |
| G15 | No diff review before commit in the IDE | Zed's editable unified diff with accept or reject is the review surface; our IDE cannot write at all yet (G2). | an agent change is reviewed as a diff and rejected in whole or in part without touching the working tree |

G2 (the IDE write path), G3 (reversibility), G4 (MCP), G5 (offline completion), G6 (delegation across
both products), G7 (session state), G8 (replay), G9 (own-computer contract) and G10 (the Droid)
stand unchanged from the 2026-12-02 register.

## 4. What we already do that the surveyed products do not document

Grounded in this repository's own tests and audit records, not in intent. None of the products
surveyed documents an equivalent capability in the documentation read on 2026-12-05; that is an
absence of documentation, not a proof of absence.

- **Failure honesty is measured, not asserted.** The fault-injection walkthrough kills one route
  at a time and accepts a degraded render only when the change can be attributed to the dead
  route; a panel that falls back to an empty state without naming its source is reported as a
  review. Evidence: scripts/fault-injection-walkthrough.mjs,
  tests/fault-injection-instrument-contract.test.mjs (24/24) and
  docs/audit/2026-12-05-fault-injection*.md.
- **Cipher's write path is hash-verified and contained.** The suite proves that an exact-context
  patch changes only what it names, a patch whose search text is absent changes nothing, an
  ambiguous search text is refused rather than guessed, one bad hunk means no write at all, a
  stale plan cannot overwrite newer work, a matching expected hash is accepted, a dry run writes
  nothing, nothing outside the allowed roots is reachable, and a symlinked path that escapes its
  root is refused. Evidence: the full canonical suite measured 2026-12-05 at 998 tests, 993 pass,
  0 fail, 5 skipped, immediately before commit 1e5db75. Covert's IDE still refuses every mutation
  (G2).
- **Sovereign by rule.** Covert is bound to no cloud, no external API and no data leaving the
  machine (R9). Zed Personal, Kilo and OpenCode all describe hosted or cloud model paths as
  first-class.
- **A security boundary battery with recorded refusals:**
  docs/audit/2026-12-05-security-boundary.md (149 routes, 10 sections, 29 checks).

## 5. Decisions

| decision | reason |
|---|---|
| Close G2 before G11 to G15 | Every one of G11 to G15 is a surface on top of a write path the IDE does not have |
| Treat Continue as a live competitor and drop Void from the live set | Repository state verified today |
| Do not chase the Kilo or Zed model catalogues | Our differentiator is measured local behaviour on one 6 GB card, not catalogue size |
| Keep the cloud tier OFF | A provider and a spend ceiling are a money decision, not an engineering one |

## 6. Not verified

- Zed 1.0's release date, parallel agents and DeltaDB were read only in a third-party article
  (builder.io) and are not used as evidence here.
- Lapce's facts come from a secondary comparison site.
- Roo's shutdown date and last release number are secondary-sourced; only the archive state and
  the last push are primary.
- No competitor product was installed or run. Every claim above is documentation or repository
  metadata read on 2026-12-05.
