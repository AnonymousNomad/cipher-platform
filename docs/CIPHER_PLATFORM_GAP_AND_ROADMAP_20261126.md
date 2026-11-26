# CIPHER PLATFORM - REVERIFIED GAP ANALYSIS & BUILD ORDER
**Date:** 2026-11-26 . **Owner:** minimax (Worker Mesh, pc-manager ACTIVE) . **Status:** DESIGN FOR OPERATOR REVIEW

> The 2026-11-07/11-09 gap documents are **stale in both directions**: they call
> GOAL MODE missing (it exists - `src/goals.mjs`, 39,967 B, with routes and
> tests) and they call metacognition and the marketplace "BUILT" (neither
> exists in `src/`). Every row below was **re-verified against HEAD
> `b88b074`**, not quoted from a document. Where a row is a doc claim that did
> not survive verification, it says so.

**Evidence vocabulary:** `VERIFIED` (read in source / measured live) .
`INFERRED` (reasoned from verified parts) . `ASSUMED` . `NOT_TESTED` .
`BLOCKED`.

---

## 1. The comparison you asked for - Cipher vs MiniMax Code vs ZCode

| Capability | MiniMax Code (this app) | ZCode (the prior CLI lane) | **Cipher at HEAD (re-verified)** | Verdict |
|---|---|---|---|---|
| Durable goal + bounded autonomous execution | goal object, budget, resume | long lanes, checkpoints | `src/goals.mjs` **EXISTS** - routes, goal bus events, `goals.test.mjs`, `goals-verifier.test.mjs` | **EXTEND**, not NEW. Bind plan-of-record + blocker ledger into it. |
| Plan -> **operator approval** -> execute | plan mode before any action | operator-GO directives | `src/plan/` **ABSENT**; `goals.mjs` contains **no plan concept** (grep: one comment) | **THE #1 GAP.** Everything else hangs off it. |
| Clarifying questions before work | `ask_user` questionnaire panel | - | `src/pending.mjs` **EXISTS** (question + approval states) | EXTEND - surface in the UI, budget the questions. |
| Todos bound to evidence | todo board | staged-commit discipline | `src/tasks.mjs` **EXISTS** (thin, 1,346 B); deck board PARTIAL | EXTEND small. |
| **Advisor** - consult a stronger model | `advisor` tool | - | **ABSENT** | **NEW - and it IS the DSH integration.** |
| Self-improvement over time | memory v2 + skills | skill library | `src/memory/`, `src/workshop/` (recipes/registry/resolver/telemetry), `src/delegation/memory-lessons.mjs` (**landed today**) | The substrate exists; **the glue is missing** (S4.4). |
| True live model state | streamed deltas | - | **`src/engine/turn-state.mjs` - landed today (`b88b074`).** `/api/turn`, `/api/engine` -> `turns:{live,phase}`, SSE hello carries the snapshot | **EXISTS - first-party, ahead of both.** |
| Governed autonomy | skill/permission presets | - | Authority tiers, Resource Admission, assignment ledger, receipts, R10 blocker machine | **THE MOAT. Neither has it.** |
| Engine identity proof | - | - | `CIPHER-03`: the **running process image** is hashed against a pinned certified artifact | **THE MOAT. Neither has it.** |
| Sub-agents | session dispatch, fork, concurrency cap | - | `src/delegation/` (9 files, 157 KB): broker, claw, dsh, opencode, specialist, local-helper, mission-dispatch | **EXTEND** - external children stay refused until a qualified OS sandbox exists (correct). |
| Extension/plugin ecosystem | marketplace + app connectors | - | `src/plugins/` **EXISTS** (manager + 3 builtins + `presets.json`); `src/workshop/` **EXISTS** | EXTEND - signed catalogs, then the marketplace surface. |
| MCP client | native | - | **ABSENT** (grep: no `mcp_client` / `modelcontextprotocol`) | **NEW (A13)** - the integration boundary. |
| Scheduled / background work | cron | - | Resource Admission + SSE | NEW - daemon-side job objects (small). |
| Paired node (phone/Edge contributes camera/screen/voice) | - | - | requirement records only; **no implementation** | **NEW** - this is your Edge companion (S4.6). |

