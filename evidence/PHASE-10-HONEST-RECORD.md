# Cipher Platform — the honest record

**Date:** 2026-12-11 · **Every line below is labelled, and every VERIFIED line names the artefact that
measured it.** Nothing here is claimed stronger than its evidence. The source for each phase is its own
evidence file and its decision-log entry; this document adds no new measurement of its own.

**Labels:** RESEARCHED · WRITTEN · IMPLEMENTED · TESTED · VERIFIED · OWNER-ACCEPTED · BLOCKED · NOT VERIFIED.

## The eight done-conditions of the goal

| # | condition | verdict | evidence |
|---|---|---|---|
| 1 | a local turn and a cloud turn emit the same evidence schema in the same UI | **PARTIAL** | The local turn's receipt is measured live (12 keys: data, delivery, engine, engine_gate, evidence, execution_trace, identity, intent, mark, private_reasoning_observed, reply, state). The cloud half is still the deterministic fixture; a live provider turn has never run. The parity test compares providers against stubbed transports. |
| 2 | a model is served from measured evidence, and an unmeasured model is never served silently | **VERIFIED** | Phase 3: the engine refuses to start a model the roster does not name, and the certified gate refused a tampered dossier. Evidence: `evidence/phase-03-*`, D24/D33. |
| 3 | an approval executes at most once per durable record, across processes | **VERIFIED** | Phase 4: a two-process race with one winner, a mission resumed after process death, and HTTP 409 for the second-process attempt. D24. |
| 4 | no key value is ever read, logged, hashed or stored | **VERIFIED by construction** | No `CIPHER_CLOUD_*` variable exists on this machine; the bridge that would have read a literal was deleted before it ran (D71); the secret-redaction test covers the whole payload at one exit. |
| 5 | the client renders the approved face and the drift is measured per region and reported | **VERIFIED, and re-measured** | Owner-accepted under D61. After the LIVE card: 11 of the 15 accepted regions keep the same rectangle and the same drift delta, one keeps its rectangle with a 0.1 delta, and three moved because LIVE METRICS grew a note line in that run. Evidence: `evidence/phase-09-live-face-1440x900.drift.json`. |
| 6 | LIVE produces a spoken answer with no network call, and every stage timing is recorded | **PARTIAL** | An audio-file turn completes STT 12,511 ms · THINK 18,209 ms · TTS 2,136 ms with zero external destinations under two instruments (D63). A **LIVE-produced** spoken answer is NOT proven: no continuous capture loop feeds the detector, so the microphone is not listening. |
| 7 | a clean install from the artifact passes, keyed to the artifact hash | **VERIFIED** | 847 files, 18,421,982 bytes, tree SHA-256 `c0f91bded02ba48bfa3cb3d3f887345d07a6d4d3f213cb01c4cfcc48add33431`; all six checks pass against that hash. Evidence: `evidence/phase-10-clean-install-20261211.json`. |
| 8 | the record states what is implemented, tested, verified and not verified | **THIS DOCUMENT** | Phase 10. |

## The phases, in the order the goal sets

| phase | state | what is proven | what is NOT |
|---|---|---|---|---|
| 1 Baseline | **DONE** | the planning corpus is committed and the evidence ledger is open | — |
| 2 Model server | **GATE MET** | always-on host, streaming, telemetry, a killed client loses no receipt, throughput measured at the depth the platform uses | — |
| 3 Harness Sync | **GATE MET** | the environment key carries the runtime kind, the CPU pins are carried with a named owner, and the roles come from the measured dossier | the CPU pins are still in `E:\covert-engine` and need the operator's commit |
| 4 Harness core | **GATE MET** | idempotent approvals across processes, the context window derived at three quarters of the engine's window, loss-aware compaction built and trigger-tested, the conversation affordances wired | **4c**: the thinking-inclusive output ceiling is not enforced — the count is an estimate from the thinking text. **4d**: the delegation reviewer is unwired. **4e**: manual Compact does not yet reduce the model context; Side Chat and Fork are not yet persistent |
| 5 Memory, identity, skills | **GATE MET** | one identity version across a live model swap with an identity hash, skills routed by the harness | the identity writer still writes without a receipt |
| 6 Cloud | **GATE PROVEN WITHOUT A CREDENTIAL** | the credential-free cloud gate passes 7 of 7 through the real transport; NVIDIA's catalogue answers 200 unauthenticated with 33 model ids | **the live provider turn has never run** — it needs the operator's own credential (D71) |
| 7 Client | **FACE ACCEPTED; THE COMPOSER WAS BROKEN UNTIL 2026-12-11** | the accepted face renders, the drift is measured per region, and the composer now sends a turn the route accepts | the new LIVE card is not re-accepted; the TALK / PLAN / BUILD buttons are inert (see below) |
| 8 Environment | **GATE CLOSED WITH FOUR CARRIED ITEMS** | a sandboxed action has no effect outside the sandbox with a control; a full local mission under capture shows zero external destinations, carried by two instruments that each detected their control | the sandboxed process inherits the host environment, so the layer is not claimed safe for steered code; the sandboxed build cannot redirect its toolchain home; two policy questions are the operator's |
| 9 LIVE | **GATE MET FOR THE VISIBLE CONTROL** | the face carries one LIVE card; OFF → ARMED in 1,007 ms → OFF in 1,019 ms, with the OFF and round-trip captures byte-identical | the microphone is not listening; no human-voice hot-word accuracy; the KWS archive's licence is not stated by its publisher |
| 10 Integration and record | **OPEN — ITS EXIT GATE IS THE OWNER'S** | the clean install passes against the current tree's hash; the end-to-end acceptance run completes the whole loop through the real client | **owner acceptance is not given**; a live cloud turn is still outstanding |

