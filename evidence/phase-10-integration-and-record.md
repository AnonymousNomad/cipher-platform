# Phase 10 — Integration and record: the clean install and the end-to-end acceptance run

**Date:** 2026-12-11 · **Status: the clean install is MEASURED against the current tree, and the end-to-end
acceptance run is MEASURED. The phase does NOT close: its exit gate is the owner's acceptance, and the
honest record is still being written.**
**Evidence:** this file · `evidence/phase-10-artifact-manifest-20261211.json` ·
`evidence/phase-10-clean-install-20261211.json` · `evidence/phase-10-acceptance-run.json` ·
`evidence/phase-10-acceptance-client.png`
**Scripts:** `scripts/phase10-artifact.mjs` · `scripts/phase10-clean-install.mjs` ·
`scripts/phase10-acceptance-run.mjs`
**Product, uncommitted:** `E:\pc-manager\src\ui\desktop\app.js` (the chat body fix) ·
`E:\pc-manager\tests\desktop-chat-contract.test.mjs` (the new contract)

## 1 — The clean install, keyed to the artifact hash

The tree changed since the 2026-12-08 run, so the artifact was re-hashed and the gate re-run against it.

| | 2026-12-08 | 2026-12-11 |
|---|---|---|
| files | 831 | **851** |
| bytes | 18,304,856 | **18,449,518** |
| tree SHA-256 | 319b0c22… | **382e9af1ef15aa176280b0bf3f78b096479621707e48ded0adb3265179223633** |

All six checks pass against the new hash: the source still matches the manifest, the installed copy IS the
artifact (same 847 files, same tree hash), the installed daemon answers `/health` (2,557 ms), the install writes
its own operator token into the temporary home, the senses route answers 200, and the LIVE route answers 200.
Teardown: the daemon stopped, both ports closed.

**One reading changed, and it is a fact about the machine, not about the gate.** The 2026-12-08 receipt records LIVE
`qualified: false, missing: [the sherpa-onnx KWS runtime]`. The 2026-12-11 receipt records `qualified: true,
missing: []`, because the wake-word runtime is now installed and measured (D72). The gate itself did not change.

**What is still NOT proven by this gate:** a model turn (the models are separate artifacts and are not part of
the tree), the shipping format (the gate verifies a hash-keyed tree; a package can wrap it), and the operator's
home (nothing here touched it, by construction).

## 2 — The end-to-end acceptance run, through the real client

`scripts/phase10-acceptance-run.mjs` starts the real daemon on a scratch home, waits for the real resident model,
opens the shipped LOCAL face in a real browser, TYPES the question into the shipped composer and sends it through
the shipped form, then watches the turn, reads the product's own routes, reloads the client and restarts the
daemon. Everything it starts, it stops.

| measurement | value |
|---|---|
| the question was typed into the shipped composer | “In one sentence, what is the capital of Portugal?” |
| the shipped form submitted it | yes, `/api/chat` **200** |
| the reply the model gave | **“The capital of Portugal is Lisbon.”** |
| engine | `covert-engine-inprocess-b11946-gemma4-r7-20261117`, model `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` |
| usage | prompt 2,046 → completion 7 tokens (2,053 total) |
| timings | prompt 9,171.8 ms · decode 966.2 ms · TTFT 9,883.2 ms · 7.24 tok/s · turn 10.5 s |
| the turn receipt | `turn_id turn-1-mxjkpfi3`, `exit_code 0`, `outcome ok`, `source chat`, `model_calls 1` |
| the turn's evidence keys | data · delivery · engine · engine_gate · evidence · execution_trace · identity · intent · mark · private_reasoning_observed · reply · state |
| the mark | fingerprint `04cd3d11`, “7.2 tok/s · 2046→7 tok · ttft 9.88s · turn 10.5s” |
| the output ceiling receipt | `cipher-harness-turn-budget/1`, 7 of 1,024 tokens used, over_ceiling false |
| the window in that receipt | maximum 8,192 · default 6,144 · rot 4,915 · output reserve 1,536 · checkpoint 4,377 · compaction ran false · rot not reached |
| the transcript in the client | ONE Parrot-style exchange: the operator's line and the model's reply |
| longitudinal observation 1 — the client is reloaded | the turn is still in the transcript (2 lines, answer present) |
| longitudinal observation 2 — the daemon is restarted | the chat history still holds the turn and the same answer |
| teardown | the platform's own `/api/engine/hold` answered 200 and the engine was gone; the daemon stopped; 0 owned Edge processes; no listeners left |

## 3 — The defect the acceptance run found: the composer could not send a turn at all

**The defect.** The shipped client posted `{ message, mode }` to `/api/chat`. The operator chat route accepts
only `message` and, while a turn is live, `delivery`; every other body key is refused with **400
INVALID_MESSAGE** before the route runs. So every turn typed into the accepted face was refused, and the client
showed “The turn was refused: INVALID_MESSAGE.”

**Why it survived until now.** Nothing had ever driven a turn THROUGH THE CLIENT. The phase-7 client work
measured the face, the drift and the panels; the phase-6 cloud work and the phase-4 work called the API
directly. The acceptance run is the first thing that types into the shipped composer and sends it.

