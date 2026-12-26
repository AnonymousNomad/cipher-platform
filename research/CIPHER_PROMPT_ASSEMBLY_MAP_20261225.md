# Cipher prompt assembly map — 2026-12-25

Read-only trace of `E:\pc-manager` (source of truth), for H1 (learning loop) and H3 (context engine) in `E:\cipher-platform\plans\HARNESS_CARRY_THE_LOAD_20261225.md` §2–4. Every claim is `file:line` relative to `E:\pc-manager\src`.

## 1. Entry point and call graph

- `POST /api/chat` — `server.mjs:1845`; `validateChatRequest` `server.mjs:1849`; steer/queue gate `deliverForTurn` `server.mjs:1855`; `handleMessage(message, {executionTrace, turnToken, chatMode, signal})` `server.mjs:1889` (queued turns `server.mjs:1920`).
- `handleMessage` — `router.mjs:1263` opens a turn (`turnState.open`), runs `handleMessageInner` `router.mjs:1157` inside `withExecutionTraceContext`; closes turn, builds mark, writes provenance memory `router.mjs:1346`, pending question `router.mjs:1379-1381`, `appendChatTurn` `router.mjs:1385` → `session.mjs:12`.
- `handleMessageInner`: chat mode `normalizeChatMode` / `chatModeContext` `router.mjs:1163-1164` (`chat-mode.mjs:17,35`); named-capability branch `router.mjs:1183-1192`; deterministic `INTENTS` only in build mode `router.mjs:1195`; certified-engine gate `admitCertifiedEngine` `router.mjs:1229,1092`; free-form → `residentWithDelegation` `router.mjs:1243,46` → `runWithDelegation` `harness/delegation-turn.mjs:185` → `residentTurn` `resident.mjs:1645` → `residentTurnInner` `resident.mjs:1664`.
- `residentTurnInner`: `UserPromptSubmit` hook may block or append `[OPERATOR PROCEDURE]` to user text `resident.mjs:1667-1683`; `buildProjection` `resident.mjs:1769` (def `921`); system prompt `resident.mjs:1813-1821`; `messages = [system, ...history, user raw]` `resident.mjs:1823-1827`; loop: calibration/estimate `2469-2489`, cold 1-token count only if uncalibrated and ≥ checkpoint `2516-2560`, compaction `2580-2600`, fit loop `2601-2718`, reply ceiling `2750-2756`, model call `2805`.
- Engine: `providerChat` `engine/provider.mjs:34` → `covert-client.chat` `engine/covert-client.mjs:625` → `chatB5` `376` → `POST /v1/chat` `493`. `chatB5` prepends `personalityPrompt()` only if no system message exists `428-430` (never on the resident path); when thinking is on it appends a "Reason about the task briefly…" suffix to the first system message `434-438` (`thinking.mjs:3-8`, default false).
- Per round the loop appends assistant replies and `TOOL RESULT (tool): JSON` user messages (`resident.mjs:1706`, `compactEnvelope` `1524-1575`, `MAX_RESULT_CHARS=4000` `704`); steers as `OPERATOR STEER:` `2417`; advisor verdict `1837`; correction/nudge user messages throughout the loop.

## 2. Blocks injected into the prompt

### System message (one message, parts joined with blank line, `resident.mjs:1813-1827`)

| # | Block | Built at | Cap / truncation | Changes per turn? |
|---|-------|----------|------------------|-------------------|
| 1 | `### THE DEVELOPER'S WAY` (verbatim doctrine) | `doctrine/developer-way.mjs:70-77` (text `32-66`) | none | stable, except 2 variants via `needsTool` suffix `:71-75` |
| 2 | Personality contract | `identity.mjs:162` → `:141-160` | none | stable (from `identity/personality.json`) |
| 3 | Operating profile | `operating-profile.mjs:23-27` | 1 line | stable |
| 4 | `ctx.projection.text` | `resident.mjs:921-1380` + `resident-projection.mjs:181-247` | `renderBlock` clips each JSON line at 1200 chars compact (`resident-projection.mjs:88-96`); identity payload 3200 (`:120`) | **mostly changes every turn** — see sub-blocks below |
| 5 | `### CONVERSATION CONTEXT` boundary note | `resident.mjs:1814, 873-880` | 4 lines | only when history non-empty |
| 6 | `### TOOL PROTOCOL (binding)` | `resident.mjs:83-140` | maxTools 4 normal / 8 mission / 12 GUI (`resident.mjs:1723,1727-1728`) | 2 variants by `needsTool`, budget by mode |
| 7 | `### MODE: TALK/PLAN` | `chat-mode.mjs:47-73`; `resident.mjs:1816-1817` | none | mode-dependent (absent in build) |
| 8 | `### ESCALATION (binding)` | `models/escalation.mjs:119-135` | none | stable |
| 9 | `missionProtocol` + mission workspace | `resident.mjs:531-547, 1819-1821` | none | mission mode only |

