# 00 — CIPHER FIELD UNIT / UI DESIGN SPEC

**Status:** design only · not integrated · v1.0 · 2026-11-19
**Author:** DeepSeek (design), for the owner and the head engineer
**Companion files:** `chat-ui.html`, `work-ui.html`, `companion-tablet.html`, `PROPOSALS.md`

**Opening state of the specimens:** Chat opens on `05 COMPLETED` so the review starts with a full turn; the product opens on `01 IDLE`. Work opens on `RUN`; `RESOURCES` is one tab away.

This document is the written design for the three Cipher surfaces. It describes what is drawn, why each element exists, which real machine state drives it, and what still has to be true in the platform before the element can ship. It is not an implementation plan and nothing here is integrated.

---

## 1. THE PRODUCT, IN ONE PARAGRAPH

Cipher is a local, sovereign, AI-assisted development platform: the owner's own equivalent of a hosted coding tool, running on his laptop with his own GGUF models in Covert Engine and his own agent loop, Cipher Claw. There is no cloud, no telemetry and no external service. The Discord organ is a public surface, not a dependency of the app. The UI is therefore not a client of a remote product. It is the control panel of a machine that the owner owns outright.

The design brief reduces to one sentence:

> **Every visible element reflects a real internal state.**

That is the whole design law. The rest of this document is how it is enforced.

---

## 2. WHAT WAS INSPECTED BEFORE DESIGNING

Nothing in this section is inferred from vibes. It is the evidence the design stands on.

### 2.1 The existing visual identity

The current PC app lives in `E:\pc-manager\src\ui`. It already has an approved identity:

- a dark abyss/glacial palette (`#03080e`, `#061420`, `#0a2033`) with cyan/arctic structure;
- an orb with named states — `idle`, `listening`, `thinking`, `speaking`, `working` — each state changing current, breath, glow, mouth and ring constants in `orb.js`;
- a header mission chip, a connection/link state, an authority pane, a workstation pane;
- a constellation/rack theme, and a second "GLM synthesis" console with chat/work modes and a model roster.

This design extends that identity. It does not replace it. The cyan is kept; the emblem's violet becomes the **living edge**, not a background wash; the orb keeps its state language.

### 2.2 What the live engine said

At **09:56 local on 2026-11-19**, a read-only probe of `GET http://127.0.0.1:8788/v1/models` returned exactly one model:

| field | value |
|---|---|
| file | `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` |
| architecture family | `gemma4` |
| quantization | `Q4_K - Medium` (shown as `Q4_K_M`) |
| context | `8192` |
| SHA-256 | `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc` |
| engine note | `Engine-owned in-process llama.cpp library backend; no llama-server process` |
| supported families | `lfm3`, `lfm2`, `qwen2`, `qwen35`, `gemma4` |

`GET /v1/system` timed out during that probe, and by **14:05** the engine port refused connections. That matters to the design: the "engine unreachable", "temperature unavailable" and "last known reading" states are not decorative. They are the observed behaviour of this machine.

The model identity shown in the mockups is therefore **real** (name, family, quant, context, hash). Uptime, build id, temperatures, host load, disk free space and all transcript content are **sample values** and are labelled `SAMPLE` or covered by the surface's persistent `SPECIMEN` marker. The design never presents a sample as a measurement.

### 2.3 Routes inspected (existence only)

The route inventory that the mapping table relies on was read from the current `E:\pc-manager\src` build. Existence was verified; exact response shapes were not. The table marks what exists, what can be composed, and what must be added.

Existing and relevant: `/api/status`, `/api/engine`, `/api/models`, `/api/model/profile`, `/api/thinking`, `/api/chat`, `/api/chat/history`, `/api/events`, `/api/goals` (+ `/:id`, `/run`, `/stop`), `/api/pending` (+ `/decide`, `/execute`), `/api/delegation` (+ `/:id`), `/api/memory`, `/api/memory/helix`, `/api/workshop/telemetry`, `/api/workshop/processes`, `/api/device`, `/api/mesh/state`, `/api/authority`, `/api/evidence`, `/api/audio/*`, `/api/voice/*`, `/api/vision/*`, `/v1/system`, `/v1/models`, `/v1/memory`, `/v1/telemetry/history`.

Not found, and therefore marked `REQUIRED` where used: a canonical Cipher Claw status route, an egress/socket counter route, a storage-health route, a companion/tablet session projection, a read-only pending-approval projection for the tablet, and response-envelope provenance fields.

---

## 3. THE THESIS: THE INSTRUMENT WITH AN INNER LIFE

Cipher is not a chat app with a dark theme and not a game HUD. It is a **working instrument** with an inner life.

- **Structure is cold and precise.** Ice-cyan hairlines, square corners, tracked-out mono labels, a visible grid. The structure says: this is a machine, and its readings are labelled.
- **One thing is alive.** The violet of the Field Unit emblem is the living edge. It appears where a real turn is in flight: the reasoning block, the active mission, the engine pulse, the thinking core. It never fills a panel and never washes the background. When nothing is running, the violet goes dark.
- **Signal colours are facts, not decoration.** Amber is *now*; green is *verified by a deterministic gate*; copper is *ran, not proven*; red is *fault*; grey is *unavailable or retired*. A hue without a fact is a bug.
- **The three surfaces have three temperatures.** Chat is the quiet room (space, prose, one orb). Work is the rack (density, panels, exact readings). Companion is the field unit (thumb-sized controls, ambient, honest latency).

