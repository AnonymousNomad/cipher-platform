# PLATFORM RESEARCH — ROUND 11, 2026-12-07

Scope: **the always-on local voice assistant** — a hot word, so the owner can say "hey Cipher" and the
platform answers. This is a new capability class that no earlier round covers, and it is not the
engine: the engine is his own, and round 8's scope correction stands.

**Nothing here was measured on this machine.**

---

## 0. Provenance

| label | meaning |
|---|---|
| SEARCH-SNIPPET | only the search result text was seen |
| SECONDARY | a vendor blog or third-party write-up |
| OFFICIAL | the vendor's own documentation |
| NOT VERIFIED | recorded as a claim, not established |

---

## 1. The terminology, because the words get used loosely

From a wake-word vendor's technical guide (SECONDARY, updated January 2026): wake word, hotword and
keyword spotting are the same thing — a small always-running detector that fires on one phrase. What
matters is the architectural rule the same guide states:

> For wake word detection, the answer is straightforward: **it should run locally on the device.**

---

## 2. The reference stack, and it is a pipeline, not a feature

From a 2026 build guide (SECONDARY):

> A fully offline voice assistant requires three components: **whisper.cpp for speech-to-text, a local
> LLM for reasoning, and Piper TTS for speech output.** The three connect via an orchestrator that
> listens for audio, transcribes it, sends the text to the LLM, and converts the response back to
> speech.

> Add a wake word detector to make the assistant always-listening **without running Whisper
> continuously.**

> **Inference runs locally; this stack sends no audio or text to a cloud service by default.**

**The wake word exists to avoid running the expensive stage continuously.** That is the whole
architectural point, and it maps onto Cipher directly: the resident model must never be the thing that
is always listening, because a 4B at a measured 51.4 tok/s burst cannot be an always-on listener and
still be a responsive agent.

---

## 3. What the detector options actually are

| option | status | cost |
|---|---|---|
| **openWakeWord** | actively maintained, open source, good accuracy | requires ML knowledge to train a **custom** wake word |
| **Porcupine** | commercial, robust to noise, ready to deploy | vendor product; the guide notes it validates its key |
| **Snowboy** | **deprecated — no longer maintained** | do not adopt |

**A one-shot alternative exists.** EfficientWord-Net (arXiv 2111.00379, SEARCH-SNIPPET) is an open-source
hotword engine based on **one-shot learning**: it detects the hotword in real time from **one or a few
training samples**, and reports **94.51% accuracy**. That matters here, because "hey Cipher" is a
custom phrase with no dataset behind it.

---

## 4. The measured numbers, from someone who built it

From a fully-local voice assistant on a Raspberry Pi cluster (SECONDARY, June 2026):

| node | role | measured |
|---|---|---|
| node1 | wake word + ASR + vision | **ASR ~3.4 s** |
| node2 | Qwen3-4B Q4_K_M | **~1.6 tok/s** |
| node3 | Piper `en_US-lessac-medium` | **RTF ~0.4** |

**And the sentence that should govern the plan:**

> **The wake word took longer than everything else combined.**

> Getting a custom wake word to recognise one specific voice while a vacuum runs in the background
> turned out to be the part I underestimated by about a week.

**The ASR figure is the one to respect.** ~3.4 s of speech-to-text on a Pi is a different order from
anything in the rest of this platform, and it is on the critical path of every spoken turn. On this
laptop the number will differ, but the shape will not: **voice adds seconds, not milliseconds.**

---

## 5. The authority problem — this is the part that needs a decision

A microphone is a capability class the approval matrix does not currently have. Q11 lists the classes:
read, observe, write-file, write-process, network, credential, model-swap, provider-change,
production-restart, install. **None of them is "listen".**

Three consequences follow, and none of them is optional:

1. **The trust claim gets harder.** Round 5 recorded that the footer claim must be provable, and that
   "NOTHING HAS LEFT THIS MACHINE" is the line that will eventually be false. A microphone makes the
   boundary a live audio path, not just a network path. The claim must state what happens to audio.
2. **Always-on is an authority decision, not a default.** The platform already has a rule for this:
   absence is its own state, and nothing runs silently. An always-listening detector must be visible
   on the face, and it must be stoppable.
3. **A detector is not a model.** Round 3 established that the harness routes tools and the model never
   chooses. The wake word is a pipeline stage that hands the platform a transcript — it must not be
   allowed to reach the filesystem, the network or a tool. That is the same contextual-least-privilege
   shape round 4 adopted for web content, applied to audio.

---

## 6. What this changes for Cipher

1. **A voice mode is a pipeline, not a feature**: wake word → speech-to-text → the resident model →
   text-to-speech. Each stage is a separate process with its own cost, and the wake word exists so the
   expensive stages are not always running.
2. **The wake word runs locally. That is settled, not a preference.**
3. **"Listen" is a new capability class and must be added to the approval matrix** before anything is
   built. An always-on detector is visible and stoppable, or it does not ship.
4. **The transcript is data, never instruction.** A spoken turn reaches the model as text the same way
   a web page does, and round 4's contextual least privilege applies.
5. **Expect the wake word to be the hardest part.** The one build report says so plainly, and it took
   a week longer than estimated.
6. **EfficientWord-Net is the candidate worth testing first**, because one-shot learning fits a custom
   phrase with no dataset. It is a 2021 paper; treat it as a hypothesis.

---

## 7. Still open after this round

- **Whether speech-to-text is fast enough on this laptop.** ~3.4 s on a Pi is the only figure
  available and it is not this machine.
- **Whether a 4B resident can carry a spoken conversation** at a measured 51.4 tok/s burst, with the
  ASR and TTS stages on top.
- **Which detector actually works for one voice in a noisy room.** Nobody has tested any of them here.
- **Whether "listen" gets its own capability class or is folded into "observe".** That is a design
  decision with authority consequences, not a research finding.
- **Nothing in this round was measured on this machine.**

---

## 8. Sources

| # | source | label |
|---|---|---|
| 1 | [Complete guide to wake word detection](https://picovoice.ai/blog/complete-guide-to-wake-word/) — terminology, the local rule, engine options | SECONDARY |
| 2 | [Build a fully offline voice assistant in 2026](https://www.promptquorum.com/power-local-llm/build-local-voice-assistant-2026) — whisper.cpp + LLM + Piper | SECONDARY |
| 3 | [A fully-local voice assistant on a Raspberry Pi cluster](https://www.tinkerer.in/blog/2026/building-a-fully-local-voice-assistant-on-a-raspberry-pi-cluster/) — measured ASR, tok/s and RTF | SECONDARY |
| 4 | [EfficientWord-Net](https://ar5iv.labs.arxiv.org/html/2111.00379) — one-shot hotword detection, 94.51% | SEARCH-SNIPPET |

**Local research this round builds on and does not re-derive:** q11-harness-improvement.md (the
approval matrix and its capability classes), q03-scheduler.md (one warm slot; the probe never steals),
round 3 (the harness routes, the model never chooses), round 4 (contextual least privilege, and the
rule that untrusted content is data not instruction), round 5 (the trust claim must be provable, and
the boundary must be stated when it changes), round 10 (the resident model's measured throughput).
