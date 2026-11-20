# PROPOSALS (require owner approval)

Everything below is either a deliberate deviation from the directive/reference or an addition the directive does not cover. Nothing here was silently applied to the product; the mockups show the proposal where it is visual, and this file is the record.

**Decision rule used:** the directive wins. Where I still recommend a change, it is because the change protects a hard constraint (truthfulness, accessibility, brand, offline/CSP), not because I prefer a different look.

---

## A. DELIBERATE DEVIATIONS

### A1. The heartbeat is violet while healthy; red is reserved for fault
The reference image's red pulse is translated into the living violet (`#A855F7`) of the emblem. Red (`#FF4D6D`) appears only on a flatline/fault, unreachable engine, or contradicted state.

**Rationale:** red already means FAULT across Cipher; a healthy red heartbeat would make red meaningless and violate the "a colour that does not encode a fact is not allowed" law. The *feeling* of the reference (a live heart on the engine) is kept; the hue carries the correct fact.

**If the owner wants the literal red:** it is one token change (`--living` → `#FF3D6E` in the pulse card only), but the fault colour must then move to a distinguishable second channel (dashed line + `FAULT` word + shape), or the trust law breaks.

### A2. Cyan stays the structure; violet stays rare
The PC app's existing identity is abyss/glacial cyan. I kept it and used the emblem's violet as a single living edge. I did **not** adopt purple panel fills or a purple ambient wash.

**Rationale:** a purple-first cockpit reads pink, and the emblem stops being special. This also keeps the three surfaces recognisably one product (evolve, not restart).

### A3. Chat keeps soft user bubbles; assistant prose has no bubble
The directive asks for a warm, ChatGPT-like chat. The assistant answers are plain prose on the ground; only the user turn has a soft, low-contrast bubble.

**Rationale:** a bubble around the assistant's answer would turn the conversation into a feed and fight the instrument voice. The user bubble is a spatial anchor, not a chat toy. This is a partial departure from the "no chat bubble" anti-pattern in the existing design skill; the directive's Chat requirement wins, and the bubble is deliberately restrained.

### A4. Chat and Work are presented as **surfaces**, not modes
The code/identity lens is one live system. The two PC screens share the same palette, status vocabulary and instrument components; the switch is labelled `01 RUN / 02 RESOURCES` inside Work, and Chat is a separate surface.

**Rationale:** the directive explicitly asks for two surfaces; calling them "modes" in copy would imply the same context is being re-skinned, which it is not. Keeping the component vocabulary identical preserves the "lenses on one system" principle.

### A5. The mockups use CSS-only state switching (no JavaScript)
All six chat states, both work tabs and both tablet modes are driven by hidden radio inputs and `:checked` sibling selectors.

**Rationale:** the platform CSP has no `script-src` allowance for inline scripts, and the deliverable must render offline from one file. This also proves the state map is a presentation concern, not a script dependency. Production should use the platform's own JS modules, not this trick.

### A6. The tablet shows both devices side by side on the review sheet
Production is one app with a switch; the sheet shows two portrait devices plus the switch column.

**Rationale:** the brief requires both modes, provenance, the approval boundary and the switch to be visible to a reviewer in one view. They are the same screen in two states, not two products.

---

## B. ADDITIONS NOT COVERED BY THE DIRECTIVE

### B1. Add an egress panel to Resources
External sockets, loopback listeners, tunnel count, cloud/telemetry zero, hard local-only state.

**Rationale:** "everything on the PC" is not complete without the sovereignty boundary; it is the product's defining claim and it deserves a reading, not a slogan.

### B2. Add a reason to every OFFLINE model
`NOT LOADED · recovery artifact · last used 14 NOV` rather than a bare `OFFLINE`.

**Rationale:** offline without a reason is indistinguishable from broken. The roster should say whether the model is absent, superseded, or failed to load.

### B3. Add the error taxonomy block in Chat
Refused / timeout / busy / declined, with the observed one highlighted.

**Rationale:** the directive requires distinct truthful errors. A taxonomy is the smallest design that teaches the distinction instead of hiding it behind one red card.

### B4. Add a "tunnel continuity" note to Work tablet
"If this tablet sleeps or loses the tunnel, the run continues on the PC."

**Rationale:** Work mode's honest promise is that the laptop owns the run; the tablet is a window and a requester. Saying so prevents the user from thinking that closing the app cancels work.

### B5. Label the model with an alias, keep the full artifact in detail
`gemma4-E4B` in the chip/pill; the full `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` in the card and file row.

**Rationale:** the full name is 58 characters; it destroys every compact surface. The alias is a display convenience, not a rename; the real artifact remains visible and copyable.

### B6. Add a `SAMPLE` / `SPECIMEN` system to the mockups
Every illustrative value is labelled or covered by the persistent specimen chip, and the footer states the file is illustrative.

**Rationale:** the mockups contain sample values by necessity. Labelling is the only way to satisfy "no fake data in states" without pretending the sample is live.

### B7. Show freshness on every instrument
`SOURCE /v1/system · 2 s ago`, `CAPTURED 09:58:14`, `PROBE 41 ms`.