The owner's phrase — "every part of the UI needs to reflect some kind of something" — is the acceptance test. If an element cannot name the state it reflects, it does not ship.

---

## 4. BRAND LAW

- Everything is **Cipher** or **Cipher Field Unit**. No other product name appears in any deliverable.
- The foreign title in one reference image does **not** appear anywhere — not as text, not as a logo, not as a placeholder. A search for that string in the three mockups returns zero matches.
- The app icon is the supplied purple metal emblem. It is **not redrawn**. In the mockups it is embedded as a data URI and reused as the crest at 19–30 px (the page header and both tablet screens). The same asset, not a new mark.
- "Cipher Claw", "Covert Engine" and "Cipher Field Unit" keep their capitalisation. Artifact names (`.gguf`, model families, commands) stay lowercase/verbatim.
- The Discord organ is public-facing and is not represented inside the private cockpit. Nothing in the cockpit advertises an external service.

---

## 5. DESIGN TOKENS

### 5.1 Colour

| token | value | role | rule |
|---|---|---|---|
| `--void` | `#03080E` | page ground | blue-black, never neutral grey |
| `--deep` | `#061420` | recessed field | behind panels |
| `--pane` | `rgba(7,22,34,.78)` | panel fill | colour appears as strokes, not fills |
| `--line` | `rgba(122,211,233,.17)` | 1px frame / rule | no heavy borders |
| `--line-soft` | `rgba(122,211,233,.08)` | internal hairlines | dense lists |
| `--ink` | `#E6F6FB` | primary text | |
| `--body` | `#B6D2DE` | body text | |
| `--muted` | `#7C9CAC` | secondary | |
| `--faint` | `#5A7888` | micro labels | never the only carrier of a status |
| `--ice` | `#A9ECF7` | large readings | |
| `--arctic` | `#7FD4E6` | structure accent / live UI stroke | |
| `--steel` | `#2C5A70` | inactive structure | |
| `--living` | `#A855F7` | **the living edge** | only while a turn / active mission is real |
| `--living-pale` | `#DCB4FE` | living text | same rule |
| `--living-deep` | `#5B21B6` | living glow / fill tint | never a panel background |
| `--ok` | `#45F0A8` | **VERIFIED** | a deterministic gate produced a pass |
| `--now` | `#FFB020` | **NOW / PENDING** | the current instant or an awaiting decision |
| `--unverified` | `#E08B54` | **UNVERIFIED** | ran, not proven; returned, not accepted |
| `--fault` | `#FF4D6D` | **FAULT** | failure, contradiction, unreachable |
| `--unknown` | `#5E7684` | **UNAVAILABLE** | the source exposes no value |

**The colour law.** A colour that does not encode a fact is not allowed. If a viewer cannot name the fact a hue represents, remove the hue.

**The violet rule.** One violet element per panel, maximum. Violet appears only when something is genuinely alive: the orb core while a turn is in flight, the reasoning border while summary deltas stream, the pulse line while tokens are decoding, the active mission's edge. Idle violet is a lie about activity.

**The red rule.** Red is reserved for fault. A healthy heartbeat is not red. The reference image's red pulse is translated into the living violet and the fault red is kept for flatline/error only. This is a deliberate deviation from the reference's colour and is listed in `PROPOSALS.md`.

**Text on colour.** Every colour-coded state also carries a word: `ONLINE`, `OFFLINE`, `VERIFIED`, `UNVERIFIED`, `UNREACHABLE`, `AWAITING PC APPROVAL`. Colour is redundant reinforcement, never the message.

### 5.2 Type

| role | face | size / treatment |
|---|---|---|
| prose (Chat) | system sans | 14.3–14.5 px / 1.66 |
| prose (Work) | system sans | 10–11 px / 1.5 (dense reading) |
| prose (Tablet) | system sans | 11–13 px / 1.5 |
| instrument reading | system mono | 10–34 px, tabular, right-aligned in rows |
| panel title | system mono | 7.5–9 px, uppercase, +0.18–0.22 em tracking |
| micro label | system mono | 6–8 px, uppercase, +0.08–0.16 em tracking |
| wordmark | system mono | 13.5–14 px, 700, +0.30 em tracking |

Font stacks, no web fonts:

```css
--sans: "Segoe UI Variable Text","Segoe UI",Inter,system-ui,-apple-system,sans-serif;
--mono: "Cascadia Code","Cascadia Mono",Consolas,"SF Mono",ui-monospace,monospace;
```

Numbers are always mono. Prose is always sans. Uppercase is for labels, never for sentences.

### 5.3 Space, radius, line

- Base unit 4 px. Panel gaps 7–8 px. Page gutters 14–34 px.
- Radius: **3 px** for Work panels and chips (instrument); **14–15 px** for Chat bubbles and composer (warm); **9–12 px** for tablet cards (touch).
- Hairlines are always 1 px. There are no 2 px borders except the left edge of a live/approval card.
- No drop shadows except the composer/dock lift (soft, black, no colour glow). No glassmorphism, no gradient text, no noise textures.

### 5.4 Motion

| motion | when | period |
|---|---|---|
| orb breath | presence is alive; no turn in flight | 5.8–7.5 s, scale 0.985→1.035 |
| sonar | listening | 2.6 s, two rings |
| violet sweep | thinking / reasoning | 2.7 s rotation |
| speak pulse | local voice playing | 0.95 s |
| ECG dash | engine is genuinely decoding | 2.8 s linear |
| shimmer | token stream is open but text has not arrived | 1.8 s |
| cursor blink | an input or stream is active | 1.05 s steps |

