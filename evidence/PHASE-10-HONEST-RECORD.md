# Cipher Platform — the honest record

**Date:** 2026-12-11 · **Every line below is labelled, and every VERIFIED line names the artefact that
measured it.** Nothing here is claimed stronger than its evidence. The source for each phase is its own
evidence file and its decision-log entry; this document adds no new measurement of its own.

**Labels:** RESEARCHED · WRITTEN · IMPLEMENTED · TESTED · VERIFIED · OWNER-ACCEPTED · BLOCKED · NOT VERIFIED.

## The eight done-conditions of the goal

| # | condition | verdict | evidence |
|---|---|---|---|
| 1 | a local turn and a cloud turn emit the same evidence schema in the same UI | **PARTIAL** | The local turn's receipt is measured live (12 keys: data, delivery, engine, engine_gate, evidence, execution_trace, identity, intent, mark, private_reasoning_observed, reply, state). The cloud half is still the deterministic fixture; a live provider turn has never run. The parity test compares providers against stubbed transports. |
| 2 | a model is served from measured evidence, and an unmeasured model is never served silently | **VERIFIED for the exact resident artifact; the other half stays policy** | Nomad accepted the real dossier (D91); both engine and chat surfaces now report MEASURED with a digest match. Unmeasured models remain labelled rather than silently blocked. |
| 3 | an approval executes at most once per durable record, across processes | **VERIFIED** | Phase 4: a two-process race with one winner, a mission resumed after process death, and HTTP 409 for the second-process attempt. D24. |
| 4 | no key value is ever read, logged, hashed or stored | **VERIFIED by construction** | No `CIPHER_CLOUD_*` variable exists on this machine; the bridge that would have read a literal was deleted before it ran (D71); the secret-redaction test covers the whole payload at one exit. |
| 5 | the client renders the approved face and the drift is measured per region and reported | **VERIFIED, and re-measured** | Owner-accepted under D61. After the LIVE card: 11 of the 15 accepted regions keep the same rectangle and the same drift delta, one keeps its rectangle with a 0.1 delta, and three moved because LIVE METRICS grew a note line in that run. Evidence: `evidence/phase-09-live-face-1440x900.drift.json`. |
| 6 | LIVE produces a spoken answer with no network call, and every stage timing is recorded | **VERIFIED, with the audio source stated** | The LIVE wake path completes: HEY_CIPHER detected, CAPTURE · STT 2,934 ms · THINK 10,870 ms (governed) · TTS 1,381 ms (piper-neural), the answer “The capital of Portugal is Lisbon.” spoken, total 15,199 ms, and **ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments)** with the control detected. The audio source in that run was a FILE through the measurement seam; the real microphone was measured separately (3 windows, 0 false detections), and no human voice has yet woken the platform. Evidence: `evidence/phase-09-wake-listener.md`. |
| 7 | a clean install from the artifact passes, keyed to the artifact hash | **VERIFIED** | D90: 859 files, 18,529,909 bytes, tree SHA-256 `e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e`; all six checks pass. Evidence: `evidence/phase-10-clean-install-20261213-v2.json`. |
| 8 | the record states what is implemented, tested, verified and not verified | **THIS DOCUMENT** | Phase 10. |

## The phases, in the order the goal sets