**What Cipher has that neither of them has:** governed autonomy with
per-capability authority tiers, byte-hash proof of which engine answered,
hash-chained receipts, the R10 blocker state machine enforced structurally
(not as prose), and full function with the network unplugged on a 6 GB GPU.

**What Cipher should copy from them:** the *plan-approval gate* (MiniMax),
the *lane/checkpoint discipline* (ZCode), the *advisor seat* (MiniMax) - and
nothing from their trust models.

---

## 2. Grok Bot & Muse - parity, our own design, and the refusals

Both were researched on 2026-11-06 (`OPENCLAW_GROK_MUSE_RESEARCH_20261106.md`).
Re-read; the mapping still holds. **We take the UX patterns and refuse the
substrate.**

| Their capability | What it actually is | **Our version** | Verdict |
|---|---|---|---|
| **Grok Bot** - always-on cloud computer per bot | each bot owns a cloud VM | **Background job objects** under Resource Admission, running **on your machine** | REJECT the cloud; adopt the autonomy |
| **Grok Bot** - works without clean APIs | signs into email/calendar/Slack | **CDP live-tab** channel (already a designed Tier-2 gap) | ADOPT - local, governed, no credential scraping |
| **Grok Bot** - bots coordinate, only pull you in for judgment calls | inter-bot threads | **Worker Mesh + delegation broker** - already ours, stronger | VALIDATES - adopt the *UX*, not a second mesh |
| **Grok Bot** - **demonstration -> saved routine, takes your corrections, runs it next time** | learned routines | **Correction ledger -> recipe promotion with receipts** (S4.4) | **ADOPT - this is your "getting better as they go"** |
| **Muse** - separate **Sentinel** approval agent | a second isolated agent must approve | **The plan IS the sentinel.** Approval is structural (a gate on a plan-of-record), never a prompt | ADOPT the *bar*, already stronger |
| **Muse** - long-term goals become plans; "forget X" | goal memory | **Goal store (exists) + explicit operator forget with receipt** | ADOPT |
| **Muse** - per-app granular permissions (read-only vs send-on-behalf) | per-app picker | **Authority tiers already exist - expose them per capability in the UI** | ADOPT (small, high value) |
| **Muse** - audit trail of what it has done **and plans to do** | full audit | execution traces + receipts exist; **the plan-of-record closes the "plans to do" half** | ADOPT via S4.1 |
| **Muse / Grok** - agent card / payments | Stripe agent cards | - | **REJECT.** Payments are out of scope and unauthorized. |
| **Muse / Grok** - dedicated cloud VM, confidential VM | cloud isolation | **Local secret store; loopback bind** | KEEP local - that is the differentiator |
| **OpenClaw** - skills-as-procedures + marketplace | ClawHub | **Workshop registry -> signed, health-checked Skill-Pack** | ADOPT the format, keep our stricter trust |
| **OpenClaw** - `security audit` drift command | config-drift audit | **A `security-audit` command over Authority/Admission/config drift** | ADOPT (cheap, high trust) |
| **OpenClaw** - mobile nodes pairing (camera/screen/voice) | paired nodes | **Our Edge companion as a paired node** (S4.6) | VALIDATES the shape |

**The one-line version:** Grok and Muse both sell *autonomy with a gate*.
Cipher already owns the gate - Authority, Admission, the assignment ledger,
receipts. What we do **not** have is the thing the gate protects: a **plan the
operator approved before the work started**. That is the missing half, and it
is the same missing half as S1's #1 gap. One build closes both.

---

## 3. The cache-hit-rate finding (you asked; the answer changed)

**VERIFIED by binary evidence with a positive control.**

You asked about the **cache hit rate on your custom Covert Engine**. The
recorded study (`CACHE_ENABLEMENT_RESULT-20261120.json`) says **96.9 % hit,
9.5x speedup** - and the production note says enablement was "the only
blocker". **That note is wrong, and the diagnosis it implies would have cost
you a wasted day.**

| | `reuse_disabled` / `truncate_reuse` / `full_prefill` / `--state-store` | `model_digest_cache` |
|---|---|---|
| `covert-engine-thinking-20261103\target\debug\covert-engine.exe` (11.2 MB - the source of the 96.9 %) | **present** | - |
| **`E:\covert-engine-r7\covert-engine.exe` (0.7 MB - what production actually runs, certified 2026-11-17)** | **ABSENT** | **present x2** |

