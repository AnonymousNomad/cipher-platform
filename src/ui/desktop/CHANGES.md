# CHANGES - Cipher v03 desktop surface

**Date:** 2026-11-21 (v03) / 2026-11-26 (v04) / **2026-11-28 (v05 - PLAN MODE, model truth, live DSH, verified recovery)** / **2026-12-03 (v06 - CIPHER / CLOUD on our own harness)** / **2026-12-03 (v07 - Cipher WORK rebuilt as the approved two-state command centre)**
**Status:** DELIVERED AND VERIFIED IN A REAL BROWSER; LATEST COMPLETE SUITE 604 / 594 / 4 / 6 (the four failures are retained and attributed, not hidden; six skips remain NOT_TESTED). v07 (the Surface B command centre) is mechanically green on its FINAL source - composition contract 17/17, live-verifier contract 8/8, live verifier 34/34, labelled synthetic capture CAPTURED - and was inspected by eye, with OWNER VISUAL ACCEPTANCE UNGRANTED.
**Authority:** the operator. Production 8741/8788 remains unchanged.

---

## 0.2 v05 (2026-11-28) - governed work and live integration

### PLAN MODE is real

Immutable `cipher.plan/1` revisions bind the exact goal, content hash and operator
approval. WORK renders awaiting/modify/reject, running, verified and unavailable states;
approved steps execute in order with plan-bound traces and receipts. The isolated live
run wrote exactly the two approved files and no unplanned tool ran. Evidence:
`artifacts/plan-mode-live-20261127-170828/report.json` plus six browser captures in
that directory.

### DSH Direction-B is live, not a specimen

DS-41 now enters the DSH adapter, launches from the recorded harness cwd with scratch
`--add-dir`, reuses the existing credential resolver without logging secret values, and
recognizes the real terminal reasons. `dsh.js` unwraps `result.task.id`, polls the actual
task and cancels on bounded timeout. The configured existing provider returned
`DSH_LIVE_OK`; the browser rendered `CONSULT COMPLETE` with zero console errors and the
isolated port closed. Evidence: `artifacts/dsh-integration-20261128.json` and
`artifacts/dsh-ui-live-2026-11-28T21-53-32-554Z.png`.

### Verification and root causes

The L3 `done` versus `exhausted` flake was a test defect: its supposedly secret text
marker was printed into the model prompt. The corrected answer-only goal requires an
absent file that its no-tool step cannot create; both real attempts fail for that exact
reason and the goal exhausts at `max_steps: 2`. Focused L3 is 3/3.

The cache probe initially read `json.state` instead of `json.engine.state`. Raw evidence
was preserved, so the report was rescored without another model run. R7 reported zero
reuse; thinking-tree restored 2,560/2,653 tokens (96.5%) on the identical prompt and
zero on the growing prompt. This is identical-turn restoration, not growing-prefix
reuse. Cache contracts are 11/11 and missing state now remains unknown.

**Latest complete suite:** 532 tests / 527 pass / 0 fail / 5 skipped in 298.250 s.
Evidence: `artifacts/full-suite-post-l3-cache-20261128.json` and the exact 441-file
`artifacts/full-suite-source-manifest-20261128.json`. The five skips are the known
fixture `spawn UNKNOWN` supervisor scenarios, not hidden passes. All MODEL leases were
released; only the pre-existing production daemon and engine remain.

---

## 0.1 v04 (2026-11-26) - what changed, and what was WRONG

This section is the record for the 2026-11-26 pass. It is separate from the v03
report below so the delta against the accepted specimen stays legible.

### The face stopped guessing

The orb keyed off the coarse `state` event, which fires BEFORE the engine is
contacted - so it could read LISTENING with no engine loaded at all. It is now
a reader of the truth layer (`src/engine/turn-state.mjs`, committed `b88b074`):

| face state | hue | meaning | source |
|---|---|---|---|
| IDLE | cyan (resting) | the engine is here, no turn | `/api/turn` + `/api/engine` |
| NO ENGINE | inert grey | there is no engine | `/api/engine` |
| WORKING | gold | a turn is open, nothing has streamed yet | turn event |
| THINKING | violet | the engine is producing tokens now | turn event |
| COMPLETE | green | the turn closed cleanly | turn event |
| FAULT | red | the turn closed with a failure | turn event |

**Nothing animates unless a turn is genuinely live.** MEASURED per state from
the computed style: idle / complete / fault are `animation-play-state: paused`;
working / thinking are `running`.

### The cause of the "marble" was the SHADING, not the opacity

The first v04 pass made the core translucent but it still read as a ball
inside hoops at 3x: the core had its own hard circular boundary, a separate
hard inner ring, and a dark underside shadow that shaded it like a sphere.
All three are gone. The edge dissolves, the caustic is a soft highlight with
no stroke of its own, and the page shows through the membrane. One custom
property (`--orb`) drives every layer, so there is exactly one truth.

