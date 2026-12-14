# 01 CHAT - the instrument surface, and four dead instruments found by eye

Date: 2026-12-04 (UTC 04:40 - 05:00). Recorded by: minimax (MiniMax-M4).
Project: `E:\pc-manager`, branch `feature/plum-circuit-r5-hands`, HEAD `6c6b02f`.
Scope: the 01 CHAT surface only.
Mode: this file is a record. It changes no source and starts no service.

Labels: IMPLEMENTED / TESTED / VERIFIED (gate + pixels) / **NOT OWNER-ACCEPTED**.

---

## 1. What the operator asked for

> "Rebuild 01 CHAT to the approved instrument look and give it a model selector, so both
> screens look like one product."

The look is built. The selector is not, and the reason is in section 6.

## 2. What was built

The approved treatment for the WORK screen lives in `src/ui/desktop/design-instrument.css`
and is scoped `body.instrument`. That file was **not touched** - it is byte-identical to the
accepted one. The CHAT half is a new, separately removable stylesheet:

| file | change |
|---|---|
| `src/ui/desktop/design-instrument-chat.css` | **new** - the CHAT half of the treatment |
| `src/ui/desktop/index.html` | `class="instrument"`, two stylesheet links, the three grain layers, four fasteners, the maker's mark, one panel wrapper, numbered panel headers, three ids |
| `src/ui/desktop/app.js` | five element bindings, two lamp helpers, honest card text on no-session and probe-failure, the presence tag, the answer-row class, the sticky-activity fix |
| `src/ui/desktop/design-chat-ui.css` | the presence lamp stops blinking on its own and gains an `on` state; the engine lamp gains `warn` |
| `tests/chat-engine-card.test.mjs` | 7 -> 10 tests |
| `scripts/prove-real-model-chat.mjs` | a settled live-turn capture in the fault phase, reported as `fault.live_screenshot` |

The plate, the grain, the lens, the machined shell and the chassis parts are reused from the
accepted file, so the two screens are the same material. The mapping is:

- a pocket milled into the plate: the presence panel, the meters, the trace, the engine card,
  the composer and every answer;
- a key standing up off the plate: the state rail, NEW THREAD, a thread, SEND, and the
  operator's own message;
- a light pipe that spills: violet on an answer the model actually produced and on the engine
  card when the route answered; cyan on the meters and the trace when they carry real rows;
  red on a fault; copper on a reply that established nothing;
- an engraved, paint-filled legend: the four panel headers.

The file declares no keyframe and no animation. The heartbeat remains the only motion on this
surface, and it runs only while the model is talking.

## 3. Four instruments that were dead or lying

All four were found by looking at pixels, not by reading code. The first two were visible in
the 04:25 fault capture taken before any restyle.

1. **The engine card's lamp was static markup.** `.engcard .ec-h .dot` was painted green by
   the stylesheet and nothing ever changed it, so a machine whose engine never answered wore a
   healthy lamp beside the words "engine not answered". Fixed: the lamp is written by the same
   verdict the words come from (green ready, amber busy or answered-but-not-ready, red not
   answered). The card also no longer keeps its last good reading when a probe throws or when
   there is no session - it said UNREACHABLE in the topbar while still naming a model.
   Proof: `lamp-ready` / `lamp-absent` / `lamp-busy`, and the red lamp in the 04:53 frame.

2. **The presence header claimed LIVE in every state, with an always-on blink.** The tag was
   static markup and the dot ran `animation:blink` forever, so a faulted machine with no
   engine still wore a live violet lamp in the corner of the panel. The CLOUD surface had
   already made the same correction ("the dot stays, the motion goes"); CHAT had not.
   Fixed: the tag is lit and says LIVE only while a turn is genuinely open, and the lamp is a
   dark lens otherwise, with no animation at all.
   Proof: `presence-tag` test, the dark lens in the 04:42 frame, the lit lens in the 04:47
   live frame, the dark lens in the 04:53 fault frame.

3. **The presence window kept a beating heart after the turn had closed.** `S.activity` was
   sticky: a closing event that carried an activity left the slot in conversation mode, so a
   closed turn left a heart beating at 36 BPM on an idle screen - the one thing this surface's
   own law forbids. Fixed: the kind of work is only true while the turn is open.
   Proof: the empty window beside COMPLETE in the 04:42 frame; the heart in the 04:47 live frame.

4. **The state rail could never light 02 WORKING.** `#st-work` exists in the markup and was
   never bound, so `setState('working')` cleared every lit chip and added none. A turn in
   flight therefore sat beside an entirely dark rail. Fixed: one binding.
   Proof: `rail-working` test, and the amber 02 WORKING key in the 04:47 live frame.

## 4. Three corrections to my own first build

5. **The seat did not fit.** The first capture put the 04 ENGINE panel below the fold, hiding
   the one card that carries the engine verdict. The seat is now measured: fixed 8px gaps, a
   presence slot that is the same height in both forms, the orb at 132px, and a trace that
   scrolls inside its own pocket instead of pushing the seat down.
