# Cipher Platform — the record

**Written 2026-12-08; reconciled 2026-12-10 from the gate ledger, owner decisions and the phase evidence.** This record states what is implemented,
tested, verified and not verified. No line here is stronger than the evidence it names, and a green gate is
never acceptance.

Status vocabulary: IMPLEMENTED · TESTED · VERIFIED · MEASURED · NOT VERIFIED · NOT PROVEN · BLOCKED.

---

## 1. The DONE-WHEN items

### 1.1 A local turn and a cloud turn emit the same evidence schema in the same UI — PARTIAL

- **Schema parity is TESTED.** A real cloud provider and a real local provider through one seam carry identical
  key sets in the run record, the mission receipt and the honesty block, for all four slots
  (evidence/phase-06-cloud-gate.md).
- **A live cloud turn is NOT PROVEN.** No provider was contacted — no credential exists on this machine — and no
  slot is enabled, because a spend ceiling is the operator's setting.
- **The local face is OWNER-ACCEPTED; the cloud tab is rendered.** The cloud tab was captured with four slots,
  each OFF, the credential ABSENT and the ceiling NOT SET (evidence/phase-07-cloud-1440x900.png). A live cloud
  turn in that UI remains unproven.

### 1.2 A model is served from measured evidence, and an unmeasured model is never served silently — PARTIAL

- **Never silently: VERIFIED.** The engine refuses to START a model the roster does not name, and the file must
  exist; the serving point states whether the model actually serving is described by measured evidence, and every
  chat turn carries the same verdict beside its answer (evidence/phase-03-serving-evidence.md,
  evidence/phase-03-unknown-model-gate.md).
- **Served from measured evidence: VERIFIED for the exact resident artifact (D91).** Nomad accepted revision
  `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d`, and a real daemon now reports
  MEASURED / matches_serving_model true on both `/api/engine` and `/api/chat`. The launcher binds the accepted
  dossier paths and takes effect on the next ordinary lifecycle; no production restart was performed. Full suite
  **1,548 / 1,474 / 68 / 6**, zero failure-set delta. Unmeasured
  models remain legal and labelled, never silent. Whether to block instead of label is an operator policy question.

### 1.3 An approval executes at most once per durable record, across processes — VERIFIED

The durable claim is proven across processes, including a real two-process race with exactly one winner and one
ledger entry; the real endpoint is driven across two processes and the second is refused with 409; a mission
killed after step 2 resumes in another process with exactly one receipt per step
(evidence/phase-04-idempotency.md, evidence/phase-04-mission-resume.md, evidence/phase-04-approval-wiring.md).
Scope stated there: no real tool action runs in that test, and the refusing layer is the pending ledger's
result_at, not the claim.

### 1.4 No key value is ever read, logged, hashed or stored — TESTED, live half NOT PROVEN

The key half is a test and it FAILED FIRST: the transport redacted the reply text and tool arguments and nothing
else, so a provider that echoed the key as a model id put it into a discovery receipt. Redaction now happens at
the one exit, and the test asserts that no file under the home carries the key, its SHA-256 or its base64, that
nothing returned to a caller or written to a receipt carries it, and that only two files in src read a key
variable at all (evidence/phase-06-cloud-gate.md). **No credential exists on this machine, so the live half has
never run.**

### 1.5 The client renders the approved face and the drift is measured per region and reported — OWNER-ACCEPTED

The face is built from source, rendered against the product's own daemon on a scratch home with the certified
resident READY, and every panel's rectangle was measured in the page; the drift is measured for all fifteen
regions (evidence/phase-07-face.md, evidence/phase-07-face-1440x900.drift.json). A metrics defect was diagnosed
and fixed: the reader looked at the top level of the telemetry body while the readings live under signals.
**The operator accepted the rendered face on 2026-12-09 (D61).** The pairing page remains unbuilt, and the
classified client-test issues are not hidden by that acceptance.

