# PLATFORM RESEARCH — ROUND 12, 2026-12-08

Scope: **the two surfaces no earlier round covered** — the engineering of the voice pipeline behind the
hot word, and the contract the always-on process must expose to every client and to Nomad OS.

Round 11 decided *that* a wake word exists and that it runs locally. This round decides what the stages
behind it are, what they cost, and what the transport has to carry. **Nothing here was measured on this
machine.**

---

## 0. Provenance

| label | meaning |
|---|---|
| OPENED | the page was fetched and read in this session |
| SEARCH-SNIPPET | only the search result text was seen. The search tool returned extracted page content with several results; those pages were **not** fetched, so they are not OPENED |
| LOCAL | evidence from this machine, with its path |
| NOT VERIFIED | recorded as a claim, not established |

---

## 1. The voice pipeline is four stages, and the first one is forced

**Audio cannot go straight into the resident model on this box.** The interim r7 contract records the
engine's backend at llama.cpp **b11946**, and `AGENT_NOTES.md` records that multimodal input through
`libmtmd` needs **b11960+** (LOCAL). The certified engine is a frozen artifact that cannot be rebuilt
from its own recorded source. So on the certified engine, a speech-to-text stage is **mandatory**, not
a design preference. This is a constraint line, not an engine research task.

The pipeline: **wake word → speech-to-text → the resident model → text-to-speech.** Round 11 already
established the architectural point of the wake word: it exists so the expensive stages are not always
running.

## 2. Speech-to-text: the engine choice and the metric that matters

**The metric is final-transcript latency, not throughput.** Whisper is not a streaming model; a
streaming recognizer finishes right after voice-activity detection fires. The GAIA voice plan rejected
"Whisper-Base for everything" for exactly that reason and chose a streaming recognizer for English with
Whisper for other languages (OPENED).

| | whisper.cpp | faster-whisper |
|---|---|---|
| written in | C/C++, no Python | Python on CTranslate2 |
| NVIDIA GPU | CUDA | CUDA 12 with cuDNN 9 |
| AMD or Intel GPU | Vulkan | none documented for Windows or Mac |
| voice activity detection | Silero, built in | Silero, via a filter flag |
| live microphone streaming | built in | not built in |
| licence | MIT | MIT |
| last release | v1.9.5, October 2026 | v1.2.1, October 2025, with commits since |

**Whether CUDA 12 with cuDNN 9 runs on a GTX 1060 is NOT VERIFIED.** The card is Pascal, with no tensor
cores and FP16 at 1/64 of its FP32 rate (LOCAL, q07). whisper.cpp is the safer default on this box
because it does not depend on that answer and it keeps a CPU path. This is a measurement to run, not a
conclusion.

### The speed ladder, from someone else's hardware

Measured with whisper.cpp at commit 6fc7c33, default decode settings, three runs per configuration,
medians reported, on 32 AMD EPYC server cores (OPENED):

| model | CPU speed | one hour of audio |
|---|---|---|
| base.en | 15x real time | 4 min |
| small.en | 8.2x | 7 min 18 s |
| large-v3-turbo | 5.1x | 12 min |

The same source states the caveat that matters here: **a laptop lands far below those figures**, and
"the spread matters most below this class of machine, because a four-core laptop lands at a fraction of
these figures and the model choice becomes the difference between waiting minutes and waiting hours."

On GPU the same source found the model barely matters — large-v3-turbo and small.en tie at about 40x —
because the time goes into decoding steps and beam-search bookkeeping rather than the weights, and
quantisation changed GPU speed by a few percent at most. **That inverts on this box:** the GPU is
already occupied by the resident model, so speech-to-text will be competing for a 6 GiB card that the
resident model already spills from. Plan for the CPU path first.

One methodological warning worth carrying: the same benchmark threw away its first CPU numbers because
a background model woke up mid-run on the same cores. Speed numbers taken on a busy machine are quietly
poisoned.

## 3. Text-to-speech: fast and small, or natural and expensive

Two candidates, both local, neither calling a network service.

| | Piper | Kokoro-82M |
|---|---|---|
| measured on one machine, French text | **8.7 to 9.3x faster than Kokoro**; x8.32 median with one voice, x4.54 with another | **x0.91 to x0.93 — slower than real time** |
| first audio, CPU | roughly 150 to 300 ms on a Raspberry Pi 4 | 1 to 2 s on a modern x86 CPU |
| model size | about 5.6x smaller than Kokoro | 82M parameters |
| voice quality | intelligible and consistent, clearly synthetic | widely reported as more natural |