6. **The presence panel's violet pipe was too heavy.** A 300px violet edge beside the heart
   drowned the seat. Removed: the living edge on this surface marks the model's answer and the
   engine that produced it, and nothing else.
7. **An uncertified reply wore the living edge.** In the fault frame the row that says "I can't
   reach my certified local model right now" carried a violet edge, while the status note said
   "engine gate: NOT CERTIFIED - replies are not trusted in this state". The words were honest
   and the shape was not. The row now wears copper when `engine_gate.certified === false`,
   which is a field the route already returns. The turn contract is unchanged.
   Proof: the copper edge in the 04:53 frame.

## 5. Evidence, kept separate from any acceptance

A green gate is never visual acceptance. These are measurements of the tree as built.

- Isolated real-model gate: `artifacts/real-model-chat-2026-12-04T04-42-12-960Z/`,
  `PASS_REAL_MODEL_CHAT`, all 7 checks true, no console errors and no page errors. Card DOM
  read `READY` / `LFM3-Omni-2B-Q4_K_M.gguf` / `covert-engine-inprocess-b11946-gemma4-r7-20261117`,
  matching the route.
- Fault phase: `artifacts/engine-kill-fault-2026-12-04T04-47-14-600Z/`,
  `PASS_ENGINE_KILL_FAULT`, all 9 checks true, first UNREACHABLE at 3,022 ms.
  `live-turn.png` in that directory is the settled live state from a real turn in flight.
- Fault phase after the copper-edge correction:
  `artifacts/engine-kill-fault-2026-12-04T04-53-03-082Z/`, same verdict.
- Magnification: `artifacts/chat-instrument-magnify-20261204.png` - 3x crops of the engine
  card, the presence header, an answer well and the state rail.
- Focused contract tests: `tests/chat-engine-card.test.mjs`, 10 tests, 10 pass, 0 fail.
- Full suite, run after the final edit: **741 tests, 736 pass, 0 fail, 5 skipped, exit 0,
  211,545 ms.**
- Ports: 8790 / 8791 / 8797 closed after every run. 8741 (pid 11208) and 8788 (pid 2336) were
  never touched. No production restart, no model swap, no egress.
- Mesh: MODEL leases `fe0d3393-...` and `83fcde3c-...` both released.

## 6. What is NOT done

- **The model selector is not built, and no control is drawn for it - not even a disabled one.**
  Switching the served model is a production model swap, which this assignment does not
  authorise, and the production daemon may not be restarted to serve a new route. A control
  that cannot work is a placeholder, and a placeholder may not be presented as finished.
- **Unobserved as pixels:** the thread keys (the rail held no turns in any capture), the
  empty-reply copper edge, the red fault edge on a message row (a turn that throws produces
  that row; the fault run returned a body instead), the no-session panel, and the amber BUSY
  lamp. The lamp and tag states are proven by test; the other three are proven by nothing yet.
- **RESOURCES and RECORD on the WORK screen** still render the previous flat cards on the new
  plate. That is unchanged from the acceptance record.
- **The RUN screen's probe-timeout gap** is unchanged: `command-centre.js` classifies by reason
  string only, so the two probe-timeout reasons are drawn as NOT READY instead of "not
  evaluated". The refused case is handled - the fault run proved the route reports
  `reason: "fetch failed"`, which its anchored regex matches. The surface is owner-accepted
  and was not touched.

## 7. Working tree

No commit was made. The established pattern is build, show, approval, commit.

```
HEAD 6c6b02f2636045bef0d2a77ecca91caf70eb0c42   index empty (nothing staged)

 M scripts/prove-real-model-chat.mjs
 M src/engine/covert-client.mjs
 M src/engine/provider.mjs
 M src/server.mjs
 M src/ui/desktop/app.js
 M src/ui/desktop/design-chat-ui.css
 M src/ui/desktop/index.html
 M tests/covert-work-ui.test.mjs
?? src/ui/desktop/design-instrument-chat.css
?? tests/chat-engine-card.test.mjs
?? tests/engine-probe-timeout.test.mjs
?? scripts/probe-model-placements.mjs
?? docs/design/2026-12-04-local-model-lineup.md
?? docs/audit/2026-12-04-night-shift-engine-card-and-model-lineup.md
?? docs/audit/2026-12-04-chat-instrument-surface.md
 D src/ui/desktop/design-dsh-ui.css      <- not this shift's work
 D src/ui/desktop/dsh.html               <- not this shift's work
 D src/ui/desktop/dsh.js                 <- not this shift's work
```

## 8. Still waiting on the operator's word

- The empty-reply turn semantics: a turn whose model reply is empty is still presented as a
  completed answer. This shift changed only the row's edge, not the turn contract.
- Whether the owner-accepted RUN screen may receive the probe-timeout treatment.
- The model selector, which needs a production model swap.
