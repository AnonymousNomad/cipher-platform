# UI DESIGN DIRECTIVE - for DeepSeek (creator mode)

**You are being asked to DESIGN, not to implement.** Read this whole document before
creating anything. It tells you what the product is, what already exists, what the
rules are, and exactly what to deliver. If something here conflicts with an idea you
have, this document wins; note your idea as a proposal instead of doing it.

---

## 1. THE PRODUCT

**Cipher** - a local, sovereign, AI-assisted development platform. It is the owner's
own equivalent of MiniMax Code / Claude Code / Z Code, running 100% offline on his own
laptop with his own models in his own runtime engine (Covert Engine, a custom Rust
inference server). The owner is a solo video game developer and software engineer;
this platform is his daily driver for building games and software.

- There is NO cloud. NO telemetry. NO external services. Every byte stays on his machine.
- The models are local GGUF models served by the certified engine on `127.0.0.1:8788`.
- The agent runtime is **Cipher Claw** - the in-house agent loop (not OpenClaw, not
  opencode, not any third-party CLI).
- The platform also has a **Discord organ** ("Cipher Field Unit" server) where the
  public can talk to Cipher and where research is published under the owner's banner.

## 2. BRANDING LAW (absolute, no exceptions)

- Everything is branded **Cipher** / **Cipher Field Unit**. Nothing else.
- One of the reference images contains the words "LOREIN-PRIME". That is FOREIGN
  branding belonging to someone else's project. It must NOT appear anywhere in any
  deliverable - not as text, not as a logo, not as a placeholder. That image is layout
  and motif inspiration only.
- The app icon is the purple metal emblem reading "CIPHER FIELD UNIT" (reference image
  3). Do not redesign it; design around it.

## 3. THE DESIGN PRINCIPLE (the one rule that governs everything)

**Every visible element reflects a real internal state.** Nothing is decorative fake
data. The owner's phrase: "every part of the UI needs to reflect some kind of
something." The platform's existing law agrees: UI state derives from actual execution
events, never from keywords guessed out of chat text.

You are designing the *presentation* of real machine state. These mappings already
exist - your design must make them visible and beautiful:

| Motif from the references | What it actually is |
|---|---|
| Red heartbeat / pulse line | The engine lifecycle: READY / loading / inferring, live TTFT and tokens/sec. When the model is generating, the heart beats. |
| "Processing engine" chip card | The model identity card: which model file is loaded, its quant (Q4_K_M), architecture family (gemma4), build id, uptime. Real data from `/v1/system`. |
| Mirror-style "CORE SYSTEMS" cards | The model roster: each local model with ONLINE/OFFLINE, uptime, GPU/CPU placement, temperature where measurable, and the file it runs from. Plus a Cipher Claw card (active runs, route availability). |
| Blue "fluid substrate" grid | The memory subsystem: records, consolidation, what Cipher remembers. |
| Free-energy oscillating graph | Live inference metrics over time: tokens/sec, prefill ms, decode ms, queue depth. Label axes honestly - never invent a formula. |
| Memory constellation | The continuity/knowledge graph between real records. |
| "Inner monologue" panel | The model's reasoning stream - this is REAL and already streams (`reasoning_summary` deltas). It is the owner's favorite feature. Design it as a distinct, collapsible "Thinking" block separate from tool calls and the final answer. |

## 4. THE THREE SURFACES TO DESIGN

### Surface A - PC Chat UI (general assistant)
Like ChatGPT in spirit, but local and uncensored. For: conversation, planning,
research, journaling, requesting images (an image organ exists as a future capability).
- Warm, low-chrome, conversational. The orb is present (it already has states: idle,
  thinking, working, listening, speaking).
- Thinking/Instant toggle visible (a real preference that switches model behavior).
- The trace panel exists but is OPTIONAL here - chat should feel light; the full
  execution trace belongs to Work mode.
- Conversation history, drafts, honest error states (engine unreachable, refusal,
  timeout - each distinct and truthful).

### Surface B - PC Work UI (development cockpit)
**Completely different representation from Chat.** This is the coding/developing/
building surface - the owner's equivalent of a full coding IDE harness.
- Goal/task oriented: objective in, execution trace out. Mission chips, tool-call cards
  (file writes, terminal commands, test runs with REAL exit codes), delegation cards
  (specialist dispatched, model route, artifacts produced with hashes, cost).
- The full "Thinking & Execution" trace panel with the reasoning block (see section 3).
- **Resources tab (the "mirror" surface)**: everything on the PC - running models (name,
  status, uptime, temperature, file path, quant, who/what is running them), memory,
  CPU/GPU, disk volumes with health, and the **Cipher Claw** card (Claw is also how the
  owner controls this PC remotely from his tablet, so its status belongs here).
- The reference for this surface is image 1 (red heartbeat over the processing-engine
  chip on a dark dashboard) and, for the Resources tab's layout language, image 4
  (wall-mirror dashboard with system cards) - layout inspiration ONLY, Cipher branding.

