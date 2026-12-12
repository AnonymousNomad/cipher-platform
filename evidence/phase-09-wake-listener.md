# Phase 9 — the always-on wake listener, and a LIVE turn that speaks

**Date:** 2026-12-11, corrected 2026-12-12 · **Status: IMPLEMENTED, TESTED and MEASURED. The wake word
is detected, the turn answers, the answer is spoken and every stage is timed. The earlier clean-egress
claim is SUPERSEDED: no parsed external TCP/UDP send was attributed to the tree, and the observed
external TCP connection resolved to an outside owner. The external route lookup has no owner-bearing chain. Matching source and destination IPs is insufficient because a source
IP is host-wide. **NO NETWORK CALL is NOT VERIFIED.** The microphone is opened only while the operator
has LIVE on.
**Measured against the tree as it stands now** (the window-directory fix and the calibrated estimate are in it);
the numbers below come from that run.
**Measured against the tree as it stands now** (the window-directory fix and the calibrated estimate are in it).
**Evidence:** this file · `evidence/phase-09-wake-listener-wake.json` (the wake run) ·
`evidence/phase-09-wake-listener-mic.json` (the real-microphone control) ·
`evidence/phase-09-wake-listener-wake-egress.json` (the original analysis) ·
`evidence/phase-09-wake-listener-wake-egress-v3.json` (the intermediate re-analysis) ·
`evidence/phase-09-wake-listener-wake-egress-strict.json` (the strict current receipt) ·
`evidence/phase-09-egress-attribution-correction.md` (the instrument correction and its limits) ·
`evidence/phase-09-live-face-1440x900.png` (the face with the listener armed) ·
`evidence/phase-09-silence-probe.json` (the silence measurement)
**Product, uncommitted:** `E:\pc-manager\src\voice\wake-listener.mjs` (new) · `src\voice\live.mjs` ·
`src\voice\turn.mjs` · `src\capabilities\audio.mjs` · `src\ui\desktop\live-control.js` ·
`tests\voice-wake-listener.test.mjs` (new)

## What was built

- **src/voice/wake-listener.mjs** — the loop. It captures short windows, runs the LOCAL keyword spotter
  on each one, and hands a detection to the turn. It listens; it does not think: nothing in it
  transcribes, calls a model or touches the network. The gates are not optional — it runs only while the
  operator has LIVE on, it suspends while Cipher is SPEAKING (the product's own
  `wake_suspended_for_tts` law), a detection runs ONE turn, and every window is deleted after use.
- **The capture seams** — `captureWindow` (the raw microphone capture, no transcription) and
  `captureFromFile` (a copy of a WAV file, for measurement). The listener deletes every window it
  captures, so the source file is never handed over directly.
- **The near-silence guard** — the audio is measured before it is transcribed.
- **The governed turn** — the wake turn reaches the same governed pipeline as the operator's voice turn.
- **The card tells the truth** — CAPTURE reads `WAKE DETECTOR LISTENING` while the loop runs, and the note
  says the microphone is open for the wake detector only and that nothing is transcribed until the wake
  word is heard.

## The wake run, measured against the real daemon and the real resident model

The question was synthesised with the product's own voice: “Hey Cipher, what is the capital of Portugal?”
The capture boundary was pointed at that file, so the wake word, the transcription, the model turn and the
speech are all real. **The audio source is a file, not the microphone** — that is the one limit this run
carries, and the microphone control below covers the other half.

| stage | measured |
|---|---|
| the wake detector | **HEY_CIPHER**, on the second window |
| CAPTURE | ran, 0 ms, source **file** |
| STT | ran, **2,934 ms**, whisper.cpp-cli — “Hey Cypher, what is the capital of Portugal?” |
| THINK | ran, **10,870 ms**, pipeline **governed** |
| TTS | ran, **1,381 ms**, backend **piper-neural**, fallback false |
| the answer spoken | **“The capital of Portugal is Lisbon.”** |
| the turn total | 15,199 ms |
| the microphone | **not opened** (`microphone_opened: false`, because the source was a file) |
| egress | **SUPERSEDED** — the 2026-12-12 schema-3 re-analysis below is the current receipt |

## The real-microphone control

With the file seam absent, the listener captured from the actual microphone:

| | measured |
|---|---|
| windows captured from the microphone | **3** |
| capture failures | **0** — the capture path works on this machine |
| detections on room noise | **0** — the detector is not a false-positive factory |
| the capture reality while it ran | `WAKE_DETECTOR LISTENING`, `recording_phase: recording` |

**CORRECTED 2026-12-12 — the 'one external destination' claim is withdrawn.** Re-reading the saved ETL
shows that `2606:b740:1:20::102` came from TCPIP event **1370**, a ROUTE LOOKUP whose message is
`IppFindNextHopAtDpcHelper`. A route lookup is not a connection, and its process id is ETW CONTEXT, not a
proven requester. The old analyser counted it as a destination.

The re-analysis found two further instrument defects: all **50** TCPIP 1300 connection-table events occurred
within **0.052 ms** at trace start and carry the owner in the message's `PID = N` field, not in the ETW process
id; and live TCPIP 1332 send events require pointer **and both endpoints** to resolve an owner, because a kernel
pointer can be reused. The two external send events for which pid 16152 was the context resolve to a socket
owned by pid **14396**, outside the daemon tree.

With the corrected analyser (`cipher-phase08-mission-egress/3`), **39** process owners were attributed and BOTH
named controls were detected. No external connection was owned by the daemon tree. The remaining signal is an
external route lookup observed with a tree pid in context, which is neither a connection nor proof that the
tree requested the route.

Pid 16152 is named `sherpa-onnx-keyword-spotter.exe` in the final process table, so it was alive at the end
snapshot. Its network-stack events span **1.42 s**; its process lifetime is **NOT MEASURED**. The earlier
'short-lived child' explanation is withdrawn. The fresh run uses a tree watcher and records creation times,
survival and every observed child so the socket sampler watches the per-window detectors too.
**What that control does NOT prove:** no human voice has woken the platform on this machine. The file run
proves the detector and the turn; the microphone run proves the capture and the absence of false positives.
The link between them — a person saying “Hey Cipher” into the microphone — is still unmeasured, and it needs
a human.

## The defects found while measuring, and fixed

1. **The listener starved the event loop.** The loop awaited already-resolved promises, so it never reached
   the timer phase: every timer in the daemon stalled, and a test could not even finish. The loop now yields
   between windows. This would have hung the daemon's own HTTP server.
2. **The capture device was never resolved.** `captureWindow` passed `audio=null` to ffmpeg, so every window
   would have failed with `CAPTURE_FAILED` while LIVE was armed. The device is now resolved the way the
   product resolves it: the configured device, the environment, then discovery.
3. **Silence became a confident sentence.** Three seconds of silence transcribes as the word “you”
   (rms −90.3 dB), while speech sits at −17.3 dB. The turn asked the model to answer that. The audio is now
   measured first and a near-silent window is refused with `NO_SPEECH_IN_AUDIO`.
4. **The wake turn answered nothing.** Without the governed handler the THINK stage resolved vocabulary and
   intent and produced no answer, so the receipt could never carry a spoken reply. The handler is now the
   same one the operator's voice turn uses.
5. **The receipt misreported the source.** It said `source: microphone` for a file capture. The real source is
   carried now, and `microphone_opened` follows it.

## The face

With LIVE armed, the card reads MODE `ARMED`, CAPTURE `WAKE DETECTOR LISTENING`, and the note “Wake-word
mode is armed and the microphone is open for the wake detector only. Nothing is transcribed and no model
runs until the wake word is heard.” With LIVE off it reads MODE `OFF`, CAPTURE `NO CONTINUOUS CAPTURE`, and
“Push-to-talk is the default. LIVE is off; the microphone is closed.” The layout still fits 1440×900: the
transcript is back to the accepted 579 px and nothing crosses the footer.

## What is NOT proven

- **A human voice waking the platform.** The wake word has never been detected from a live microphone on this
  machine, and there is no hot-word accuracy measurement for human speech.
- **No voice-activity detection.** The window after the wake word is a FIXED length, so a long question can be
  clipped. The transcript is what the microphone heard, and the receipt says so.
- **The wake-word model archive's licence is still not stated by its publisher.** Local measurement is recorded;
  shipping that archive is blocked until the licence is read.
- **The card is not owner-accepted.** D61 accepted the face before the LIVE card existed.