Motion is a **state indicator**, not decoration. Idle has no sweep, no ECG travel, no shimmer. `prefers-reduced-motion: reduce` disables all of it; the state text remains.

---

## 6. LAYOUTS

### 6.1 Surface A — Chat (the quiet room)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ 56  crest · CIPHER/FIELD UNIT    CHAT/LOCAL      engine · THINKING/INSTANT · operator │
├────────────────────────────────────────────────────────────────────────────┤
│ 35  MOCKUP STATE  01 IDLE  02 LISTENING  03 THINKING …   (review control)   │
├──────────────┬──────────────────────────────────────────────┬──────────────┤
│ 238 HISTORY  │ THREAD  max 744 px                           │ 306 PRESENCE │
│ new thread   │ thread header                                │ orb          │
│ search       │ day divider                                  │ state + sub  │
│ today …      │ user turn (right, soft bubble)               │ meters       │
│              │ assistant turn                               │ trace (opt)  │
│              │  ▸ thinking summary (collapsed/expanded)      │ engine card  │
│              │  answer prose / reasoning stream              │              │
│              │  live reading strip                          │              │
│              │  receipt + follow-up chips                    │              │
│              │ composer (rounded, warm)                      │              │
└──────────────┴──────────────────────────────────────────────┴──────────────┘
```

- The history rail is present on wide screens, hidden below 1120 px. It is intentionally low-contrast; it is not a second cockpit.
- The thread is capped at 744 px so prose does not run across a 1440 px window.
- The presence rail is 306 px. Below 900 px it is removed and the orb becomes a compact header presence (implementation note, not drawn).
- The state rail (35 px) is **review chrome only**, not part of the product. In production the same states are reached by real events; the rail is how this specimen shows all six without scripts.

### 6.2 Surface B — Work (the cockpit)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ 54  crest · CIPHER/FIELD UNIT · 01 RUN | 02 RESOURCES     engine pulse · SPECIMEN · m-2417 │
├────────────────────────────────────────────────────────────────────────────┤
│ 32  CIPHER CLAW / M-2417 / CUT COLD START     BUDGET · WORKSPACE · ROUTE · 04:12 │
├──────────────┬──────────────────────────────────────────────┬──────────────┤
│ 236 MISSIONS │ OBJECTIVE (goal + meta + pause/stop)         │ 330 ENGINE   │
│ M-2418       │ MISSION CHIP ROW (6 steps)                   │   PULSE      │
│ M-2417 ●     │ THINKING & EXECUTION                         │ MODEL CHIP   │
│ M-2416       │  reasoning summary                           │ LIVE METRICS │
│ …            │  tool shell (exit 0)                         │ APPROVAL     │
│ AUTHORITY    │  plan                                        │ MEMORY       │
│ CLAW         │  tool terminal (exit 0)                      │              │
│              │  delegation receipt                          │              │
│              │  tool write (diff)                           │              │
│              │  gate test (verified)                        │              │
│              │  approval pending                            │              │
│              │  now: measuring 3/5                          │              │
├──────────────┴──────────────────────────────────────────────┴──────────────┤
│ 24  CLAW ONLINE · 1 RUN · 3/3 ROUTES · live event stream · hex fragment     │
└────────────────────────────────────────────────────────────────────────────┘
```

- Objective first, trace out. The trace is a vertical execution spine with an event per step; each card carries its own exit code, duration, hash or gate.
- The right rail is always visible on a wide screen: engine pulse, model identity, metrics, approval, memory. It answers "what is the machine doing right now" without leaving the run.
- Resources replaces the run body with the mirror: a six-cell host summary and a 3×3 rack of equal panels. The left mission rail is hidden; the mirror is the whole PC.

### 6.3 Surface C — Companion (the field unit)

```
page:  header  ·  SURFACE C / COMPANION / PORTRAIT  ·  legend

  ┌ 420 device ┐     ┌ 296 switch column ┐     ┌ 420 device ┐
  │ 400 × 812  │     │ THE SWITCH IS      │     │ 400 × 812  │
  │            │     │ THE PRODUCT        │     │            │
  │ ASSISTANT  │     │                    │     │ WORK       │
  │ on-device  │     │ one device         │     │ laptop     │
  │            │     │ two engines        │     │            │
  │ orbital    │     │                    │     │ laptop is  │
  │ hub        │     │ ASSISTANT          │     │ thinking   │
  │            │     │ ↕ MODE SWITCH      │     │ 00:42      │
  │ answer     │     │ WORK               │     │ steps      │
  │ provenance │     │                    │     │ approval   │
  │            │     │ 01 AUTHORITY       │     │ awaiting   │
  │ local only │     │ 02 LATENCY         │     │ PC         │
  │ dock       │     │ 03 PROVENANCE      │     │ local only │
  └────────────┘     └────────────────────┘     └────────────┘
```

The two devices are shown side by side for review. In production it is one app with one switch. The switch is deliberately not a small icon: it is a two-option control with the engine and the authority model printed under each option.

---

## 7. COMPONENT INVENTORY

