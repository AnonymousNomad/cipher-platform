# xAI / Grok and the own-computer question (re-verified 2026-12-02)

**Status:** RESEARCHED. Nothing was cloned, downloaded, installed or run.
**Why this note exists:** nomad's operator directive (2026-11-20) was that Cipher
Platform must have its own working computer - its own workstation, laptop, tools
and capabilities - and that it is similar to what xAI does with Grok or GrokBot.
The instruction was to research it and put it in front of the advisor. The advisor
checkpoint (2026-12-02) found that no xAI/Grok primary-source research appeared in
the design brief's evidence index, so this note closes that gap.

## 1. What already existed, stated accurately

Cipher's own research already covered Grok once: `docs/OPENCLAW_GROK_MUSE_RESEARCH_20261106.md`,
cited by `docs/CIPHER_PLATFORM_GAP_AND_ROADMAP_20261126.md` section 2. That
note's position, which this research CONFIRMS rather than replaces:

- Grok Bot was an always-on cloud computer per bot, each bot owning a cloud VM.
  Cipher's recorded answer: **REJECT the cloud; adopt the autonomy** - background
  job objects running on the operator's own machine.
- Grok Bot acted without clean APIs (signing into mail, calendar, chat). Cipher's
  recorded answer: ADOPT the capability, keep it local and governed, never scrape
  credentials.
- Bots coordinated with each other and pulled the operator in only for judgement
  calls. Cipher's recorded answer: VALIDATES - adopt the UX, keep one Worker Mesh
  and one delegation broker rather than a second coordination layer.
- A demonstration became a saved routine that took corrections and ran again next
  time. Cipher's recorded answer: ADOPT - this is the getting-better-as-they-go
  loop, implemented as a correction ledger and recipe promotion with receipts.
- Agent cards and payments were REJECTED. A per-bot confidential cloud VM was
  REJECTED in favour of a local secret store on a loopback bind.

**The correction this note makes:** the 2026-11-06 note treated Grok Bot as the
xAI analogue. As of 2026-12-02 the closer analogue is a different, open-source
product: **Grok Build**, xAI's coding-agent harness, which runs an agent on the
operator's own machine with a first-class context-assembly stage. The strategic
conclusion is unchanged and is now stronger: keep local, adopt the autonomy.

## 2. Verified facts (official sources, fetched 2026-12-02)

- **Grok Build is open source, and it is the whole agent, not a wrapper.** xAI's
  own words: the published source includes the agent loop (how context is
  assembled, how model responses are parsed, how tool calls are dispatched), the
  tools (how the agent reads, edits and searches code, and runs commands), the
  terminal UI (rendering, input handling, plan review, inline diff viewer), and
  the extension system (skills, plugins, hooks, MCP servers, subagents).
  Source: https://x.ai/news/grok-build-open-source (news post dated 15 Jul 2026)
  and https://x.ai/open-source.
- **Licence: Apache License 2.0.** The repository carries a `LICENSE` file and the
  README states the project is licensed under the Apache License, Version 2.0, and
  it references the Apache section 4(b) NOTICE obligation. Source:
  https://github.com/xai-org/grok-build (licence block and LICENSE link).
- **It is local-first.** xAI states Grok Build can run fully local-first: compile it
  yourself, point it at your own local inference, and drive everything from a
  `config.toml`. The published project is a Rust workspace
  (`cargo run -p xai-grok-pager-bin`). Source: https://x.ai/open-source.
- **The product framing is exactly nomad's phrase.** x.ai/build carries the line
  **Bring Grok to your computer** and announces Grok 4.7 as the model powering
  Grok Build. Source: https://x.ai/build.