**The choice, named.** The fix is in the CLIENT, not the route. The route's contract is deliberate — an unknown
body key is a refusal, not a shrug — and the product has no talk/plan/build concept to receive the field: the
operating profile is only `personal` and `developer`. Sending a field nothing reads would be a lie on the wire.
So `send()` now posts `{ message }` only.

**The test came first and was observed red.** `tests/desktop-chat-contract.test.mjs` drives the shipped module
itself and asserts the body carries no key the route refuses. Before the fix it failed with exactly `mode`; after
it, 13 of 13 pass across the chat contract and the LIVE contracts. A second assertion pins the other half: a
refused turn must not clear the operator's text.

**The gap this leaves, stated plainly.** The composer's TALK / PLAN / BUILD buttons now move a highlight and
nothing else: the product has no concept that they would change, and the buttons predate this fix. They are a
control that cannot change anything, which is a defect of its own. **This is the operator's call** — either give
the modes a meaning in the turn, or take the control off the face. The agent did not invent a meaning.

## 4 — The second client defect the run found: the transcript was painted twice

**The defect.** The first render of a completed turn showed the answer TWICE: once as stray fragments above the
exchange — the lane appended every streamed delta as its own transcript block, so the reply arrived as `T`, `h`,
`e capital of Portugal is Lisbon.` — and once, correctly, from the completed turn. The empty-state note (“No turn
has been recorded on this machine yet.”) also stayed above the exchange, because it is painted when the history
is empty and nothing ever removed it.

**The fix.** The streaming lane now paints INTO one live block, and the completed turn REPLACES that block rather
than sitting beside it. The placeholder is removed when real content is painted, and the operator's own line is
painted when the message is sent, so the transcript carries the question while the model is thinking.

**The test came first and was observed red.** The third assertion in `tests/desktop-chat-contract.test.mjs`
drives the shipped lane with two delta frames and asserts ONE model block, then asserts the completed turn did
not double it and the placeholder is gone. Before the fix it failed with two fragments where there should be one.
After it, 14 of 14 pass across the chat contract and the LIVE contracts, and the re-rendered face shows one clean
exchange.

## 5 — Three defects in the measuring instruments, and what each was

1. **The probe died on a dropped connection.** A cold engine load saturates the machine and the daemon drops the
   connection while it does. The render instrument has always retried there; this probe threw on the first
   reset, so a transient reset ended the run instead of the load. The engine wait now retries and counts the
   retries. The two failed runs are in this session's history and are not cited as evidence.
2. **The probe left the engine running.** The engine is DETACHED by design — the supervisor's own comment says
   the brain must survive the daemon — so `--stop` does not reap it, and one run left a 3.5 GB engine alive. The
   probe now holds the engine through the platform's own `/api/engine/hold` before the final stop and records
   that the engine was gone. The platform's ownership rules were honoured: nothing was killed by name or by port.
3. **The recorded chat body was cut at 1,500 characters**, so the turn's own receipt could not be parsed and the
   receipt field was null. The body is now recorded whole and the receipt is read from it.

## 6 — The regression suite for this tree

**1,506 tests, 1,432 pass, 68 fail, 6 skipped, 356 s, exit 1** (`evidence/full-suite-after-calibration.log`), against a
scratch `CIPHER_HOME`, with every test file enumerated. (The flat enumeration used earlier missed
`tests/acceptance/task-completion.contract.test.mjs`; it is included here.)

The 68 failures are the SAME 68, in the same **31 files** with the same per-file counts, as the recorded
classification in `evidence/full-suite-classification-after-window.json`: 12 desktop-offline-honesty, 12
local-helper-seat-control, 12 panel-source-honesty, 3 model-swap-identity, 2 r3n-model-binding, 2
runtime-identity and 25 single failures. The two lists were compared file by file: no file appears in one list and
not the other, and no per-file count differs. **No failure was added by this work, and none was hidden or weakened.**

## 7 — What is NOT proven here

- **A live cloud turn.** The cloud route is still the deterministic in-process fixture; the live NVIDIA proof
  needs the operator's own credential (D71) and has not run.
- **The evidence-schema parity between a local and a cloud turn in the same UI.** The local turn's own receipt
  keys are recorded above, and the local and cloud schemas are compared in the product's own parity test, but
  that comparison is against stubbed transports, not against a live provider.
- **`/api/evidence` does not carry chat turns.** It serves mission and action receipts; a chat turn writes its own
  record, which the `/api/chat` body carries. The run measured 0 receipts on that route and says so.
- **The face is not re-accepted.** The new LIVE card and the composer's chat path are owner decisions.

## 8 — 2026-12-13 revalidation (D90)

The D89-era tree was re-hashed and revalidated: **859 files / 18,529,909 bytes**, tree SHA-256 `e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e`. Clean install passes 6/6 after correcting the instrument's 60-second LIVE timeout to cover two sequential 60-second runtime probes. The initial failed receipt is preserved.

The real source-tree browser acceptance again returns “The capital of Portugal is Lisbon.”, with persistence across reload and daemon restart. Engine pulse initially reads REPLYING and naturally settles to IDLE in 4,792 ms; the settled PNG is the accepted evidence of the completed state, not a claim that a stuck state exists. Assessment 13/13. Clean install still boots the copied artifact while acceptance uses the source tree, so a model turn from the installed artifact is NOT PROVEN. See `phase-10-revalidation-20261213.md` and `phase-10-revalidation-assessment-20261213.json`.