| component | anatomy | states drawn | surface |
|---|---|---|---|
| **crest + wordmark** | emblem 26–30 px, `CIPHER` tracked mono, `FIELD UNIT` micro | static | all |
| **status chip** | dot + word + value; optional red border | ready, inferring, offline/unreachable, pending | all |
| **orb** | halo, two rings, 60-tick ring, sweep, sonar rings, core, error gap | idle, listening, thinking, speaking, complete, unreachable | A, C |
| **reasoning block** | 2 px violet left rule, chevron, `REASONING SUMMARY`, token/time meta, prose body, provenance footer | collapsed, streaming, expanded, settled | A, B |
| **answer prose** | sans body, mono code, reading strip, receipt, actions, follow-ups | streaming, complete | A |
| **composer** | rounded field, attach, mic, send, hint line, mode footers | idle, listening, thinking (stop), speaking, disabled | A |
| **history rail** | new-thread button, search, dated threads, memory/egress footer | static | A |
| **mission chip row** | six equal steps, index, label, sub-reading, node dot | done, active, queued | B |
| **tool card** | kind tag, tool/command, exit code, terminal body, footer | exit 0, written, failed (structure reserved) | B |
| **delegation receipt** | specialist, route, objective, duration/tokens, artifact + hash, cost, verdict | returned/unverified, verified (structure reserved) | B |
| **approval card** | amber frame, destructive tag, object, path, reason, approve/deny, expiry | pending, expired (reserved), resolved (reserved) | B, C |
| **engine pulse** | two big readings, ECG trace, ladder READY/PREFILL/DECODE, four rows | idle flat, inferring travel, fault flat (reserved) | B |
| **model chip card** | chip die (GEMMA4 / E4B / Q4_K_M), name, six rows, file line | loaded, offline | B |
| **resource panel** | numbered header, bracket corners, body rows, source footer | healthy, warning, unavailable, sample | B |
| **provenance badge** | glyph + `ON-DEVICE` / `LAPTOP` + engine + latency | local, laptop | C |
| **mode switch** | two options, engine sublabel, sliding thumb, mode note | assistant, work | C |
| **voice dock** | 44 px mic, label + gesture, capture key | idle, listening, speaking (reserved) | C |
| **local-only switch** | lock, label, description, hard toggle | on (drawn), off (reserved) | C |
| **error card** | fault tag, cause, address, last success, retry/stop, taxonomy | refused, timeout, busy, declined | A |
| **ticker** | lamp + counters + live event stream + hex | live, quiet | B |

Reserved states are named so the implementation does not invent a shape later; they are not drawn in this specimen.

---

## 8. SURFACE A — CHAT, STATE BY STATE

### 8.1 Idle
- Orb: slow breath, no sweep, no sonar. `IDLE · 00:00`.
- Content: "Evening. What are we building?" + three real quick actions + last event line.
- Presence: all readings `—` (not 0), context `0 / 8,192`, trace `EMPTY`, engine `READY`.
- Honest detail: `—` here means "no turn has produced a value yet". It does not mean zero.

### 8.2 Listening
- Orb: sonar rings; mic meter; capture block with partial transcript and `RELEASE TO SEND · ESC TO CANCEL`.
- Composer: transcript visible, violet border, live bars, `RELEASE TO SEND`.
- Presence: `MIC −18 dBFS`, `ASR ON-DEVICE`, `PARTIAL 14 TOK`, `AUDIO BUFFER DISCARDED`.
- Provenance: audio stays local; sentence-level policy is spelled out in the capture block.

### 8.3 Thinking
- Orb: violet core, rotating sweep, no answer yet.
- Reasoning block **expanded**: "Two candidates…"; streaming dot; 242 tokens; `MODEL-AUTHORED SUMMARY · RAW CHAIN-OF-THOUGHT IS NOT STORED`.
- Answer area: three shimmer bars. The receipt says `ANSWER HAS NOT STARTED`; it does not show a fake answer.
- TTFT is `PENDING`, not a guessed number.
- Composer: queued follow-up, stop available, `ESC TO INTERRUPT`.

### 8.4 Speaking
- Orb: faster pulse, sonar ring. Answer is visible with the current spoken span marked.
- Speaking bar above the composer: waveform, `SPEAKING`, elapsed, `STOP`.
- Presence: `TTFT 388 ms`, `31.2 tok/s`, `VOICE PIPER · LOCAL`, `EGRESS 0 B`.
- The transcript is not duplicated into a second fake "voice" panel; the answer is the transcript.

### 8.5 Completed
- Orb: settled. Reasoning block collapses to a one-line preview; the full summary remains one click away.
- Receipt: tokens, duration, tok/s, "reasoning kept as summary", copy/branch/retry.
- Follow-up chips: `SHOW THE FLAMEGRAPH`, `OPEN A WORK MISSION`, `PATCH BOOT.RS`.
- Presence: final metrics, four trace rows, engine idle.

### 8.6 Engine unreachable
- Orb: desaturated, dashed ring, red gap arc; no breath.
- Failure card: `ENGINE UNREACHABLE`, address, `ECONNREFUSED · connect, 12 ms`, last success, retries, what still works, `RETRY PROBE` / `ENGINE LOG` / `OPEN RESOURCES`.
- Draft is kept locally; composer disabled; `NOTHING WAS SENT`.
- Taxonomy block distinguishes **REFUSED / TIMEOUT / BUSY / DECLINED**. This is the anti-"something went wrong" device. A timeout accepted the connection; a refusal never did. A model refusal is a result, not an infrastructure failure.
- Presence: `PROBE 12 ms`, `CAUSE ECONNREFUSED`, `RETRIES 3 / 22 s`, `LAST OK 09:41:12`; trace shows the failed probes. The engine card says `OFFLINE · NO LISTENER`.

