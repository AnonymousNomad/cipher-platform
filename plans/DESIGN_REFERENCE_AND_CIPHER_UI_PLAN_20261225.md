# Design reference — MiniMax Code, ZCode, DeepSeek Harness → Cipher's setup surfaces

_2026-12-25 16:30. Operator supplied 4 photos of the MiniMax Code app (settings hub, main window, Usage & model, Plugins) and asked Cipher to be set up properly from how the comparators are designed. Rule for every Cipher change below: **the restored palette stays** (slate plate #13171b, silver ink #c8d0d8, violet #8f6cf8, cyan #39c5e6, mint, ok, warn; purple thinking card with green writing). Layout/content only — no re-theme._

## 1. MiniMax Code app — what the photos show

**Settings hub** (own page; "← Return to app", "Search settings…" box, left nav + right cards):
- Preferences: General, Features & recommendations, Advisor, Appearance, Voice, Keyboard shortcuts, Personalization, Browser, Computer Use
- Plugins: Plugins, Skills, MCP, Agents, Hooks
- Management: Usage & model, Storage, Connection, Account
- Coding: Code review, Worktree
- Archived: Archived tasks
- General page cards: **Mode** ("For coding — more detail and dev tools"), **Application** (Show in menu bar, Launch on startup, Keep awake, Language, Data directory), **Notifications** (Desktop notifications; Subagent and background task notifications), **Agent conversation settings** (Resume after quota reset…).

**Main window**:
- Left: conversation/task list.
- Centre: per-task header ("Optimize MiniMax Code app setup") with a change pill ("Edited 2 files +33", Undo / Review), transcript, composer "Ask anything…" with model selector (e.g. `DeepSeek-Flash-1214 max`).
- Bottom status line: `TTFT 4.4s · 167 token/s`, `3749M tok · Cache hit 94%`; session stats `2.28B tokens · 5078 requests · 129h22min`.
- Right panel with tabs: **Browser | Files | Mini App | More** — Files shows the workspace tree ("Select a file from the workspace tree").

**Usage & model** page: tabs "M Plan · In use" / "Custom model"; provider search; provider rows with counts (AMD Token Lab A — API keys 2 · Models 12 · Shown 12; Nvidia — Models 37 · Shown 37; Nvidia 2 — Models 33 · Shown 33; MiniMax (minimax.io) expanded → per-model rows with toggles: MiniMax-M2, M2.1, M2.5, M2.5-highspeed, M2.7, M2.7-highspeed, M3, M3.1-Flash, M4; Nvidia — Models 35 · Shown 35); buttons "+ Add provider", "Connect Codex OAuth".

**Plugins** page: tabs "All sources | Official | Personal"; search; cards with icon, name, **Built-in** badge, description and a toggle. Built-ins seen: Space (files in Space), Blender MCP, In-App Browser (open/inspect/interact/debug webpages + Mini Apps in the right panel), Canvas, Chrome DevTools MCP (Chrome automation, debugging, performance), Tencent CloudBase, Cloudflare, Codex, Computer Use (native desktop apps: click controls, select text, verify results), Context7 (version-specific library docs), 3D Design, Diagram Design, drawio.

## 2. ZCode (zai-org/ZCode) — design rules read from its DESIGN.md + README.en.md

- Desktop-first + web-compatible AI workspace; feel **calm, dense, operational**; design for long sessions, high information density, readable chat + tool output, keyboard-driven workflows, desktop/web parity, i18n, light/dark themes.
- Strict UI type scale (`text-ui-xl/lg/base/caption/sm/xs`) — no arbitrary font sizes; theme tokens in one styles.css; avoid oversized marketing spacing, playful gradients, bright full-surface brand fills.
- One `zcode` command: TUI by default, `--web` serves a local web UI (127.0.0.1, token for non-local), `--workspace`, `--port`; desktop = Electron dev; CLI distribution bundles TUI + Web + Agent; UI plugin development guide; settings via env (ZCODE_DATA_BASE_DIR, ZCODE_SERVER_WORKSPACE, ZCODE_BUILTIN_PROVIDER_CONFIG_FILE, ZCODE_DIST_BASE_URL).

## 3. DeepSeek Harness (local docs: cli-help.md, architecture.md)

- Everything is a plugin over the Cordis framework; a running dsh is a plugin tree composed at boot from ordered layers: profile → bundles → cordis.patch.yml → home patch → --patch overlays.
- Shipped profiles: **web**, **tui**, **headless**, **sdk**, **sdk-minimal**, **acp**; `dsh headless "task"` one-shot; `dsh web` browser app; `dsh plugin --profile <name>` manages plugins via pnpm into a profile; `--dump-config` prints the composed tree.
- Design lesson: explicit composable profiles + a plugin manager are the whole product surface.

## 4. Cipher today (checked 2026-12-25)

- Face (index.html): left column MISSION / CURRENT / ACTIVITY / AUTHORITY / LIVE; centre THINKING AND EXECUTION + composer; right rail tabs **STATUS | TERMINAL** (STATUS: ENGINE PULSE / MODEL IDENTITY / LIVE METRICS / APPROVAL / MEMORY SUBSTRATE / SUBAGENTS; TERMINAL: AGENT | YOURS). One composer. SETTINGS button opens settings.html.
- settings.html: single page, cards: MODELS (ModelScope/HF store with INSTALLED/STORE and MODELSCOPE/HUGGING FACE toggles), GET A MODEL, GET A MODEL FROM HUGGING FACE, ADVISOR (ON/OFF/REGULAR/WHEN ASKED), SUBAGENTS (on/off, concurrency, allowed roles, runtime), MCP SERVERS, STANDARD OPERATING PROCEDURES, LIFECYCLE HOOKS, CLOUD ENDPOINTS.
- No settings search; no left-nav settings hub; no Plugins / Skills / Agents / Hooks pages (cards only for subagents/MCP/SOP/hooks); no provider/model manager page with per-model toggles; no session/task list in the face; no right-panel FILES / BROWSER / MINI APP tabs; no TTFT/tok/s/cache-hit status line (LIVE METRICS card shows some of it).
- Capabilities already exist for most plugin cards: browser-dev (Playwright+Edge; console/network/DOM snapshot/eval/click/screenshot — verified live), computer_* + desktop_*, browser live-tab needs CDP bridge (NEEDS_CDP), MCP client, hooks, skills mount (reads ~/.agents/skills, C:\MiniMaxData\skills, ZCode/opencode roots with review gate), plugins + presets + trust, ModelScope + HF catalogues, exactly three cloud slots (NVIDIA, MiniMax, AMD).

## 5. Cipher design decisions (proposal, in the restored palette)

1. **Settings hub** — keep settings.html but restructure to a left-nav hub (same style as the face, slate + violet accents, box-lead card headings optional — no palette change): General · Advisor · Browser · Computer Use · Plugins (Plugins, Skills, MCP, Agents, Hooks) · Usage & model · Storage · Connection · Account? · Code review · Worktree · Archived. Only real surfaces; each card already exists or is a named slice. Add "Search settings…" (filters cards by text) and "← Return to app".
2. **Usage & model** — a provider/model manager: the three cloud slots (NVIDIA, MiniMax, AMD) + local roster; per-model list with enable toggles where the provider exposes a catalogue; ModelScope/HF remain the local-store path; usage counters (tokens, requests, session time, TTFT, tok/s, cache hit) from the existing metrics.
3. **Plugins page** — cards with icon/badge/description/toggle: Cipher's built-ins map to real capability sets: In-App Browser / Browser DevTools (browser-dev — extend to parity), Computer Use, Reverse Engineering (REA wiring first, native fallback — operator decision), Space/documents, 3D Design (asset3d), Diagram/Design?, Context7/docs?, MCP servers, plus Personal plug-ins from the plugin system with trust state. Official vs Personal tabs mirror Cipher's trusted built-ins vs operator-installed plugins.
4. **Right panel tabs** — STATUS | TERMINAL stay; add FILES (workspace tree + file view) and BROWSER (browser-dev page view / live tab via CDP) and later MINI APP. Same rail, same palette.
5. **Session/task list** — the face has no conversation list; the TUI has /history. A left session list (resume/fork/rename) is the session-library slice (PARKED backlog; competitive gap vs ZCode/DSH/MCode).
6. **Status line** — TTFT · tok/s · tokens · cache hit in the composer footer, fed from existing turn metrics.
7. **Profiles/headless parity (from DSH)** — Cipher has TUI/headless (`cipher -p --json`); add profile-like config layering and ACP/SDK later (backlog).

## 6. Order

Hardening + every-button audit (Lane 1, in progress) stays first. Then UI structure in the restored palette (this doc) and/or CIRA (Bunny-equivalent) — operator to pick the next lane.

## 8. Operator reply (2026-12-25 16:33, ask_5d22fee10539341621044de5)

- **Next lane after hardening = UI structure in my palette.** Operator: "I give you permission to organize stuff how you want as long as you keep my same colour palette". Design decisions in this doc are delegated to me; palette stays exactly as restored.
- **Colour semantics are binding**: "all my different colours in this app need to represent something." Every colour in the face must carry a fixed meaning (e.g. activity colours: idle dim, working cyan, replying violet, tool copper, searching mint, debugging warn, error bad — as already wired in pulse.js + design-instrument.css data-activity rules).
- **EKG heartbeat, top-right, always visible**: "My EKG heartbeat in the top right is just there so I can look at the screen and know that nothing frozen and I can look at the screen and tell exactly what the model is doing." Matches the 2026-12-25 research note (verbatim there): TALK/PLAN = heartbeat strip; BUILD = translucent glowing orb that spins at the measured token rate; colour = activity; the pulse law stands (flat at idle, a beat is an event never a clock, colour names what the model is doing).
- Current state: the EKG (#cc-ecg-svg) sits inside the ENGINE PULSE card in the right-rail STATUS tab; the top bar (.top-right) currently holds ENGINE chip | OPERATOR pill | SETTINGS. The slice-4 build must put the indicator where it is always in view (top-right — header chip and/or the merged RESOURCES card) without moving colours off the restored palette.
- Hardening lane (Lane 1) remains in progress first; then UI structure (this doc + slice 4/5/6).

## 9. Operator follow-up (2026-12-25 16:29): growing right sidebar, resource bar, why-is-this-running

- **Right sidebar grows with the session** (modelled on MiniMax Code): not there at first; as a session deepens it appears and shows background subagents, tasks and deliverables. Design decision (mine, per operator delegation):
  - Right rail keeps STATUS | TERMINAL; add a **WORK** tab that only APPEARS (hidden when empty) once the session has running/complete subagents, background jobs, or deliverables — so the rail "grows" with depth instead of showing permanent empty chrome.
  - WORK contains: SUBAGENTS (role, objective, status, elapsed, output link), BACKGROUND JOBS (job_list: status, exit code, log), DELIVERABLES (files/artifacts produced this session with the goal/mission link).
  - Counts show on the tab label (e.g. WORK · 2). It collapses to nothing when the session has no such items.
- **Resource bar** must exist somewhere: RAM, VRAM, CPU, memory/storage, context window + fit badge (the slice-4 merged RESOURCES card: ENGINE PULSE + MODEL IDENTITY + LIVE METRICS + memory/storage). All in the restored palette; EKG stays top-right.
- **why_is_this_running is INSTALLED in Cipher**: capability `why_is_this_running` (class 0, read-only) in src/capabilities/why-running.mjs — given a pid, port or name it answers what the process is (image, cmdline, start time, parent, listening ports) and whether Cipher started it (ownership receipts), with secret redaction; registered in workstation/index.mjs, hinted in resident ARG_HINTS ({"port":8741}), included in the code and general task profiles, tested by tests/why-running.test.mjs. Model tool (not a face button).


## 10. Typography carries meaning (operator idea, 2026-12-25)

Operator: instead of colour alone, **different kinds of words get different style/font** ("different fonts, different styles to represent different things"). Rule: colour meaning stays; type adds a second channel. Families confirmed present on Windows: **Bahnschrift** (DIN-like variable), **Segoe UI**, **Cascadia Mono** (Windows 11/Terminal; fallback Consolas), **Consolas**.

Proposed type roles (to build in C2; screenshot for sign-off):
- **Long-form reading (Cipher's words, transcript prose)** → Segoe UI (most readable at 12px on dark).
- **Instrument chrome (labels, eyebrows, tabs, buttons, card titles)** → Bahnschrift semi-bold, letter-spaced (the instrument voice).
- **Operator's own words** → keep the speaker colour (green name) and set the text in Segoe UI with slight weight difference (or italic where available) so a turn reads as "human said vs model said" by type as well as colour.
- **Reasoning (thinking card)** → Cascadia Mono / Consolas, green on the purple card (already mono).
- **Machine facts (paths, ids, counts, token stats, code)** → Cascadia Mono / Consolas (already --mono).
- Body ink is now smoke-grey #98a2ac (not white; near-white removed from text), so long reading is softer.


## 11. Settings → PROJECTS — the terminal-tree page (operator idea, 2026-12-25)

Operator: "a complete Linux diagram of all your projects ... laid out like a terminal file with the name of the project at the top and the directories and subfolders all properly aligned ... an easy way to look at your projects overall that you've worked on inside Cipher platform."

**Data (verified live 2026-12-25):** GET /api/projects → commissioned true, 30 projects (schema cipher-projects-response/1; fields: project_id, name, path, aliases, status, type, techs, build_systems, manifests, git {repo, branch, head, dirty}, readme, agents, docs, ci, tests, languages, last_modified, last_commit_at/subject; summary {projects 30, repositories 28, dirty 6, ahead 1, relationships 3}); GET /api/projects/detail?q=name → project + suggestions; GET /api/projects?q= filters. Mesh PROJECT_INDEX (C:\\NomadicLabs\\WorkerHarness) has 127 name/path entries as a wider index. A bounded per-project subfolder listing needs one small read-only operator route (e.g. GET /api/projects/tree?q=<name>&depth=1, operator-only, path containment via the assignment registry).

**Design (my call, in the restored palette, mono type):**
- Left pane: a terminal file tree. Root line `~/cipher/platform` then every project as a branch with box-drawing lines (`├──`, `└──`, `│`), sorted A→Z; clicking a project expands one level of its top-level directories (folders only, bounded), indented with the same branch glyphs. Right-aligned mono columns per project row: git branch, dirty marker, language, last modified.
- Right pane: the selected project's "file card": name at the top in a box-lead (`┌─[ PROJECT ]─[name]`), then path, status, type/techs, build systems, git branch/head/dirty, last commit, languages, README/AGENTS presence — from /api/projects + /api/projects/detail.
- Search box filters via /api/projects?q=; honest empty state when not commissioned (button: START COMMISSIONING → /api/commission/start, operator action).
- Colours: palette only — names in smoke ink, branch lines violet/cyan, status ok/warn/bad, box-lead pink; no new hues.
- Type roles: tree and facts in Cascadia Mono/Consolas; panel labels/titles in Bahnschrift (per §10).

## 12. The Parrot OS box-line language across the face (operator, 2026-12-25)

Operator: "did you ask the advisor about the PARROT OS terminal Debian client theme with the box lines and how to make sure ours carries that in the conversation and the design" — yes, raised with the advisor (two on-demand calls; its replies were compliance checklists, not a design counter-proposal). Carry the box-line structure through, in the restored palette only:
- **Conversation**: done in tree — box-lead `┌─[operator@cipher]─[~]` / `└──╼ $` lines, speaker colours (op green name/pink words; model blue name/green words), continuous left rails (op pink / model cyan) along each block.
- **Cards** (face + settings): re-introduce box-lead headings `┌─[ TITLE ]─[ route ]────` with a `└─` foot in `--pink`/`--violet` — layout/decoration only, no palette swap, no colour remap of existing text.
- **Settings hub sections**: each section card keeps the same box lead; the left nav is plain (no boxes).
- **Projects page**: the tree itself is the box-line showpiece (§11).
- **Terminal panel**: AGENT run blocks already box-led (`┌─[terminal]─[cwd]── exit N`); YOURS prompt is the Parrot two-line prompt.
- Rule: every box line is a palette token (pink/violet/cyan/line), never a new colour; colour keeps its meaning (activity, speaker, status).


## 13. Landed status (2026-12-25 evening)

- **§11 Settings -> PROJECTS: BUILT and live-verified.** Left pane is the terminal tree (`cipher@field-unit:~/projects $ tree --projects`, branches ├──/└──, expandable dirs via GET /api/projects/tree?q=&path=, aligned mono columns branch/dirty-lang-date); right pane is the project file card. Settings is now a left-nav hub (8 sections, search, hash route). Evidence: evidence/face-20261225/settings-projects.png.
- **§12 box lines: BUILT.** Card box-lead headings + └─ foot in the card edge colour (--edge = violet/cyan/copper, fallback mute); transcript blocks are closed boxes with a continuous rail on the glyph stem column, └─ foot, and a lead/body split for wrapped/markdown text. Evidence: evidence/face-20261225/boxlines-transcript.png, theme-boxlead.png.
- **Speaker colours CORRECTED by operator:** operator = green name + pink words; model = blue name + blue rail + **violet words** (--violet #8f6cf8, the sidebar-bar purple; replaced the earlier green); chrome stays smoke-grey ink.
- **Top-right heartbeat: BUILT** (#cc-hb-svg in .top-right before ENGINE, same pulse truth layer, same activity colours). Evidence: top-heartbeat.png.
- **Still open in C2:** merged RESOURCES card (RAM/VRAM/CPU/storage/context/fit) + BUILD activity orb, WORK tab (appears with subagents/jobs/deliverables), right-panel FILES/BROWSER tabs, Usage & model page, Plugins page, session list, status line, typography roles.


---

## [2026-12-25 19:12] Operator decision: NO WORK TAB — keep the layout as it is (opencode-style modes)
- Operator: "don't make a work tab — I only have a local tab and a cloud tab; keep everything like opencode has got, how we already got it; the toggle switch down at the bottom goes from plan/chat to work — that's the mode instead of having different tabs; keep it how it is."
- Binding: the top-level nav stays **01 LOCAL | 02 CLOUD** (+ SETTINGS button). The active mode is the bottom composer toggle **TALK | PLAN | BUILD** (never a tab). The planned right-rail **WORK tab** (design doc §9 / closure audit C2 list) is WITHDRAWN and must not be built. Right rail keeps STATUS | TERMINAL.