- **Its documented feature surface** (https://docs.grok.com/build/overview): Plan
  mode, Sessions, Background tasks, Agent dashboard, Remote control, Subagents,
  Agent messaging, Workflows, Worktrees, Cloud send, Headless and scripting,
  `AGENTS.md` project rules, Skills/plugins/marketplaces, MCP servers, Hooks,
  Status line, Theming, Permissions. The TUI can also be driven through the Agent
  Client Protocol (ACP) from other apps.
- **Grok Bot still exists as a separate product surface**
  (https://docs.grok.com/grok-bot/overview, https://x.ai/bot). The two are
  different things: a hosted bot product versus a local coding-agent harness.

## 3. What we keep, what we differentiate, what we reject

**KEEP (reimplemented in our own image, never copied):**

1. Context assembly as a first-class, inspectable stage. This is the single most
   important borrowed idea, and it is the thing our own-computer contract turns
   from an implicit behaviour into a law.
2. One tool-call dispatch seam with a typed tool surface (read, edit, search, run).
3. Plan review before execution, and an inline diff surface.
4. The extension surface: skills, plugins, hooks, MCP servers, subagents.
5. Background tasks, worktrees, a project rules file (our equivalent of
   `AGENTS.md`), a status line and an agent dashboard.

**DIFFERENTIATE (this is where Cipher should be better, and it is where the
operator's idea actually beats theirs):**

- **Their context assembly is opaque to the operator. Ours is a contract.** Under
  our design a context source declares its capability, its exact scope, its
  read/write class, who granted it and for which mission; the model receives only
  the projection of that declared scope; the operator can display the exact
  payload the model received; a question about an undeclared path is refused with
  UNKNOWN and the refusal is receipted; and a revoked grant removes the source
  from the very next projection, with the removal recorded. That is the difference
  between an agent that has your machine and a platform that has a governed
  relationship with your machine.
- **Their default model is a hosted frontier model. Ours is our own local tier**
  (our GGUF models on Covert Engine, inside a 16 GB / GTX 1060 6 GB budget), with
  the cloud as an explicit second tier behind one `execution: local | remote` flag
  on our own harness.
- **Their cloud route is a vendor route.** Ours is CIPHER / CLOUD: our own
  provider adapter on our own harness, with the same context contract, the same
  approval matrix and the same receipt format as the local path.
- **Their routine learning is a vendor feature.** Ours is an explicit, versioned,
  reversible artefact trail - no gradient training, ever.

**REJECT:**

1. Cloning or vendoring their harness into ours. Apache-2.0 carries NOTICE and
   attribution obligations and would couple us to their release cadence; the same
   rule we applied to DSH applies here. We mine the architecture, we write our own
   code.
2. The Grok Bot shape - a per-bot cloud VM as the agent's computer. The 2026-11-06
   position stands and the new evidence strengthens it: the interesting part of
   xAI's work is the local harness, not the hosted VM.
3. Any presentation of their product or mark as ours. As with DSH, our surface is
   named CIPHER / CLOUD and our harness is ours.

## 4. Effect on the standing plan

- This note does not change the Phase 2-6 phase map. It sharpens two things: the
  own-computer context contract is now evidenced against the closest published
  analogue rather than against a vague ambition, and the differentiation argument
  is concrete (opacity versus contract, vendor model versus our local tier, vendor
  cloud route versus CIPHER / CLOUD).
- It adds two candidate items to the DSH mining discipline, which is to mine
  open-source harnesses, take the worth-keeping parts, and make them ours:
  **Grok Build (Apache-2.0)** is now the second mined reference alongside
  **DSH (MIT)**. Neither is a dependency.
- It supplies the external comparison for the Droid contract: a Droid that is a
  decorative glyph is the negative case that Grok Build's open-sourced agent loop
  makes impossible to argue for.

## 5. What is NOT established

- The Grok Build source was not cloned, read line by line, or mined. Its
  architecture is known from xAI's own description of what it published, not from
  our inspection of the code. A real mining pass is a separate, later step.
- ACP support is asserted from the official documentation index, not from a
  verified protocol trace.
- The Grok Build licence was read as Apache-2.0 from the repository's licence
  block and LICENSE link; the full licence text was not read line by line, and the
  NOTICE obligations are noted from the README's own reference to them.
- No xAI product was installed, run, or paid for.

## 6. Evidence

| claim | source | fetched |
|---|---|---|
| Grok Build open source; agent loop, tools, TUI, extension system | https://x.ai/news/grok-build-open-source | 2026-12-02 |
| the whole agent, not a wrapper; local-first; config.toml; Rust | https://x.ai/open-source | 2026-12-02 |
| Apache License 2.0; NOTICE obligation reference | https://github.com/xai-org/grok-build | 2026-12-02 |
| feature surface, ACP, Grok Bot as a separate surface | https://docs.grok.com/build/overview | 2026-12-02 |
| Bring Grok to your computer; Grok 4.7 powers Grok Build | https://x.ai/build | 2026-12-02 |
| prior Grok position (reject cloud, adopt autonomy) | docs/OPENCLAW_GROK_MUSE_RESEARCH_20261106.md via docs/CIPHER_PLATFORM_GAP_AND_ROADMAP_20261126.md | 2026-11-06 (local record) |