### Surface C - Companion tablet app
A separate app for the owner's tablet. NOT the PC app resized. Read this carefully:
- **Dual-mode, and the switch is the product.**
  - ASSISTANT MODE (default): hands-free, voice-first, ambient. Runs a SMALL model
    embedded in the app on the tablet (LFM3-1.7B Q4 is the first candidate). Sub-second
    answers for short intents: timers, reminders, capture, notes, quick questions.
  - WORK MODE (explicit switch): the tablet connects to the PC's Cipher API over an
    authenticated tunnel and uses the laptop's full model ladder to actually build.
    Latency is seconds-to-minutes and the UI must be honest about it.
- **Provenance is always visible**: every answer shows where it came from - "on-device"
  or "laptop is thinking" - with a hard local-only switch.
- The tablet has NARROWER authority than the PC owner: it may ask and request; destructive
  approvals surface on the PC, not the tablet. Show this boundary in the design (e.g.
  approval-pending states that say "awaiting PC approval").
- Aesthetic direction: image 2 (the blue architecture dashboard) - the orbital hub, fluid
  substrate, constellation. Layout/motif inspiration only; Cipher branding; no foreign text.
- It is voice-first and ambient: screen-off wake word, hands-free, one-handed.

## 5. HARD CONSTRAINTS (violating any of these rejects the work)

1. **Offline, self-contained.** The platform serves its UI with a strict Content-Security-
   Policy (`default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`.
   NO external fonts, NO CDN links, NO web fonts, NO remote images. System font stacks
   only (or design tokens naming a font to bundle later). Mockups must render from a
   single HTML file with inline CSS, no network.
2. **Evolve, do not restart.** The PC app already has an approved visual identity: an
   orb with named states, mission chips, a Thinking/execution trace panel, a dark
   constellation theme. Your work extends that identity - keep its color language and
   component vocabulary recognizable. If you believe something should change, propose it
   in a clearly-marked "PROPOSALS (require owner approval)" section instead of doing it.
3. **No fake data in states.** Every state you draw maps to the real data in section 3.
   Where data is not yet available (e.g. GPU temperature), design the state as
   "unavailable" honestly rather than inventing a number.
4. **Accessibility and truthfulness.** Status must be readable as text, not color alone.
   Busy/idle/error states must be distinguishable. Error states must say what actually
   happened (engine unreachable vs refused vs timeout).
5. **No framework changes.** The PC UI is plain HTML/CSS/JS modules served by the
   platform's own server. Do not propose React/Vue/Tailwind/etc. for the product UI.
6. **You design; you do not ship.** Deliverables go to a scratch folder (section 6).
   Nothing you produce is integrated into the product until the owner and the head
   engineer review and accept it.

## 6. DELIVERABLES (write all of these into one folder)

Folder: `C:\CipherProtect\ui-design-deepseek\` (create it; it is a scratch folder on
healthy storage - do NOT write into any source repository).

1. `00-DESIGN-SPEC.md` - the written design: layout descriptions per surface, component
   inventory, color/type tokens, and a **state mapping table** (every visual state ->
   the real event/data that drives it -> source endpoint).
2. `chat-ui.html` - Surface A mockup, single self-contained file, with at least: idle,
   listening, thinking (reasoning stream visible in a collapsed block), speaking,
   completed, engine-unreachable states shown side by side or via a state switcher.
3. `work-ui.html` - Surface B mockup: goal input, mission chip row, tool-call card,
   delegation receipt card, trace panel with reasoning block, AND the Resources tab
   with model cards + Cipher Claw card (one model ONLINE with real-looking but
   clearly-labeled sample values, one OFFLINE, engine temp "unavailable" state included).
4. `companion-tablet.html` - Surface C mockup showing BOTH modes and the mode switch,
   provenance indicator ("on-device" vs "laptop"), an approval-pending state, and the
   ambient/voice-first layout in portrait.
5. `PROPOSALS.md` - anything you want to change that this directive forbids or doesn't
   cover, each with a one-line rationale. Do not silently deviate.

## 7. THE REFERENCE IMAGES (attached by the owner)

1. Red heartbeat + processing-engine chip dashboard -> direction for the Work UI (Surface B).
2. Blue architecture dashboard ("orbital hub / fluid substrate / constellation / inner
   monologue") -> motif + layout inspiration for the tablet (Surface C). BRAND LAW: its
   foreign title text must not appear.
3. Purple metal emblem "CIPHER FIELD UNIT" -> the app icon. Fixed. Do not redesign.
4. Wall-mirror dashboard with CORE SYSTEMS cards -> layout language for the Resources
   tab (Surface B) and the tablet's ambient mode.

They are references of intent, not contracts. Extract the *feeling* (living machine,
state-reactive panels, honest telemetry) and build Cipher's own identity on it.

## 8. VOICE

The owner's taste, from everything approved so far: dark, precise, instrument-panel
confidence; the machine feels ALIVE (state-reactive motion, pulse, breath) but never
games-for-hype; information density where it earns its place (Work/Resources), calm and
warm where it doesn't (Chat); zero corporate SaaS gloss; zero fantasy cosplay - this is
a working instrument for a working developer.
