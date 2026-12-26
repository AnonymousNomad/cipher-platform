# WS-2 item 10 — Side Chat real, Fork labelled snapshot (2026-12-23)

Repo: E:\pc-manager (working tree only; not committed, no git operations run beyond read-only inspection).
Owner decision recorded: **Side Chat real [default]; Fork labelled as a snapshot until continuation exists.**

## What changed

### src/harness/session-affordances.mjs
- `:32` — `FORK_SNAPSHOT_LABEL = 'snapshot (not continuable)'`; one source for the fork label.
- `:66` — `startTurn` refuses a snapshot child (`SNAPSHOT_NOT_CONTINUABLE`).
- `:99` — `sendMessage` refuses a snapshot child (`SNAPSHOT_NOT_CONTINUABLE`) so a fork cannot be continued through the unit.
- `:172-191` — `forkSession` marks the child `snapshot:true, continuable:false, kind:'fork_snapshot', label` and returns the same label on the result. Parent digest unchanged as before.

### src/harness/conversation-affordances.mjs
- `:36-42` — imports the same governed primitives a main turn uses: `normalizeChatMode/DEFAULT_CHAT_MODE/chatModeContext`, `providerGate`, `residentTurn`, `runWithDelegation`, `buildMarkFacts`, `ExecutionTrace/withExecutionTraceContext`.
- `:295-340` — `admitSideEngine`: mirrors router's `admitCertifiedEngine`; a caller-supplied `chat` seam is recorded N/A (`CALLER_MODEL_SEAM`), otherwise `providerGate()` is awaited and an uncertified engine gets the same `intent:'unrouted'` refusal receipt without calling the engine.
- `:342-352` — `engineGateReceipt` maps the gate to the same `engine_gate` receipt keys as the router.
- `:354-373` — `sideTranscriptPairs`: the side chat's own transcript as user/assistant pairs.
- `:376-521` — `sideChatFor` is now async and runs a REAL turn: records the user item in the side conversation, persists it, runs `runWithDelegation` → `residentTurn` with `turns: priorTurns` (prior SIDE turns only), `noRemember: true` (keeps the side exchange out of the resident's in-memory main history) and the mode-narrowed ctx; records the assistant reply in the same side conversation; sets `mark`, `mode`, `engine_gate`, `execution_trace` (same receipt shape as a main turn); never calls `appendChatTurn`, so the durable main chat log and the affordance main transcript do not move. Returns the turn receipt plus `side`, `main_digest_before/after`, `main_unchanged`.
- `:188-214` — `affordanceState()` state projection: side chats report `model_turns/mode/state`; every fork entry reports `kind:'fork_snapshot', snapshot:true, continuable:false, label`.
- `:684-703` — `forkFor` labels result and child snapshot/not-continuable.

### tests
- New: `tests/ws2-side-fork.test.mjs` — 6 boundary tests: real model turn + main transcript unchanged; side transcript continuation + main text never enters the side prompt; receipt shape parity with `router.handleMessage`; talk-mode narrowing reaches the resident; uncertified fake loopback engine refused with 0 chat calls; fork labelled snapshot in result/child/state and cannot be sent to or started. Model seam is the harness `chat` option (same as steer-direct-proof / context-engine-guarantees); uncertified gate uses the existing fake-loopback-engine pattern from named-capability-gate.test.mjs; CIPHER_HOME is a temp dir. No real model, no live state.
- Changed existing tests (reason stated in each):
  - `tests/conversation-affordances-wiring.test.mjs:35-46,110-122,133-138,158` — side chat now runs a model turn, so the tests await it and pass the `chat` seam + static projection; the side transcript now holds 2 items (question + reply) and the fresh-process count follows (1 → 2).
  - `tests/conversation-affordance-persistence.test.mjs:20-36` — awaits `sideChatFor` with the seam so the persisted side conversation is settled before the fresh-process read.
  - `tests/session-affordances.test.mjs:140-150` — fork child is now a snapshot: the old assertion that `sendMessage(child)` succeeds was replaced by the refusal (`SNAPSHOT_NOT_CONTINUABLE`), unchanged child, labels asserted. Assertion strengthened, not weakened.

## Validation

Fail-before (unmodified code, new test only):
```
cd E:/pc-manager; E:/nodejs/node-v26.4.0-win-x64/node.exe --test --import ./tests/isolation.mjs tests/ws2-side-fork.test.mjs
→ 6 tests, 6 fail, 0 pass (exit 1)
```

Pass-after (new test only):
```
tests/ws2-side-fork.test.mjs → 6 tests, 6 pass, 0 fail
```

Targeted regression (all affordance files + direct consumers):
```
tests/ws2-side-fork.test.mjs
tests/conversation-affordances-wiring.test.mjs
tests/conversation-affordance-persistence.test.mjs
tests/session-affordances.test.mjs
tests/desktop-affordances.test.mjs
tests/steer-direct-proof.test.mjs
tests/manual-compact-resident-context.test.mjs
→ 59 tests, 59 pass, 0 fail (exit 0)
```

## NOT verified / remaining risks

- **No live daemon/engine side-chat turn.** The 6 new tests use the harness `chat` seam (success path) and a fake uncertified loopback engine (gate refusal path). A production side chat answered by the certified loaded engine through `/api/session/side-chat` was not run live; daemon start/stop and model load were out of scope for this task.
- **Full suite not run** (explicitly excluded by the task). Only the 7 files above were run.
- **Terminal `/fork` wording not changed:** `src/tui/commands.mjs:46,592-596` still says "fork the conversation into a child session" and prints only child id/items/parent_unchanged; it does not render the new snapshot label. `src/tui/commands.mjs` is outside the owned file set. The fork receipt and state projection do carry `snapshot:true, continuable:false, label`.
- **Face:** the desktop face has no fork or side-chat control today (pinned by `tests/desktop-affordances.test.mjs:278-290`), so no face label exists to update in this item; the state projection (`/api/session/affordances`) now labels forks.
- **Server route passes only `text`:** `src/server.mjs:1722-1725` does not forward a chat mode, so a side chat runs as `build` regardless of the composer's current mode. `sideChatFor` accepts `chatMode` and honours narrowing/instruction (tested with `talk`), but wiring the route/composer mode is outside the owned files.
- Side chat concurrent with a live main turn was not exercised; the main turn token is never passed to a side turn, so a side chat cannot consume main steers.
