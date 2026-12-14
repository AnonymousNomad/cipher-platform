# DSH (DeepSeek Harness) mined as reference, not runtime

**Status:** RESEARCHED 2026-12-02. **Nothing was installed and nothing was downloaded.** The operator's rule forbids the DSH install tool, and no package was fetched. Everything below comes from the public repository, the published documentation site and the npm registry metadata.

---

## 1. Verified facts

| item | value | source |
|---|---|---|
| repository | https://github.com/deepseek-ai/deepseek-harness - "DeepSeek Harness: Everything is a Plugin" | GitHub |
| licence | **MIT** | GitHub licence badge |
| activity at 2026-12-02 | 289.9k stars, 36.3k forks, 30,122 commits, 45 tags, latest commit `841f76d` dated 2026-11-28 | GitHub |
| topics | ai-agents, cordis, dsh, dsh-plugin | GitHub |
| documentation | https://deepseek-harness.github.io/deepseek-harness/ (zh and en) - sections: getting started (Web UI, configure model, network proxy, public deployments, desktop uninstall), Python SDK, automation (GitHub review sessions, in-session reminders), integration (memory MCP, plugin index), develop, reference | docs site |
| npm package | `@deepseek-ai/dsh`, latest **0.2.2-rc.5**, **MIT**, node >= 24.9.0, type module, 536 files, 6,230,712 bytes unpacked, bin `dsh` | https://registry.npmjs.org/@deepseek-ai%2Fdsh/latest |
| licence history | 0.0.1-rc.* were **BSD-3-Clause**; from **0.1.0-rc.2 onward it is MIT** | npm registry metadata |
| the pinned MCP plugin version | 0.1.0-rc.8 (MIT) - the tool that would download it is **not** called, per the operator's standing prohibition | MCP tool description |
| product name | "dsh" and "DeepSeek Harness" are **DeepSeek's** marks | repository |

---

## 2. Architecture, mined from the published package graph

DSH is a **plugin container**: its kernel is `@deepseek-ai/cordis` (~4.1.0) with `@deepseek-ai/schemastery` (~3.19.0) for schema-driven configuration. Every capability is a separate package. Reconstructed from the published dependency list (not from an install):

- **Kernel / host**: dsh-app-boot, dsh-base, dsh-headless, dsh-web-app, dsh-host-webserver, dsh-host-apiproxy, dsh-frontend-static, dsh-acp-app, dsh-sdk-app, dsh-sdk-minimal, dsh-sdk-client, dsh-cordis-client-runner, dsh-client-ui-cordis, cordis-plugin-loader, cordis-plugin-timer, cordis-plugin-include, dsh-hmr, dsh-official-bundles, dsh-home-paths, dsh-plugin-manager.
- **Agent core**: dsh-agent, dsh-agent-loop, dsh-agent-team, dsh-tool-agent-team, dsh-subagent (+ spawn-in-process, fork-in-process), dsh-tool-subagent, dsh-tool-subagent-control, dsh-agent-preset, dsh-agent-instructions, dsh-persona, dsh-system-prompt.
- **Goal and plan**: dsh-goal, dsh-goal-round-driver, dsh-command-goal, dsh-tool-goal, dsh-plan-mode.
- **Tools**: tool-bash (+persistent), tool-pwsh (+persistent), pwsh-local, pwsh-sandbox, tool-fs, tool-fs-search, fs-local, fs-sandbox, fs-observation-policy, atomic-write, tool-web, tool-todo, tool-jobs, jobs-local, tool-workflow, workflow-ptc, tool-present, tool-ask-user, tool-cordis, tool-skill, tool-str-replace-editor, tool-workspace-dependencies, mcp-client, mcp-resources.
- **Context and grounding**: dsh-time-context, dsh-tmux-context, dsh-launch-environment, dsh-session-projection, dsh-session-reference, dsh-session-query, dsh-session-persistence-jsonl, dsh-session-checkpoint-policy.
- **Safety**: dsh-user-approval, dsh-sandbox-policy, dsh-fs-observation-policy, dsh-sandbox-local, dsh-fs-sandbox, dsh-pwsh-sandbox, dsh-credentials-local.
- **Cost and memory**: dsh-token-meter, dsh-compaction-basic, dsh-compaction-tool-result-pruner.
- **Models**: dsh-llm, dsh-llm-deepseek, dsh-llm-deepseek-account, dsh-llm-deepseek-api-key, dsh-llm-mock-server, **dsh-llm-replay**, dsh-llm-pi-ai, dsh-deepseek-llm-api-extensions, dsh-deepseek-chat-import, dsh-session-log-deepseek.
- **Quality**: dsh-tool-testkit, dsh-agent-loop-testkit, dsh-loader-smoke, dsh-hooks-codex, dsh-hooks-claude-code, dsh-experimental-auto-review.
- **Experimental bundles**: ralph, forge, liveshare, tool-worktree, terminal-bundle, plugin-market-bundle, session-titles-bundle, cot-translation-bundle, badge-skill-bundle, voice-input-bundle, personalized-recommendations, session-search, inspector-profile, ptc-runtime-python.

---

