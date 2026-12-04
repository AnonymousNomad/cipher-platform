# Night shift record - the CHAT engine card binding and the measured local model lineup

Date: 2026-12-04
Recorded by: minimax (MiniMax Code), pc-manager assignment ACTIVE
Branch: feature/plum-circuit-r5-hands
HEAD: 6c6b02f2636045bef0d2a77ecca91caf70eb0c42 - nothing was committed this shift
Authority: assignment.check(mode=mutate) ALLOWED / ACTIVE_ASSIGNMENT_MATCH
Resource: MODEL lease d0f23ea3-547c-4ef5-8cc3-59d5625f3f88 RELEASED at 04:12:43Z

## 1. The defect: the CHAT engine card never showed a real engine reading

### What the operator would have seen

The card on 01 CHAT that names the engine, the loaded model and the observed
build read NOT READY / "no model loaded" / "build not observed" while a real
local model was loaded and answering turns.

### Evidence before the fix

Real-model gate, isolated instance, 2026-12-04T04:00:17.616Z:

- route /api/engine answered status 200 with reachable true, ready true,
  certified true, build_id_observed present, engine_model
  LFM3-Omni-2B-Q4_K_M.gguf, engine_model_loaded true
- the card DOM at the same moment read badge NOT READY, model
  "no model loaded", detail "build not observed"

The route and the card disagreed about the same reading in the same run.

### Root cause

call() in src/ui/desktop/app.js returns the transport envelope { body, ms }.
refreshEngine() bound that envelope and then read e.ready, e.busy, e.system,
e.build_id_observed and e.reachable - every one of which lives on the body, not
on the envelope. All of them were therefore undefined:

- engineAnswered(envelope) saw no ok:false, no reachable:false and an empty
  reason, so it returned true - "the engine answered"
- e.ready was undefined, so the badge fell through to NOT READY
- engineFile(envelope) found no system, so the model line printed
  "no model loaded"
- e.build_id_observed was undefined, so the detail line printed
  "build not observed"

This is NOT a regression from this shift. The committed version at 6c6b02f
binds the same envelope and reads the same fields, so the card has been
reading the wrong object for at least as long as the current HEAD. Every other
caller in the same file uses .body, and the RUN surface binds
responses[0].body correctly - which is why the RUN screen showed real readings
while 01 CHAT never did.

### The test that can see it

tests/chat-engine-card.test.mjs (new) executes the REAL shipped app.js against
a stub DOM and a stubbed same-origin fetch, then reads the three fields the
operator reads. It asserts the exact set of routes the page asks for, so it can
never reach 8741 or 8788. A string-matching test cannot see this defect; only
running the shipped file against a real route body can.

- before the fix: 6 of 6 failed, and the failures were the gate's own three
  strings
- after the fix: 6 of 6 pass

### The fix

src/ui/desktop/app.js, refreshEngine(): bind the projection body. A body that
is not the projection - an unparseable answer, a bare error object, an empty
answer - carries no provider string, and no verdict may be painted from it, so
the card falls into its existing "engine not answered" reading instead of
inventing NOT READY.

### Verification

- full suite: 737 tests, 732 pass, 0 fail, 5 skipped, exit 0, 210741 ms
- real-model gate, isolated instance, 2026-12-04T04:10:43.584Z:
  verdict PASS_REAL_MODEL_CHAT, engine ready in 2103 ms, both turns answered
  in the DOM, receipts outcome ok with model_calls 1, console errors none,
  both isolated ports closed afterwards
- card DOM in that run: badge READY, model LFM3-Omni-2B-Q4_K_M.gguf, detail
  covert-engine-inprocess-b11946-gemma4-r7-20261117 - the same values the
  route reported
- screenshot inspected by eye:
  artifacts/real-model-chat-2026-12-04T04-10-43-584Z/real-model-chat.png
- after the run, independently confirmed: only 8741 and 8788 listening, one
  covert-engine process, production untouched

### What this does NOT prove

- The BUSY badge has never been seen as pixels. In this run every mid-turn
  sample came back reachable true and ready true, so the busy path was
  exercised only by tests (tests/engine-probe-timeout.test.mjs and the new
  card test).
- Production CHAT on 8741 was not contacted and has still never been observed
  answering.
- The RUN surface was not touched. It reads a refused engine correctly - the
  fault run shows the route reports reason "fetch failed", which its regex
  matches - but it still cannot classify a probe timeout (see section 4).