| phase | state | what is proven | what is NOT |
|---|---|---|---|---|
| 1 Baseline | **DONE** | the planning corpus is committed and the evidence ledger is open | — |
| 2 Model server | **GATE MET** | always-on host, streaming, telemetry, a killed client loses no receipt, throughput measured at the depth the platform uses | — |
| 3 Harness Sync | **GATE MET** | the environment key carries the runtime kind, the CPU pins are carried with a named owner, and the roles come from the measured dossier | the CPU pins are still in `E:\covert-engine` and need the operator's commit |
| 4 Harness core | **GATE MET** | idempotent approvals across processes, the context window derived at three quarters of the engine's window, **the loss-aware compaction observed FIRING in a live turn** (compaction_ran true, the turn still answered), the prompt estimate now CALIBRATED against the engine's own count of a previous turn (1.65× over-stated → 5.3% under; the false rot crossing is gone), the conversation affordances wired | a cold model/home below the checkpoint still uses the raw estimate, and an over-window one-token count can refuse CONTEXT_EXCEEDED, so the estimator/fitting fallback remains required. D89 now measures an exact count when a cold estimate crosses the checkpoint: the historical raw 6,082 case became exact/real 3,695 with compaction and rot false; warm turns make no count, and the final suite is 1,547/1,473/68/6 with zero failure-set delta. **4c**: the thinking-inclusive output ceiling is enforced and observed live (64 ceiling, 69 thinking, 0 output, OUTPUT_CEILING_EXCEEDED); the thinking-text estimation crash was regression-tested and fixed (16/16 focused contracts). **4d**: fixture-only delegation review is wired and live-verified; the hosted reviewer still needs the operator credential and ceiling (D88). **4e**: Side Chat and Fork persist across a fresh process, and the manual Compact checkpoint persists too; interrupted queues and steers are dropped and recorded rather than inherited. D86 measured a 24-token reduction historically; D87 did not reproduce current reduction (4,418 → 4,448). INLINE_TOOL_INTENT and archive-control fit protection are tested, but semantic summarization and current reduction are NOT VERIFIED |
| 5 Memory, identity, skills | **GATE MET** | one identity version across a live model swap with an identity hash, skills routed by the harness | the identity writer still writes without a receipt |
| 6 Cloud | **GATE PROVEN WITHOUT A CREDENTIAL** | the credential-free cloud gate passes 7 of 7 through the real transport; NVIDIA's catalogue answers 200 unauthenticated with 33 model ids | **the live provider turn has never run** — it needs the operator's own credential (D71) |
| 7 Client | **FACE ACCEPTED; THE COMPOSER WAS BROKEN UNTIL 2026-12-11** | the accepted face renders, the drift is measured per region, and the composer now sends a turn the route accepts | the new LIVE card is not re-accepted; the TALK / PLAN / BUILD buttons are inert (see below) |
| 8 Environment | **GATE CLOSED WITH FOUR CARRIED ITEMS** | a sandboxed action has no effect outside the sandbox with a control; a full local mission under capture shows zero external destinations, carried by two instruments that each detected their control | the sandboxed process inherits the host environment, so the layer is not claimed safe for steered code; the sandboxed build cannot redirect its toolchain home; two policy questions are the operator's |
| 9 LIVE | **GATE MET** | the face carries one LIVE card; OFF → ARMED in 1,020 ms → OFF in 1,020 ms, with the card reading WAKE DETECTOR LISTENING while the listener runs — the two captures are no longer byte-identical, because the card and the live readings differ between the two moments; the always-on listener detects HEY_CIPHER, the turn answers and SPEAKS with every stage timed, and both egress instruments see zero external destinations | no human voice has woken it on this machine; no hot-word accuracy for human speech (over a synthesised corpus the detector fired on 6 of 7 “Hey Cipher” utterances and 0 of 10 ordinary ones); no voice-activity detection, so the post-wake window is a fixed length; the KWS archive's licence is not stated by its publisher |
| 10 Integration and record | **OPEN — ITS EXIT GATE IS THE OWNER'S** | the clean install passes against the current 859-file tree hash e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e; the end-to-end acceptance run completes the whole loop through the real client, and engine pulse settles to IDLE in 4,792 ms (D90, assessment 13/13) | **owner acceptance is not given**; a live cloud turn is still outstanding |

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
| no human voice has woken the platform | the operator | say “Hey Cipher” at the machine while LIVE is armed; the turn is instrumented and will record it. Over a SYNTHESISED corpus the detector fired on 6 of 7 “Hey Cipher” utterances and on 0 of 10 ordinary ones — that is not human-speech accuracy |
| hot-word accuracy for a human voice | the agent | a measured corpus against the installed KWS runtime |
| the KWS archive's licence | the operator | read and record the publisher's licence before that archive ships |
| 4c: the output ceiling is estimated, not enforced | the agent | count thinking tokens where the engine reports them |
| cold prompts below the checkpoint and over-window count refusals still need the estimator/fitting fallback | the agent | D89 implements checkpoint-gated exact counting with raw-pair calibration, per-step isolation, a shared ratio guard and receipted extra generation; it is not a universal tokenizer route |
| one external destination attributed to a recycled process id | the agent | make the egress analyser attribute by pid AND creation time, the way the engine's ownership record already does; the connection was attributed to the short-lived keyword-spotter child, which the socket sampler never saw |
| 4d: the hosted delegation reviewer has not run | the operator | the fixture review is wired and live-verified (D88); a hosted proof needs the operator credential and ceiling |
| 4e: semantic summarization and current reduction are not verified | the agent | preserve the D86/parser/fit fixes without more receipt tuning; any future semantic method must separately prove reduction and substantive answers |
| phase 8's environment inheritance leak | the agent | a method that replaces the child's environment block; two approaches failed identically |
| the CPU pins in `E:\covert-engine` | the operator | a commit in a tree the agent may edit but not commit |
| owner acceptance of the face with the LIVE card | the operator | look at the render and say |

## What was NOT done, and is not claimed

- **No continuous microphone capture outside LIVE.** The listener runs only while the operator has LIVE on, and the microphone is gated off while Cipher speaks. A human voice has not yet woken it on this machine.
- **No live cloud turn.** The cloud tier is the fixture until the operator's credential exists.
- **No shipping format.** The clean-install gate verifies a hash-keyed tree; a package can wrap it.
- **No gradient training, ever.** The programme programs weights analytically.
- **No claim that the face is accepted with the LIVE card.** D61 accepted the face before that card existed.
- **The suite for this tree: 1,506 tests, 1,432 pass, 68 fail, 6 skipped, 356 s.** The 68 are the same 68, in the same 31 files with the same per-file counts as the recorded classification, compared file by file — no failure was added by this work, and none was hidden or weakened. The earlier 68/31 baseline was measured on an earlier tree.
