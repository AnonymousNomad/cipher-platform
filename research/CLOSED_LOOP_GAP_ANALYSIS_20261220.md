# CLOSED-LOOP WORKSTATION GAP ANALYSIS (2026-12-20)

**Ask (owner, verbatim intent):** slash commands are needed ("every coding app has them, helps keep
things from getting congested"); pairing - he does not want to pair anything on his own equipment;
and: research what this project is missing versus MiniMax Code and similar apps to be a FULL
CLOSED-LOOP local AI assistant / coding / workstation app. "Victory loves preparation."

**Provenance.** OPENED = fetched and read this session. SEARCH-SNIPPET = search result only.
LOCAL = file on this machine. Sources:
- OPENED: github.com/MiniMax-AI/minimax-code raw README (v0.8.5, MIT first-party) - full command
  grammar, Bunny coordinator, architecture modules, technical report arXiv:2612.13801.
- OPENED (partial): betterclaw.io "Open-Source Coding Agents (2026)" (checked 3 Dec 2026, 11 agents).
- SEARCH-SNIPPET: same article's comparison rows (OpenCode, Pi, Codex CLI, Gemini CLI, Zed,
  OpenHands, Cline, Goose).
- LOCAL: D157 gap comparison (2026-12-19, live-product derived), PLATFORM_RESEARCH_ROUND14
  (MiniMax Code affordances, 2026-12-08), q08-harness-sync-gaps, AUDIT_20261220_TAKEOVER.

---

## 1. The reference product, measured

MiniMax Code v0.8.5 is an open-source agentic coding harness + local runtime: terminal TUI,
headless CLI (mcode exec / exec review), TypeScript & Python SDKs, ACP editor server (Zed,
JetBrains, Neovim), and the Bunny multi-workline coordinator. Its technical report frames three
efficiency layers: TOKEN efficiency (kill quadratic context re-reading), ATTENTION efficiency
(free the developer from multi-window supervision via asymmetric model coordination), LEVERAGE
efficiency (package proven workflows into reusable skills/plugins/Mini Apps). Claim: matches
Claude Code's frontier quality with 57% fewer tokens across 230 tasks / 8 harnesses.

**MCode's command grammar (OPENED):** /steer, /btw (side question from the last committed boundary
while a turn runs), /plan (+ Shift+Tab, Ctrl+O full view), /permission (ask/auto/full modes),
/review (audit local diffs), /goal (bounded token budgets), /tasks (background work up to 24 h),
/context, /compact, /fork, /rewind, /model, /mcp, /plugins, /settings, /status, /provider,
/advisor, /space [query|clear], /library (deliverable browser), /new-bunny, @file references,
Esc interrupt. Plus: PTC run_code (QuickJS WASM batched read/grep/glob/web_fetch, session
store/load, reusable scripts), retry budgets honoring Retry-After, stream recovery, repetition-loop
detection, output-budget retry, MCP OAuth + tool_search progressive disclosure (catalogs > 64
tools), Plugin V1 + lifecycle Hooks, headless Chrome run_script, recoverable trash-delete
guardrails, OS sandboxing, multimodal media budgeting, 4-protocol BYOK with multi-key rotation,
lightweight conversation mode, mcode init (generates AGENTS.md), agent-modules: context-manager,
mcp, permission, plugin-hooks, skills, goal, cron, background-task, runaway-guard,
system-reminder, session-report, conversation-contract.

## 2. Where Cipher already stands (LOCAL - D157 + audit + today's work)