The positive control proves the scan method works (the same scan finds every
cache token in the thinking build). Therefore:

1. **Production has no prompt-prefix cache at all.** It has a *model-digest*
   cache, which caches the model's own SHA-256 - a different thing entirely.
2. **Adding `--state-store` to the launcher would be a no-op.** The flag does
   not exist in the certified binary.
3. The 96.9 % measurement belongs to a **different branch's debug build** on a
   **different model** (LFM2 2.6B, ctx 4096, CPU) - not to the certified
   gemma4-E4B r7 engine.
4. The honest production hit rate today is **0 % - and not because a store is
   switched off. Because the feature is not in the binary.**

**Also VERIFIED:** your system prompt is *not* the cause. `personalityPrompt()`
projects from the persisted `identity/personality.json` plus a static seed -
no timestamp, no digest, no session state. It is byte-stable, so the LCP
cannot die at token 0 from that. The remaining blocker is that real chat
**grows a suffix**, and the recorded open question says the turn-2 hit
"required IDENTICAL messages (whole-prompt identity digest)".

**Decision (mine, already made):**
- **Do NOT** start an engine-lane port from this repo. The P2 prefix-cache
  work lives in the `covert-engine` tree, under different gates, different
  ownership, and a production re-certification. Naming it is the deliverable;
  starting it here is not.
- **DO** surface the real instrument: `cache_reused_tokens` from engine usage
  -> `cache_hit_rate` on `/api/engine` and in the Engine Pulse panel. The
  honest number today is 0 %, and the operator should see 0 %, not a claim.
- **DO** prepare (not flip) the plumbing: `COVERT_ENGINE_STATE_STORE` and
  `COVERT_ENGINE_MIN_PROMPT_TOKENS` env passthrough in the supervisor,
  default unchanged. Flipping it on 8741 is a production restart - your gate.

---

## 4. The build order - decisions made

### 4.1 PLAN MODE - the #1 steal (do this first)
`src/plan/`: a plan object (objective, steps, the tools each step will call
with its Authority class, risks, rollback) persisted in `CIPHER_HOME`, rendered
as an **approve / modify / reject card** in the WORK cockpit. "approved, go"
runs step-wise with the execution trace citing plan-step ids.

This one feature delivers, simultaneously:
- your "get the plan approved, then they work autonomously";
- Muse's Sentinel (the approval is structural, not a prompt);
- Muse's "audit trail of what it has done **and plans to do**";
- the WORK cockpit's approval card (Surface B's `WAITING FOR YOU` panel);
- clean receipts for every later gate (plan -> evidence binding).

### 4.2 The DSH tab = the **advisor**, not a chat box
Your stated workflow is *"using you with DeepSeek as your advisor inside MiniMax
Code"*. So the DSH integration is not a chat surface - it is a **governed
consult capability** the resident can call mid-turn (bounded, logged,
operator-visible), and `/desktop/dsh.html` is the human-facing surface for it.

**VERIFIED, and this is the useful part:** the DSH session store already holds
first-class, machine-readable `plan`, `goal`, `todos` and `agentTeam` state
(`C:\Users\Grey_\.dsh\storages\session_projcache\sessions\session-<id>.json`).
`agentTeam` carries `tasks[]` and `nextTaskNumber` - that **is** the
"Enable Agent Teamwork" surface. So the DSH tab can render **real** DSH
plan/goal/teamwork state instead of inventing a fake chat panel.

Also **VERIFIED** this session: DSH refuses machine adoption of a session whose
log records an `agentPreset` (`agentPreset.val = "cordis"` for the operator's
desktop session) and will only resume a session with `agentPreset.val = null`
whose recorded cwd matches the running cwd. The adapter already binds the
correct one; the test was pinning the wrong one and now asserts the rule.

**Build the consult contract first** (request/response shape, budget, where
transcripts live), then the tab - so the tab renders a contract instead of
being rebuilt later.

### 4.3 The orb is now *driven by truth*, not by a mood
`turn` events -> `working` (gold), `thinking` (violet), `complete` (green),
`fault` (red), `unavailable` (inert). **No dead animation.** The orb is
near-translucent, and a live turn with no engine behind it reads *fault*, not
a healthy violet heart.