### 1.6 LIVE produces a spoken answer with no network call, and every stage timing is recorded — PARTIAL: the turn and the wake word are measured; the microphone is not yet listening

- **An audio-file spoken answer is MEASURED, with every stage recorded and no network call.** Receipt 5929c621:
  CAPTURE not run because a file was supplied, STT 12,511 ms through whisper.cpp-cli, THINK 18,209 ms through
  the governed resident-model pipeline, TTS 2,136 ms on piper-neural with fallback false, total 32,856 ms.
  The answer was "The capital city of Portugal is Lisbon." Both egress instruments reported zero external
  destinations with both controls detected (evidence/phase-09-audio-file-turn.md).
- **The model fault was isolated and corrected.** The old file did not match the publisher hash; the authorised
  official replacement does. The damaged file is preserved, not deleted. EARS now reports stt_runnable true (D62).
- **Two defects that made a spoken answer impossible are fixed and verified**: push-to-talk had no way to enter
  the session, and the turn's THINK stage reached no pipeline (D56).
- **A stage that cannot run now refuses before a microphone opens.** EARS reported speech-to-text as available
  from the model file's presence alone, and the model that was here carried a valid GGML header and still
  could not be loaded by whisper.cpp 1.9.5 (unknown tensor '' in model file). A runnability probe now
  measures it, the capture path refuses before it opens, and LIVE qualifies only on a runtime measured to
  run (D57).
- **THE WAKE-WORD RUNTIME IS INSTALLED AND MEASURED** (D72): sherpa-onnx 2.0.4 with a Chinese and English
  Zipformer 3M model and the keyword list HH EY1 S AY1 F ER0 @HEY_CIPHER. The synthesised Hey Cipher.
  produced HEY_CIPHER at 0.16 to 0.76 s with RTF 0.036, while an ordinary sentence produced no detection.
  The product probe now RUNS the engine instead of requiring an npm module that does not exist, and the
  admission note about the wake word is derived from the last measurement instead of being hard-coded.
- **LIVE NOW QUALIFIES AND ARMS**: missing [], turning it on returned ok true with mic wake_ready and a class 1
  approval receipt, and turning it off returned to muted. **THE MICROPHONE IS NOT LISTENING** - the detector
  is armed and proven on files, and the product runs no continuous capture loop that feeds it, so no wake word
  has been detected from a live microphone and no hot-word accuracy for a human voice exists. The visible LIVE
  control is not yet on the accepted face.

### 1.7 A clean install from the artifact passes, keyed to the artifact hash — MEASURED for a hash-keyed tree

859 files, 18,529,909 bytes, tree SHA-256
e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e. The source was re-hashed against the manifest,
the installed copy was re-hashed against the artifact, the whole user environment was redirected to a temporary
directory, and the daemon booted from the copy, wrote its own operator token, served the senses route and
reported LIVE honestly (evidence/phase-10-revalidation-20261213.md). D90 also repeats the real source-tree browser acceptance: the answer survives client reload and daemon restart, and engine pulse settles naturally to IDLE in 4,792 ms.
**NOT PROVEN: a model turn — the models are separate artifacts and are not part of this tree — and the shipping
format, which stays an open decision.**

### 1.8 The record states what is implemented, tested, verified and not verified — this document

---

## 2. The phases