Cipher is NOT a MiniMax Code clone; D157's verdict stands: a governed, local-first agent runtime
with a different centre of gravity. Present and verified: authority substrate (classes 0/1/2,
standing grants, revocation receipts, approval ledger holding the args actually executed, named
refusal classes), evidence + replay, dossier/role qualification (serving gate GREEN as of today,
commit f4a420f), subagents explore/worker/verifier (R1 closed, live-verified), DELEGATION MODE
cloud reviewer (D1/ASK live-verified), Computer Use (own implementation, live-verified by eye,
D156/D159), compaction (calibrated), thinking-inclusive output ceiling, Steer/Queue/SideChat/Fork/
Compact (D85/D86, live), voice LIVE (wake + PTT + Piper, measured), mission journal, identity
chain, egress guard (TCP/UDP NO-CALL VERIFIED), AppContainer sandbox, model lineup/roster/swap,
engine pulse, 180 capabilities / 161 routes, skills module, plugin manager (2 builtin), browser
capabilities, memory (402 records), goals (50), face (approved v6, two tabs).

**Cipher leads MCode on:** authority/evidence substrate, voice, Computer Use depth, dossier/role
qualification, governed refusals. **MCode leads on:** conversation surface rendering, the command
grammar, PTC token efficiency, MCP/plugin/hook ecosystem, headless/SDK/ACP surfaces, cron,
rewind, review surface, resilience instrumentation.

## 3. The landscape (SEARCH-SNIPPET, 11 agents checked 3 Dec 2026)

OpenCode (MIT, 230.8k stars - closest to Claude Code in terminal; auto-finds Ollama/LM Studio/
vLLM on default ports), Pi (MIT, 125.4k - smallest prompt for local models, llama.cpp router),
Codex CLI (Apache-2.0, 137.2k - strictest sandbox, network off by default), Gemini CLI (Apache-
2.0, 109.5k), Zed (GPL, 96.3k - whole editor, local via llama.cpp/LM Studio/Ollama), OpenHands
(MIT, 94.8k - Agent Canvas web app, LM Studio/Ollama/vLLM/SGLang), Cline (Apache-2.0, 72.0k -
VS Code/CLI/desktop, asks before EVERY edit and command, auto-approve optional), Goose (Apache-
2.0 - desktop+CLI, in-process or Ollama, Manual/Smart Approval modes), Kilo Code, Crush (FSL-1.1-
MIT - the source-available trap: competing-use barred until MIT after 2 years), + others.
License note for Cipher's own distribution: MCode first-party default is MIT; Cipher's licence
gate (master goal) already requires reading licence texts before redistribution - unchanged.

**Landscape patterns a closed-loop workstation converges on:** local-model auto-discovery;
permission presets (ask/auto/full/smart) instead of per-call friction; terminal-first surfaces;
diff/review as a first-class view; checkpoints/rewind; slash grammar; MCP for ecosystem;
background tasks with live progress; cost telemetry per turn.

## 4. What Cipher is MISSING to be a full closed loop (ranked by daily-use cost)

1. **Slash-command surface on the face** (owner confirmed needed). MCode's whole grammar exists;
   Cipher's face has none. Every coding app has it; it is the anti-congestion mechanism.