## 2. The measured local model lineup

Instrument: scripts/probe-model-placements.mjs (new). Isolated: scratch home on
L:, engine on 8791, CIPHER_PRODUCTION=0, its own token through the product's
ensureEngineToken(). It makes no HTTP call until it has proven its own port is
listening and owned by its own child pid. Baseline before the series:
3687-3708 MiB VRAM used of 6144, 7.1-7.2 GB free RAM. Every placement's
engine-reported model digest matched its registry pin.

| Placement | Model | ngl | ctx | Ready | CODE tok/s | TTFT | VRAM MiB | Free RAM | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| omni-gpu | LFM3-Omni-2B | 99 | 4096 | 5.4 s | 50.89 | 84 ms | 4889 | 6.87 GB | PASS |
| omni-cpu | LFM3-Omni-2B | 0 | 4096 | 7.3 s | 11.39 | 387 ms | 3956 | 6.04 GB | PASS |
| distill-cpu | LFM2 2.6B distill | 0 | 4096 | 28.6 s | 7.39 | 1039 ms | 3832 | 5.54 GB | PASS |
| coder-gpu | Qwen2.5-Coder-3B | 99 | 2048 | 49.5 s | 0 (empty) | - | 5694 | 6.86 GB | FAIL_NO_ANSWER |
| coder-hybrid | Qwen2.5-Coder-3B | 24 | 4096 | 5.2 s | 0 (empty) | - | 5123 | 6.23 GB | FAIL_NO_ANSWER |
| forge-hybrid | Qwen3.5-4B | 16 | 4096 | 55.8 s | 6.52 | 680 ms | 5393 | 5.37 GB | PASS |
| deep-hybrid | Gemma4-12B Q3_K_M | 10 | 2048 | 95.8 s | 2.15 | 2043 ms | 5637 | 1.88 GB | PASS |

Lineup by job, as designed in docs/design/2026-12-04-local-model-lineup.md:

- EVERYDAY and ROUTER: cipher-omni on GPU (50.89 tok/s, 84 ms TTFT)
- CODING: Qwen2.5-Coder-3B split at ngl 24 - blocked by the defect below
- PLANNING: cipher-forge split at ngl 16
- RESEARCH: cipher-deep split at ngl 10 - leaves only 1.88 GB free RAM, which is
  below the level at which an earlier engine build was killed by its own
  watchdog
- SIDECAR: cipher-forge-distill on CPU, gated
- RESIDENT: unchanged at 15.39 tok/s

Partial GPU offload already works, so no engine change was needed for the
lineup itself. That is the direct answer to "stop limiting everything to the
GPU": three of the seven placements are CPU or split, and they are measured,
not assumed.

### The coding seat defect (decisive diagnosis)

Qwen2.5-Coder-3B returned an EMPTY reply to the Godot prompt in both the GPU and
the split placement. The engine itself was healthy (template_source model-api,
arch_family qwen2, READY). A diagnosis series separated the cause:

- no system message: the Godot prompt answered, 220 tokens at 16.53 tok/s
- with the product-style system message: a Python prompt answered (69 tokens,
  15.84 tok/s), a prose prompt answered (46 tokens, 16.29 tok/s), and the SAME
  Godot prompt returned empty again

So the model and the placement are fine; a system prompt combined with
"Reply with code only." makes it emit an immediate stop. The coding seat cannot
be used as an agent brain until an empty reply is treated as a turn failure
rather than a completed answer.

### What is excluded, and why

- North-Mini-Code (cohere2moe, 9.76 GB) is the only MoE weight on this machine
  and it is behind the standing RED storage gate: never read, map, hash, copy
  or load. The engine's MoE admission path is therefore designed but cannot be
  built against a weight.
- GLM-4 and DeepSeek: no weights exist anywhere under E:\models or L:\models.
  Each would need family admission, a byte-exact renderer and recertification.
- No qualified local vision path: mtmd.dll is present but the engine source has
  no mmproj attachment.
- No downloads are authorised, so the lineup can only be built from weights
  already on disk.

## 3. Not wired into the product

src/models/roster.mjs is unchanged and 01 CHAT still has no model selector. A
selector that actually changes the served model is a production model swap,
which this assignment does not authorise - so it can be designed and built
against the isolated engine, but not switched on.

## 4. Open items that need the operator's word

