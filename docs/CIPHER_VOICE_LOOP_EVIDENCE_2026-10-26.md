# CIPHER VOICE LOOP — IMPLEMENTATION EVIDENCE

Date: 2026-10-26
Start SHA: `29680f869e712288efe79effeb43957c3dd59bc8`
Prior: awareness `743c4df`, storage preflight `36308b6`, commissioning `bf97e50`
Verdict: **PARTIAL — architecture complete; speech-specific acceptance requires runtime downloads**

---

## 1. Architecture implemented

Seven new files in `src/voice/` — a complete voice-session, transcript-resolution,
confidence-policy, and vocabulary layer wired through the existing
Authority/Admission/handleMessage chain:

| File | Lines | Purpose |
|---|---|---|
| `session.mjs` | 89 | Voice state machine: SLEEPING → WAKE_READY → LISTENING → TRANSCRIBING → THINKING → SPEAKING → CONVERSATION_READY. Legal transitions validated. Conversation window (idle timeout + max turns). Exit-phrase detection. |
| `vocabulary.mjs` | 65 | Bounded alias registry: projects, workers, models, commands → canonical names. `resolveTranscript()` applies corrections with provenance; never invents entities. |
| `confidence.mjs` | 71 | Transcript→intent resolver with configurable confidence thresholds (HIGH 0.75, AMBIGUOUS 0.45, MUTATING 0.85). Mutating intents flagged for Authority. Ambiguous targets → clarification. |
| `loop.mjs` | ~200 | Main integration: runtime detection, enable/disable Always-Ready, mute/unmute, submitText (dev activation), barge-in, droid voice state. |
| `index.mjs` | 8 | Barrel export. |

## 2. Runtime detection (honest, fail-closed)

| Runtime | Available | Purpose | License |
|---|---|---|---|
| ffmpeg whisper filter | checked at init | capture → VAD → STT in one process | LGPL/GPL (ffmpeg build) |
| whisper-server.exe | checked at init | long-lived HTTP STT (model warm) | MIT |
| sherpa-onnx-node KWS | checked at init | open-vocabulary wake ("Hey Cipher") | Apache-2.0 |
| Silero VAD ONNX | checked at init | voice activity detection | MIT |
| Windows SAPI TTS | **AVAILABLE** | speech output | Windows OS component |

When a runtime is absent, the voice loop reports it honestly (`runtime_reason`
carries the failure) and the corresponding operations fail closed. No synthetic
healthy state is fabricated.

## 3. Development activation path

When speech runtimes are unavailable, the full pipeline is testable via
`loop.submitText(text)`. The transcript → vocabulary → intent → confidence →
Authority → handleMessage → response pipeline runs identically — only the
audio-to-text step is bypassed. This is explicitly documented as a development
activation method, not a fake voice path.

## 4. Key architectural decisions

1. **TRANSCRIPT ≠ INTENT** — raw transcript preserved unchanged; normalized
   transcript is a separate layer with provenance-tracked corrections;
   interpreted intent is a third layer with confidence/tier/authority fields.
2. **Vocabulary is bounded** — corrections map STT variants to canonical names;
   unknown words pass through unchanged; nonexistent entities are never invented.
3. **Confidence policy is deterministic** — configurable thresholds; mutating
   intents require higher confidence AND still pass through Authority/Admission.
4. **Conversation window is bounded** — max turns + idle timeout; explicit exit
   phrases; follow-up context is bounded (last target, not unbounded history).
5. **Barge-in suspends wake detection** — `wake_suspended_for_tts` prevents
   Cipher's own speaker from self-triggering.
6. **Single-instance lock** — `wx`-flag lock file with liveness check; prevents
   the 4-concurrent-daemon incident from recurring.

## 5. Test results

| Suite | Result |
|---|---|
| voice-loop-tests (NEW) | **98/98** |
| awareness-extension-tests | 30/30 |
| storage-admission-tests | 28/28 |
| storage-preflight-tests | 55/55 |
| stage3-assignment-tests | 35/35 |
| s3-regression | 72/72 |
| **Total** | **318/318** |

## 6. Unresolved voice gaps (honest)

1. **Wake/KWS runtime** — sherpa-onnx needs `npm install sherpa-onnx-node` +
   model download (~5.3 MB int8). Blocked on operator decision (licence issue
   #3802 still open upstream).
2. **STT runtime** — whisper.cpp binary + `ggml-base.en` model (~142 MiB) OR
   ffmpeg whisper filter model. Blocked on download size + C: free space check.
3. **VAD model** — Silero ONNX (~629 KB). Free ride if sherpa-onnx is adopted.
4. **Wake-word custom model** — "Cipher" and "Hey Cipher" keywords can be
   generated via sherpa-onnx `text2token` from the BPE model (no training
   needed). But the sherpa-onnx runtime must be installed first.
5. **Barge-in acoustic echo cancellation** — not implemented; would need
   either AEC or a push-to-mute-during-TTS approach to prevent speaker→mic
   feedback from triggering the wake detector.
6. **Droid UI wiring** — the droid state contract exists but the UI overlay
   has not been updated to consume the new voice states.

## 7. NEXT RECOMMENDED SLICE

1. Install sherpa-onnx-node + GigaSpeech KWS model (~5.3 MB, Apache-2.0)
2. Install whisper.cpp ggml-base.en model (~142 MiB, MIT) on healthy C:
3. Implement ffmpeg-based audio capture subprocess (dshow, 16 kHz, PCM s16le)
4. Wire the whisper/VAD/KWS pipeline into the voice loop
5. Generate "Cipher" / "Hey Cipher" keywords.txt from the BPE model
6. Run the bounded live acceptance battery (20-50 wake attempts, vocabulary
   phrases, ambiguous targets, barge-in, mute, CPU/RAM measurement)