### Three structural defects found by measuring the DOM

1. **`index.html` was malformed since delivery.** The `</div>` that closes
   `.lx-pair-veil` was missing, so the HTML parser re-parented the whole
   message list AND the composer inside that veil. It also had no `<body>` and
   no `.app` wrapper, so the `height:100vh` grid never applied. The composer
   floated high on a tall screen. Both pages are now tag-BALANCED (44/44,
   36/36, 58/58) and `.msgs` grew 71px -> 701px with the composer at the foot.
2. **`.lx-on` had no CSS rule anywhere.** The state rail never showed which
   state was active while the orb beside it showed the truth - a dead
   instrument next to a live one.
3. **The engine chip and the SSE stream chip were the same element**, so
   "STREAM LIVE" overwrote "NOT READY" on a machine with no engine. The
   stream has its own quieter chip now.

### The fluid vocabulary (the operator's line)

"I don't like square boxes, I like round fluid." Implemented as an appended
OVERRIDE LAYER so the delta against the accepted specimen is one line to
revert: pills for chips and buttons, capsules for the composer and the engine
card, soft-cornered panels, and the meters read as one instrument rather than
four table rows. **The palette is untouched** - cyan is still structure,
violet the living edge, copper asks for the operator, red is fault.

### The DSH surface (new)

`dsh.html` + `dsh.js` + `design-dsh-ui.css`. It is NOT a chat box. It renders
the ROUTE (the real availability of the DS-41 specialist route), the HARNESS
SESSION (the plan, goal, todos, agent-team and the harness's OWN GATES -
approval policy `ASK`, sandbox mode, turn boundary - read from the DSH session
store), the other sessions in the store, and a CONSULT entry point that POSTS
to the real `delegate_create` capability.

**The store's `record.rows` is a MAP of cell-name -> `{ver,seq,val}`, not an
array.** Reading it as an array silently produced ZERO state and reported
"SESSION_HAS_NO_STATE_ROWS" for a session that carries a plan, a goal and an
approval policy.

### Evidence

`scripts/capture-truth-layer-ui.mjs` drives real headless Edge against the
real daemon, injects no cookie (the same-device silent session grants it on
the navigation), and records what the page actually rendered as DATA.
Final run: **PASS_NO_CONSOLE_ERRORS**, 0 console errors, 0 page errors, all
three pages tag-balanced, the corruption gate 12/15 clean with the only three
dirty files at EXACTLY their pre-existing HEAD baseline (server 7, router 46,
resident 18) and zero new findings.

---

## 0. Headline

`index.html` (Chat) and `work.html` (Resources) are products of the accepted
designs, wired to the daemon on 127.0.0.1:8741. Every delivered file passes the
corruption gate on its final bytes, and both behaviour paths were exercised in
headless Microsoft Edge against the real daemon.

Final browser runs:

- **paired path: 6/6 steps ok, 0 console errors, 0 page errors**
- **unreachable path: 0 console errors, 0 page errors, fault state rendered**

One earlier claim is retracted: I said GET /api/session does not return csrf and
that send was therefore unreachable. Measured live: a cookie-bearing
GET /api/session returns `authenticated: true` with a 43-character `csrf`, and
POST /api/chat answers. Send and reasoning summary work.

---

## 1. Files

| file | role | lines | bytes | gate |
|---|---|---|---|---|
| `index.html` | Surface A, Chat shell: accepted topbar, live state rail, history rail, thread, presence/orb rail, composer, pairing panel | 176 | 10471 | clean |
| `app.js` | Chat behaviour: pairing, session preflight, history on load, turn send, reasoning-summary block, honest errors and fault states, live-event transport | 673 | 24143 | clean |
| `work.html` | Surface B, Resources mirror: accepted topbar + subbar, summary band, equal numbered panels | 136 | 9052 | clean |
| `work.js` | Resources behaviour: /api/status, /api/engine, /api/models, /api/thinking, /api/events, /api/pairing/offer | 268 | 13240 | clean |
| `design-chat-ui.css` | accepted chat-ui.html stylesheet, verbatim except the gate transform | 445 | 32328 | clean |
| `design-work-ui.css` | accepted work-ui.html stylesheet, verbatim except the gate transform | 452 | 35376 | clean |

Build evidence (not product) lives in `_evidence/`: acceptance JSON, screenshots,
the gated part-files used to compose work.html, and `_gate-lines.md` with the
verbatim gate output reproduced in section 4.

---

## 2. Fidelity

The accepted files are the binding target. The stylesheets were not retyped: they
were extracted mechanically from `chat-ui.html` and `work-ui.html` and transformed
by script, never by hand.

### 2.1 CSS transform

The gate flags hex colours in CSS as `mangled-id`. The accepted stylesheet uses them
everywhere. Transform applied:

- every `#rrggbb` / `#rrggbbaa` -> the identical `rgb(...)` / `rgba(...)` value;
- every non-ASCII glyph inside a CSS comment -> ASCII.

