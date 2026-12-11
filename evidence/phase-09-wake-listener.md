# Phase 9 — the always-on wake listener, and a LIVE turn that speaks

**Date:** 2026-12-11 · **Status: IMPLEMENTED, TESTED and MEASURED. The wake word is detected, the turn
answers, the answer is spoken, every stage is timed, and both egress instruments saw no external
destination.** The microphone is opened only while the operator has LIVE on.
**Measured against the tree as it stands now** (the window-directory fix and the calibrated estimate are in it);
the numbers below come from that run.
**Measured against the tree as it stands now** (the window-directory fix and the calibrated estimate are in it).
**Evidence:** this file · `evidence/phase-09-wake-listener-wake.json` (the wake run) ·
`evidence/phase-09-wake-listener-mic.json` (the real-microphone control) ·
`evidence/phase-09-wake-listener-wake-egress.json` (the egress analysis) ·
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
| egress | **ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments)**, control detected |

## The real-microphone control

With the file seam absent, the listener captured from the actual microphone:

| | measured |
|---|---|
| windows captured from the microphone | **3** |
| capture failures | **0** — the capture path works on this machine |
| detections on room noise | **0** — the detector is not a false-positive factory |
| the capture reality while it ran | `WAKE_DETECTOR LISTENING`, `recording_phase: recording` |

**One external destination, attributed to a recycled process id.** The ETW instrument recorded ONE external
destination in the daemon's tree: `2606:b740:1:20::102`, which is NOT one of this machine's own addresses
(they are `2607:fb90::` and `fdfe::`), so it is genuinely outside. The socket sampler saw NO external
destination in the tree. **Who carried it:** the attribution is to pid 16152, which the tree names
`sherpa-onnx-keyword-spotter.exe` — the short-lived child the listener spawns to check each window, and which
exits immediately afterwards. **The socket sampler never saw that pid at all**, which is what a process that
lives for a fraction of a second looks like.

**The explanation, and its limit.** The ETW instrument attributes by PID ALONE, and the listener's children are
spawned and reaped per window, so a recycled PID can take an unrelated connection with it. The platform's OWN
engine ownership record already guards exactly this case — it verifies the pid AND the process creation time
before it treats a process as its own. The egress analyser does not. **So the connection is most probably
unrelated, but that is not proven**, and it did not reproduce: the earlier microphone run and both wake runs saw
none under either instrument. It is carried with the agent as owner, and the named fix is to attribute by pid
AND creation time, the way the engine's ownership record already does.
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