2. **Chat rendering + images** (D157 gap #1, still open): markdown/LaTeX/images in the transcript.
3. **Rewind** (/rewind equivalent): conversation AND files together, each affected file listed
   Restore/Delete/Skip, conflicts skipped (MCode finding 20, confirmed verbatim in round 14;
   rounds 5/6 called it "the missing affordance"). Not built.
4. **Terminal binding + review surface**: terminal_execute is SERVICE_TERMINAL_NOT_BOUND today -
   for a CODING workstation this is core. /review (audit local diffs) has no Cipher equivalent;
   approval cards show consequence, not diffs.
5. **PTC-style tool orchestration (run_code)**: batched read/grep/glob in a QuickJS WASM worker,
   filter large outputs locally, keep working commands and dead ends out of the prefix. This is
   MCode's TOKEN-efficiency pillar - and Cipher's own fit-battery evidence (B1/B3 failures on the
   resident E4B) says small models benefit most from tool-surface compression.
6. **Cron / scheduled tasks** (D157 gap #3; MCode agent-module 'cron'; product-side absent).
7. **MCP surface** (D157: "largest architectural hole"; MCode /mcp + OAuth + tool_search). Open
   protocol - buildable in-house per the owner's open-source-first rule; rank by daily cost says
   after the conversation-surface items.
8. **Hooks + plugin ecosystem import** (Cipher: plugins manager + 2 builtin, NO hooks; D157 gap #2
   MCode import path for skills/plugins/sessions).
9. **Bunny-style multi-workline coordinator** (Spaces / Assignments / deliverable library). The
   owner already asked for this 2026-12-10 (Cipher-native resident assistant inspired by Bunny
   mode): research/CIPHER_OVERSEER_DESIGN_20261210.md exists, NOT built. MCode open-sourced its
   own (SQLite ledger, segment compaction, read-only verifier subagents, /library).
10. **Headless CLI + SDK + ACP** (CI pipelines, editor integration via Agent Client Protocol,
    embedding in Node/Python). Ecosystem play - later, and only if the owner wants editors to
    reach INTO Cipher.
11. **Resilience polish**: repetition-loop detection, output-budget retry, stream recovery
    receipts, multi-key rotation, lightweight conversation mode, runaway guard, recoverable
    trash-delete guardrails, mcode-init-style project guidance generator (Cipher has doctrine/ +
    SOP corpus - a different approach, possibly sufficient).

**Not gaps (verified present):** permission presets exist in stronger form (authority classes +
standing grants); subagents exist (explore/worker/verifier, R1); side questions exist (Side Chat
- /btw's "during a running turn from the committed boundary" needs one verification pass, the
rest is parity); goals exist (50 on the face - token-budget binding to verify); context rot
management exists (window default derived, rot threshold stated); Advisor exists (DELEGATION
MODE, cloud tier - arguably better for cache preservation).

## 5. RECOMMENDATION A - the slash-command set (owner's ask)

Design rule: every command is a THIN BINDING to an existing route/capability plus a receipt; no
command invents new backend behaviour. Grouped, with status - binding status for EVERY command is
PROVEN in 5b below (the grouping here predates route verification; /new, /skills, /egress, /sandbox,
/context, /settings and /help are NEW or client-side per 5b).

BIND TONIGHT (routes exist - immediate anti-congestion):
  /status /engine /pulse        -> /api/status, /api/engine (exists)
  /model <name>                 -> roster/swap routes (exists; session-start cache law noted)
  /reasoning <level>            -> session-start only (finding 18: prefix cache binds Model + Reasoning)
  /compact                      -> manual Compact (exists, D86)
  /fork /side /new              -> conversation affordances (exist, D85)
  /steer /queue                 -> turn steering (exists)
  /approvals /grant /revoke     -> pending ledger + authority (exist)
  /delegate /tasks              -> delegation mode + subagent cards (exist)
  /memory /goals /skills /plugins -> memory, goals, skills, plugin manager (exist)
  /live /mic                    -> LIVE control (exists, D73)
  /egress /sandbox              -> egress guard, sandbox status (exist)
  /context                      -> context inspection (route exists; face panel small)
  /help                         -> command list + this doc's map
BUILD NEXT (each needs a surface first):
  /rewind                       -> needs rewind (gap 3)
  /review                       -> needs diff surface (gap 4)
  /terminal                     -> needs terminal binding (gap 4)
  /cron                         -> needs cron module (gap 6)
  /space /library               -> needs CIRA's surface + scheduler (R10; gap 9 = CIRA per section 9)
  /mcp                          -> needs the MCP surface (gap 7)
  /settings                     -> needs the settings surface (round-6 four clocks: load-time /
                                   session-start / per-turn / never) - R3/R5/R8 scope; the owner
                                   named settings explicitly alongside extensions (/plugins covers
                                   extensions today)
FACE MECHANICS: type '/' in the composer -> filtered command list (name + one-line purpose +
args hint); Esc dismisses; unknown command -> named refusal, never silent (the product's law);
every command writes a receipt row like every other governed act. Keyboard parity: the command
palette is the congestion kill - Enter sends, / opens grammar, @ references files (MCode parity).

### 5b. PROVEN BINDING MAP (2026-12-20, verified against 166 distinct /api path literals extracted from server.mjs, harness/local-routes.mjs and the cloud route tables - not a canonical route count: D157 counted 161 from server.mjs alone, and dynamic segments matched as prefixes)

EXISTING-ROUTE BINDINGS (20 commands - no new backend needed):
/status -> /api/status | /engine -> /api/engine | /pulse -> /api/engine (published TPS, D95)
/model -> /api/models, /api/model/select, /api/models/swap, /api/model/verify
/reasoning -> /api/thinking (session-start only - finding 18 cache law)
/compact -> /api/session/compact | /fork -> /api/session/fork | /side -> /api/session/side-chat
/steer + /queue -> /api/chat (delivery while a turn is live)
/approvals -> /api/pending | /grant -> /api/authority/grant | /revoke -> /api/authority/revoke
/delegate -> /api/delegation (+list/local/cancel/continuity)
/tasks -> /api/tasks + /api/subagents/* (spawn/send/wait/stop/output/status)
/memory -> /api/memory (+helix/recall/retract) | /goals -> /api/goals
/plugins -> /api/plugins (+install/trust/execute/scaffold)
/live -> /api/voice/live | /mic -> /api/audio/mode|listen|status

NEW (no route exists - scope with the named phase): /new (session create - R3 session management);
/skills (R5 skills catalog read path - harness/skills.mjs exists but NO route); /egress (egress
status surface - R8); /context (context inspection - R3/R4); /sandbox (sandbox status surface - R8);
/settings (settings surface - round-6 four clocks; R3/R5/R8; the owner named it explicitly).
CLIENT-SIDE (no backend): /help (command list).

AUTHORITY NOTE (CORRECTED 2026-12-20 after handler-level verification - the earlier blanket claim
"no command widens a class" was route-EXISTENCE-level only): bindings inherit each route's ACTUAL
guard. Three bound routes currently LACK requireOperator - the R8 open security item the plan already
records ("operator-intent routes (/api/authority/grant, /api/pending/decide and peers) lack
requireOperator"). /grant and /revoke therefore MUST NOT ship on the face until R8 closes the guard;
/approvals READ is safe (the projection withholds the args of a blocked action) but its DECIDE action
inherits the gap.

### 5c. PER-COMMAND AUTH VERIFICATION (handler bodies read, 2026-12-20)

Guard model (http-access.mjs + server.mjs:116): HttpAccess issues sessions with a ROLE - operator
(64-hex operator token, 12 h TTL) or guest (15 min TTL). opBody(req) = requireOperator(req) + body.
invokeOperatorApproved(capability) = workstation invocation through the Authority gate with operator
approval. readBody(req) = plain authenticated body, NO operator-role check.

OPERATOR-ONLY bindings (opBody / requireOperator / invokeOperatorApproved verified in the handler):
  /compact -> session/compact (opBody + invokeOperatorApproved)
  /fork -> session/fork (same) | /side -> session/side-chat (same)
  /plugins mutations -> plugins/install|scaffold|trust|execute (all opBody); list GET = auth read
  /live -> voice/live (GET requireOperator; POST opBody + invokeOperatorApproved)
  /mic -> audio/mode|listen (opBody + invokeOperatorApproved); audio/status|devices = auth reads
  /delegate -> delegation POST (invokeOperatorApproved delegate_create; local/cancel same family)
  /tasks (subagent) -> subagents/* (GET requireOperator; spawn/stop/send opBody). NOTE /api/tasks is
    a separate TODO list (auth readBody) - the command binds the SUBAGENT surface.
  /goals POST -> opBody (three kept-separate operator decisions: commands/verify/storage_approval);
    GET = auth read
  /model -> CORRECTED: binds /api/models/swap (opBody, OPERATOR). /api/model/select is a different
    flow: readBody, actor 'collaborator', confirm:true + acknowledge_license required - listed as
    the collaborator selection path, NOT the operator command.

AUTHENTICATED-NOT-OPERATOR bindings (readBody or plain reads - handler-verified):
  /status /engine /pulse -> status / engine GET (auth reads; engine carries the serving evidence)
  /steer /queue -> chat POST (auth readBody + delivery-mode enforcement: a message during a live
    turn MUST declare steer|queue or gets 409 DELIVERY_MODE_REQUIRED_WHILE_A_TURN_IS_LIVE)
  /reasoning -> thinking POST (auth readBody; single boolean key validated; 409 when unavailable)
  /memory -> memory GET/POST + retract (auth readBody - writes and retractions are NOT operator-
    gated today; design note: a guest session within its TTL could steer/reason/write memory; the
    face is the operator's own machine, but the table states it plainly)
  /approvals READ -> pending GET (auth read; args of a blocked action are WITHHOLed)
  /help -> client-side (no backend)

R8-GAP bindings (do NOT ship on the face until the guard closes):
  /grant -> authority/grant POST: readBody, NO requireOperator (validates capability/scope/note and
    REFUSES class-2 + non-standing scopes, but does not verify the caller's role)
  /revoke -> authority/revoke POST: same shape
  /approvals DECIDE -> pending/decide POST: readBody, NO requireOperator (typed error codes intact)

The permission-preset idea (ask/auto/full) narrows what a session may auto-allow; it never widens a
class and never substitutes for the missing operator guards - R8 closes those first.

## 6. RECOMMENDATION B - pairing (owner's ask)

What pairing IS (VERIFIED 2026-12-20 - src/pairing.mjs exists; both pairing contracts 25/25 green;
routes /api/pairing/offer GET+POST in server.mjs): pairing authenticates the TABLET/ANDROID
COMPANION app to the daemon. History: a measured defect (2026-12-05) had /api/pairing/offer draw
the operator's STANDING credential into a QR code - photographable, never expiring, never rotating.
The law that replaced it: a pairing code carries a SINGLE-USE, SHORT-LIVED grant (never a standing
credential), redeemed exactly once on /api/session/start, with NO oracle (unknown/expired/spent/
malformed collapse into one code). Wire compatibility is deliberate: the tablet deep link
cipher-pair://v1?a=<base64url address>&t=<value> POSTs the value as a Bearer to /api/session/start.
It exists for devices that are NOT this machine.
Owner's position: "I don't like having to pair anything on my own equipment." AGREED - and that is
already the architecture: his own machine is loopback + token auth, the trusted principal; pairing
is never required for his own equipment and never should be.
Recommendation: (1) NO pairing panel on the face - the D168 supersede disposition stands
(ui-pairing-state-visible becomes a retirement assertion; the routes stay covered by the passing
pairing-grant/pairing-port contracts). (2) The grant flow is BUILT and green (src/pairing.mjs; 25/25 contract tests, verified
2026-12-20) - keep it untouched for the day he explicitly connects the tablet companion;
device-scoped, short-lived, single-use, audited by the passing contracts.
(3) Nothing to build for daily use; the face stays clean. If the companion ever needs pairing, it
gets its own explicit, scoped flow - never a friction on his own gear.

## 7. Recommended build order (my call, correctable)

Phase 1 (this week's shape): slash-command surface (bindings that exist) + chat rendering/images.
  These two are the daily-use congestion killers and need no new backend.
Phase 2: rewind + terminal binding + /review diff surface (the coding-workstation core).
Phase 3: PTC-style run_code orchestration (token efficiency for the resident model) + cron.
Phase 4: MCP surface + hooks + import path.
Phase 5: Overseer/Bunny-style coordinator (design exists since 2026-12-10) + headless/ACP later.
Rationale: MCode's own report ranks attention efficiency and token efficiency as the two layers
that matter; the owner's word was "congested" - commands + rendering + rewind attack congestion
directly; the workstation core (terminal/review/PTC) makes it a CODING loop; ecosystem (MCP/
hooks/import) compounds last.

## 8. Not claimed / not done

This is research + recommendation, not implementation. No face change, no new module, no contract
disposition altered by this document (the slash-commands contract stays RETIRED per D168 until a
slash surface ships, then it retargets to it - the owner's decision converts the face-gap flag
into a confirmed build item). The /btw-during-running-turn and goal-token-budget parity checks are
named verification items, not findings. Landscape rows beyond the eight are SEARCH-SNIPPET only.

## 9. CORRECTION PASS (owner, 2026-12-20: "we already have our own Bunny thing called CIRA")

The owner corrected the framing: CIRA - Cipher's In-House Resident Assistant (design study v2,
research/CIRA_OPERATIONS_ASSISTANT_DESIGN_20261218.md, plan phase R10) IS the multi-workline
coordinator - its own separate harness, matters + ledgers, Gate/Sentinel pattern, switchable model
slot, Discord bot last. Item 9 of section 4 is therefore NOT an open idea; it is a planned product
the owner already named. The research stands as IDEAS THAT COMPLEMENT the blueprint, not mirrors of
it. Mapped against plans/2026-12-18-path-to-release.md (read in full this session):

- Item 1 (slash commands): R5 carries "commands"; the FACE grammar is the owner's new ask - build item.
- Item 2 (chat rendering + images): R3, already planned.
- Item 3 (rewind): NOT in R1-R11 - a genuine gap (rounds 5/6 called it "the missing affordance";
  MCode finding 20 confirmed verbatim). Candidate to add to R3.
- Item 4 (terminal binding + review): git-review plugin exists (installed); terminal_execute
  binding is not an R-phase deliverable - candidate for R4/R8 scope.
- Item 5 (PTC run_code orchestration): NOT in the plan - genuine new idea (token-efficiency pillar;
  Cipher's own fit-battery evidence says small resident models benefit most). Candidate for R11/R4.
- Item 6 (cron): post-release backlog per plan section 5 (owner pulls in or not); CIRA's wake loop
  needs a scheduler inside R10.
- Item 7 (MCP): R5, already planned.
- Item 8 (hooks): R5, already planned.
- Item 9 (Bunny-style coordinator): = CIRA / R10. CLOSED as an idea; it is a build phase.
- Item 10 (headless/SDK/ACP): post-release; plan section 6 makes Covert Coder an API client of
  Cipher, which the current local API serves.
- Item 11 (resilience polish): mostly not in the plan - candidate backlog (loop detection,
  output-budget retry, stream-recovery receipts, multi-key rotation, lightweight mode, runaway
  guard, trash guardrails).

**Plan-state corrections found while auditing (the plan's own table is stale in places):**
- R1 (subagents): the plan says NOT BUILT, but D129-D131 CLOSED the R1 gate live on 2026-12-18
  (neutral verifier + FAILED negative control, RUNNING-stop drain proven, guard live). Session-
  dispatch portion of R1's deliverable list still needs a verification pass.
- R4 (serving gate): the 9 RED contracts are GREEN as of today (commit f4a420f, D167) - R4's first
  deliverable is DONE. Remaining R4 items stand.
- R9 (Qwen4): the plan records "shard 1 SHA-256 MISMATCH" - RESOLVED 2026-12-19/20 (both shards
  MATCH publisher oids, D161); the b12969 engine candidate is FFI-proven (D163). What remains for
  Qwen4 is placement/throughput measurement (RAM-gated) and role qualification.
- Owner decision consequence (2026-12-20): NO qwen3.5-4b download - the cipher-forge tier stays
  MODEL_FILE_MISSING, so R6's "model-swap identity fix (cipher-forge on disk)" and R9's cipher-forge
  roster item need re-scoping around the owner's one-Qwen decision.
- "Cipher-Watchdog disabled" was ALREADY in the plan's known-unfinished list - my audit re-found a
  recorded item, not a new one.

The blueprint backlog inventory (everything designed-but-not-wired, with plan homes) is written
separately: research/BLUEPRINT_BACKLOG_20261220.md.