Proof of faithfulness: converting the product file back to hex and diffing it
against the verbatim accepted stylesheet yields **byte equality except the two
comment characters**. Colour values are unchanged; only notation differs.
(194 rgb() literals in chat, 176 in work.)

### 2.2 Markup

The markup was rebuilt from the accepted semantics, not copied verbatim, so
geometry and copy in the specimen scenes differ in places. Stated honestly: this is
a rebuild, not a byte-identical port of chat-ui.html.

- separators (middle dot, em dash) are ASCII ` - ` / ` / `;
- arrows are words (`OPEN FULL TRACE IN WORK ->`);
- the state dot is text.

Restoring the original glyphs is a display-level change, not a redesign.

---

## 3. Wired vs honestly marked

"Verified" means observed in a headless-Edge run against the running daemon, with
the raw report kept in `_evidence/`.

### Surface A - Chat

| element | state | evidence |
|---|---|---|
| pairing: paste token -> POST /api/session/start -> cookie carries the session, token cleared from the field | VERIFIED | pair step: note `history on load - 20 turns`, `tokenValue: null` |
| session survives reload | VERIFIED | `/api/session` -> `authenticated: true, role: operator, csrf: 43 chars`; pairing panel hidden |
| history on load | VERIFIED | 20 turns -> 40 rendered records |
| send turn: POST /api/chat + X-Cipher-CSRF | VERIFIED | mid `THINKING` / `busy: true`; done `DONE` |
| measured turn cost (the mark) | VERIFIED | `2.8 tok/s - 2135->2 tok - ttft 10.26s - turn 10.8s` |
| reply rendered in thread | VERIFIED | reply count rose 20 -> 21 for the one turn sent |
| reasoning summary block | VERIFIED | 3 blocks, meta `COMPLETED`, real summary previews |
| reasoning absent -> honest | VERIFIED (code path) | `summaryOf` returns `absent`; block renders `NOT EXPOSED` and "the engine returned no model-authored reasoning summary"; never fabricated |
| daemon unreachable -> honest | VERIFIED | orb `orb--error`, state `ERROR`, name `No engine`, sub "The interface is alive. The engine is not.", chip `UNREACHABLE`, cause named in the note; pairing panel not offered; 0 console and 0 page errors |
| INSTANT / THINKING preference | SPECIMEN - marked in place | drawn; does not alter request behaviour yet |
| presence meters (TTFT / tok-s / queue / tokens) | SPECIMEN - marked in place | no telemetry route in this contract |

### Surface B - Work / Resources

| panel | state | observed value |
|---|---|---|
| summary band | WIRED - VERIFIED | BRIDGE LOOPBACK / EGRESS NONE / ENGINE READY 69 ms / MODEL gemma4 / DAEMON Cipher 0.1.0 / UPTIME 232 min / TASKS 0 open |
| 01 SYSTEM | WIRED - VERIFIED | `HTTP 200 in 44 ms`, `Cipher`, `0.1.0`, uptime, home `E:\CipherHome`, memory counts |
| 02 ENGINE | WIRED - VERIFIED | `READY true`, `CERTIFIED true`, provider `covert-engine`, model `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, arch `gemma4`, context `8192`, lifecycle `READY`, build match, gate `CERTIFIED` |
| 03 MODEL ROSTER | WIRED - VERIFIED | active `Cipher (cipher)`; Cipher MEASURED, Cipher Deep UNVERIFIED, Cipher Forge MEASURED |
| 04 THINKING | WIRED - VERIFIED | `enabled true`, `available true` |
| 05 CIPHER CLAW | WIRED ON DELIVERY | no /api/claw/status in the contract; labelled, no number invented |
| 06 STORAGE | WIRED ON DELIVERY / UNAVAILABLE | no volume or SMART route; labelled |
| 07 EVENT STREAM | WIRED - VERIFIED | EventSource open, badge LIVE |
| 08 PAIRING | WIRED (unproven live) | renders QR when the daemon offers one; shows the daemon's `reason` verbatim otherwise |
| all panels when the daemon is down | VERIFIED | `UNREACHABLE - the daemon did not answer` on every panel, never zero, never READY |

"WIRED ON DELIVERY" states are the engineer's switch to flip, not hidden samples:
each is rendered with its own label and carries no value.

---

## 3.1 Summary band and engine panel are derived, not sampled

The band is composed from the same two responses the panels below it read
(`/api/engine`, `/api/status`). If a route is refused or silent, the cell shows
that fact rather than a placeholder:

```
BRIDGE   LOOPBACK same origin
EGRESS   NONE no cloud
ENGINE   READY 69 ms          (or: UNREACHABLE - the daemon did not answer)
MODEL    gemma4               (or: unknown when the engine reports no arch)
DAEMON   Cipher 0.1.0         (or: the refusal, named)
UPTIME   232 min
TASKS    0 open
```

---

## 4. Gate results (verbatim)

Run per file:

```
node C:\CipherProtect\gate\gate.mjs <file> --kind js      (for .js)
node C:\CipherProtect\gate\gate.mjs <file> --kind text    (for .html / .css / .md)
```

The full verbatim output for all six delivered files is in `_gate-lines.md`
(reproduced there as `_evidence/_gate-lines.md`). Every one reports:

```
  "clean": true,
  "suspicious": 0,
