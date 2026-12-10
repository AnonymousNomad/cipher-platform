# Phase 9 — audio-file turn succeeds with the verified replacement model

**Measured:** 2026-12-09
**Reviewed and recorded:** 2026-12-10
**Status:** MEASURED for an audio-file-driven turn. This is not a microphone capture and not LIVE wake-word admission.

## Model replacement and licence reading

The original ggml-base.en.bin had 147,964,211 bytes but SHA-1 c8a2ce54f231d35ce3d6d093b6a1c5df5afe6405, which did not match the publisher's hash. It failed in whisper.cpp 1.9.5 with unknown tensor '' in model file.

The owner authorised obtaining a loadable whisper model and the sherpa-onnx KWS runtime on 2026-12-09. The official ggml-base.en.bin was downloaded from the ggerganov/whisper.cpp Hugging Face repository. The repository README was opened and declares license: mit. The downloaded file has 147,964,211 bytes and SHA-1 137c40403d78fd54d454da0f9bd998f78703390c, exactly matching the publisher's table. It loaded in 396 ms and transcribed the product's test WAV.

The damaged file was preserved as C:\CipherModels\whisper\ggml-base.en.bin.unloadable-20261209. Nothing was deleted.

## The measured turn

Evidence: evidence/phase-09-turn-run.json and evidence/phase-09-turn-egress.json.
Receipt: 5929c621-817f-4323-bb02-85ba9ffb4322.

The input was an audio file synthesised locally with Piper. CAPTURE did not run because no microphone was opened.

| stage | result | ms |
|---|---|---|
| CAPTURE | not run — audio file supplied | — |
| STT | whisper.cpp-cli, measured working | 12,511 |
| THINK | governed resident-model pipeline | 18,209 |
| TTS | piper-neural, fallback false | 2,136 |
| total | spoken answer produced | 32,856 |

Transcript: Name the capital city of Portugal in one short sentence.
Answer: The capital city of Portugal is Lisbon.

EARS afterwards reported stt_available true and stt_runnable true. LIVE remained off and unqualified only because sherpa-onnx KWS was not resolvable.

## Network and teardown

The ETW capture and socket-table sampler both detected their external controls. The verdict was ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments), with no external destination from the daemon tree in either instrument. The watched tree included whisper-cli.exe and piper.exe.

The daemon and engine stopped; both ports closed. A review on 2026-12-10 found no relevant listener or process left running.

## What is not claimed

- No real microphone capture was measured.
- LIVE wake-word admission was not produced; sherpa-onnx KWS is authorised but not yet installed.
- No hot-word accuracy, noisy-room recognition, or microphone latency figure exists yet.
- The TTS stage timing starts playback; it is not total playback duration.
