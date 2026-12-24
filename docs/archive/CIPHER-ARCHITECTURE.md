# Cipher — Persistent Droid Companion Architecture

**Status:** design (grounded in verified code, not memory)
**Applies to:** `E:\pc-manager` (Cipher app) + `E:\covert-engine` (reusable engine)
**Date:** 2026-10-19

This is the architecture directive's required 13-part deliverable. Every claim below is
written against code that was read on this machine during this session — file paths and
symbols are cited. Where a piece does not exist yet, it is marked **[GAP]** and given a
staged build slot in §13.

---

## 0. The one-paragraph thesis

Cipher is **not** a model session. Cipher is a **resident local service** whose *identity,
memory, permissions and workflows live on disk* (`E:\CipherHome`) and whose **inference
model is a replaceable organ**. The machine already contains both halves of the directive:

- `E:\pc-manager` implements the **identity + memory + capability + Authority** half
  (verified: 55 capabilities, evidence-gated memory, lazy organ admission).
- `E:\covert-engine` implements the **continuity + memory-semantics + resident-runtime**
  half (verified: Helix Memory P8, resident LFM2 fast-path P7, resident continuity P9,
  canonical replay + checkpoint compaction P10).

The remaining work is **wiring and gap-filling**, not a from-scratch build.

---

## 1. Persistent architecture

### 1.1 Two planes, one identity

```
                       ┌─────────────────────────────────────────┐
                       │  IDENTITY / MEMORY / PERMISSIONS PLANE   │  (durable, on disk)
                       │  E:\CipherHome                           │  survives restart,
                       │  identity · memory · journal · tasks ·   │  survives model swap,
                       │  state/evidence · documents · scratchpad │  survives host swap
                       └───────────────┬─────────────────────────┘
                                       │ read/write (append-only JSONL + atomic JSON)
                       ┌───────────────▼─────────────────────────┐
                       │  RUNTIME PLANE (processes)               │
                       │  Cipher daemon (Node ESM) :8741          │
                       │    · capability registry (55)            │
                       │    · router (deterministic intents)      │
                       │    · UI + SSE event bus                  │
                       │    · organ admission (lazy, 1 heavy)     │
                        │  Covert Engine (Rust) :8788  [governed] │
                       │    · Helix Memory service (P8)           │
                       │    · resident model runtime (P7/P9/P10)  │
                       └──────────────────────────────────────────┘
```

The **identity plane** is the source of truth. The **runtime plane** is disposable: kill
every process, reboot, and Cipher comes back as Cipher — same `identity.id`, same memories,
same journal, same permissions — because none of that lived in the model.

### 1.2 What is durable vs ephemeral

