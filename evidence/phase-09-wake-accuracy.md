# Phase 9 — how well the wake detector actually works

**Date:** 2026-12-11 · **Status: MEASURED over a corpus. The corpus is SYNTHESISED speech, not human speech, and
the record says so.**
**Evidence:** this file · `evidence/phase-09-wake-accuracy.json` · `scripts/phase09-wake-accuracy.mjs`

## What was measured

Eighteen utterances were synthesised with the product's own voice and run through the product's own keyword
spotter, the same binary the listener calls. The wake phrase is the one the keyword list defines:
`E:\CipherModels\sherpa\keywords-cipher.txt` carries `HH EY1 S AY1 F ER0 @HEY_CIPHER`.

| | measured |
|---|---|
| "Hey Cipher" utterances | 7 |
| **detected** | **6** |
| **missed** | **1** — “Hey Cipher, how much free memory is left?” |
| a bare “Cipher, what is the capital of Portugal?” | **not detected — and should not be**: the keyword list defines the wake as HEY_CIPHER, so a bare “Cipher” is not the wake phrase |
| ordinary utterances | 10 |
| **false fires** | **0** — including “Cipher is the name of this project.” |

**No percentage is claimed as an accuracy figure**: the corpus is 7 and 10 utterances of synthesised speech, and
the counts are what they are.

## What this is, and what it is not

**It measures:** that the detector fires on the wake phrase in six of seven synthesised utterances, that it stays
silent on ordinary speech, that a bare “Cipher” is not the wake phrase, and that the whole path — synthesis,
detection, keyword parsing — runs end to end on this machine.

**It does not measure:** accuracy on a HUMAN voice, across accents, across room noise, or at a distance from the
microphone. The one miss (“how much free memory is left?”) is a data point, not a rate.

## The two things it raises

1. **A design question, not a failure:** should a bare “Cipher” also wake the platform? The keyword list says no.
   Adding it is the operator's call, and the keyword list is a file in the model store.
2. **The cost of a check:** each detection took about 2.0–2.4 s for a short file — the detector's own cost on
   this box, spawn and inference included. A window cadence below that would queue detections rather than
   keep up with speech.