---

## 9. SURFACE B — WORK, STATE BY STATE

### 9.1 Run (drawn)
- Objective: "Cut engine cold-start from 6.2 s to under 3.0 s without changing the model or its quant." Meta: project, route, workspace, gates, egress 0 B. Pause/stop. `STEP 5 OF 6 · VERIFYING · NOTHING SHIPPED YET`.
- Mission chips: profile done, measure done, patch done, test done, **verify active**, report queued.
- Trace:
  1. `00:02 OBJECTIVE` — supervised, sandbox path, no source writes.
  2. `00:09 THINKING` — expanded summary, 242 tokens, streaming; three paragraphs of real-shaped engineering reasoning.
  3. `00:41 TOOL · SHELL` — `rg …`, exit 0, 6 files, read-only.
  4. `01:12 PLAN` — 6 steps, 3 gates, accepted by operator, stop condition < 3.0 s over 5 runs.
  5. `01:48 TOOL · TERMINAL` — `cargo build --release`, exit 0, 38.2 s, 3 warnings.
  6. `02:36 DELEGATION` — `perf-profiler`, route, artifact + SHA-256, 42.0 s / 1,204 tok / $0.00 local, `RETURNED · UNVERIFIED`.
  7. `03:04 TOOL · WRITE` — `boot.rs`, +18 −4, diff with `MADV_WILLNEED` and tokenizer warm, sandbox copy only.
  8. `03:51 GATE · TEST` — `cargo test --release`, exit 0, 412 passed, `VERIFIED`; footer says verified by exit code and count, **not by model claim**.
  9. `04:02 APPROVAL · PENDING` — delete 2.1 GB incremental cache; destructive, regenerable, decided on the PC.
  10. `04:12 NOW` — measuring cold start run 3/5, 2.84 s and 2.91 s, target < 3.0 s.
- Right rail: pulse (28.4 tok/s, 412 ms TTFT, 96 ms prefill, 35 ms/tok, queue 1, context 6,204/8,192), model identity (real model, sample uptime/build), live metrics, approval, memory substrate.

### 9.2 Resources (drawn)
Six-cell summary: host CPU, host RAM, GPU, VRAM, disk C free, external egress. Then nine equal panels:

1. **Engine** — loaded model, arch, quant, context, uptime, build, loaded-at; **engine temperature `UNAVAILABLE`** with the reason "no thermal reading was returned by `/v1/system` in the inspected build"; file name and "in-process llama.cpp, no llama-server child".
2. **Model roster** — one ONLINE (real identity + sample temp/size) and one OFFLINE (`LFM3-1.7B Q4_K_M`, "not loaded · recovery artifact", reason). The roster never says "offline" without a reason.
3. **Cipher Claw** — online, active runs 1/4, route availability 3/3, authenticated tablet tunnel 12 ms, last heartbeat 2 s, PID/version; "Claw owns the run, the engine owns the tokens".
4. **Host** — CPU/RAM/GPU/VRAM bars, CPU/GPU temperature (sample), fan/wear `NOT EXPOSED`.
5. **Storage** — C: and E: free/total, health text, mission root, scratch, SMART `NOT EXPOSED`; "health is the volume status, not a guess from free space".
6. **Memory substrate** — 1,284 records, 1,106 consolidated, 12 candidates, 4 review needed, last write, constellation, helix source.
7. **Process owners** — engine / claw / server / delegated worker with memory and PID. Answers "who or what is running this".
8. **Egress** — 0 external sockets, 1 loopback listener, 1 authenticated tunnel, 0 cloud, 0 telemetry; hard local-only on.
9. **Event log** — append-only entries for claw step, gate, write, delegation, probe, disk warning.

Footer: `SAMPLE = illustrative, labelled` · `UNKNOWN/UNAVAILABLE = source exposes no value` · `0 means a measured zero`.

---

## 10. SURFACE C — COMPANION

### 10.1 Assistant mode (default)
- Ambient, voice-first, portrait. Orbital hub (not a chat list) is the hero: rings, ticks, three satellites, a cyan core, `LISTENING · AMBIENT · 00:04`, wake word armed with screen off.
- Mode switch is full-width and above the fold: `ASSISTANT / ON-DEVICE` active, `WORK / LAPTOP` inactive, with the note `SUB-SECOND · NO TUNNEL · NARROW AUTHORITY`.
- Last answer card: user quote, provenance `ON-DEVICE · LFM3-1.7B Q4 · 0.42 S`, answer, `14 tok · 0 B egress · audio discarded`.
- Continuity card: 1,284 records, synced 21:09, constellation, 3 notes / 2 reminders / 12 intents.
- Recent intents: timer, note. Ambient chips: focus, note, capture.
- Standby line: "No new intents. I will stay quiet until you speak." `STANDBY · 30 S`.
- Hard local-only switch ON; 44 px mic; `TAP TO SPEAK · release to send`; wake word with screen off.