## 3. Worth keeping - we reimplement, we do not vendor

1. **Plugin bus with schema-declared capabilities.** Every tool, model adapter and context source is a plugin with a declared schema, so adding one never touches the core. This is the shape our unified harness needs.
2. **Goal round driver** (goal -> rounds -> steps). Our plan-of-record already has approve / modify / reject; a round driver makes a mission resumable and re-entrant.
3. **fs-observation-policy.** This is the direct ancestor of our **own-computer context contract**: the model sees exactly the declared subset of the filesystem and the grant is inspectable.
4. **atomic-write.** Every agent write is atomic and content-addressed, with the hash carried in the receipt. This is the missing piece behind gap G2 and G3.
5. **session-persistence-jsonl + session-checkpoint-policy.** Our session store becomes an append-only evidence log with checkpoints.
6. **compaction-basic + compaction-tool-result-pruner.** Tool output is the dominant context cost in a local-model harness; pruning it is a measurable efficiency win, not a nicety.
7. **llm-replay.** Deterministic replay of a recorded tool-call sequence with no model call - the backbone of our measurement discipline (gap G8).
8. **token-meter.** Per-turn TTFT / tok/s / token accounting (gap G13).
9. **time-context + tmux-context + launch-environment.** The reality layer of "own computer": time, active terminal, running processes.
10. **user-approval + sandbox-policy.** Our approval matrix as one policy file, keyed by capability class.
11. **workflow-ptc.** Parallel tool calls under an explicit permission boundary.
12. **tool-testkit + loader-smoke.** The harness must be able to test itself: every capability plugin loads and reports its health.
13. **subagent spawn / fork in-process.** Cheap parallel read-only analysis without spinning up a new runtime.

## 4. Discard - explicitly

1. **DeepSeek-specific model packages** (dsh-llm-deepseek, -account, -api-key, dsh-deepseek-chat-import, dsh-session-log-deepseek). We have our own credential resolver and provider registry, and shipping another vendor's model plumbing inside Cipher would violate our own branding law.
2. **host-webserver, host-apiproxy, frontend-static.** Cipher already has its own server and an approved UI identity.
3. **Their Web UI's visual identity** and the duplicated zh/en documentation. We take behaviour, never skin.
4. **The experimental bundles** (ralph, forge, liveshare, plugin-market, voice-input, badge-skill, cot-translation, personalized-recommendations, session-search, inspector-profile, ptc-runtime-python). Out of scope; several duplicate what we are building anyway.
5. **Their npm dist pipeline and release tooling.** We build inside our own tree.
6. **The "DSH" name on our product surface.** DSH is DeepSeek's mark. Our cloud surface must be **CIPHER / CLOUD**. Naming it DSH would misrepresent provenance and couple our architecture to their release cadence.

## 5. Legal position

MIT permits reuse provided the copyright and licence notice are retained. Our plan is to **reimplement the patterns rather than copy the code**, which keeps us free of attribution debt, free of their release cadence, and free of any question about a vendored dependency at acceptance time. If any code is ever copied, the notice travels with it.

---

## 6. Our cloud surface - a provider adapter, not a foreign runtime

This is the operator's instruction, stated precisely:

> DSH is open source. Take the parts that matter, learn from it, make it ours, and give Cipher Platform a cloud tab for cloud models - built to our own design, matching our local platform, so the system is a genuine closed loop where every improvement compounds.

Concretely:

- The cloud surface is **CIPHER / CLOUD**, a distinct tab inside Cipher Platform.
- It is **not** a foreign runtime. It is a **provider adapter into our own harness**: the same model registry, the same role table, the same context contract, the same approval matrix, the same receipt and evidence format, the same learning loop.
- The only difference the harness is allowed to know is a capability flag - `execution: local | remote` - because if the two paths diverge anywhere else, the loop is not closed and nothing compounds.
- The tab mirrors the local platform: model selection, the same command centre, the same plan-of-record, the same receipts. A cloud mission and a local mission must be visibly the same instrument.
- **Bidirectional delegation**: a local model may delegate a bounded subtask to a cloud model and vice versa, under the same approval matrix, with the delegation receipt naming the other side and carrying its hashes.

**Existing product state to respect:** the repo already ships `dsh.html` / `dsh.js` / `design-dsh-ui.css`, and `CHANGES.md` records a verified live DS-41 consult through the real DSH route (`artifacts/dsh-integration-20261128.json`, `artifacts/dsh-ui-live-2026-11-28T21-53-32-554Z.png`). That work is real and stays. The direction is to **rename the surface to CIPHER / CLOUD and re-point it at our unified harness** - a rename plus a re-architecture, not a rewrite and not a deletion.

## 7. What is NOT established

- DSH's internal implementation was **not read as source** (no clone, no install). The architecture above is reconstructed from the published package graph and the docs site, so it is a **map of modules, not a reading of code**.
- The behaviour and maturity of any specific package (for example dsh-fs-observation-policy) is inferred from its name and position, not verified.
- Version compatibility with our Node runtime, our Cordis-equivalent, or our credential resolver is **untested** - we intend to reimplement rather than integrate, so this is a deliberate non-dependency.