The Kokoro speed figures are SEARCH-SNIPPET, from one machine and one text. The quality comparison is a
community impression, not a benchmark — the source that says so also says it could not find a single
authoritative head-to-head measurement.

**The decision for this box: Piper is the default.** The GPU is the scarce resource, the resident model
already spills from it, and a text-to-speech stage that is slower than real time on CPU is not shippable
for an everyday assistant. Kokoro is a candidate only if a measurement shows real headroom. GAIA chose
Kokoro because their target machines have GPU headroom; that is not this machine.

## 4. The latency budget, and the levers that beat the engines

The GAIA voice plan publishes a per-stage budget and the levers it uses to hit it (OPENED). These are
their targets on their hardware, not measurements here — Cipher adopts the **shape**, and must measure
its own numbers.

| stage | budget |
|---|---|
| end of speech to voice-activity detection | 500 ms, the silence window |
| detection to audible acknowledgement | 100 ms |
| detection to final transcript | 150 ms |
| turn sent to first answer token, warm prefix, no tools | 600 ms |
| first clause to first audio | 250 ms |
| **end of speech to the platform starts talking** | **1.5 s** |

Every turn emits a timing event with those stage marks, so a regression shows up as a number rather
than a feeling. That is the same discipline round 10 demanded for throughput.

**The levers, in the order they pay:**

1. **Warm up on intent.** When the voice surface opens, the recognizer and the voice load and are pinned,
   and the system prompt is prefilled with a one-token request so the first turn hits a warm cache. A cold
   first turn is the biggest snappiness killer.
2. **Acknowledge instantly.** An earcon plays the moment speech stops, before the transcript is final.
3. **Overlap the work.** The model's own short status line before each tool call is spoken while the tool
   runs, so it adds no wait. Scripted per-tool cues were rejected: cheap, but they get tiring and say
   nothing about the actual step.
4. **Speak the first clause** while the rest is still generating.
5. **Stream raw audio frames.** No WAV container, no HTTP request and no file per sentence. The same plan
   records what that costs when done badly on Windows: a freshly started PowerShell player per sentence,
   hundreds of milliseconds each. That is this operating system, so the warning applies directly.
6. **Barge in locally.** Playback stops in the client the instant speech is detected.
7. **Turn-taking by voice-activity detection, never by loudness.** 500 ms of silence ends a turn by
   default, adjustable from 300 to 1200 ms. Push-to-talk is a setting, not the default.

## 5. Three decisions that follow, and one conflict that has to be resolved

**No second resident model for voice.** The GAIA plan considered a small dedicated voice model that chats
instantly and hands tasks to the flagship, and rejected it: their runtime holds one language model at a
time, so every handoff evicts and reloads — slower, not faster. Cipher's scheduler already says one warm
slot and the probe never steals (q03). Voice uses the resident model.

**The microphone must not hear Cipher.** The same plan lists "the mic hearing the assistant's own voice"
as a known open issue, and its terminal path mutes the microphone while speaking. For an always-on hot
word this is a self-trigger risk: the phrase could fire on the platform's own speech output. The detector
is gated off while the platform speaks, and that state is visible on the face. Capture also requests echo
cancellation and noise suppression.

**Voice refuses to start if any stage cannot run locally.** That is the GAIA privacy rule, and it is the
right one here: NVIDIA's catalogue does host speech recognition and speech synthesis endpoints, and the
MiniMax platform has speech APIs. They are available and they are **not** used — the everyday assistant
is local by the owner's design, and a cloud speech stage would make the trust claim on the face false.

**The conflict, and its resolution.** The GAIA plan turns reasoning down for voice turns so the spoken
block is not waiting on thinking. Cipher's finding 18 says reasoning level is **session-start only**,
because model and reasoning together are the cache key and a mid-thread change forces a full recompute.
A per-turn override would break that rule.

**Resolution: voice mode is its own session, with its own model-and-reasoning pair chosen at session
start.** No per-turn override exists anywhere. The cache key stays intact, the rule on the face stays
true, and voice gets the low latency it needs.

## 6. The daemon contract — what the always-on process must expose

Cipher ships inside Nomad OS, so the server cannot be a library the client happens to start. It has to
be one always-on process that thin clients call. GAIA shipped exactly that shape and then wrote two
documents about what it cost them. Both are OPENED.

### What a shipped always-on process actually is

A single loopback-bound process, self-started and tracked by an instance record. Its subsystems:

- **custody** — a reverse-contract API a running sidecar calls back into;
- **a broker** — arbitrates the single model slot across processes by priority, interactive beating
  background. This is Cipher's q03 scheduler, independently arrived at;
- **one persistent scheduler clock** — one clock, not four;
- **sidecars** — spawn, health-check and relay to per-agent processes.