### 10.2 Work mode (explicit)
- Mode switch `WORK / LAPTOP` active (violet); provenance `LAPTOP`; tunnel 12 ms authenticated.
- `LAPTOP IS THINKING` strip; hub shrinks and turns violet, with a satellite link.
- Latency honesty: `ELAPSED · TYPICAL 1–3 MIN`, `00:42`, `STEP 5/6`, `VERIFYING · bench run 3/5 · 2.84 s`, indeterminate progress bar.
- Objective card + four compact steps; workspace/sandbox/egress.
- **Approval pending:** `DESTRUCTIVE`, `AWAITING PC APPROVAL`, object and path, reason, `VIEW ON PC` / `WITHDRAW`, `NOT APPROVABLE HERE`. The tablet cannot approve.
- Verified test receipt, next step, tunnel-continuity note: "If this tablet sleeps or loses the tunnel, the run continues on the PC."
- Local-only switch ON; dock `SPEAK A CHANGE · sent to the PC as a request`; `DISCONNECT`.

### 10.3 The switch column
- "The switch is the product" statement.
- Vertical flow: ASSISTANT (on-device, sub-second, no tunnel) → MODE SWITCH → WORK (laptop ladder, seconds–minutes, authenticated tunnel).
- Three laws: authority (tablet asks/requests/stops; destructive approvals on PC), latency (elapsed + typical range stay on screen), provenance (every answer names its engine).
- Quote: "The tablet may ask. The PC authorizes." with `ENFORCED, NOT STYLED`.
- Closing: switching does not merge contexts; a running mission continues on the PC; local-only is a hard switch.

---

## 11. STATE MAPPING TABLE

Legend:
- **EXISTS** — route or field was inspected in the current build; exact shape still has to be confirmed at implementation.
- **PARTIAL** — can be composed from existing routes/events, but there is no single canonical field yet.
- **REQUIRED** — no route/projection was found; this element must not ship until it exists.

| # | UI state | What the user sees | Driven by (real event/data) | Source (inspected) | Status |
|---|---|---|---|---|---|
| 1 | Chat orb idle | dim core, slow breath, no sweep | no turn in flight for this session | `/api/status`, session state | EXISTS |
| 2 | Chat orb listening | sonar rings, mic meter | mic capture open, VAD speech start | `/api/audio/listen`, `/api/audio/cancel` | EXISTS |
| 3 | Chat orb thinking | violet core + rotating sweep | `turn.started` → reasoning summary deltas | `/api/chat` stream | EXISTS |
| 4 | Chat orb speaking | faster pulse + voice bars | TTS playback start/stop | `/api/voice/speak`, `/api/voice/stop` | EXISTS |
| 5 | Chat orb working | orbit motion (reserved visual) | a tool call is in flight in a session turn | `/api/events` trace | PARTIAL |
| 6 | Chat orb unreachable | desaturated, dashed ring, red gap | probe failure with a specific cause | `/api/engine`, Covert health | EXISTS |
| 7 | Reasoning block | violet rule, streaming summary, token count | `reasoning_summary` deltas | `/api/chat` (directive: real stream) | EXISTS |
| 8 | Reasoning provenance | "model-authored summary; raw CoT not stored" | server completion contract | `/api/chat` completion metadata | REQUIRED |
| 9 | Thinking/Instant toggle | two-option control, real preference | persisted `thinking` preference | `/api/thinking` | EXISTS |
| 10 | TTFT / tok/s / queue | large mono readings | inference telemetry history | `/v1/telemetry/history`, `/v1/system` | EXISTS |
| 11 | Engine status chip | READY / INFERRING / UNREACHABLE + detail | engine lifecycle and last probe | `/api/engine`, `/api/status` | EXISTS |
| 12 | Loaded model pill | model alias, quant, local badge | loaded model identity | `/api/models`, `/v1/models` | EXISTS |
| 13 | Refused error | `ECONNREFUSED`, 12 ms, no listener | connect failure on probe | `/api/engine` health | EXISTS |
| 14 | Timeout error | port accepted, no response in 5 s | request timeout vs connect failure | `/api/engine` health | EXISTS |
| 15 | Busy error | HTTP 503, engine alive | engine admission response | `/api/chat` / engine HTTP status | EXISTS |
| 16 | Declined answer | model refusal as a result, not a fault | model completion with refusal | `/api/chat` | EXISTS |
| 17 | Mission chip row | six steps with done/active/queued | goal step states and timestamps | `/api/goals/:id` | PARTIAL |
| 18 | Tool card exit | `EXIT 0` / `EXIT 1`, duration, output | tool execution event with exit code | `/api/events` execution trace | PARTIAL |
| 19 | Diff card | +/− lines, file path, sandbox footer | file-write event + before/after | execution trace | PARTIAL |
| 20 | Delegation receipt | route, artifact, SHA-256, duration, tokens, $0.00 | delegation record and artifact metadata | `/api/delegation/:id` | PARTIAL |
| 21 | Approval card | destructive tag, path, pending, expiry | pending decision with scope and expiry | `/api/pending`, `/api/pending/decide` | EXISTS |
| 22 | Engine pulse | ECG travel, 28.4 tok/s, 412 ms TTFT | token decode events + telemetry | `/v1/telemetry/history`, `/api/engine` | EXISTS |
| 23 | Model identity card | real file/quant/arch/ctx/hash, sample uptime/build | loaded model identity | `/v1/models` (captured 09:56) | EXISTS |
| 24 | Model roster online/offline | two cards, offline reason, last used | model list + loaded flag + reason | `/v1/models`, `/api/models` | PARTIAL (reason field) |
| 25 | Engine temperature | `UNAVAILABLE`, no thermal reading | absence of a thermal reading | `/v1/system` (no thermal reading returned in inspection) | DESIGN STATE / REQUIRED |
| 26 | Host CPU/RAM/GPU/VRAM | bars, values, sample temps | host telemetry sample | `/api/workshop/telemetry`, `/api/status` | PARTIAL |
| 27 | Storage health | free/total, `HEALTHY`, SMART unavailable | volume status + capacity | daemon host probe (no route found) | REQUIRED |
| 28 | Memory substrate | 1,284 / 1,106 / 12 / 4, last write | memory records + consolidation state | `/api/memory`, `/api/memory/helix` | EXISTS |
| 29 | Process owners | engine/claw/server/worker, PID, RSS | process inventory | `/api/workshop/processes` | EXISTS |
| 30 | Egress | 0 external sockets, 1 loopback, 1 tunnel | socket inventory / access log | no route found | REQUIRED |
| 31 | Event log | append-only time-stamped events | event stream | `/api/events` | EXISTS |
| 32 | Claw card | online, 1/4 runs, 3/3 routes, tunnel, heartbeat | agent loop + route + device state | `/api/goals`, `/api/delegation`, `/api/device`, `/api/mesh/state` | PARTIAL (no canonical route) |
| 33 | Tablet provenance | `ON-DEVICE` vs `LAPTOP` + model + latency | response envelope `origin`, `model`, `latency_ms` | response contract | REQUIRED |
| 34 | Tablet approval pending | read-only request, `AWAITING PC APPROVAL` | pending decision scoped to the paired tablet | pending read projection | REQUIRED |
| 35 | Tablet tunnel | 12 ms, authenticated, device id | paired device session | `/api/device`, `/api/mesh/state` | PARTIAL |
| 36 | Tablet on-device model | LFM3-1.7B Q4, 0.42 s | embedded model runtime on tablet | companion runtime | REQUIRED (new runtime) |
| 37 | Wake word | armed, screen-off | local VAD/wake detector | companion OS layer | REQUIRED |
| 38 | Mode switch | assistant/work, engine + authority change | client mode state, tunnel lifecycle | companion session | REQUIRED |
| 39 | Local-only switch | ON, no cloud; hard boundary | egress policy state | egress policy | REQUIRED |

