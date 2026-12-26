# Face audit — every button and every setting, with my own eyes (2026-12-24)

Driven in the in-app browser against the live daemon (engine READY, resident
`gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, build
`covert-engine-inprocess-b12969-allfam-r8-20261222`). Every row below was clicked or read on
the real page; nothing is inferred from code.

## 1. What was tested and what happened

### 01 LOCAL — the main face

| control | what I did | result |
|---|---|---|
| 01 LOCAL / 02 CLOUD | clicked 02 CLOUD, then back | navigates; both pages render |
| SETTINGS | clicked | opens the settings page |
| OPERATOR | clicked with a pending record, then with none | with a record it opens the cloud-delegation window; with nothing pending NOTHING appears (finding 7) |
| ENGINE pill | read | status display, not a control |
| MISSION list | read | 50 goals on record, mostly stale acceptance fixtures (finding 6) |
| PAUSE / STOP (objective) | read while the goal is not running | correctly disabled, with the reason shown; not exercised on a running goal (limits) |
| BUDGET / STEP | read | display only, not controls |
| IDLE / WORKING / THINKING / DONE / ERROR | clicked each | status chips (`span`), not filters: the transcript is byte-identical under all five (35,994 chars) |
| EXPAND FULL / COPY | clicked | EXPAND toggles to COLLAPSE; COPY reports COPIED; blocks with no summary keep COPY disabled with the reason |
| TALK / PLAN / BUILD | clicked each | the clicked mode gets `on` and the hint changes; BUILD restored |
| THINKING | clicked twice | THINKING ON -> INSTANT -> THINKING ON |
| MODEL menu | opened, read, closed | lists the roster tiers with a SWAP button each; no swap performed (limits) |
| COMPACT | clicked | compacted, checkpoint `ckpt-main-207`, conversation archived (23,427 bytes) |
| SEND | sent a turn | the turn ran and its receipt was painted (24.6 tok/s, 2410->170 tok, ttft 7.06 s) |
| STEER | steered a running turn | recorded and reported honestly: "steer NOT_SEEN - the turn closed before the model read it" |
| QUEUE | queued during a turn | the queued turn ran after the first: "queued -> QUEUED" with its own receipt |
| STOP | stopped a running turn | cancelled: "failure: CANCELLED", 0 tool calls executed |
| APPROVE / DENY | DENY on a real record | "Recorded denied.", the panel returned to "No decision is waiting." |
| TURN LIVE ON / OFF | toggled | armed with a one-shot recording, then off: `mic: muted`, `state: SLEEPING` (finding 4 on the stale CAPTURE text) |
| a dropped chat connection | simulated (the POST rejected 3 s after it was sent) | FIXED in dcfec62: the face says the connection dropped while the turn was running, clears the composer, and paints the finished turn with its receipt |

### SETTINGS

| control | what I did | result |
|---|---|---|
| STORE / INSTALLED | clicked both | INSTALLED lists the roster tiers with battery state (finding 2) |
| MODELSCOPE / HUGGING FACE | switched both ways | each source has its own search box and note |
| Hugging Face search | searched "qwen3 4b gguf" | 20 real results, anonymous, no token sent |
| ModelScope search | not run | limits |
| ADVISOR ON / OFF | toggled | applies and persists |
| ADVISOR REGULAR / WHEN ASKED | toggled | applies and persists; the value shows as the raw enum `when_asked` (finding 10) |
| ADVISOR timeout / default / effort / context | read | display only; DEFAULT ADVISOR is "none named" (finding 3) |
| SUBAGENTS ON / OFF | toggled | applies and persists |
| SUBAGENTS FEWER / MORE | clicked | concurrency 2 -> 3 -> 2, persists |
| SUBAGENTS EXPLORE / WORKER / VERIFIER | toggled verifier | roles change and restore, persist |
| SUBAGENTS 15 MIN / 30 MIN / 1 HOUR / NO LIMIT | clicked | max runtime 30 -> 60 -> 30, persists |
| MCP ADD (empty) | clicked | refused: "a server needs a name and a command" |
| MCP RELOAD | clicked | "Reload applied"; no server configured |

### 02 CLOUD

| control | what I did | result |
|---|---|---|
| PROVIDERS list | read | MiniMax ON, NVIDIA NIM ON, AMD Token Lab (plan) ON, AMD Token Lab (plan 2) OFF with no credential |
| ENABLE with an empty slot | clicked | "Refused: UNKNOWN_PROVIDER_SLOT" |
| DISCOVER on an unknown slot | clicked | refused; no credits spent |
| MISSION provider select | read | the four slots |
| MISSION RUN with empty fields | clicked | "Choose a slot before a mission can run." and `{"ok": false, "error": "OBJECTIVE_REQUIRED"}`; no credits spent (finding 8 on the hint) |
| HONESTY panel | read | derived from receipts: credits spent 0, cost state NOT_REPORTED, hosted API ids UNVERIFIED |
| TYPED LIMITS | read | cloud:minimax USAGE_LIMIT_REACHED, 2026-12-22 (finding 9) |

## 2. Findings

1. **A dropped chat connection was reported as an unsent turn.** FIXED in `dcfec62` and proven with
   a simulated drop. Before: "The turn could not be sent: Failed to fetch" while the daemon ran the
   turn to completion, and the sent message stayed in the composer.
2. **The installed roster lists a tier whose artifact was deleted** ("LFM 2.5 2.6B Uncensored (Q8_0) -
   lfm2 - NOT READY"). This is DELIBERATE and tested: `tests/model-lineup-closure.test.mjs:97-105`
   pins the tier as an uncertified record with `present: false`, and the face shows it as NOT READY.
   The only open question is whether the face should hide absent tiers from the INSTALLED list; the
   roster record itself stays.
3. **The advisor has no default model named**, so turning it on has nothing to call.
4. **The LIVE panel's CAPTURE line stays "ONE-SHOT RECORDING ACTIVE" after LIVE is off.** The API
   says `mic: muted`, `state: SLEEPING`; the panel text is stale.
5. **A cancelled turn paints the ERROR chip.** `failure: CANCELLED` is the operator's own decision,
   not an error.
6. **Fifty goals are on record**, mostly stale acceptance fixtures, and they fill the MISSION panel.
   This is the clutter the operator named.
7. **The OPERATOR button gives no feedback when nothing is waiting.**
8. **The cloud RUN hint and its refusal disagree**: the hint says "Choose a slot", the refusal is
   `OBJECTIVE_REQUIRED`.
9. **The MiniMax cloud slot is usage-limited** (`USAGE_LIMIT_REACHED`, 2026-12-22).
10. **The review mode shows the raw enum** `when_asked` where the button says WHEN ASKED.
11. **Voice input cannot transcribe**: the ffmpeg build has no whisper filter and whisper-server is
    not on PATH; only the sherpa-onnx wake-word spotter is available. A voice-first CIRA needs an
    STT runtime.

## 3. Not tested, and why

- **PAUSE / STOP on a RUNNING goal.** A goal needs an approved plan revision before it runs; the
  plan turn I sent did not produce a plan, so the buttons stayed in their honest disabled state. A
  test goal (`g_a4a9db93`, "face audit pause/stop") was created and left OPEN in the home.
- **The model SWAP.** It reloads the engine; not exercised tonight.
- **The DELEGATE path.** It would spend cloud credits.
- **ModelScope search.** The input was collapsed when I first tried; the source switch itself works.
- The face was driven in the in-app browser; the operator's own browser may differ.

## 4. Evidence

- `evidence/approval-resume-live-20261224.json` (the failing run) and
  `evidence/approval-resume-live-20261225.json` (the green run).
- `evidence/push-gate-*.log` for every gated push.
- Screenshots were taken and read at every step; they are model-visible inspection evidence, not
  deliverables.
