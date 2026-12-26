# Harness carries the load — the model only fills the gaps

_2026-12-25. Operator directive: infrastructure around the model matters as much as the model; the harness carries memory, tools, SOPs, rules and the scratchpad so the model thinks less and throughput rises; Cipher must run long autonomous work (like the 130-hour session here) on ANY chosen model, especially small local ones. Harness engineering, prompt engineering, context engineering._

## 1. References (primary sources read 2026-12-25)

- **Hermes-Agent (NousResearch, github.com/NousResearch/hermes-agent, MIT)** — "The self-improving AI agent":
  - Closed learning loop: agent-curated memory with periodic nudges; **autonomous skill creation after complex tasks**; skills self-improve during use; FTS5 session search with LLM summarization for cross-session recall; Honcho dialectic user modeling; agentskills.io standard.
  - Scheduled automations: built-in cron scheduler with delivery.
  - Isolated subagents for parallel workstreams; per-subagent provider/model/limits (Settings → Model → Subagents).
  - Six terminal backends (local, Docker, SSH, Modal, Daytona, Vercel Sandbox); MCP integration; command approval; importers from OpenClaw/Claude Code/Codex/Cursor.
- **OpenClaw (github.com/openclaw/openclaw) + openclaw-agent-harness** — memory as foundation: every session starts by reading persistent memory and ends by writing updates back; 4-layer memory hierarchy, hybrid retrieval (BM25 + vector), temporal decay + MMR dedup, Git-backed persistence; MCP skill ecosystem (ClawHub); sub-agent orchestration; cron automation; **continuous improvement cycle**: detect failures → record lessons → adjust configuration; memory consolidation (daily logs → long-term wisdom).

## 2. What Cipher already has (checked in src, 2026-12-25)

- Memory: memory_add / memory_retrieve / helix_recall / helix_sync; src/memory/; ~400+ records live.
- Scratchpad: scratchpad_list/read/write/append/clear; continuity/; session conversation_compact/fork/side_chat; compaction.mjs + compaction-adapter.
- Lessons: src/delegation/memory-lessons.mjs (recordLesson/lessonsFor/renderLessons; cipher-lesson/1) — exists but not wired into prompts.
- Workshop: recipes.mjs, registry.mjs, resolver.mjs, telemetry.mjs (ingredients of a recipe/skill promotion loop).
- Scoreboard: src/harness/scoreboard.mjs + GET /api/harness/scoreboard (per-model aggregates; UNKNOWN never zero).
- Skills: src/skills/mount.mjs scans Cipher home, ~/.agents/skills, C:\\MiniMaxData\\skills, ~/.zcode/skills, ~/.config/opencode/skills read-only with an operator review gate; capabilities skill_search + skill_read ONLY — **no skill authoring/write capability** (D101 lists "skill authoring" as an open gate).
- Tools: 198 capabilities (terminal_*, job_*, subagent_*, browser_*, computer_*, mcp client, hooks, vision/voice/audio/camera...).
- Governance: Authority tiers, assignment gate, storage admission, receipts, approval ledger. Subagent settings (concurrency/roles/runtime), /api/subagents.

## 3. Gaps vs Hermes / OpenClaw (the carry-the-load backlog)