**How to read the table.** The design never invents a value. Where the status is `PARTIAL`, the mockup's shape is an assertion about how the data should be presented, not a claim that the current route already returns it. Where the status is `REQUIRED`, the element is a design target and must not be presented as live until the route exists.

---

## 12. HONESTY RULES (NON-NEGOTIABLE)

1. **`UNKNOWN` is a value.** A missing reading renders `UNAVAILABLE`, `NOT EXPOSED` or `—` with a reason. Never `0`, never `0%`, never an empty bar with a number beside it.
2. **Zero is measured.** `0 B egress` is only allowed when the counter actually read zero. Otherwise it is `UNKNOWN`.
3. **Sample is labelled.** Every illustrative number carries `SAMPLE` in its own row/panel or is covered by a persistent `SPECIMEN` chip with a footer legend. The model identity is real and separately marked.
4. **Never fabricate a live indicator.** The ECG travels only while tokens are decoding. The violet sweep only while reasoning is streaming. Idle has breath (presence) but no pulse, no sweep, no shimmer.
5. **A panel never claims more than its source.** If a route is unavailable, the panel says so and names the reason (`ACCESS_REQUIRED`, `HTTP_503`, `NO_THERMAL_FIELD`).
6. **Verification is not a mood.** `VERIFIED` requires a deterministic gate result (exit code + count, hash match, test pass). A model saying "done" is not verification. The test card says this out loud.
7. **Reasoning is a summary.** The block is labelled `REASONING SUMMARY` with `MODEL-AUTHORED SUMMARY · RAW CHAIN-OF-THOUGHT IS NOT STORED`. It is never called "the model's thoughts" or "chain of thought".
8. **Errors are specific.** Refused, timeout, busy and declined are different states with different copy. No generic "something went wrong".
9. **No keyword inference.** UI state comes from execution events and route responses, never from scanning chat text for words like "error" or "done".
10. **Provenance rides along.** Every answer names engine, model, latency and egress; every panel names its source and capture time.

---

## 13. ACCESSIBILITY

- **Status is always text.** Every colour-coded state includes a word: `ONLINE`, `OFFLINE`, `VERIFIED`, `UNVERIFIED`, `UNREACHABLE`, `PENDING`, `AWAITING PC APPROVAL`. The colour is redundant.
- **Busy, idle and error are distinguishable by shape and motion too.** Idle has no sweep/pulse; busy has a sweep/indicator; error has a gap/flatline and static treatment.
- **Keyboard.** The mockup state switches are real radio inputs; labels are clickable and the hidden input keeps focus. All buttons are native buttons; focus-visible is a 2 px arctic outline. The production implementation must add arrow-key semantics for the segmented controls.
- **Screen readers.** The orb has an `aria-label` per state. Live regions are required for streamed answer/reasoning text in production; the mockup does not simulate them.
- **Motion.** `prefers-reduced-motion: reduce` disables breath, sonar, sweep, ECG travel, shimmer and cursors. State words remain.
- **Contrast.** Primary text and large readings are designed against the abyss ground for AA. Micro labels are secondary and duplicated by a larger reading or by the state word; the build must verify 4.5:1 for body text and 3:1 for large text, and re-check at 200% zoom. Do not treat the 6–7 px labels as the only carrier of a fact.
- **Touch (tablet).** The mic is 44 px; the mode switch is 42 px tall; the local-only toggle needs a 44 px hit area (the visual is smaller). Approval actions are secondary and must be padded to a 44 px target in the build.
- **No colour-only charts.** The pulse and metric lines have numeric rows; the constellation has counts and labels; no status depends on interpreting a graph by hue.