**Rationale:** an instrument without a timestamp is a rumour. Freshness is part of the reading, not chrome.

### B8. Make the tablet's local-only switch a hard, visible boundary
A physical-feeling switch, ON, with "nothing leaves this tablet/PC" and "0 B egress" nearby.

**Rationale:** the directive calls for a hard local-only switch; a preferences checkbox would undersell it. This is a boundary, so it should look like one.

### B9. Use "VIEW ON PC" / "WITHDRAW" on the tablet approval card, not a disabled APPROVE
The tablet can view or withdraw; the decision happens on the PC.

**Rationale:** a disabled APPROVE still suggests the tablet is the wrong place to look. Two honest actions are better than one disabled one.

### B10. Add a wake-word / screen-off state, not just a voice button
`WAKE WORD “HEY CIPHER” · WORKS WITH SCREEN OFF`, `STANDBY · 30 S`.

**Rationale:** the brief says voice-first and ambient; hands-free is a state, not a mic icon. If the OS cannot support screen-off wake, this must be marked unsupported rather than drawn as working.

### B11. Add a "NEXT" step and a "TUNNEL CONTINUITY" card to the tablet Work view
**Rationale:** the user needs to know what happens after the current step and what happens if the link drops; both are part of honest latency.

### B12. Add a source footer to every resource panel
**Rationale:** Resources is the surface most likely to be trusted as "the truth about the PC". It should name the route and the age of the reading.

### B13. Keep the Chat trace optional, with a link to the full trace in Work
**Rationale:** the directive says chat should feel light; the trace belongs to Work. A three-line "recent events" summary is enough to prove the turn happened.

### B14. Bundle one mono font later (optional)
The stack is Cascadia Code → Consolas → SF Mono. A bundled mono would make the instrument identical on every machine.

**Rationale:** system stacks are compliant now; a bundled font is a polish step, not a blocker. It must be self-hosted, never a CDN.

---

## C. IMPLEMENTATION REQUIREMENTS (not visual choices)

These are not design proposals; they are dependencies the design exposes. They are listed here so they are not discovered late.

1. **Provenance envelope** — `origin: "on-device" | "laptop"`, `model`, `latency_ms`, `egress_bytes`, `reasoning_summary: boolean`. Without it, the tablet cannot show honest provenance.
2. **Pending read projection for the tablet** — scope, object, expiry, `can_approve: false`. The tablet must never be able to call `/api/pending/decide`.
3. **Claw status route** — or a documented composition of goals/delegation/device/mesh. `active_runs`, `slots`, `routes_available`, `tunnel`, `last_heartbeat`, `pid`, `version`.
4. **Egress counter** — external sockets, loopback listeners, tunnel count, cloud/telemetry status.
5. **Storage health** — volume status + capacity + SMART availability. Free space alone is not health.
6. **Engine thermal field** (optional) — if exposed, render it; if not, keep `UNAVAILABLE`.
7. **Model root** (optional) — if `/v1/models` exposes only the filename, keep the elided path. Do not invent a directory.
8. **Mission step schema** — ordered steps with key/label/state/timestamps/reading.
9. **Tool trace fields** — `exit_code`, `duration_ms`, output tail, verification state.
10. **Delegation fields** — artifact name, size, SHA-256, cost, tokens, duration, verification state.
11. **Freshness contract** — every telemetry response carries `captured_at`; panels render age.
12. **Mode/session persistence** — decide whether Work mode is remembered across app restarts. My recommendation: remember the last mode for convenience, but require an explicit confirmation before the first Work request after a restart, because the authority boundary changed.

---

## D. IDEAS CONSIDERED AND NOT USED

Recorded so no one thinks they were forgotten.

| Idea | Why not |
|---|---|
| Red heartbeat on a healthy engine | Breaks the fault/trust colour law (see A1). |
| Purple panel fills / ambient violet wash | The living edge stops meaning "alive"; reads pink. |
| 12-column mosaic of different panel sizes | Cluttered; panels stop being comparable. The 3×3 equal rack is deliberate. |
| React/Vue/Tailwind for the product UI | Forbidden by the directive; the platform is plain modules. |
| Canvas/WebGL orb | Unnecessary weight for a CSS/SVG orb; hurts CSP and cheap rendering. |
| Fake GPU temperature or inferred engine temperature | Directly forbidden by "no fake data"; honest `UNAVAILABLE` is stronger. |
| A tablet "APPROVE" button, even disabled | Suggests the wrong authority location; use `VIEW ON PC`. |
| A separate "modes" tab on the PC | Chat and Work are surfaces of one system; a third switch would fragment it. |
| Streaming raw chain-of-thought | Not available and not desirable; the model-authored summary is the product. |
| Decorative sparkles / ambient particles | The machine must feel alive through real state, not animation garnish. |
| External icon library | CSP/offline; all icons are inline SVG. |
| A Discord panel inside the cockpit | The organ is public; the cockpit is private. Keep the boundary. |

---

## E. ONE-LINE SUMMARY

Keep the cyan instrument, make the violet mean "alive", make red mean "fault", label every sample, never turn `UNKNOWN` into zero, and let the tablet ask while the PC authorizes.