1. **No learning loop wired**: lessons are recorded (memory-lessons.mjs) but never loaded into prompts; no session-start memory read block; no session-end memory write-back; no periodic nudges.
2. **No skill authoring**: no capability to draft/test/promote a skill from a completed complex task; no skill self-improvement/versioning; the Hermes recipe (draft → test → review gate → enable) is missing.
3. **No session search / recall**: no FTS5-style session search + summarization (PARKED: session query index).
4. **No memory consolidation**: daily → long-term promotion/merge with decay/dedup.
5. **No cron/scheduled tasks** (Hermes cron; OpenClaw cron automation) — absent in src.
6. **Compaction backstops** (MCode's four deterministic host backstops): goal/todo state, subagent state, last request verbatim, archive paths — not yet in compaction (slice 5).
7. **Scratchpad per-step continuity** for small models (slice 5) — not yet.
8. **Prefix-stable prompt** unverified; per-role model routing + scoreboard-driven recommendations not wired (ledger row 10 OPEN; scoreboard exists).
9. **Context meter / fit badge** absent (slice 4); role qualification count 0.

## 4. The plan (ordered by leverage for small local models)

- **H1 — Learning loop wired (Hermes "closed learning loop")**: session start loads lesson ledger + memory digest + work log; session end writes back memory + records lessons from corrections/failures; periodic nudge (harness-triggered, not a clock) to consolidate. Reuse memory-lessons.mjs + memory_add/retrieve.
- **H2 — Skill authoring loop**: capability `skill_draft` (writes to Cipher home skills draft), test run, operator review gate (existing reviewSkill), then mount; skill improve = versioned SKILL.md edits with receipts; agentskills.io-compatible SKILL.md format (matches mounted roots).
- **H3 — Context engine**: prefix-stable system prompt + task-scoped projection; deterministic post-compaction backstops; scratchpad per-step note; context meter; compaction at phase boundaries.
- **H4 — Session recall**: session index (FTS-style over chat turns + summaries) + cross-session recall; session library (resume/fork/rename/archive/export/search).
- **H5 — Automation**: cron/scheduled tasks (daily digest, nightly audit, follow-ups) with receipts; background jobs now exist (slice 3).
- **H6 — Model routing**: per-role model routing (planner/worker/verifier/explorer/advisor) + scoreboard-driven recommendations ("which model for what"), role qualification batteries.
- **H7 — Tools/SOPs**: SOP library surface, error-recovery contracts on every tool envelope (status/summary/next_actions/artifacts already partly there), tool-set trimming per model size.

## 5. MCP servers — what to adopt, wire, skip, build

- **Wire (operator decided)**: REA (reverse-engineer server, ~170 tools) into E:\CipherHome\mcp.json + mount/review the reverse-engineer-anything skill (already in C:\\MiniMaxData\\skills — a scanned root). Native fallback only if REA won't run outside MiniMax Code.
- **Adopt (optional, cheap, small-model help)**: Context7 (version-specific library docs) — helpful for small models that hallucinate APIs; add via MCP config if the operator wants.
- **Do NOT adopt**: Chrome DevTools MCP (Cipher has its own browser-dev — extend to parity + CDP live tab instead), Cloudflare / Tencent CloudBase / Blender / Codex-plugin / Space / Canvas / drawio (not core coding parity; Blender only if game-dev lane needs it).
- **Build**: no new MCP server needed for Cipher's own tools (its capability registry IS the tool layer; MCP client exists for operator-installed servers: nomadic-research, studio-mcp are configured).

## 6. Model lineup (accepted record, D100 / D107; nothing here is role-qualified yet)

- **Certified roster tiers (4/4 battery each)**: `cipher` = gemma-4-E4B-it-ultra-uncensored-heretic Q4_K_M (current resident; the ONLY measured-serving acceptance), `cipher-forge` = Qwen3.5-4B (certified historically, absent), `cipher-omni` = LFM3-Omni-2B (certified historically, absent). role_qualification_count: 0.
- **D107 accepted recommendation (2026-12-14)**: HauhauCS baseline (Gemma4-12B HauhauCS uncensored) → DeepSeek-Coder-V2-Lite bridge → licence-cleared compact challenger comparison: Ornith-1.5-9B Q3, OmniCoder-9B Q3 (Apache-declared), GLM-4-9B IQ4_XS (MIT, official role limitation).
- **WATCH**: KAT, 35B Ornith, GLM-4.7. **REJECT-FOR-NOW (coding)**: Tiel, Holo, MiniCPM, LFM2.5. **Sensory proposals**: LFM2.5-VL-450M, DeepSeek-OCR-2.
- **Owner-approved directives (2026-12-07)**: DeepSeek-Coder-V2-Lite, the ambiguous "the G", Gemma4-12B HauhauCS uncensored.
- **Downloaded since**: LFM2.5-8B-A1B abliterated Q4_K_M completed 2026-12-25 17:01 UTC (queued experiment; D107 still lists LFM2.5 REJECT-FOR-NOW for coding — do not promote without qualification). 26B-A4B IQ2_M follower stopped.
- **"Which model for what"**: per-role routing (planner / worker / verifier / explorer / advisor) is lane H6 — currently unqualified; scoreboard + role batteries are the way to earn the recommendation.


## 7. DeepSeek Harness context injection — research result (2026-12-25, subagent, primary sources)

Full report: `research/DSH_CONTEXT_INJECTION_RESEARCH_20261225.md` (91 lines, evidence table inside; local DSH docs `sources/dsh/*.md`, upstream `deepseek-ai/deepseek-harness` master README/src, three decoded real desktop session logs under `C:\Users\Grey_\.dsh\sessions\`). The npm @deepseek-ai/dsh@0.1.0-rc.8 package was NOT FOUND installed on disk (plugin state requires_install; desktop 0.2.2-rc.5 packages only in asar).

**How DSH does it (proven):**
- The append-only **session log is the only source of context**: `deriveMessages()` projects model history; the request is `header.config` + `deriveMessages()` + `header.tools` and carries NO `system` field. Every injection is a durable session event (replays, forks, compacts like conversation).
- **System head** = `system/message` events from an ordered section registry (identity -1000, persona 0/10200, tool guidance 800-5000, team/plan policy, ...); **only changed sections are logged** ("Each Session receives only new or changed system text"). Rebuilt after compaction.
- **Injection is AFTER the user prompt**: context arrives as user-role `<system-reminder>` messages behind the prompt:
  - **Runtime context snapshot** (cwd, sandbox policy, approval policy, subagent identity, harness source, web surface) — logged only when changed; later snapshots state they replace earlier ones.
  - **Workspace instructions** (AGENTS.md chain: user-global then project root→cwd; baseline on first request; refreshed after read/write/edit reaches a deeper directory).
  - **Skill catalog** (name + description only, never body/path; replaced whole when changed).
  - **Time context** ("dsh-time-context"): timestamp+zone + elapsed since preceding model-visible message, appended after the entering prompt by a pre-step listener; **default 10-minute minimum interval** (refreshIntervalMs 600000).
  - **Latest reminder** (date, weekday, platform, language; chat preset only).
  - **Repeat-tool reminder** at 3/5/8 identical calls (after the repeated tool result); stale-todo reminder opt-in (64 steps).
  - Steering / `inject()` go through the same `agent/pre-step` waterfall ("Injected context waits for a wake").
- **Compaction**: a `user/message` summary with `surfaceOp: replace` over the answered span; trigger `floor(min(W*0.8, W - O - 65536))`; system head rebuilt on the next attempt.
- **KV cache law**: "only representations preserving the prefix can reuse its cache" — stable text stays first, changing facts go behind the prompt.
- DSH has **no built-in learning loop** (AGENTS.md + optional MCP memory only).

**What Cipher should take from it (H1/H3 design, next slice):**
1. Two channels, not one prompt: keep the stable prefix (Developer's Way, personality, operating profile, tool protocol) fixed; move every per-turn changing fact (runtime identity generated_at, machine state measured_at, message-keyed memory/tools/SOP) OUT of message 0 into a trailing per-turn context message after the user prompt. Cipher today is NOT prefix-stable (report `research/CIPHER_PROMPT_ASSEMBLY_MAP_20261225.md`).
2. Inject as labelled, source-attributed, durable-feeling text (Cipher's lesson law 3 already matches: lessons are retrieved text with provenance, never hidden system preference).
3. H1 on top of that seam: LESSONS block (renderLessons, lane-scoped, cited) + session memory digest + time line (timestamp, zone, elapsed since last message, only when >10 min or first turn) + session-end write-back (memory + lesson on failure) + nudge at loop boundary.
4. H3: context meter (inputs exist: prompt-estimate.mjs, window-policy.mjs, mark facts) and extend the existing compaction backstop (already wired at resident.mjs:2580-2600; missing from manual compact path) rather than rebuilding it.
5. Cipher's differentiator stays: DSH injects context but does not learn; our H1 loop (lessons + memory write-back + nudges) is the thing DSH does not have.