Projection sub-blocks, in rendered order (`buildResidentProjection` `resident-projection.mjs:181-247`), with injection done in `buildProjection` via `replace('\n### TRUTH PRECEDENCE', …)`:
- `RUNTIME IDENTITY` `resident-projection.mjs:186-198` — includes `generated_at: nowIso()` `:193`: **new every turn**.
- `IDENTITY IN FORCE` `:130-168, 201` — stable unless identity chain changes.
- `MACHINE STATE` `:210` (built `resident.mjs:1143-1154`) — `measured_at` `:1152`, free RAM/uptime: **new every turn**. Skipped when `minimalPrompt` (`resident.mjs:1131`; `resident-projection.mjs:204-225`).
- `PROJECT STATE` `:212` (all registered projects, 8-char SHA, owner `resident.mjs:1158-1175`); `MISSION/TASK STATE` `:215` (open tasks slice 5, 100 chars `resident.mjs:1005`); `CAPABILITIES` count/classes `:219-221`; `AUTHORITY / PERMISSIONS` + grants `:223`.
- `MEMORY` snippets `:227-233` — `memory.retrieve(message, 4)`, each sliced 160 chars (`resident.mjs:1006`; lean: 2 `1190`): **changes with the message**; absent when retrieval returns nothing or minimal.
- `TOOLS FOR THIS TASK` (`taskPlan.tool_block`) + `TASK CONTEXT` (`context_block`, omitted when minimal): injected `resident.mjs:1202-1216`; built `task-context.mjs:646-760, 771-800` from `classifyTask` `:408`, `classifyToolNeed` `:622`, `selectCapabilities` `:498` (hint descriptions 52 chars `resident.mjs:988`): **changes with the message**.
- `STANDARD OPERATING PROCEDURES` — `matchSops`/`renderSops` (`sops.mjs:135,152`), injected `resident.mjs:1218-1227`; caps 3 SOPs, 1500-char body, 4000 total (`sops.mjs:29-32`); files under `CIPHER_HOME/sops` (`:35`): **changes with the message**.
- `CIPHER HOME` + directory listing (≤24 entries `resident.mjs:1247-1258`), injected `:1275-1285`: mostly stable.
- `TRUTH PRECEDENCE` `resident-projection.mjs:236-242` (scoped variant when minimal).
- Trailing optional blocks appended after truth precedence: `PROJECT REGISTRY` (projects slice 8, initiative slice 5 `resident.mjs:1293-1318`), `COLLABORATOR WORK ASSESSMENT` `:1321-1341`, `MODEL / ROUTE PROFILE` `:1344-1366` — only when `projectionSectionsFor` wants them (`task-context.mjs:478-495`), not lean/mission/minimal.

### Messages after the system prompt
- History: `boundedHistory(turns, raw, 3)` `resident.mjs:822-864`; `turns` = `affordanceHistory(4)` from `conversation-affordances.mjs:649-671` (synced from `state/chat-session.jsonl`), passed at `router.mjs:52`. Drops observation-shaped replies, quote-contaminated replies, and older turns with <0.2 token overlap; keeps last 3 pairs; slices user ≤2000 / assistant ≤4000 (`resident.mjs:855-858`). **Changes per turn.**
- Current user message `resident.mjs:1826` (hooks may append `[OPERATOR PROCEDURE]` `1682`).
- In-loop appends as listed in §1; tool-result envelope caps: result payload 4000 chars (`704, 1573`), detail 600, failure detail 160, args 8000 (`705`).

**Prefix-stability verdict: NOT prefix-stable across turns.** Parts 1–2 are stable, then `RUNTIME IDENTITY.generated_at` (`resident-projection.mjs:193`) and `MACHINE STATE.measured_at` (`resident.mjs:1152`) change every turn, and tool block, context block, memory snippets, SOPs, `needsTool`/mode variants and history-boundary presence key off the message. Within one turn's tool rounds the system message is fixed.

## 3. Absent versus H1/H3

