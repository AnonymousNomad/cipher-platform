# Phase 9 — the wake-word runtime is installed and MEASURED, and LIVE now admits

**Date:** 2026-12-11
**Status:** the wake-word runtime is INSTALLED and MEASURED to detect Cipher own wake word; the LIVE
control now QUALIFIES and turns on. **The microphone is still not listening:** the detector is armed and
proven on audio, and the product runs no continuous capture loop that feeds it.

**Evidence:** this file, evidence/phase-09-live-probe.json
**Product, uncommitted:** E:/pc-manager/src/voice/kws-runtime.mjs (new), src/voice/loop.mjs,
src/engine/admission.mjs, tests/voice-kws-runtime.test.mjs (new)

## What was installed

| what | source | size |
|---|---|---|
| sherpa-onnx v2.0.4, Windows x64 shared | the project own release, shared-MD-Release-no-tts | 27,600,878 B |
| sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20 | the project kws-models release | 32,885,699 B |

Both are extracted under E:/CipherModels/sherpa. The runtime binary is
sherpa-onnx-keyword-spotter.exe; the model carries the encoder, decoder, joiner and tokens.txt, and it ships
its own test WAVs. **The product was told about it in the way the product already uses for every other
runtime: a binary under the model store, probed by RUNNING it.**

## Cipher own wake word

The keyword list is E:/CipherModels/sherpa/keywords-cipher.txt and it reads:

    HH EY1 S AY1 F ER0 @HEY_CIPHER

Those are the phone tokens the model uses for HEY CIPHER, taken from the model own en.phone map. The wake
word is therefore the operator own name, said by the operator.

## What was MEASURED, with controls

| case | audio | result |
|---|---|---|
| the model own positive control | en_0.wav, 6.625 s | LIGHT_UP detected at 2.92 to 3.28 s, RTF 0.028 |
| the model own negative control | zh_0.wav, 5.611 s | no detection, RTF 0.029 |
| CIPHER WAKE WORD, synthesised | Hey Cipher., 1.233 s | **HEY_CIPHER detected** at 0.16 to 0.76 s, RTF 0.036 (0.045 s of compute) |
| a sentence that is not the wake word | What is the weather like today in Lisbon., 2.917 s | **no detection**, RTF 0.031 |

The engine is not a keyword printer: it fires on the wake word and stays silent on ordinary speech.

## The resource receipts, and what they do and do not cover

**Measured before the LIVE admission probe (2026-12-11T02:47:17Z):** RAM total 15.92 GB, free 6.13 GB;
GPU 6144 MiB total, 5294 MiB free, 14% used; C: 1.55 GB free, E: 63.11 GB free, L: 20.66 GB free; Godot
processes 0; covert-engine processes 0.

**Measured before the KWS wiring tests (2026-12-11T02:38:33Z):** RAM free 6.55 GB; GPU 5307 MiB free; E:
63.45 GB free; Godot 0; engine 0.

**HONESTLY: the first two keyword-spotter runs - the model control WAVs, and the Piper wake-word and its
control - were executed WITHOUT a resource preflight receipt.** They are measured and they are reported
here, but they are not resource-verified runs, and the receipts above were taken for the runs that
followed.

## The product change, and the defect it closed

The voice loop detected the wake-word runtime by requiring an npm module, sherpa-onnx-node, that this
platform does not have and does not want: the product declares NO dependencies, and its other runtimes
(whisper.cpp, Piper, ffmpeg) are standalone binaries probed by running them. **The probe could therefore
never succeed here, and LIVE refused for a reason that was an artefact of the probe rather than of the
machine.**

src/voice/kws-runtime.mjs now does what the other runtimes do: it finds the binary, the model and the
keyword list, and it probes them by RUNNING the real engine on a short SILENT waveform. The probe proves
three things at once - the binary runs, the encoder and decoder LOAD, and the keyword list parses - and it
FAILS CLOSED if the engine fires a keyword on silence, because a detector that fires on nothing is a
false-positive factory. The probe opens no microphone.

A second defect: the engine admission note hard-coded the sentence KWS wake-word and continuous
conversation are not qualified. That sentence became FALSE the moment the runtime was measured, and it
is now derived from the last measurement instead - the note says what was measured, and says plainly
that nothing has been measured when nothing has.

## WHERE THE RUNTIME LIVES, and why it matters

The first install went to E:, and the product still could not find it: the model store convention is
C:/CipherModels, where whisper and Piper live, and **C: had only 1.55 GB free**. The product was honest -
it genuinely could not find the runtime where it looked - and the fix is that the store is now searched
on BOTH drives and the first root that actually holds the binary wins. The product reports the path it
used, so nobody has to guess which one is live.

## What LIVE now does, measured

Against the product own daemon, using the same probe as before so the comparison is like for like:

| step | result |
|---|---|
| status before | **qualified TRUE**, missing [], sherpa_onnx_kws available with version 2.0.4 and the keyword list path; EARS stt_available true and stt_runnable true |
| turning LIVE on | **ok true**, on true, mic wake_ready, state WAKE_READY, class 1 explicit approval, receipt id issued |
| turning LIVE off | ok true, on false, mic muted, muted true, state SLEEPING |
| teardown | the daemon stopped gracefully, both ports closed |

**Before this, the same probe answered LIVE_NOT_QUALIFIED, naming the wake-word runtime.** The refusal was
correct then and the admission is correct now, because the runtime was actually obtained and measured.

## What this does NOT claim

- **THE MICROPHONE IS NOT LISTENING.** LIVE is admitted and ARMS the session; the product runs no
  continuous capture loop that feeds the detector, so no wake word has been detected from a live
  microphone. The detector is proven on FILES.
- **No hot-word accuracy figure exists** for a human voice, in a room, or in noise. Every measurement here
  is a synthesised or a shipped test waveform.
- **The Silero VAD model is still absent** (silero_vad.onnx is not in the model paths), and continuous
  conversation remains unimplemented - the product still says so honestly.
- **The licence of the model archive is not stated by the publisher.** See below.

## LICENCE READING (the licence gate)

- **sherpa-onnx is Apache License 2.0.** The LICENSE file was fetched from the project repository and read
  on 2026-12-11.
- **The keyword model archive ships NO licence file of its own, and the kws-models release body is empty.**
  Its licence is therefore NOT STATED by the publisher, and it is recorded as not stated rather than
  assumed.
- **Nothing here is redistributed, embedded or packaged.** This is a local runtime install under the model
  store, used by this machine. If either component ever ships inside Nomad OS or any product artifact, the
  licence must be read and recorded BEFORE it ships, and an unstated licence is a blocker, not a detail.