## What the acceptance run found that no earlier phase had

The phase-10 run types into the shipped composer and sends through the shipped form. Nothing had done that
before, and it found two real defects in the accepted face's client:

1. **Every turn was refused.** The client posted `{ message, mode }`; the operator chat route accepts only
   `message` (and `delivery` while a turn is live) and refuses every other key with **400 INVALID_MESSAGE**.
   Fixed in the client, because the product has no talk/plan/build concept to receive the field — the operating
   profile is only `personal` and `developer` (D75). The contract test was observed RED with exactly `mode`.
2. **The transcript was painted twice.** The streaming lane appended every delta as its own transcript block, so
   the answer appeared as stray characters beside the real reply, and the empty-state note was never cleared.
   The lane now paints into ONE live block that the completed turn replaces, and the placeholder is removed when
   real content arrives. The contract test was observed RED with two fragments where there should be one.

**The gap these fixes leave, named:** the composer's TALK / PLAN / BUILD buttons now move a highlight and nothing
else. They are a control that cannot change anything, and it is the operator's call to give the modes a meaning
in the turn or to take the control off the face.

## What is carried, with its owner

| carried item | owner | the smallest change that clears it |
|---|---|---|
| the live NVIDIA cloud turn | the operator | set `CIPHER_CLOUD_NVIDIA_KEY` through `scripts\set-cloud-keys.ps1 -Provider nvidia`, then run `scripts\phase06-nvidia-live-probe.mjs` in that terminal |
| the composer modes are inert | the operator | define what talk/plan/build change in the turn, or remove the control |
| the microphone is not listening | the agent | a continuous capture loop feeding the wake detector, with the microphone gated off while Cipher speaks |
| hot-word accuracy for a human voice | the agent | a measured corpus against the installed KWS runtime |
| the KWS archive's licence | the operator | read and record the publisher's licence before that archive ships |
| 4c: the output ceiling is estimated, not enforced | the agent | count thinking tokens where the engine reports them |
| 4d: the delegation reviewer is unwired | the agent | wire the cloud reviewer to the reviewed turn points |
| 4e: manual Compact does not reduce the model context | the agent | make the manual compact act on the resident's own context |
| phase 8's environment inheritance leak | the agent | a method that replaces the child's environment block; two approaches failed identically |
| the CPU pins in `E:\covert-engine` | the operator | a commit in a tree the agent may edit but not commit |
| owner acceptance of the face with the LIVE card | the operator | look at the render and say |

## What was NOT done, and is not claimed

- **No continuous microphone capture.** LIVE is a mode, not audio.
- **No live cloud turn.** The cloud tier is the fixture until the operator's credential exists.
- **No shipping format.** The clean-install gate verifies a hash-keyed tree; a package can wrap it.
- **No gradient training, ever.** The programme programs weights analytically.
- **No claim that the face is accepted with the LIVE card.** D61 accepted the face before that card existed.
- **The suite for this tree: 1,495 tests, 1,421 pass, 68 fail, 6 skipped, 372 s.** The 68 are the same 68, in the same 31 files with the same per-file counts as the recorded classification, compared file by file — no failure was added by the client fixes, and none was hidden or weakened. The earlier 68/31 baseline was measured on an earlier tree.