- **Lessons in prompts: ABSENT.** `delegation/memory-lessons.mjs` exists (`recordLesson:64`, `lessonsFor:93`, `renderLessons:108`; lane files `<home>/state/lessons/<lane>.jsonl` `:32-40`; law 3 forbids hidden system preference `:12-16`). Only caller is `delegation/broker.mjs:780` on a completed delegated task's `what_learned_attempt`; `lessonsFor`/`renderLessons` have zero callers in `src`.
- **Session-start memory digest: ABSENT.** Only per-turn query retrieval `memory.retrieve(message, 4)` (`memory.mjs:335-364`) in `buildProjection` (`resident.mjs:1006`).
- **Session-end write-back: ABSENT.** `handleMessage` writes one `record_class:'provenance'` record (`router.mjs:1346-1379`), which `retrieve` excludes (`memory.mjs:343`); `appendChatTurn` is UI continuity only.
- **Periodic/lesson nudge: ABSENT.**
- **Scratchpad per-step note: ABSENT (automatic).** Capabilities exist (`workstation/index.mjs:279-283`; `caps/scratchpad.mjs:1-95`, 256 KB cap `:9`), hinted at `resident.mjs:656`, shown only in the `files` profile (`task-context.mjs:78-113`, scratchpad `:99-102`) not `general` (`:230 ff.`); never auto-written and never injected into the prompt.
- **Deterministic post-compaction backstop: PRESENT (in-turn only; plan gap #6 is stale).** `compaction-adapter.mjs:95-311` (`COMPACTION_BACKSTOP_MARKER:35`, `collectCompactionBackstopState:218`, `buildCompactionBackstop:248`, `appendCompactionBackstop:307`); `compactResidentMessages` appends it only when stage 1 archived something `:424-455`; wired at `resident.mjs:2580-2600`. It is in-memory for the current turn and is lost next turn; the manual compact path (`conversation-affordances.mjs:606` → `session-affordances.mjs:147`, stage 1 only) does not append it.
- **Time/date injection: ABSENT as a block.** Only projection timestamps `generated_at` (`resident-projection.mjs:193`) and `measured_at` (`resident.mjs:1152`, `resident-projection.mjs:31`).
- **Context meter: ABSENT** (no meter/badge/remaining-token field in `src`). Existing inputs: `estimatePrompt`/calibration (`prompt-estimate.mjs:44-111`), `effectiveWindowPolicy` (`window-policy.mjs:50-80`: usable/checkpoint/rot), turn data `estimated_prompt_tokens`/`prompt_estimate` (`resident.mjs:2871-2889`), mark facts (`mark.mjs:44-100`), scoreboard (`harness/scoreboard.mjs:34`; `GET /api/harness/scoreboard` `server.mjs:1709`).

## 4. Concrete insertion points

**H1**
- Lessons → prompt: `resident.mjs:1218-1227` (after SOP block, before `TRUTH PRECEDENCE`), calling `renderLessons({home: CIPHER_HOME, lane})` (`memory-lessons.mjs:108`); keep provenance labels per law 3; lane from project/task class.
- Memory digest: new digest function beside `retrieve` (`memory.mjs:335`); inject at `resident.mjs:1005-1006` (or `resident-projection.mjs:227-233`); cache per session for prefix stability.
- Session-end write-back: `router.mjs:1346-1395` (post-turn block that already owns provenance + `appendChatTurn`) or `resident.mjs:2000-2060` `finish()` (has failure/toolCalls/claim_rejection) → `memory.addMemory` (`memory.mjs:117`) and `recordLesson` (`memory-lessons.mjs:64`) with a real cite (run/trace id).
- Lesson nudge: loop boundary before the next model call, beside steer insertion `resident.mjs:2410-2420`.

**H3**
- Prefix-stable prompt: freeze static parts at `resident.mjs:1813-1821`; move `generated_at`/`measured_at` (`resident-projection.mjs:193`, `resident.mjs:1152`) and message-keyed blocks (`1006, 1202-1227`) out of message 0 into a trailing per-turn context message; include the thinking suffix (`covert-client.mjs:434-438`) in the cached prefix.
- Task-scoped projection: extend `TASK_PROFILES`/`selectCapabilities`/`buildTaskPlan` (`task-context.mjs:28,498,771`), called at `resident.mjs:1025`.
- Compaction backstops: already wired at `resident.mjs:2580-2600`; additionally call `appendCompactionBackstop` (`compaction-adapter.mjs:307`) from manual compact (`conversation-affordances.mjs:606`) and persist the backstop into session continuity (`affordanceHistory` `conversation-affordances.mjs:649`).
- Context meter: compute where estimate and policy meet (`resident.mjs:2466-2490, 2607, 2733`); expose in turn data `2871-2889` / `mark.mjs:44`.
- Scratchpad step note: loop boundary `resident.mjs:2400-2420` → append via scratchpad cap (`workstation/index.mjs:282` → `caps/scratchpad.mjs:76`); load latest note at `resident.mjs:1006` area.

## 5. Open questions / risks

1. Does the certified Covert Engine reuse a KV prefix cache across `/v1/chat` calls? Without it, a prefix-stable prompt buys nothing; verify engine-side before committing H3 layout.
2. Lesson law 3 (`memory-lessons.mjs:12-16`) forbids lessons as a hidden system preference; injection must be labelled provenance text, and lane selection (per-lane JSONL files) needs a task-class/project → lane mapping.
3. The fit loop treats message 0 (system) as the protected prefix and never trims it (`resident.mjs:2615-2718`; `compaction-adapter.mjs:41-49`); adding lessons/digest to the system message makes them untrimmable on an 8192 window (live depth already ~3,200 est. tokens, `window-policy.mjs:15-22`).
4. Backstop exists but is in-turn only and missing from manual compact; plan gap #6 should be re-checked with the operator rather than rebuilt.
5. 198 REGISTRY capabilities (`workstation/index.mjs:105` ff., 198 `desc:` entries; `listCapabilities` `:828` adds dynamic MCP) plus `selectCapabilities` auto-adding every `mcp__*` tool (`task-context.mjs:512`) makes the tool block change whenever MCP servers connect/disconnect — another prefix-stability leak.