| # | phase | gate | status |
|---|---|---|---|
| 1 | Baseline | corpus committed, evidence ledger opened | MET |
| 2 | Model server | no receipt lost across a client death | MET — VERIFIED; one carried item: prefix reuse at depth is not established |
| 3 | Harness Sync | unknown model never served silently; tampered dossier refused; adapter changes with the dossier | MET — VERIFIED; labels rather than blocks an unmeasured model |
| 4 | Harness core | mission resumes with zero lost receipts; approval at most once across processes | MET — VERIFIED; context engine 4a, 4b and 4e are WIRED and measured live, 4d remains a verified unit that nothing calls and no reviewer is chosen |
| 5 | Memory, identity, skills | one identity across a model switch | MET — VERIFIED, with one named limit; carried: the unreceipted persona write, and model-swap-identity failing 3 of 5 because cipher-forge is not on disk |
| 6 | Cloud | each provider emits the same schema; no key read or logged | IN PROGRESS — both halves MET as tests; the live proof is BLOCKED on the operator's credentials and ceiling |
| 7 | Client | drift measured per region against the reference | MET — OWNER-ACCEPTED 2026-12-09; pairing page and classified client-test issues carried |
| 8 | Environment | a sandboxed action has no outside effect; a mission under capture shows zero external connections | MET — four items carried, listed below |
| 9 | LIVE | a spoken answer with no network call and every stage timing | IN PROGRESS — an audio-file spoken answer is MEASURED end to end with no network call, and the wake-word runtime is installed and MEASURED, so LIVE qualifies and arms; the microphone is not yet listening and the face control is unproven |
| 10 | Integration and record | clean install keyed to the artifact hash; the honest record | IN PROGRESS — the clean install is measured; this record is the second half |

---

## 3. What is carried, and whose it is

**The operator's:**
- the three CIPHER_CLOUD_* keys and a spend ceiling per slot — phase 6's live proof;
- whether the sandbox layer is on by default for terminal commands;
- whether a build or test should run sandboxed at all;
- whether an unmeasured model should be blocked rather than labelled;
- the context-window default of 4,096, which is a proposal and not a measurement;
- the commit of the engine assignment.

**The agent's:**
- the sandbox environment leak: a sandboxed process inherits the host's environment, measured; three methods to
  close it failed and an override is refused by name;
- no sandboxed build end to end: the toolchain's home cannot be redirected;
- the context engine is wired for the window policy and the compaction trigger (4a, 4b — measured live
  on 2026-12-10) and for the conversation affordances (4e — Steer versus Queue, Side Chat, manual Compact
  and Fork are wired and measured live on 2026-12-11); delegation review (4d) is wired and live-verified with
  the no-egress fixture (D88); the hosted reviewer remains unproven;
- D86 measured a 24-token resident-context reduction historically; D87 did not reproduce it (4,418 → 4,448).
  INLINE_TOOL_INTENT and archive-control fit protection are implemented and tested (42/42 focused; full suite
  1,532/1,458/68/6, zero failure-set delta), but current reduction and semantic summarization are NOT VERIFIED;
  Side Chat and Fork persist (D85);
- the fixture reviewer is chosen and verified (D88); the hosted reviewer has not run;
- D89 gates exact cold prompt counting to a cold model/home that crosses the compaction checkpoint: the historical raw 6,082 estimate became exact/real 3,695, with compaction and rot both false. Warm turns do not count; over-window refusals keep the estimator/fitting fallback. Focused 19/19, affected 59/59, final suite 1,547/1,473/68/6 with zero failure-set delta;
- the full suite's failures are now classified, 71 of 71: two classes were real defects and both are fixed, and the two UI honesty tests fail on their own preconditions while the shipped client is clean (evidence/phase-04-suite-classification.md);
- prefix reuse at depth is not established.

**Not yet proven:**
- LIVE from a live microphone — the wake-word runtime is installed and measured on files, and the
  detector is armed, but the product runs no continuous capture loop that feeds it;
- the visible LIVE control on the owner-accepted face;
- a live cloud turn with the operator's credentials and ceilings.

---

## 4. Standing constraints this record does not override

- The product repository E:\pc-manager holds uncommitted changes by the owner's decision.
- The licence gate applies before any redistribution, embedding or packaging: M4 has no published licence text,
  and the precedent read in full is the M3.1-Flash Community License. The clean-install artifact is a hash-keyed
  tree of the product, not a licence reading.
- No gradient training, ever; the two products never merge; the weights workspace is never touched.

---

## 5. Machine state at this record

0 AppContainer profiles, 0 package folders, no listeners on the checked ports, no engine process, no trace
session. Every process this work started was stopped in the turn that started it.