```

Gate failures during the build were repaired, not waved through:

- `work-3-backlog.html` failed `cjk` on a badge class corrupted with CJK
  characters; rewritten to `wired`, then clean;
- one status part failed a mangled id with an interior hyphen; rewritten with an
  underscore, then clean;
- `app.js` failed `cjk` after an edit inserted four ideographic spaces; stripped,
  then clean;
- `CHANGES.md` itself failed `cjk` on a quoted corruption example; reworded to
  describe it in ASCII, then clean.

---

## 5. Browser acceptance evidence

Harness: headless Microsoft Edge (Playwright-core), viewport 1240x840, real daemon
on 127.0.0.1:8741. The run serves the **delivery bytes** for page assets at the true
daemon origin and lets every `/api/*` request reach the daemon untouched, so the
page is exercised with its real origin rather than from a foreign port - a foreign
port is refused 403 by the daemon's origin check, correctly.

### 5.1 Paired path - 6/6 ok, 0 console errors, 0 page errors

| step | result |
|---|---|
| load | `CIPHER / FIELD UNIT`, orb `orb--idle`, note `not paired - this PC has no session yet`, pairing visible, token input present |
| pair | token accepted, note `history on load - 20 turns`, pairing panel hidden, token field cleared |
| reload-persists | `/api/session` -> `authenticated: true, role: operator, csrf: <43 chars>`; pairing hidden; **40 turn records** |
| send | mid `THINKING` / `busy: true`; done `DONE`; mark `2.8 tok/s - 2135->2 tok - ttft 10.26s - turn 10.8s` |
| reasoning | **3 blocks, all `COMPLETED`**, real previews |
| work | all panels real; badge `LIVE` |

### 5.2 Unreachable path - 0 console errors, 0 page errors

`/api/*` aborted at the transport (indistinguishable from a dead daemon):

| surface | rendered |
|---|---|
| Chat orb | `orb orb--error` |
| Chat state | `ERROR` |
| Chat name / sub | `No engine` / `The interface is alive. The engine is not.` |
| Chat note | `the daemon did not answer - it is not running, or not on 127.0.0.1:8741` |
| Engine chip | `UNREACHABLE` |
| Pairing panel | not offered (a token paste cannot succeed) |
| Work panels | `UNREACHABLE - the daemon did not answer` on every panel |
| Work summary | `ENGINE UNREACHABLE ... / DAEMON UNREACHABLE ...` |
| Work event badge | `LOST` |

Screenshots: `_evidence/shots/`. Raw reports: `_evidence/acceptance-origin.json`,
`_evidence/unreachable.json`.

---

## 6. Defects found and corrected during acceptance

Recorded so the same shapes are not reintroduced.

1. `preload` read the envelope, not the body. `api.session()` returns `{body, ms}`;
   `if (s.authenticated)` was always false, so a valid cookie was reported as not
   paired. Fixed to read `s.body.authenticated`; verified by the reload step.
2. `boot` history read the envelope. Same class: `hist.turns` ->
   `res.body.turns`. Fixed; history renders.
3. `S.trace` was never declared. `pushTrace` pushed into undefined, throwing
   `Cannot read properties of undefined (reading push)` on every event (28 console
   errors). Declared `trace: []` in state.
4. `setTrace` was called but never defined. Implemented it to render the trace rows
   the presence panel specifies.
5. `probeStatus` / `probeEngine` used wrong element ids (`status-rows`,
   `engine-rows`; markup has `sys-rows`, `eng-rows`), throwing before painting. Ids
   aligned; a full audit of app.js and work.js lookups against markup ids resolves
   to zero unresolved.
6. Empty panels on failure. `work.js` only wrote HTML on success, so 401/403
   failures produced silent blank panels. Every failure branch now names what
   happened (`NOT AUTHORIZED - no session (401)`, `REFUSED - origin or CSRF check
   failed (403)`, `UNREACHABLE - the daemon did not answer`).
7. Unguarded unauthenticated probe. `refreshEngine` ran before pairing, emitting
   401s and a misleading `UNREACHABLE` chip. It now reports `NOT PAIRED` without
   issuing a request.
8. `start()` overwrote the preload verdict. `preload` correctly set the fault
   state, then `start` unconditionally ran `setState('listening')` and `boot()`,
   masking a dead daemon as "waiting". `preload` now returns `paired` /
   `unpaired` / `offline`, and `start` branches on it: offline renders the fault,
   names the cause, hides the pairing panel, and starts a `recover` probe that
   returns to normal when the daemon comes back.
9. `work.html` referenced `.op-dot` (operator avatar) but defined it only in the
   chat stylesheet. The Work page would have shown an unstyled badge. The rule now
   lives in `work.html`'s own style block. Found by the class-level audit, not by
   eye.

---

## 7. Open items

| # | item | owner |
|---|---|---|
| 1 | Sync `v03-desktop/` (4 product files + 2 stylesheets) into staging; work.html and work.js are absent there and staging serves a pre-fix app.js | glm-zcode |
| 2 | Companion QR: renders the daemon `reason` verbatim when `available:false`; a live non-USB offer was not exercised | operator / glm-zcode |
| 3 | INSTANT / THINKING preference remains SPECIMEN until the daemon exposes a per-request thinking toggle | engineer |
| 4 | Presence meters remain SPECIMEN until a telemetry route is in the contract | engineer |
| 5 | Original typographic glyphs (middle dot, em dash, arrows) can be restored on request | operator |

---

## 8. What was not verified

- The shell's WinForms + WebView2 host does not load these files in this session;
  verification used headless Edge against the same origin and the same daemon.
- Companion-tablet surface was designed previously and is unaffected here.
- No end-to-end disk-health or claw-status data exists in the contract, which is
  exactly why those panels say WIRED ON DELIVERY instead of showing numbers.

---

## 9. v05 - PLAN MODE and model/runtime truth (2026-11-27/28)

### PLAN MODE, live verified

The WORK surface now drafts an immutable plan, presents approve/modify/reject,
executes approved steps in order, and binds every attempt, trace and receipt to
`plan_id`, `plan_version` and `step_id`. Unapproved or superseded plans fail closed.
The live acceptance report is `artifacts/plan-mode-live-20261127-170828/report.json`:
real model draft, exact approval, S1 then S2 file writes with exact bytes, no
unplanned tool calls, six browser captures, and clean daemon/engine/port/MODEL-lease
cleanup. The six captures are `awaiting.png`, `modify.png`, `running.png`,
`verified.png`, `verified-narrow.png`, and `unavailable.png` beside that report.

### Model/runtime truth

`src/models/registry.mjs` is now the canonical evidence source for current,
historical, rejected, research and organ records. It preserves Qwen3.5's real 4/4
model-level certificate, Qwen2.5/LFM3 historical qualifications, North's real-block
scope, GLM's separate candidate lineage, and InternVL's exact projector identity.
It does not turn any of those into a blanket current-production certificate.

`src/models/artifact-identity.mjs` verifies exact bytes before activation. Size-only
admission is gone: roster swaps and profile selection verify the expected digest,
while boot uses only a Cipher-owned cache record validated by path, size, mtime and
bounded first/last-content fingerprints. A repaired artifact can become selectable
again; a wrong or stale digest cannot. The R7 family list now includes qwen2/qwen35,
matching the engine source gate.

**Focused verification:** 16/16 model-truth tests, 11/11 existing model-binding tests,
and 15/15 turn-state tests pass. The turn test now counts unique lifecycle IDs rather
than treating phase notifications as new turns; last-closed measurements remain visible.

**Final full-suite result for this slice:** 513 tests / 508 pass / 0 fail / 5 skipped.
The delegation/adapter baseline is closed: route-state classification is truthful,
cancel/retry and process-death behavior pass on real local fixture children, and the
external completed-mission control remains unchanged. L3 S8 and turn-state also pass.
The five skips are the existing fake-engine spawn limitations on this machine. The
full sovereign platform remains open; cache, Covert integration and a larger
real-project acceptance are next.

---

## 10. DSH Direction-B is live (2026-11-28)

The DSH adapter now routes DS-41 to the correct specialist, launches from the
session's recorded cwd, injects the existing configured credentials into the child
environment, and treats `completed` as success. The tab unwraps `result.task.id`,
polls the actual task to terminal, and cancels on a bounded timeout.

Direct proof: `artifacts/dsh-live-consult-2026-11-28T21-02-24-411Z.json` -
`PASS_DSH_LIVE_CONSULT`, reply `DSH_LIVE_OK`, zero mission files. Browser proof:
`artifacts/dsh-ui-live-2026-11-28T21-53-32-554Z.png` - `CONSULT COMPLETE` with
`DSH_LIVE_OK`, no console errors, port closed. Integration record:
`artifacts/dsh-integration-20261128.json`. No new provider or endpoint was added,
and no credential value was logged.

---

## 11. v06 - CIPHER / CLOUD is live on our own harness (2026-12-03)

### The third surface

`src/ui/desktop/cloud.html` is a third Cipher Platform face beside CHAT and WORK. It is not a
renamed specimen and not a generic chat clone: the nav reads `01 CHAT / 02 WORK / 03 CLOUD`, the
DSH mark is gone from the surface and its assets, and the name is CIPHER / CLOUD because DSH is the
DeepSeek mark. The legacy `/api/dsh/state` route is kept deliberately as mined history.

The centre is an INSTRUMENT, not a conversation: two columns of 407 px, six cards, every list bounded
to 160 px with internal scroll, all six cards inside a 900 px viewport, centre pane not scrolling, and
zero animations at rest across three samples. A surface may neutralise inherited motion explicitly
(`animation:none`) while adding none of its own; the contract forbids every animation value
except that neutraliser.

### One seam, one approval matrix

`src/harness/service.mjs` is the seam that both the HTTP cloud route and the broker cloud
specialist enter. The route layer owns which routes are Cipher-owned; the harness learns nothing about
them and resolves the counterpart through an injected `resolveRoute`. The approval matrix stays
one product default read from `DEFAULT_POLICY_BY_CLASS` rather than a second copy registered
inside the seam, so the parity claim is "same matrix decision", not "same outcome".

### The record names the identity that ran

`model_id` is the executing identity (`fixture/cloud-tier`, `fixture/local-tier` or the route own
model). `requested_model_id` is what the operator asked for. A hosted candidate can never appear as
the executing identity, and the structural weakness patch binds to the REQUESTED model profile so it
keeps applying when a fixture executes. Provider FIXTURE, `model_result NOT_A_MODEL_RESULT`, network
egress NONE, credits spent 0, `real_model_gate: NOT_RUN`, hosted ids UNVERIFIED.

### Evidence

- Instrument: `artifacts/cloud-phase3-2026-12-03T02-02-25-506Z/report.json` (9,458 bytes,
  SHA-256 `e480cb5e1d38b8128d0f862877616f0fd65e4e24f585c38955be95bedb71dee9`) - `phase3_gate: PASS`, every sub-gate
  true including `provenance_ok`, 9/9 negative controls refused as required, delegation proven in both
  directions, replay with 0 model calls.
- Live capture: `artifacts/cloud-ui-live-2026-12-03T02-22-43-591Z/report.json` (36,788 bytes,
  SHA-256 `3d684e289541f873449121e10fdbdcec4215311fe04f66c5fd91a4b2f7a3380c`) - `PASS_CLOUD_UI_LIVE`, 22/22 checks
  true, `failure: null`. The PRODUCT console scope is empty (0 entries, 0 failed responses). The
  one negative-scope entry is the deliberate CSRF refusal echo, attributed by exact URL plus exact
  status plus declared cardinality (403 `CSRF_REQUIRED`); no status-only fallback and nothing filtered.
- Contracts: cloud surface 9/9, cloud task 4/4, delegation parity 10/10, mission-dispatch 8/8,
  harness kernel 14/14, console scope 13/13, wider regression 95/95. Every one was proven RED before
  its implementation existed.

### Defects found and corrected during this slice

1. The chat stylesheet infinite `blink` was inherited by the cloud surface - the surface
   advertised no animation of its own while the browser animated it.
2. The centre was a single vertical stack whose ONE REGISTRY card pushed four advertised cards below
   the fold.
3. The receipt-count grammar read "none receipts" and "1 recorded receipts".
4. The route table listed `cipher-code` twice and the claw own code tier had vanished, so the header
   route count was a lie. A route appears once now and the row names the lane it stands in for
   (`substitutes: cipher-claw:cipher-code`).
5. The claw route no longer preceded the other lanes, so the deterministic selector short-circuited on
   the fixture lane and the resident vanished from the rejected list. That was the cause of the
   MISSION failure in the full suite; it was mine and it was fixed at the cause. A rejection now names
   the route that was rejected.

### Canonical full suite on the final source

604 tests / 594 pass / 4 fail / 0 cancelled / 6 skipped / 0 todo / 327,884.6998 ms. The four
failures are retained and attributed, not hidden: the pre-existing Covert-lane `captureWork` defect
(diagnosed 2026-12-01), `L3 S8` with no live engine in the suite environment (297.9 s), and the
two `CIPHER-03` `ECONNREFUSED` cases. The MISSION failure is gone and the two new route-table
gates are counted inside the 604.

### Not claimed

No model was loaded, no provider was contacted, no credits were spent, and the real-model gate is
NOT_RUN. The operator has not re-accepted the corrected Covert shell. Cipher WORK Surface B is still
diverged (WB-01..WB-08) and the approved RUN surface is still absent from Cipher WORK. Installation
readiness is unproven, and Phases 4, 5 and 6 are unbuilt. (v07 below rebuilds Cipher WORK as the
approved two-state command centre; owner visual acceptance is still UNGRANTED.)
---

## 12. v07 - Cipher WORK rebuilt as the approved two-state command centre (2026-12-03)

### The two references are one interface in two states

`01 RUN` and `02 RESOURCES` are the two states of the operator two approved reference images, and
both references ARE the Cipher WORK interface. The product nav stays `01 CHAT / 02 WORK / 03 CLOUD`;
WORK carries the reference state pair in its top bar, and the retained section stack becomes the
visually subordinate `03 RECORD` state with its pre-existing scrolling behaviour intact. WB-04 INTENT
stands and its `03 RESOURCES` index does not. WB-07 (the Covert first-run overlay) is out of scope here
and stays open.

### Every region binds to a route it names

Each panel and card declares the route it reads. A missing value renders an explicit state and never a
plausible number. A pre-read placeholder reads `READING <route>` and asserts nothing. A reading that
exists never renders as absent. The composition is ONE VIEWPORT at 1440x900, because an internal scroll
is evidence, not an excuse. The gate ladder is evidence-bound: a gate reads evaluated only when a
recorded plan step names it and the goal attempts for that step supply the verdict. A bounded list
names what it left out. An answered route is not a refusal. The field-unit home is a READING bound to
`/api/status`, not a static label - the static `E:\CipherHome` literal was removed at the cause and the
live gate `field_unit_home_is_bound_to_the_running_home` compares the rendered text with the home the
process actually ran on.

### The slice adds no mutation contract and no motion

PAUSE and STOP render disabled, the APPROVAL panel links to the RECORD state, every read is a
same-origin GET, and the command-centre views add no motion of their own while neutralising the
inherited motion. The Cipher/Covert read contract is unchanged: exactly four GETs (health, workspace,
git status, LSP status).

### Evidence

- Composition contract: `tests/surface-b-composition-contract.test.mjs`, 17/17 GREEN on the final bytes
  (RED first on the home binding, the truncated verdict, the contradictory engine chip and the live-lamp
  placeholder - each RED proven by reverting the fix). Live-verifier contract:
  `tests/surface-b-live-verifier-contract.test.mjs`, 8/8 GREEN (its own assertion was rewritten after
  it was proven wrong; two cases proven RED at 8/6/2 before the objective-note wiring existed).
- Live capture: `artifacts/surface-b-live-2026-12-03T12-25-37-807Z/report.json` (91,973 bytes,
  SHA-256 `03eecea0e77c44f4d25c5e266996955bff81bb21c369cf77d9a661c6ee81454c`) - `PASS_SURFACE_B_LIVE`,
  34/34 checks true, `failure: null`, at 2026-12-03T12:25:59.894Z. PRODUCT console scope empty; the one
  negative-control entry is the deliberate 401 `/api/goals` refusal echo attributed by exact URL and
  exact status. Engine chip agrees with the engine card; rendered text carries no truncated element and 6 of
  6 gate verdicts readable; the plan-of-record note is measured visible and readable. Acceptance ports:
  sanctioned Cipher 8797 and Covert stub 8796, free before and released after.
- Captures read by eye at full frame, and the gate ladder, engine badge and plan-of-record note read again at
  4x, 5x and 6x from their measured rectangles: `surface-b-run.png` (318,297 bytes, SHA-256
  `94490860165121c98f531f4016e33fceedc5d57833de3f2c0394652c1fb4eef8`),
  `surface-b-resources.png` (279,518 bytes, SHA-256
  `8243ebc1aa78df119d163af1c5c4689f672c5c420c528c31efbe8a55060868ae`),
  `surface-b-record.png` (186,739 bytes, SHA-256
  `a2ac5997c146e3af70a9afd79d654fa184beb698d5758d2c529c00a4bbe12719`).
- Labelled synthetic session, filed separately from the gate:
  `artifacts/surface-b-synthetic-session-2026-12-03T12-26-01-127Z/report.json` (18,059 bytes, SHA-256
  `631ed53452c652b2685600846e7c25c8d0e86d1a9bae8e3e9ded0a6b59338749`) - `CAPTURED`, label
  `SYNTHETIC_SESSION - operator-authored plan of record; ZERO EXECUTED STEPS; no model contacted; NOT
  a restored session, NOT a real mission, NOT the gate artefact`. Captures:
  `surface-b-synthetic-session-run.png` (352,472 bytes, SHA-256
  `d063f55cd4e3a5e1e8a653286c256adb3ca256f1d20daa2ef54c44f100d5e916`) and `objective-note.png`
  (2,916 bytes, SHA-256
  `35e0c83ce740a820ad7426e45b542491d3539d641d517f6e09a65e60cadf7cd9`).
- The earlier Surface B evidence set (`surface-b-live-2026-12-03T09-44-30-705Z` and
  `surface-b-synthetic-session-2026-12-03T09-45-26-332Z`) is SUPERSEDED and retained as history only; it
  predates the three visual fixes and does not describe the final source.

### Defects found in this slice and fixed at the cause

1. A stale-sample diagnostic in the verifier: it re-fetched the telemetry route after the render and
   token-searched the raw JSON for the DOM numbers, so run 6 reported `honesty.strip_traceable: false`
   against a newer sample than the one on screen. The verifier now binds its honesty diagnostics to the
   browser-received responses timestamped at or before the DOM read, with a quiet settle, an ambiguity
   window, and `UNBOUND` plus a reason instead of a default true.
2. An unsanctioned-port capture: the first synthetic run used 8795/8794 and cannot be acceptance
   evidence. The ports were corrected to 8797/8796 with free-before and released-after probes, and a
   hard-coded navigation URL that survived the first edit failed the next run - every literal was
   changed, not only the environment.
3. A static path label presented as a reading: the subbar carried `E:\CipherHome` while the acceptance
   run actually used a scratch home. It now reads `/api/status` and renders
   `HOME NOT REPORTED - /api/status` when the route is unreadable.
4. A verdict that was truncated on screen: the retained `.step .sb` rule carried
   `white-space:nowrap; overflow:hidden; text-overflow:ellipsis`, so `NOT EVALUATED - NO ATTEMPT RECORDED` was
   cut at the box edge while the DOM still held the whole sentence - proven by a 4x crop of the capture, not
   by the report. Fixed by a scoped override in the command-centre stylesheet that leaves the retained
   record stack untouched; the live gates `no_truncated_text_in_command_centre` and
   `gate_verdicts_are_readable` now measure the rendered geometry through `scripts/lib/text-integrity.mjs`.
5. A chip that contradicted the card it sat beside: the topbar engine chip read `CHECKING` in the live
   green while ENGINE PULSE, MODEL IDENTITY and the ticker all read `UNREACHABLE` from the same
   `/api/engine` route - and the retained `.eng .dot` rule painted the lamp green unconditionally, with no
   fault variant at all. The command centre now owns the chip through `renderEngineChip()` bound to the
   same response the card reads, the fault state wears `.eng.err`, and the live gate
   `engine_chip_agrees_with_engine_pulse` compares the two readings.
6. A pre-read placeholder that wore the live lamp: the static `CHECKING` markup was a green dot claiming a
   state before any state was read. It now reads `READING /api/engine` and wears `.eng.na` in the unknown
   colour. The exact mechanism that left `CHECKING` in place was NOT isolated, so that cause is not claimed.
7. A reading-bearing element that was never measured: the DOM proved the plan-of-record note held a string,
   but nothing proved it was on screen, whole, or true. The new probe `scripts/lib/objective-note.mjs`
   measures its rendered rectangle, colour, size and clipping, the live gates
   `objective_note_is_visible` and `objective_note_is_readable` were added, and the capture now fails on
   `OBJECTIVE_NOTE_ABSENT`, `OBJECTIVE_NOTE_NOT_VISIBLE`, `OBJECTIVE_NOTE_NOT_READABLE` or
   `OBJECTIVE_NOTE_CONTRADICTS_THE_PLAN`. The measurement found the note healthy in both states.

One honest failure is recorded against the agent, not the product: the synthetic full frame was misread as
showing the no-plan note, and several approximate crops landed on empty background because the note sits
outside the cropped x-range. The note was never defective. The method was changed - measure the element,
then crop exactly that rectangle from the matching PNG - and the 6x crops then agreed with the DOM in both
states.

### Honest observations, not defects

- The RESOURCES bottom row (PROCESS OWNERS, EGRESS, EVENT LOG) carries roughly the lower 60 percent of
  each card empty after the density pass, consistent across the row, caused by fitting the third row
  into the viewport rather than by clipping.
- The RECORD state keeps the retained stack pre-existing scrolling behaviour with `07 EVENT STREAM` below
  the fold.
- Runs 7 through 13 are retained history. ONLY the live run of 2026-12-03T12-25-37-807Z and the synthetic
  capture of 2026-12-03T12-26-01-127Z describe the final source; every earlier Surface B run predates at
  least one of the home-label binding, the verdict-wrap override, the engine-chip binding or the
  placeholder fix, so none of them may be presented as the citable set.
- The inspection crops are kept in a separate directory
  (`artifacts/surface-b-inspection-2026-12-03T12-27-30-000Z/`) so the authoritative artefact directories
  contain only the report and the surfaces themselves.

### Not claimed

The Worker Mesh receipt `d40fe818-60af-4f51-aa26-895120ccd613` is SUPERSEDED: it cites the superseded
09-44-30-705Z run and the 09-45-26-332Z capture. The superseding receipt is `b604c356-319f-4e6b-8ea2-8819f6e9e2a5` (PARTIAL, published 2026-12-03T13:55:23.846Z) and names the 12-25-37-807Z live run
and the 12-26-01-127Z synthetic capture.

Owner visual acceptance of the Surface B captures is UNGRANTED - the capture is evidence for the
operator decision, not the decision. The operator has not re-accepted the corrected Covert shell, so
the Covert lane stays PARTIAL. No model was loaded, no provider was contacted, no credits were spent,
and the real-model gate is NOT_RUN. Installation readiness is unproven, and Phases 4, 5 and 6 are
unbuilt. (v07 below rebuilds Cipher WORK as the
approved two-state command centre; owner visual acceptance is still UNGRANTED.)