1. Empty-reply turn semantics. A turn whose model reply is empty is presented
   as a completed answer (HTTP 200, available true, completion_tokens 0). The
   correction - treat an empty reply as a turn failure, retry once without the
   injected system message, otherwise close as a fault - changes what a
   completed turn means, so it was not implemented.
2. The RUN surface. src/ui/desktop/command-centre.js engineAnswered (lines
   573-579) classifies by reason string only, and it has no reachable === false
   check. The REFUSED case is fine: the engine-kill fault run shows the route
   reports reason "fetch failed", which its anchored regex matches, so an
   absent engine reads correctly there. The real gap is narrower than first
   recorded - the two probe-timeout reasons. PROBE_TIMEOUT and
   ENGINE_BUSY_PROBE_TIMEOUT do not match that regex, so a probe that missed its
   deadline is drawn as NOT READY when the honest reading is "not evaluated" or
   BUSY. The correction is the same law the CHAT card now applies: read
   reachable directly and honour busy/evaluated. The surface is owner-accepted
   and was not touched.
3. The model selector and any production model swap.
4. The cloud tier: hosted api ids unverified, spend ceiling undecided, nothing
   has ever run through it, egress policy-DENY.

## 5. Working tree

Nothing was committed and nothing was staged. This shift's changes are
uncommitted: scripts/probe-model-placements.mjs (new),
scripts/prove-real-model-chat.mjs (modified),
src/engine/covert-client.mjs, src/engine/provider.mjs, src/server.mjs,
src/ui/desktop/app.js (modified), tests/covert-work-ui.test.mjs (modified),
tests/engine-probe-timeout.test.mjs (new), tests/chat-engine-card.test.mjs
(new), docs/design/2026-12-04-local-model-lineup.md (new),
artifacts/coder-diagnosis-series.json (new) and the artifact directories of the
placement series and the two gate runs.

The working tree also carries three tracked deletions that are not part of
this shift's work: src/ui/desktop/design-dsh-ui.css, src/ui/desktop/dsh.html
and src/ui/desktop/dsh.js. They were not touched, not staged and not restored -
they are recorded here so the next reader does not mistake them for this
shift's changes.
## 6. Breaking it: the engine-kill fault run

The busy and absent paths had never been seen on screen, so the gate gained an
opt-in fault phase (PROOF_FAULT=engine-kill). It starts a long turn, waits until
/api/turn reports the turn live, kills the isolated engine process this script
spawned, then samples the route and the card every 700 ms for 45 s. It replaces
the normal checks rather than merging with them, so a fault run can never be
read as a passing chat gate.

First run (04:18:38Z) - what it found:

- The turn closed honestly: outcome fault, reason ENGINE_UNAVAILABLE,
  model_calls 0, and the surface said it could not reach its certified local
  model. An engine that dies mid-turn does NOT produce the empty-reply lie.
- The card reached UNREACHABLE and stayed there - but only after 9.5 s. It kept
  painting READY for a dead engine until the next 10 s poll.
- The run reported FAIL, and the fault was in the instrument: a child terminated
  by kill() reports a signal code, not an exit code, so a check written against
  exitCode could never pass.

Corrections:

- src/ui/desktop/app.js, applyTurn(): a turn that closes with outcome fault now
  re-reads the engine at once instead of waiting for the poll.
- scripts/prove-real-model-chat.mjs: the kill evidence is the exit event plus
  the recorded codes, and the report carries first_unreachable_ms.
- tests/chat-engine-card.test.mjs: a new test drives a real turn fault through
  the shipped file and proves the engine is re-read without waiting.

Second run (04:25:22Z) - PASS_ENGINE_KILL_FAULT, all nine checks true:

- the first UNREACHABLE sample is at 231 ms, against a last stale READY reading
  at 9,488 ms in the first run: the stale READY window is closed
- every later sample stayed correct for the full 45 s
- receipt outcome fault / ENGINE_UNAVAILABLE / model_calls 0
- no page errors, both isolated ports closed afterwards

What it still does not prove: the BUSY badge has still never been seen as
pixels, because a kill makes the probe REFUSE rather than time out. Inducing a
probe timeout needs a stalled /v1/system; this host has no Suspend-Process and no
product knob exposes the probe deadline, so that path remains proven by tests
only (tests/engine-probe-timeout.test.mjs and the card test).

Full suite after both corrections: 738 tests, 733 pass, 0 fail, 5 skipped,
exit 0.