The load-bearing finding of their autonomy document is one sentence: **do not build a second one.** The
system tray application is a user interface onto the daemon, not a new process. Cipher's server is that
single process; the two-tab client and any OS surface are thin callers of it.

### The defect that should shape Cipher's protocol before the first client exists

GAIA's daemon transport **could not carry a tool approval at all**. Three things were missing: an
endpoint that delivers a tool decision, a `confirm_id` so a late click cannot resolve whichever prompt
replaced the one it was typed for, and the three decisions the control channel already accepted
(allow, deny, always). Their client degraded honestly — "this agent connection cannot deliver a
permission decision" — and the practical result of switching transport would have been that **every
gated tool hung until it timed out and auto-denied**. Shell and file writes would simply stop working.

**Cipher's approval matrix is the safety path, and the OS integration forces thin clients.** So the wire
protocol carries `confirm_id`, allow / deny / always, and a bypass endpoint **before the first client is
written** — not retrofitted after a transport flip, which is what cost them the fix.

### Model switching on a live session

Their HTTP path refuses a live model switch with a 409 and tells the caller to start a new session, which
loses conversation history and loaded skills; their stdio path switches in place and keeps both. Cipher
already knows a mid-thread model or reasoning change invalidates the prefix cache, so the honest answer
is: **a model switch starts a new session, the old session is preserved and reachable, and the face says
so before the switch happens.** No silent history loss, and no in-place switch that quietly throws away
the cache.

### The test double is infrastructure, not a later nuisance

GAIA's transport flip compiled and broke two packages, because their entire test-double strategy pointed
every subprocess agent at a mock binary — and a daemon agent has no binary to point at. The way through
was a fake daemon serving the control plane against an isolated home directory, which they sequenced last
and called a test-infrastructure project plus a change to a user-facing flag.

**Cipher decides now: the client test suite runs against a fake server that speaks the real protocol,
from the first client phase.** One decision, made early, that removes a whole class of late architecture
block.

### The service abstraction, and one warning about schedulers

One interface — install, uninstall, start, stop, is-running — over the Registry and Task Scheduler on
Windows, a systemd user service on Linux, and launchd on macOS. Cipher ships the abstraction; which
binding Nomad OS uses belongs to the OS lane, not this one.

And the warning: GAIA's scheduler clock shipped **with zero executors**. A job could be due and still do
nothing, marked `failed: no executor registered for job kind`. A scheduler without an executor is a plan,
not a feature. Cipher does not ship a scheduling surface before one job kind runs end to end.

### Proactive behaviour is cheap-first and intention-gated

The autonomy document's principle, kept verbatim in substance: **not every trigger deserves a model call,
and not every model call deserves interrupting the user.** Their tiers are a deterministic zero-token
check first, a cheap triage model second, and a full agent turn only third — so on a quiet day the
heartbeat costs zero tokens. They call the alternative what it is: "a background process that quietly
burns tokens and API budget in a loop nobody asked for."

For an everyday assistant this is the difference between an assistant and a leak. Anything proactive in
Cipher follows the same three tiers.

## 7. What this changes for Cipher

1. **Speech-to-text is mandatory on the certified engine** — audio input needs a backend version the
   frozen engine does not have (LOCAL).
2. **whisper.cpp is the default speech-to-text candidate**: MIT, CPU and CUDA, voice-activity detection
   built in, a live streaming path, and no dependence on whether CUDA 12 runs on Pascal.
3. **The metric is final-transcript latency, not throughput.** A streaming recognizer beats a faster
   batch model for a spoken turn.
4. **Plan for the CPU path.** The GPU is 6 GiB and the resident model already spills from it.
5. **Piper is the default voice; Kokoro is a candidate only with measured headroom.**
6. **Adopt the stage-mark timing event per turn.** A voice regression becomes a number.
7. **Warm up on intent, acknowledge instantly, overlap status lines, speak the first clause, stream raw
   frames, barge in locally.** These levers pay more than the engine choice.
8. **No second resident model for voice.** One warm slot; a handoff evicts and reloads.
9. **The microphone is gated off while the platform speaks**, and that state is on the face.
10. **Voice refuses to start if any stage cannot run locally.** Cloud speech endpoints exist and are not
    used.
11. **Voice mode is its own session** with its own model-and-reasoning pair. No per-turn reasoning
    override, so finding 18 survives.
12. **One always-on process; every client is a thin caller.** Do not build a second one.
13. **The approval path is in the wire protocol from day one**: `confirm_id`, allow / deny / always, and a
    bypass endpoint.