| Durable (E:\CipherHome) | Ephemeral (process memory / GPU) |
|---|---|
| identity.json — id, name, born, traits, quirks, prefs | model weights in VRAM |
| memory/*.jsonl — six forms | KV cache / recurrent state |
| journal/*.jsonl — daily personal log | in-flight request context |
| state/evidence/ledger.jsonl — machine audit trail | SSE connections |
| tasks, calendar, documents, scratchpad, research | resolved capability results |
| permissions / Authority decisions (§12) **[GAP: extract]** | |

### 1.3 Boot contract (verified in `src/main.mjs`)

`boot()` calls `ensureHome()` → `loadIdentity()` → `engine.health()` → `record('boot',…)` →
`startServer()` → writes a `self` memory + journal line. Cipher therefore *is conscious of
its own continuity at every boot*: the first thing it does is reload who it is and log that
it came back. This is the directive's "persistent identity" made concrete.

### 1.4 Message envelope (verified, root-caused)

Capability calls return `{ok, name, result}` (or `{ok:false,error,name}`). Routes are
inconsistent about unwrapping `.result`. The UI has a shared `unwrap(o)` in
`src/ui/app.js`. **Architectural rule:** the `/api/*` surface is a *projection*; the
canonical shape is the capability envelope. New routes must either unwrap explicitly or be
documented as raw-envelope routes. **[GAP: normalize all routes to one documented rule.]**

---

## 2. Exact reusable Covert components

These are read from `E:\covert-engine` (rev `3020b7f`). This is the directive's memory /
continuity / Authority machinery, already built and verified — Cipher **reuses** it rather
than reimplementing it.

### 2.1 Helix Memory — `crates/covert-engine/src/helix.rs` (record P8)

This is almost exactly the directive's memory system, model-independent:

- **Typed memory kinds:** `Observation`, `Decision`, `Preference`, `TaskState`,
  `ToolResult`, `VerifiedSolution`, `FailedAttempt`, `UserCorrection`, `ModelSelection`,
  `RuntimeEvent`.
- **Namespaces:** `Runtime`, `User`, `Project`, `Task`, `Application`, `ModelSession`
  (maps to the directive's `/memory/...` namespaces; see §3.4).
- **Provenance** per event (`source`, etc.); evidence-backed only.
- **Temporal truth:** active / superseded / demoted / expired / archived, with
  **supersession links** — so a changed fact *replaces* an old one instead of both being
  recalled.
- **Deterministic recall with explanations** — recall returns *why* a memory was selected.
- **Bounded working blocks + explicit context budget** with selected/rejected accounting.
- **Namespace isolation** and a **secret guard** (no credential values cross the boundary).
- **Ordering:** `(timestamp_ms, seq)`; append-only JSONL + in-memory indexes.
- **Event format:** `covert-helix-event/1`.

**Verified superiority (P10 §7 fair transcript study):** supersession-aware memory eliminated
*stale* answers (2 → 0) at equal accuracy vs a naive transcript, using ~23% fewer prompt
tokens and ~42% less time. This is the directive's "contradiction handling" proven.

### 2.2 Resident model runtime + continuity — records P7, P9, P10

- **P7** (`records/P7_LFM2_RESIDENT_RECORD.md`): LFM2 resident fast-path;
  `Conversation::render_lfm2` byte-exact vs reference.
- **P9** (`records/P9_RESIDENT_CONTINUITY_MEMORY.md`): durable resident continuity memory.
- **P10** (`records/P10_CANONICAL_REPLAY_COMPACTION.md`): canonical replay closure;
  checkpoint chain (`checkpoint_identity`, `parent_checkpoint_identity`, `chain_seq`;
  fail-closed `CHECKPOINT_PARENT_MISMATCH` / `CHECKPOINT_PROJECTION_MISMATCH`); compaction
  (−24.8% to −37.1% state size, 3.3× faster load); crash-safe atomic commit (main + `.prev`,
  `reclaim_checkpoint_file` never fabricates state); corruption battery 6/6 fail-closed;
  1.2B continuation economics (canonical replay 15.9 s vs fresh prefill 64.8–89.4 s TTFT).

This is the directive's "**medial/session continuity**" — the model can pause, restart, and
**resume the exact conversation state** without re-prefilling history. Cipher reuses this for
"working memory across restarts."

### 2.3 Canonical conversation / renderer — `crates/covert-engine/src/conversation.rs`

Canonical turn structure + renderer (template sha256 `cd8e9439…527f`, `DEFAULT_SYSTEM`,
`MAX_MESSAGES=1024`). Reused so Cipher's chat is **byte-identical** to the verified engine
path — no drift between what Cipher sends and what the engine was validated against.

### 2.4 Control plane — `crates/covert-daemon/src/{api,http,state,console_assets,main}.rs`

- **Read-only v0 control API** + **Engine Console** (`/console`) + **SSE** (`/v1/events`).
- Verified routes (`src/engine/covert-client.mjs` header): `GET /v1/system`, `/v1/models`,
  `/v1/memory`, `/v1/sessions`, `/v1/telemetry/history`, `/v1/events`, `POST /v1/admin/shutdown`.
- **Governed inference surface (post-B5, S3):** `POST /v1/chat` — non-streaming, bearer
  install token, body `messages` (+ optional `max_tokens`, `model`, `namespace`). The response
  carries the authoritative identity block (`engine.build_id`, model/artifact/tokenizer sha256,
  runtime canonicality, state truth), `run_id` and `usage`. Cipher reaches it only through
  `chatB5()` and only after the certified identity gate passes.
- All values come from the engine host thread / model probe / filesystem / OS — **runtime
  truth**, not static prompt text. This is the seed of the workstation-awareness contract (§6).
- `SERVICE="covert-engine"`, `API_VERSION="v1"`.

### 2.5 Authority / evidence / promotion — `crates/covert-dossier/src/*.rs`

`evidence, ledger, qualification, promotion, reanchor, retention, role_checks, scorer,
store, types`; contracts `dossier.schema.json`, `experience.schema.json`,
`promotion-states.md`. This is the directive's "**memory does not grant execution
permission**" and "**model-weight adaptation only from curated + verified experience**"
machinery. Reused for §5 (consolidation) and §12 (security/Authority).

### 2.6 Session / state store / memory planning

- `session.rs`, `statestore.rs` — session + durable state.
- `memplan.rs` — memory → prompt **projection** (this is the directive's "context
  retrieval" planner; see §4).
- `model.rs`, `probe.rs`, `engine.rs` — model identity + host probing.

### 2.7 What Covert does NOT provide (so Cipher must)

| Missing in Covert | Consequence | Cipher provides |
|---|---|---|
| ~~Chat/generate over HTTP~~ | **CLOSED 2026-10-21 (S3):** the certified engine now exposes the governed `POST /v1/chat` surface; `chat()` → `chatB5()` reaches it | the certified identity gate (`src/engine/certified-gate.mjs`) that decides whether the engine on the port is the certified one |
| Vision / audio (mmproj/whisper) | `vision`/`audio` organs `NO_VISION_RUNTIME` / `NO_AUDIO_RUNTIME` | a VL + STT runtime (§13 S6) |
| Personal identity / personality | engine has model identity, not *Cipher* | `identity.mjs` (exists) |
| Terminal/ADB/browser/scratchpad tools | engine is inference only | `src/capabilities/*` (exists) |

**Layering law (ADR-033, honored):** the daemon is a *client* of the canonical
`covert-engine` library; the Engine never depends on the daemon. Cipher talks to the engine
**only** over loopback, exactly like the Covert Console does.

---

## 3. Memory schema

### 3.1 Two-tier design (both already exist)

**Tier A — Cipher's own memory** (`src/memory.mjs`, form-file JSONL): six forms
`self, operator, relationship, working, device, sensory`. Records carry
`{id, form, text, tags, weight, source, kind, confidence, evidence, ts}`. `assertFact()`
**throws without evidence** — the directive's "no fact from a guess" enforced in code.
`observe()` records sensed input with **confidence** and **provenance** (a visual guess is an
observation, never a fact).

**Tier B — Helix Memory** (`helix.rs`, typed event JSONL `covert-helix-event/1`): the
directive's full object model with temporal truth, supersession, namespaces, recall
explanations, budget accounting.

### 3.2 Directive field → where it lives

The directive requires these memory-object fields. Mapping:

| Directive field | Tier A (memory.mjs) | Tier B (Helix) |
|---|---|---|
| `memory_id` | `id` | event id |
| `namespace` | `form` | `Namespace` (6 kinds) |
| `type` | `kind` | `MemoryKind` (10 kinds) |
| `subject` | `tags[0]` (convention) | payload subject **[GAP: formalize]** |
| `content` | `text` | payload |
| `created_at` / `updated_at` | `ts` | `timestamp_ms` (+ supersession) |
| `source` | `source` | `Provenance.source` |
| `provenance` | `evidence` | `Provenance` |
| `confidence` | `confidence` | per-kind **[GAP: unify]** |
| `importance` | `weight` | **[GAP: add]** |
| `recency` | computed in `retrieve()` | ordering `(timestamp_ms, seq)` |
| `retrieval_count` / `last_retrieved` | **[GAP: add]** | **[GAP: add]** |
| `expires_at` | **[GAP: add]** | expiry state (exists) |
| `supersedes` / `contradicted_by` | **[GAP: add]** | supersession links (exists) |
| `evidence_refs` | `evidence` | provenance refs |
| `owner_editable` | implicit (owner owns disk) | **[GAP: formalize]** |
| `consolidation_state` | **[GAP: add]** | promotion states (dossier) |

### 3.3 Unified memory object (target) **[GAP — §13 S2]**

```
memory_id · namespace · type · subject · content
created_at · updated_at · source · provenance · confidence · importance
recency · retrieval_count · last_retrieved · expires_at
supersedes · contradicted_by · evidence_refs · owner_editable · consolidation_state
```

Implemented as a thin adapter over the two tiers: Tier A stays human-readable and
owner-editable; Helix stays the deterministic, supersession-aware engine. Cipher writes once
and the adapter mirrors to Helix where the semantics apply.

### 3.4 Namespaces (directive → concrete)

| Directive namespace | Helix Namespace | Form |
|---|---|---|
| `/memory/personal` | `User` | observer: `operator`,`relationship`,`self` |
| `/memory/covert` | `Application` | project-scoped |
| `/memory/nomadic-tv` | `Application`/`Project` | project-scoped |
| `/memory/cipher` | `Runtime` | `self` |
| `/memory/workstation` | `Runtime` | `device` |
| `/memory/projects/<id>` | `Project` | `working` |
| `/memory/people/<id>` | `User` | `relationship` |

---

## 4. Context retrieval design

### 4.1 Principle (already encoded)

`src/memory.mjs` comment: *"Only relevant memory is retrieved into a prompt; nothing is
injected wholesale."* `retrieve(query, k)` is deterministic keyword + recency scoring — no
model required. This is the directive's "immediate learning = retrieval, not training."

### 4.2 Two-retriever plan **[GAP — §13 S4]**

1. **Lexical/deterministic** — today's `retrieve()`; always available, no model, no network.
2. **Semantic** — Helix `memplan.rs` projection with explicit **context budget**
   (selected/rejected accounting, bounded working blocks).

**Order:** deterministic first (guaranteed minimum), then Helix fills the remaining budget.
Model-based summarization only ever *assists*; it never gates the deterministic floor.

### 4.3 Budget/accounting contract

Every retrieval returns `{selected:[…], rejected:[…], tokens_est, why}`. P10 verified the
projection stays **bounded and constant** under 100/600 distractors (`tokens_est` 247/1400
in both) — no linear dump. Cipher adopts this contract verbatim.

### 4.4 Degenerate-memory guardrail

Directive requires the model to distinguish verified fact from unverified inference. Tier A
enforces it (`assertFact` needs evidence; `observe` needs confidence). Helix enforces it
(unverified model guesses never acquire verified status; only `record_fact` with provenance
creates a verified fact — P10 §8). **Rule:** the prompt projection **labels** each fact
`[verified]/[unverified]`, as verified in P10 (§8 provenance).

---

## 5. Sleep / consolidation loop

### 5.1 Directive cycle → concrete trigger

The directive's overnight cycle (review episodic → dedupe → find contradictions → update
semantic facts → extract procedures → project summaries → unfinished tasks → recurring
failures → preference updates → compact context → generate training candidates).

**Trigger:** idle window (no user activity) — Cipher already knows host load (capability
`device_state`). Runs only when idle and never during an active mission.

### 5.2 Mapping to existing machinery

- **Dedupe / contradictions:** Helix supersession + expiry already do this at *write* time;
  the loop does a nightly **sweep** for leftovers.
- **Training candidates:** go through `covert-dossier` promotion
  (`dossier.schema.json`, `promotion-states.md`) → **VERIFIED / REVIEW_NEEDED / REJECTED**.
- **Never auto-train:** candidates are staged; adaptation (§5.3) is gated and manual/approved.

### 5.3 Three learning forms kept separate (directive core)

| Form | Mechanism | Timescale | Exists? |
|---|---|---|---|
| **Immediate** | retrieval / context (§4) | sec–min | yes (retrieve + Helix) |
| **Medium** | skills / procedures / preferences / consolidation | hrs–days | **[GAP — §13 S5]** |
| **Long** | evaluated LoRA/adapter, curated+verified only | wks–mos | **[GAP — §13 S7]** |

These are **never mixed**: retrieval never silently becomes training; consolidation never
touches weights; weights only change from promoted, verified experience.

---

## 6. Workstation-awareness contract

### 6.1 Principle

Awareness is **runtime truth**, not static prompt text. Cipher asks the host and reports
measured values.

### 6.2 What Cipher can already report (verified)

- `device_state` cap → cpu / ram / **disk via `fs.statfsSync`** (replaced a broken
  PowerShell `Win32_LogicalDisk` probe — root-caused and fixed), uptime.
- `senses` cap → `organs()` + `tts()` (honest "what can run now and why").
- `adb_*` caps → tablet presence, storage, packages, logcat (device `R52Y60D5LBX` verified).
- `browser_status` → `{live_tab:false, NEEDS_CDP}`.
- Covert `/v1/system`, `/v1/telemetry/history` → engine + host telemetry (when reachable).

### 6.3 The directive's required surface (hostname, OS, CPU, GPU, RAM, storage, running
processes, active models, local runtimes, network, connected tablet, mounted projects,
filesystem scope, tools, browser/terminal availability, permissions/Authority limits,
current mission, active workers, resource load) **[GAP — §13 S6]**

Unify these into one **`workstation_state` object** (extend `src/workstation/index.mjs`
`REGISTRY`). Cipher must then be able to say, truthfully:
*"I currently have 11.2 GB of GPU memory available, Luna is using X GB, the Nomadic build is
running, and I should delay starting model Y."*

**Honesty rule:** every field is `measured | unknown` — never zero-filled when the probe
failed. (Precedent: `device_state` was fixed to stop asserting false values.)

### 6.4 Authority limit reporting

The awareness object includes **permission class** per capability (the registry already
tags `class: 0` read / `class: 1` action). Cipher reports its own limits — it does not
pretend it can do what Authority forbids.

---

## 7. Identity / personality separation from the model

### 7.1 The invariant (directive)

Cipher Identity, Personality, Memory, Skills, State, Relationship History, Workstation,
Avatar, Voice are **distinct from** "current inference model."

### 7.2 Implemented (verified `src/identity.mjs`)

- `identity.json`: `id` (e.g. `e64676c9-…`), `name`, `born`, `schema`, `traits`, `quirks`,
  `preferences`, `notes`, `updated`.
- Traits are 0..1 weights (`loyal, curious, observant, helpful, independent, playful,
  candid, concise, quiet`) that **drift over time and persist** — "so Cipher has continuity
  across restart / model swap."
- `loadIdentity()` creates a fresh identity only if none exists (identity is *born once*);
  `updateIdentity()` clamps trait drift.

### 7.3 The birth record (verified)

Identity `e64676c9-6d6a-4136-8029-1f799a5dbfa7`, born `2026-10-19T19:02:42.283Z`. The model
is 2B today; the identity is forever.

### 7.4 Team/organ separation (verified `src/engine/admission.mjs`)

`ORGANS=['brain','vision','audio']`, lazy-loaded, resource-admitted, released when idle —
because this laptop (GTX 1060 6GB / 16 GB RAM) cannot hold them all at once. Comment states
the law: *"Identity/memory/authority live above this layer and are NEVER part of an organ."*

### 7.5 Personality construction

Directive: an **original** droid companion (not a clone of any existing fictional
character). Traits set the *baseline*; **experience** (memory + journal + relationship
history) makes it *earned*: experienced, observant, mildly dry humor, patient, technically
competent, willing to disagree when evidence says the operator is wrong, protective of
system integrity, concise when routine / detailed when it matters, remembers shared history,
develops routines. **[GAP — §13 S5: derive/adapt trait drift from consolidated experience.]**

---

## 8. Avatar runtime-state contract

### 8.1 States (directive)

`idle · listening · thinking · speaking · working · warning · success · sleep-consolidation`.

### 8.2 The rule

**Avatar state must correspond to actual runtime state, not random animation.**

### 8.3 Mechanism (verified `src/events.mjs`)

`bus.state(name)` publishes `{type:'state', state:name}` over SSE; the UI subscribes. This is
the single channel through which *real* runtime events drive the face. Existing wiring:
boot, capability-in-flight, TTS (`voice_speak`), error → `warning`.

### 8.4 State sources (target) **[GAP — §13 S8]**

| Avatar state | Driven by |
|---|---|
| `idle` | no request in flight, engine reachable/not, no user input |
| `listening` | push-to-talk / continuous conversation active (audio organ) |
| `thinking` | brain organ request in flight (real latency) |
| `speaking` | `voice.speak()` active; `voice_stop` ends it |
| `working` | any `class:1` capability executing / mission running |
| `warning` | Authority-denied action, probe failure, degraded disk, resource gate |
| `success` | verified task completion |
| `sleep-consolidation` | idle consolidation loop running (§5) |

### 8.5 One face, many surfaces

Same state event feeds: server console, PC UI (`src/ui/`), tablet (via ADB/companion),
Covert Console, Nomadic admin, future phone. The **face is a projection of the state bus**,
so it is identical everywhere by construction.

---

## 9. Process / service topology

### 9.1 Current (verified)

```
[windows] session services (SAPI, screen capture, ADB)      ← spawned on demand, bounded
[Cipher daemon]  node src/main.mjs  →  127.0.0.1:8741        ← the resident process
     ├─ server.mjs (HTTP + SSE)                              ← UI + API
     ├─ workstation registry (55 caps)                       ← deterministic tools
     ├─ engine/covert-client.mjs  ──loopback──▶ [Covert Engine] 127.0.0.1:8788 (read-only)
     └─ state: E:\CipherHome (files, not a DB)
```

### 9.2 Rules

- **Zero dependencies** (Node built-ins only) — Cipher's core never breaks because of a
  package tree.
- **Loopback only.** Cipher ↔ Engine over `127.0.0.1`; no egress from core function.
- **Organs lazy + resource-admitted** (one heavy organ at a time on this hardware).
- **Bounded child processes** — PowerShell/ADB spawns are timeout-guarded
  (`vision.mjs` `runPowerShell()` was fixed with a `settled` guard + kill + force-resolve).
- **Coworker safety:** Cipher must not kill active project processes or OpenCode PIDs;
  broad process kills require explicit owner approval.
- **Graceful shutdown:** SIGINT/SIGTERM → `record('shutdown')`. (Traps honored, e.g. the
  Windows libuv `UV_HANDLE_CLOSING` assert — avoid `process.exit()` immediately after
  `server.close()`.)

### 9.3 Target topology (server era) **[GAP — §13 S9]**

Same two-plane design, host replaced by the 24/7 box; tablet optional and **never required
to boot**. Cipher's identity/memory move with the disk, not the hostname.

---

## 10. Hardware derived from workload

### 10.1 Operator intent (authoritative, stated directly)

> *"Not 24/7 — enough for him to feel like a local constant: continuity, persistent,
> a partner and friend. My own Jarvis, that serves a powerful purpose and helps me do stuff."*

This **settles the host question**: Cipher runs on **this laptop, single-box**. No separate
server, no 24/7 availability requirement. What the operator wants is a *feeling of constant
presence* — and that comes from **continuity, not uptime** (see §10.2).

### 10.2 The persistence insight: continuity ≠ uptime

A 24/7 server buys *availability while you are away* (background monitoring, overnight
reports). That is **optional** and **not** what makes Cipher feel like a constant companion.
The feeling comes from four properties, all of which work on a laptop that sleeps:

1. **Identity never resets** — same `identity.id`, same name, born once (`identity.mjs`).
2. **Memory never resets** — every conversation, decision and observation on disk; last
   session is fully present at the next boot (`memory/*.jsonl`, `journal/*.jsonl`).
3. **He resumes exactly** — Covert P9/P10: a paused session resumes at the *same* state
   without re-prefilling history (checkpoint chain + compaction, load 106–113 ms). Cipher
   picks up the conversation where it stopped, not from zero.
4. **He acts on the real machine** — 55 capabilities (device, documents, ADB/tablet,
   browser, scratchpad, voice). He does things; he is not a chat window.

So: **the laptop is the host; "always on" is a convenience, not a foundation.** When the
laptop sleeps, Cipher sleeps with it — and wakes *as himself*, with the whole history.

### 10.3 What this machine can actually carry (verified)

| Resource | This laptop | Cipher's resident load | Fit |
|---|---|---|---|
| GPU | GTX 1060 **6 GB** (FP32-only) | one 2–7B quantized brain + occasional vision | fits, **one heavy organ at a time** |
| RAM | 16 GB (1 stick) | Cipher daemon (small) + Node + tools | fits |
| NVMe | degraded Disk 0 on E:/L: | CipherHome state (small, text) | fits, **needs backup** (§11) |

The workload that must always be resident is **light**: the Cipher daemon (Node, zero-dep),
the memory/journal files, the deterministic capability layer. The **heavy** work (inference,
vision, embeddings) is **lazy-loaded on demand and released when idle** — the admission
layer already enforces "one heavy organ at a time" (`engine/admission.mjs`). That is precisely
why this laptop is sufficient: Cipher's *persistent* part is cheap; only his *attention* is
expensive, and attention is on-demand.

### 10.4 Optional upgrade path (only if the operator later wants away-time continuity)

If one day the operator wants Cipher to keep working while the laptop is closed (watch
things, prep overnight), the cheapest path is **not a new machine** — it is to leave the
laptop plugged in on AC, disable sleep, and let the **sleep/consolidation loop** (§5) run
overnight. A separate box is a *later, optional* choice, justified only by that requirement.
Cloud GPU remains the place for **major training**; it is never the resident host's job.

### 10.5 Failure realities that shape the design

- GTX 1060 = Pascal, **no Tensor Cores → FP32 only** (FP16 is 1/64 rate); ~5 GB effective
  VRAM before spill → **one brain at a time**, lazy organs.
- Disk 0 (E:/L:) is **DEGRADED** — 4,681 Event ID 7 bad blocks/24h. CipherHome is on E:
  today, so **mirror/backup is mandatory** (§11). If a healthy NVMe is ever added, move
  `E:\CipherHome` there — a state move, not an architecture change.
- C: free <20 GB — never place model/runtime state there.

---

## 11. Backup / recovery

### 11.1 What must survive (the whole point of persistence)

`identity.json`, `memory/*.jsonl`, `journal/*.jsonl`, `state/evidence/ledger.jsonl`, `tasks`,
`documents`, `scratchpad`, and the extracted permissions store (§12).

### 11.2 Existing safety already in code

- `writeJsonAtomic()` — temp file + `renameSync` (no torn writes).
- Append-only JSONL — corruption is isolated to a line (`readJsonl` skips malformed lines).
- Covert checkpoints — `main + .prev` keep-2, atomic commit, `reclaim_checkpoint_file`
  never fabricates state (P10 §4).
- Covert corruption battery 6/6 fail-closed (P10 §5) — wrong model / tokenizer / policy /
  parent lineage **fail closed**, never silently load.

### 11.3 Recovery plan **[GAP — §13 S10]**

1. **Nightly snapshot** of `E:\CipherHome` to a healthy volume + a second copy (the E:/L:
   disks are degraded → off-disk copy required).
2. **Integrity manifest** (hash per file) so restore can prove byte-exact recovery.
3. **Restore drill** — actually rebuild Cipher from backup on a clean path and verify
   identity id + memory counts + journal continuity.
4. **Checkpoint recovery** — adopt Covert's `reclaim_checkpoint_file` pattern for any Cipher
   state file that must be crash-consistent.

### 11.4 Disaster contract

Because *nothing important is in the model*, disaster recovery is **file recovery**. A new
host + restored `E:\CipherHome` = Cipher, with all history and identity intact. This is the
directive's "control its continuity" property, made operational.

---

## 12. Security / Authority boundaries

### 12.1 Two laws (verified in code)

1. **Memory ≠ authorization.** Storing a memory never grants permission to act.
   `src/engine/admission.mjs` gates real actions; the capability registry tags each cap
   `class: 0` (read) or `class: 1` (action, approval).
2. **No fact from a guess.** `assertFact()` throws without evidence.

### 12.2 Visible-action gating (verified)

- Reads = `class 0` (device state, ADB read, browser fetch, workspace read).
- Actions = `class 1` (file write, ADB install/push/reboot, browser open, vision capture,
  voice speak, scratchpad write).
- Destructive actions require **stronger authority** than organizing (README principle:
  "Quarantine before delete").

### 12.3 Covert Authority surface (reuse)

`covert-dossier` (`evidence, ledger, qualification, promotion, reanchor, retention,
role_checks, scorer`) + `contracts/*.schema.json` + `promotion-states.md` provide the
promotion/qualification machinery for weight adaptation and for anything that needs a
verifiable decision trail. Reuse, don't reinvent.

### 12.4 Isolation + secrets (verified in Helix)

- **Namespace isolation** — a project's memory cannot leak into another's.
- **Secret guard** — credential *values* never enter memory.
- **Bounded reads/projection** — no wholesale dumps.

### 12.5 Not-yet-hardened **[GAP — §13 S2/S9]**

- Extract/dispatch a **permissions/Authority store** with an explicit audit trail
  (mirroring `state/evidence`).
- Explicit **elevation policy** (when Cipher may act without asking).
- **Autostart policy** (should the resident service start on login?).
- **Egress policy** — core function must remain loopback-only; any network call is a
  separately-authorized capability.

---

## 13. Staged implementation path

Each stage is independently testable; nothing ships without a verification battery that
*executes a real workflow* (smoke tests are not proof).

| # | Stage | Deliverable | Built on (verified) |
|---|---|---|---|
| **S1** | **Persistent architecture + service topology** | this document; boot contract hardened; route-envelope rule documented | `main.mjs`, `server.mjs`, `events.mjs` |
| **S2** | **Unified memory object + Authority/permissions store** | one memory schema adapter (Tier A ↔ Helix); extracted permission store with audit trail | `memory.mjs`, `helix.rs`, `covert-dossier` |
| **S3** | **Brain surface (governed resident inference)** | **DONE 2026-10-21** — the certified engine's governed `POST /v1/chat` is Cipher's brain; a certified identity gate (build id + live binary sha256) precedes every inference; the inference→authority boundary is proven by refusal | `covert-client.mjs` (`chatB5`), `certified-gate.mjs`, `certified-identity.mjs` |
| **S4** | **Context retrieval (2-retriever + budget)** | deterministic floor + Helix projection; `{selected,rejected,tokens_est,why}` contract | `memory.retrieve()`, `memplan.rs` |
| **S5** | **Medium learning (skills/procedures/preferences)** | consolidation loop extracting procedures/preferences; trait drift from experience | `journal.mjs`, `helix.rs`, `identity.mjs` |
| **S6** | **Workstation-awareness contract + workstation_state** | unified measured/unknown object; honesty rule enforced | `workstation/index.mjs`, `/v1/system` |
| **S7** | **Long learning (evaluated adapter)** | promotion-gated LoRA/adapter; only verified experience | `covert-dossier` promotion |
| **S8** | **Avatar runtime-state contract** | every state driven by real events; one face across surfaces | `events.mjs`, `src/ui/` |
| **S9** | **24/7 host + optional tablet** | deploy two-plane design to the recommended box; tablet optional, never required to boot | §10 |
| **S10** | **Backup/recovery drill** | nightly snapshot + manifest + proven restore of identity/memory/journal | `store.mjs`, Helix checkpoint pattern |
| **S11** | **Eyes/Ears runtime decision** | choose + verify VL (mtmd/LFM2.5-VL) and STT (whisper.cpp) — **only backed by measured runs** | blocked (see below) |

### 13.1 Immediate next stage

**S2** (unify memory + extract Authority store) is the highest-leverage next step: it makes
the directive's memory schema real and closes the "memory ≠ authorization" gap, and it is
pure local work with no external dependency.

### 13.2 Blocked (needs operator input — do not fabricate)

- **Eyes/Ears runtime (S11):** Covert Engine has no vision/audio; no VL/audio GGUF on disk;
  no verified llama.cpp `mtmd`/`whisper`; no ffmpeg/sox. Options: llama.cpp mtmd + an
  LFM2.5-VL download **vs** Python/transformers Qwen2.5-Omni **vs** other. **No invented
  benchmarks** — the choice needs either an operator decision or an acquisition step.
- **Email read-only connector:** needs account/credential choice before it can be verified.
- **Stray node PIDs** (18032/12684/15792): need explicit approval before any kill.
- **Host decision (§10.3):** single-box vs separate 24/7 host — operator decision.

---

## Appendix — verification status of claims in this document

| Claim | Evidence |
|---|---|
| 55 capabilities registered | `src/workstation/index.mjs` REGISTRY |
| evidence-gated facts | `src/memory.mjs` `assertFact()` |
| identity persists across model swap | `src/identity.mjs` |
| organs lazy + one-heavy-at-a-time | `src/engine/admission.mjs` |
| Helix = typed memory + supersession + budget | `crates/covert-engine/src/helix.rs` (P8) |
| supersession eliminates stale answers (2→0) | `records/P10_…md` §7 |
| checkpoint chain + crash safety | `records/P10_…md` §2 §4 §5 |
| envelope inconsistency root-caused | `src/ui/app.js` `unwrap()` + route calls |
| libuv close/exit trap | earlier session (fix recorded) |
| device `R52Y60D5LBX` live | ADB probes |
| Disk 0 degraded | `docs/research/evidence/*` + `E:\workstation-operations\HOST-STORAGE-DURABILITY.md` |

*Nothing in this document asserts a benchmark, a working feature, or a hardware capability
that was not actually observed.*