---

## 14. OFFLINE, CSP AND SELF-CONTAINMENT

- Each mockup is one HTML file with inline CSS, no JavaScript, no external fonts, no CDN, no remote images, no network.
- The CSP meta mirrors the platform policy: `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'none'`.
- The six Chat states and the two Work tabs are switched by **CSS `:checked`** on hidden radio inputs. The tablet's two modes are shown side by side as two devices, not switched in the file; production reaches each mode through the session state. This is why the deliverables work with scripts disabled and why the state switch is not an implementation dependency.
- The emblem is embedded as a `data:` PNG (the supplied app icon, resized). No other raster assets.
- Fonts are system stacks only. The product can bundle a mono/sans later; the tokens name the stacks so the swap is one declaration.
- The product UI remains plain HTML/CSS/JS modules served by the platform. No React/Vue/Tailwind, no canvas/WebGL for the orb, no animation library.

---

## 15. WHAT IS REAL, WHAT IS SAMPLE, WHAT IS MISSING

**Real, captured at 09:56 on 2026-11-19:**
- model file name, `gemma4` family, `Q4_K_M`, context 8,192, SHA-256 `f9db…97dc`;
- the engine's note that it is an in-process llama.cpp library with no llama-server child;
- the fact that `/v1/system` timed out and the port later refused connections (which is why the unavailable/unreachable states are exact, not decorative).

**Sample, labelled or covered by the surface marker:**
- uptime `03:12:46`, build `c8841-a17`, TTFT 412 ms, 28.4 tok/s, 1,284 tokens, 2.84 s bench;
- host CPU/RAM/GPU/VRAM/temps, disk free space, process RSS/PIDs, tunnel 12 ms, memory counts and all transcript/reasoning copy;
- the LFM3-1.7B Q4 companion model metrics.

**Unavailable, by design:**
- engine temperature (the inspected `/v1/system` probe returned no thermal reading; the design does not infer one);
- SMART/media wear, fan speed (no route);
- GPU temperature attribution to the engine (host sensor only);
- exact model root path (`/v1/models` exposes the file name, not the directory; the UI elides the root).

**Not designed here:**
- Settings, onboarding, model download/import, authority administration, plugin manager, Discord organ, image generation. These exist or are future work and must not be inferred from these mockups.

---

## 16. IMPLEMENTATION NOTES AND ROUTE GAPS

The design is honest about what it needs. These are the gaps the head engineer should close before the relevant element ships.

1. **Claw status.** There is no canonical `/api/claw/status`. Compose it from goals/delegation/device/mesh now, or add one route with `active_runs`, `slots`, `routes_available`, `tunnel`, `last_heartbeat`, `pid`, `version`.
2. **Egress.** Add a route or evidence projection that returns external socket count, loopback listeners, tunnel count, and cloud/telemetry status. Do not infer from "no error".
3. **Storage health.** Add volume status, capacity, SMART availability. Free space is not health.
4. **Host thermal.** If engine temperature is wanted, expose it in `/v1/system` (or a host endpoint) and keep `UNAVAILABLE` when it is absent. Do not derive it from GPU load.
5. **Provenance envelope.** Every answer needs `origin` (`on-device` | `laptop`), `model`, `latency_ms`, `egress_bytes`, and `reasoning_summary` availability. The tablet cannot show honest provenance without it.
6. **Pending projection.** The tablet needs a read-only view of pending approvals with scope, object, expiry and `can_approve: false`. It must not call `/api/pending/decide`.
7. **Companion session.** Mode, tunnel state, paired device, local-only policy. One session object is cleaner than three screens each guessing.
8. **Mission step schema.** The chip row needs ordered steps with `key`, `label`, `state`, `started_at`, `finished_at`, `reading`. The goals route may already carry this; confirm.
9. **Delegation artifacts.** The receipt needs artifact name, size, SHA-256, cost, tokens, duration, and a verification state. Confirm the delegation record's field names before binding.
10. **Tool exit codes.** The trace must carry the real `exit_code`, duration and output tail; the card's `EXIT 0` must never be inferred from "the tool returned".
11. **Model root.** Either expose the root or keep the elided path. Do not invent `E:\models\…`.
12. **Name mapping.** The codebase uses `delegation`, `droid`, `resident`, `mesh`; the design says "Cipher Claw". Map those concepts explicitly rather than renaming code for the UI.

---

## 17. REVIEW CHECKLIST

- [ ] Brand law: only Cipher / Cipher Field Unit; no foreign title; emblem unmodified.
- [ ] Every sample value labelled; no sample presented as measurement.
- [ ] `UNAVAILABLE`/`UNKNOWN` never rendered as 0; zero only when measured.
- [ ] Every status readable as text, not colour alone.
- [ ] Busy / idle / error are distinguishable.
- [ ] Refused / timeout / busy / declined copy is distinct.
- [ ] Reasoning block labelled as a summary; raw CoT not claimed.
- [ ] `VERIFIED` only from a gate, not from a model claim.
- [ ] Single-file, no scripts, no network, CSP meta present.
- [ ] Reduced-motion and 200% zoom pass.
- [ ] Route statuses in the mapping table confirmed; `REQUIRED` items not shipped as live.
- [ ] Owner and head engineer accept the direction.

---

*End of spec. The mockups are specimens; nothing here is integrated.*