14. **A model switch starts a new session**, the old one is preserved, and the face says so first.
15. **The client tests run against a fake server speaking the real protocol**, from the first client phase.
16. **One service abstraction over three platforms**; the Nomad OS binding is the OS lane's call.
17. **No scheduling surface before one executor works end to end.**
18. **Anything proactive is cheap-first and intention-gated.** Zero tokens on a quiet day.
19. **Dictation ships before hands-free voice.** A microphone affordance in the composer inserts text and
    never sends; that is an addition to the approved face, so it is a minimal edit to the source, never a
    rebuild.

## 8. Still open after this round

- **Speech-to-text latency on this laptop.** Every figure here is another machine's.
- **Whether CUDA 12 with cuDNN 9 runs on a GTX 1060 at all.** NOT VERIFIED.
- **Whether a recognizer and the resident model can share a 6 GiB card**, or whether the recognizer must
  be CPU-only. This is the first measurement the voice phase should take.
- **Whether Piper's first-audio latency on this CPU meets the budget** with the resident model loaded.
- **Which wake-word detector actually works for one voice in a noisy room.** Round 11 left this open and
  it is still open.
- **What the Nomad OS side of the contract looks like.** Cipher's side is now specified; the OS's side
  belongs to the Nomad OS lane.
- **Nothing in this round was measured on this machine.**

## 9. Sources

| # | source | label |
|---|---|---|
| 1 | [GAIA — Autonomy Engine](https://amd-gaia.ai/docs/plans/autonomy-engine) — the shipped daemon, the broker, cheap-first tiers, the scheduler with zero executors | OPENED |
| 2 | [GAIA — Dictation and voice mode](https://amd-gaia.ai/docs/plans/voice) — stage budgets, the levers, rejected options, turn-taking, barge-in, the local-only rule | OPENED |
| 3 | [GAIA — One Daemon, One Agent](https://amd-gaia.ai/docs/plans/daemon-convergence) — the approval-transport defect, live model switching, the test-double blocker | OPENED |
| 4 | [Whisper speed benchmarks, measured on real hardware](https://thefastscribe.com/guides/whisper-speed-benchmarks) — the CPU ladder, the laptop caveat, the busy-machine warning | OPENED |
| 5 | [whisper.cpp vs faster-whisper for dictation](https://amical.ai/blog/whisper-cpp-vs-faster-whisper) — engine comparison, voice-activity detection, streaming, licences, releases | OPENED |
| 6 | [Kokoro-82M vs Piper on CPU, twelve runs](https://obole-ia.github.io/en/tests/piper-tts-cpu-benchmark/) — Piper 8.7 to 9.3x faster, Kokoro below real time | SEARCH-SNIPPET |
| 7 | [Piper vs Kokoro vs XTTS for a home assistant](https://www.bigiron.cc/guides/piper-vs-kokoro-vs-xtts-tts-for-home-assistant-voice) — first-audio latency, quality trade-off | SEARCH-SNIPPET |
| 8 | [Piper vs Kokoro TTS, 2026](https://www.promptquorum.com/power-local-llm/piper-vs-kokoro-tts) — the same trade-off, and the admission that no head-to-head benchmark exists | SEARCH-SNIPPET |
| 9 | [Ask AI, a local LLM companion for Linux](https://github.com/ramonmetzker/ask-ai) — single-instance control, tray, autostart entry | SEARCH-SNIPPET |
| 10 | [jarvis-desktop architecture overview](https://github.com/lopadova/jarvis-desktop/blob/main/docs/architecture/overview.md) — a shell plus sidecar split with audio, wake word and keyring in the native layer | SEARCH-SNIPPET |
| 11 | [whisper.cpp offline speech-to-text guide](https://tokrepo.com/en/workflows/whisper-cpp-local-speech-text-pure-c-c-e1fd7c46) — model size against speed on a laptop | SEARCH-SNIPPET |

**Counted: 11 sources. 5 OPENED, 6 SEARCH-SNIPPET.**

**Local evidence this round builds on and does not re-derive:** `contracts/interim-r7-contract.md` (the
engine at b11946, the 2.3 to 4.1 minute cold start, `ENGINE_BUSY` on a second concurrent turn),
`AGENT_NOTES.md` (multimodal needs b11960+), q03-scheduler.md (one warm slot, the probe never steals),
q07-pascal-quantization.md (Pascal, 6 GiB, no tensor cores), q11-harness-improvement.md (the approval
matrix and its capability classes), round 3 (the harness routes, the model never chooses), round 4
(contextual least privilege), round 5 (the trust claim must be provable), round 10 (no throughput claim
without its context depth), round 11 (the wake word runs locally; "listen" is a new capability class).