### 4.4 Self-improvement: fault turns -> cited lessons (the glue)
The truth layer makes failures **enumerable** (`turn closed, outcome:'fault'`).
Make fault turns the **lesson queue**: offer the failure to
`src/delegation/memory-lessons.mjs` (which already refuses uncited lessons at
the store boundary). Failure-only, admission-gated, **never a per-turn model
call** on the 4B CPU budget - batch it.

Then the Grok-style layer on top: **operator corrections -> recipe promotion**.
`src/workshop/recipes.mjs` + `src/tasks.mjs` + the lesson ledger are the three
pieces; the missing piece is the promotion step with receipts. That is your
"skills and abilities getting better as they go over time".

### 4.5 Coding levers for a <=4B brain (the real productivity unlock)
From the 11-07 gap analysis, re-verified as still absent: **A01 repo-symbol
graph**, **A02 typed tool calls**, **A03 finish gate**, **A09 LSP/DAP**.
These are worth more than any UI, because they raise what a 4B model can
reliably do on your machine.

### 4.6 The Edge companion - a **paired node**, not a popup
OpenClaw's paired-node pattern (camera/screen/voice contributed to a host
agent) is the right shape, and it validates our own device-fabric record.
The Edge extension (`C:\NomadicLabs\droid-crew\deliveries\20261121\build-1-browser-extension\`)
is the node: it contributes page context, selection and screenshot **under
the same authority tiers as the daemon** - read-only by default, mutation
only through an approval. It inherits the silent-origin middleware (already
committed at `c9b0a57`), so it needs no pairing ritual.

**Blocked on one operator action:** the extension is **not loaded** in Edge and
its id must be read from `edge://extensions` (see `EXTENSION-ACTIVATION-RUNBOOK.md`).
Everything else is buildable now.

### 4.7 The trust dossier
After an autonomous run: one artifact - what happened, evidence-backed,
blockers ledgered, next recommended slice. From the Marathon Mode design.

---

## 5. What I will NOT build (and why)

- **A DSH fork.** Decided law: reskin -> own shell -> never fork.
- **Engine-side cache changes here.** Wrong lane (see S3).
- **Autonomous external children.** The broker refuses until a qualified OS
  sandbox exists; that refusal is the moat.
- **Anything from the stale docs without re-verification.** Proven wrong twice
  already.
- **Paid services, cloud substrates, agent cards.** Sovereignty mandate.
- **The Cipher Program Weights path.** Absolute exclusion, untouched.

---

## 6. Your decisions (I have made everything else)

1. **Plan mode first, or DSH advisor first?** My recommendation: **plan mode**
   - the advisor consult needs a plan to consult *about*, and the DSH tab is
   two hours of work once the contract exists. Say the word and I go.
2. **Cache lane:** do you want the prefix-cache port opened as a separate
   `covert-engine` project (with its own gates and re-certification), or do
   we ship the honest 0 % instrument now and revisit in a month?

---

## 7. Evidence trail for this document

- `src/` inventory at HEAD `b88b074` (present/absent verified by directory walk + grep).
- `C:\Users\Grey_\.dsh\storages\session_projcache\sessions\session-*.json` (read: `agentPreset`, `plan`, `goal`, `todos`, `agentTeam`, `identity.cwd`).
- `E:\covert-engine-r7\covert-engine.exe` vs `E:\covert-engine-thinking-20261103\target\debug\covert-engine.exe` (ASCII token scan, **positive control included**).
- `E:\covert-engine-r7\CERTIFICATION.json` (build id, launch args, placement).
- `E:\covert-engine-north-mini-code\records\CACHE_ENABLEMENT_RESULT-20261120.json` + `P2_PREFIX_CACHE.md`.
- `src/identity.mjs` (system-prompt byte stability).
- `docs/OPENCLAW_GROK_MUSE_RESEARCH_20261106.md`, `CIPHER_HARNESS_NORTH_STAR_20261109.md`, `CIPHER_MARATHON_MODE_20261109.md`, `PLATFORM_GAP_ANALYSIS_20261107.md`, `PLATFORM_COMPETITIVE_MATRIX_20261107.md`.
- Full suite: **420 tests** at the truth-layer commit; two false REDs found and repaired (`33aeaec`); remaining REDs require a live engine, which this lane is not authorized to load.
