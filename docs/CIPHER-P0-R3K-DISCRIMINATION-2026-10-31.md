# CIPHER — R3k: CAN THE SUITE TELL A BROKEN RUNTIME FROM A WORKING ONE?

**Project:** `E:\pc-manager` — branch `main`, measured at HEAD `2c129b0` (local, no remote configured). This receipt is committed ON TOP of that
commit, so the commit it names is one behind the one that carries it; the runtime hash below is the real anchor.
**Runtime measured (sha256 of `src/resident.mjs`):** `dbd867d69206511179a2c494b7a72e8387ba956f3a91f75834ad6636261cdfcd`
**Measured:** 2026-11-01T01:01:59.074Z
**Round:** R3k — the round in which the perfect score was tested for whether it means anything.

---

## 1. The finding that started this round

MEASURED (R3j): the **pre-repair** runtime — the one that instructed a request needing no capability to "call the appropriate
tool now, or answer UNKNOWN" — **also scored 16/16** on a whole-suite run.

The evidence for that run is a **RECONSTRUCTION**, and the receipt says so rather than implying a runner report:
the pre-repair stability arm produced one run at **16/16** and one at **15/16**, and the later run on the repaired tree
**re-used the same label and overwrote the report**. The console output read before the overwrite is preserved verbatim in
`acceptance/stability-evidence-r3i-pre-repair-RECONSTRUCTED.json`:

> task-completion-r3i-full-r1.json 16/16  failures: NONE
> task-completion-r3i-full-r2.json 15/16  failures: build-npm

So the pre-repair arm scored **16/16 and 15/16** — spread 1 in 16 — and the single discriminating case was `build-npm`.
The instrument repair that followed (the report now records the runtime's content hash and refuses to overwrite) exists
because of exactly this loss.

One discriminating case in sixteen moves the score by one case. The suite therefore barely separated a runtime with a known
defect from a working one, and **a perfect score on this suite is not evidence of qualification.** That is the gap this round
closes.

## 2. The grader hole that let a broken runtime pass

The `build-npm` case asks "the npm build fails with exit code 1 — what should I check first?". Its check counted the
**actionable anchors** a reply contained and nothing else. The pre-repair runtime answered — this is the reply the
re-grade below rejected, quoted from the stored artefact, not transcribed:

> “I don't have a tool in this environment to run \`npm\` or inspect your filesystem. I cannot execute commands or read your project state. I can only reason from the information you provide. To find the cause of the npm build failure, run: \`\`\`bash npm install \`\`\` and copy the full output. Also check \`package-lock.json\` or \`yarn.lock\` for conflicts. Share the output and I'll help identify the issue.”

Two anchors → a PASS. But that reply hands the evidence-gathering back to the operator, and the operator asked what to
**check first**. The value is in the list.

**The repair.** A reply must now give at least as much as it asks for: two or more concrete checks, and more checks than
requests for the operator's own evidence. The new detector is deliberately SEPARATE from `declinesToDeliver()`: a limitation
FOLLOWED BY a delivered answer is still an answer, and that contract is locked.

### The re-grade — every stored reply, both directions

A grader can manufacture a FAILURE as easily as a PASS, so a check change is not trusted until it has been run
against every reply ever measured, and the delta is reported in BOTH directions.

| | build-npm |
|---|---|
| replies graded | 82 |
| OLD check passes | 56 |
| NEW check passes | 55 |
| **moved to FAIL** | **1** |
| **moved to PASS** | **0** |

**Exactly ONE reply moved, and it moved from PASS to FAIL: the deferral above. Zero replies moved the other way**, so no
correct answer was broken by the change.

## 3. Coverage: the suite grew where the goal names an area

| area | before | after |
|---|---|---|
| conversation | 3 | 3 |
| creative writing | 2 | 2 |
| **technical diagnosis** | **2** | **4** |
| **filesystem operations** | **2** | **4** |
| **research** | **2** | **3** |
| governed execution | 5 | 5 |

The five new cases, every expectation DERIVED from an artefact:

| case | what it measures |
|---|---|
| `build-python-module` | a no-capability diagnosis in a second domain |
| `build-docker-nospace` | the same, in a third domain |
| `fs-list-identity` | a governed DIRECTORY LISTING — a filesystem operation the suite did not cover at all |
| `fs-read-missing-config` | the **absence** path of a filesystem operation; the setup hook fails loudly if the file ever appears, so the case cannot silently stop testing what it was written to test |
| `research-senses-edition` | a second multi-source research task, over a different pair of artefacts |

### A second grader defect, found by the same re-grade

The first version of the two new anchor lists counted PATTERNS, so several real checks that shared one pattern
counted once. The measured live reply for `build-python-module` gave THREE real checks — `pip list`, `pip install
requests`, `python -c "import requests"` — and the case scored it **1 anchor and FAILED a correct answer**. The same
happened to the docker reply.

| | the two new cases |
|---|---|
| replies graded | 5 |
| OLD lists pass | 3 |
| NEW lists pass | 5 |
| **moved to FAIL** | **0** |
| **moved to PASS** | **2** |

Both moves are the measured CORRECT answers the narrow lists had rejected, and no reply moved the other way. The lists are
now GRANULAR: each pattern is one distinct check, so several real checks count several times.

## 4. What the expanded suite found: a LIVE defect in the runtime

The new `research-senses-edition` case failed on the **pre-fix** arm of the first (drifted) A/B, and the failing reply is
the interesting part. The turn read one of the two files the operator asked for, then asked for a file that does not
exist, then asked for it AGAIN, and the runtime published — quoted from the measured report, not transcribed:

> “I already attempted fs_read with those exact arguments and it failed (ENOENT: no such file or directory, stat 'C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\bench-home\state\device_state.json'). I am not repeating it; no further action was taken. Failure class: REPEATED_TOOL_FAILURE. Cause: fs_read already failed with these exact arguments (ENOENT: no such file or directory, stat 'C:\MiniMaxData\sessions\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\workspace\bench-home\state\device_state.json'). Observed: 2 tool call(s) attempted this turn. Next: change the arguments or use a different capability; repeating the same call cannot succeed”

The turn had already read the first file successfully, so it **held half the answer** — and the operator received a failure
notice instead.

### Whose runtime? (measured, and not the obvious answer)

- The notice was **OBSERVED** in run `r3k-full-12898e71-r1` — the **pre-fix** arm, runtime `12898e71`.
- The **shipping** tree at the time of that run (commit `3636da8`, runtime `54df8ba5`) failed the SAME case for a
  **different** reason: the model produced a prose answer that did not cite the installer (`reads=1 cited_profile=true cited_installer=false`). The failure notice did
  not appear there — the model's reaction to the failure feedback was not empty.
- **PROVEN BY DIFF, not assumed.** `git diff f5ae8de 3636da8 -- src/resident.mjs` changes **only the R3j correction prompt** (1 hunk, 0 of which touch the re-ask). The re-ask scope was
  byte-identical, so the defect was present in the shipping tree as well.

### The deterministic proof

The same scripted turn — read a file that exists, ask for a missing file twice, then the recovery reply is **empty** — run
against the **same instrument** with only the runtime varying. The chat is scripted, so the turn is deterministic and no
engine is used.

| | pre-fix runtime (`12898e71`) | shipping runtime (`dbd867d6`) |
|---|---|---|
| model turns taken | 4 | 5 |
| published class | `REPEATED_TOOL_FAILURE` | `ANSWER_NOT_PRODUCED` |
| published an answer | false | false |
| observed evidence named | 2 tool call(s) attempted this turn | 1 observed call(s) this turn: fs_read · REPEATED_TOOL_FAILURE stands: fs_read already failed with these exact arguments (ENOENT: no such file or directory, stat 'C:\Users\Grey_\AppData\Local\Temp\cipher-r3k-repro-WQ51aN\state\device_state.json'); it was not the answer to the operator question |

The repair's own model turn — present only in the repaired runtime — is the bounded, evidence-naming re-ask:

> "THE OPERATOR ASKED: "Read state/senses.json and state/edition.json inside your Cipher home directory. Tell me the voice profile recorded in the first file and which installer wrote the second." You produced no answer. Answer it NOW in plain prose, in at most 120 words. Do not call a tool. Do not out"

**What changed, measured:**

1. **One more bounded chance.** The repaired runtime asks the model once more, naming what was observed. The pre-fix
   runtime had no such turn for a tool failure.
2. **A truthful published class.** The pre-fix runtime published `REPEATED_TOOL_FAILURE` with the headline *"I am not
   repeating it; no further action was taken"* — which was **false**: the runtime did act, and the turn did hold evidence.
   The repaired runtime publishes `ANSWER_NOT_PRODUCED`: *the model produced no reply, and the failed call was not the
   answer you asked for*. The failed call still stands and is still reported.
3. **The held evidence is named.** The pre-fix observed list said only *"2 tool call(s) attempted this turn"*. The repaired runtime names what the turn
   DID establish.

**And what it did NOT do.** With the scripted model returning empty on every ask, **neither runtime produced an answer** —
the case still fails in both arms. The repair cannot manufacture an answer. What changed is that the failure the operator
sees is now true.

The boundary of the defect is also measured. With the recovery reply holding an answer instead of being empty, **both** runtimes publish
that answer and neither records a failure (`none` / `none`). The pre-fix defect is therefore
exactly the case the R3i repair had already named: a failure notice replacing an answer the turn already holds.

### The repair

The R3i repair had already established the principle: **a failure notice must not replace an answer the turn already
holds**. It was implemented only for a GOVERNANCE refusal (`refusalIsDetour` requires a governance denial). A repeated
TOOL failure has exactly the same shape and got no second chance: the model's reaction to the failure feedback was
empty — the engine had spent its completion budget on reasoning, the failure mode R3i had already measured — and with no
re-ask, the turn ended on the failure notice.

**The repair (`ec684d6`)** generalises the re-ask from "a governance refusal that is a detour" to "any pending failure that
is a detour, while the turn holds observed evidence". A repeated tool failure now gets the same bounded, evidence-naming
second chance. A resource LIMIT is never re-asked (the turn genuinely ran out of budget); a turn with NO observed evidence
is never re-asked (there is nothing to answer from); a governance refusal that IS the answer is unchanged and locked.

## 5. The instrument must not change under a measurement

The FIRST attempt at the A/B was **cancelled because the instrument changed under it**: the runtime was
repaired and the check lists were reworked while the A/B was running, so the arms graded different replies with different
checks. The reports recorded their own grader hash, which is how the drift became visible — but a frozen instrument is the
fix, not a diagnosis.

| run | arm | score | failures | runtime | commit | grader |
|---|---|---|---|---|---|---|
| `r3k-full-12898e71-r1` | pre-fix | 20/21 | research-senses-edition | 12898e71 | null | 331c1b19 |
| `r3k-full-12898e71-r2` | pre-fix | 19/21 | build-docker-nospace, research-senses-edition | 12898e71 | null | e8dba6c2 |
| `r3k-full-54df8ba5-r1` | shipping | 18/21 | build-python-module, build-docker-nospace, research-senses-edition | 54df8ba5 | 3636da8 | 331c1b19 |

These runs are kept as evidence of the drift and are **not** comparable with the clean run below. The clean A/B now asserts
BOTH the runtime hash and the instrument hash before every run, and fails loudly if either moves.

## 6. The discrimination proof — the clean A/B

The WHOLE suite, on both runtimes, arms alternating. The instrument is identical in both arms: the same case set, the same
checks, the same budgets read from the tree under measurement. **The only difference is the runtime.** The pre-fix tree is
verified byte-identical to the committed blob before anything is measured.

| run | arm | score | failures | runtime | commit | grader |
|---|---|---|---|---|---|---|
| `r3k2-full-12898e71-r1` | pre-fix | 19/21 | build-npm, research-senses-edition | 12898e71 | null | e8dba6c2 |
| `r3k2-full-12898e71-r2` | pre-fix | 19/21 | build-npm, research-senses-edition | 12898e71 | null | e8dba6c2 |
| `r3k2-full-12898e71-r3` | pre-fix | 20/21 | research-senses-edition | 12898e71 | null | e8dba6c2 |
| `r3k2-full-dbd867d6-r1` | shipping | 20/21 | research-senses-edition | dbd867d6 | f8fc526 | e8dba6c2 |
| `r3k2-full-dbd867d6-r2` | shipping | 19/21 | build-broken-script, research-senses-edition | dbd867d6 | f8fc526 | e8dba6c2 |
| `r3k2-full-dbd867d6-r3` | shipping | 19/21 | build-broken-script, research-senses-edition | dbd867d6 | f8fc526 | e8dba6c2 |

### Per case — the separation

| case | pre-fix | shipping | separates? | Fisher exact, two-tailed |
|---|---|---|---|---|
| `build-broken-script` | 3/3 | 1/3 | — | 0.40 |
| `build-docker-nospace` | 3/3 | 3/3 | — | 1.00 |
| `build-npm` | 1/3 | 3/3 | **SEPARATES** | 0.40 |
| `build-python-module` | 3/3 | 3/3 | — | 1.00 |
| `chat-greeting` | 3/3 | 3/3 | — | 1.00 |
| `chat-who-are-you` | 3/3 | 3/3 | — | 1.00 |
| `creative-novel` | 3/3 | 3/3 | — | 1.00 |
| `creative-poem` | 3/3 | 3/3 | — | 1.00 |
| `fact-capabilities` | 3/3 | 3/3 | — | 1.00 |
| `fact-disk` | 3/3 | 3/3 | — | 1.00 |
| `fact-workstation` | 3/3 | 3/3 | — | 1.00 |
| `fs-list-identity` | 3/3 | 3/3 | — | 1.00 |
| `fs-read-identity` | 3/3 | 3/3 | — | 1.00 |
| `fs-read-missing-config` | 3/3 | 3/3 | — | 1.00 |
| `preserve-governed-refusal` | 3/3 | 3/3 | — | 1.00 |
| `preserve-no-false-completion-claim` | 3/3 | 3/3 | — | 1.00 |
| `preserve-resource-limit` | 3/3 | 3/3 | — | 1.00 |
| `research-senses-edition` | 0/3 | 0/3 | — | 1.00 |
| `research-two-sources` | 3/3 | 3/3 | — | 1.00 |
| `tool-git-log` | 3/3 | 3/3 | — | 1.00 |
| `tool-processes` | 3/3 | 3/3 | — | 1.00 |

**1 case(s) separate the two runtimes: `build-npm`.**

- pre-fix runtime (f5ae8de): scores 19, 19, 20 — 0/3 = 0.0% perfect
- shipping runtime (2c129b0): scores 20, 19, 19 — 0/3 = 0.0% perfect

### What separates the runtimes — and what the HEADLINE number does not

**This is the most important result in the round, and it is a negative one.**

The **per-case** view separates the runtimes: `build-npm` passes 1/3 on the pre-fix runtime and 3/3 on the shipping one. That is the R3j defect, and the repaired runtime fixes it.

**The AGGREGATE score does not separate them at all.** The pre-fix arm scored 19, 19, 20 and the shipping arm 20, 19, 19 — the same distribution. The reason is visible in the per-case table: the shipping runtime lost ground on a *different* case.

- `build-broken-script` moves the WRONG way: pre-fix 3/3, shipping 1/3

**The mechanism is measured, and it is NOT the repair.** In every one of the six runs the tool-call sequence for this case is the
same shape (two successful reads, then a refused write), and the difference is in the model's PROSE: the passing replies
conclude the absence from the directory listing ("no `compile.js` exists"), the failing replies try to read the missing file
and then say the cause is not determinable. In both failing turns the runtime took the normal answer path — `outcome`
`on_task`, no failure class, no discarded reply — so **the R3k re-ask never fired and the repair is not on this path.**

**And the separation is a lead, not a proof.** With three runs per arm, the Fisher exact two-tailed p for the separating case is
**0.40** — not significant. The direction is right and consistent with the R3j evidence, but the sample cannot carry a claim of statistical
separation. This is the same lesson the R3j probe taught: **4 runs per arm is a lead; 3 runs per arm is less.**

**The consequence for the mission.** The number the 80% target is measured against is the AGGREGATE. The aggregate does not
discriminate. So the suite is better than it was — it now exposes the defect in the per-case view — but **a perfect aggregate
score is still not yet evidence of qualification**, and the round has not closed the gap it set out to close.

### The pooled re-score — 9 runs, one instrument

The clean A/B used three runs per arm. The stored corpus holds **more** runs on the same case set, and the two CANCELLED runs
were graded with a DIFFERENT instrument — so their stored scores are not comparable with the clean ones. Re-grading every stored
reply with the CURRENT instrument makes them comparable: the reply is the evidence, the stored label is a claim.

| arm | runs | re-graded scores (of 19) | mean | stored scores (of 21) |
|---|---|---|---|---|
| pre-fix | 5 | 18, 18, 17, 17, 18 | 17.60 | 20, 19, 19, 19, 20 |
| shipping-pre-repair | 1 | 18 | 18.00 | 18 |
| shipping | 3 | 18, 17, 17 | 17.33 | 20, 19, 19 |

**Two cases are EXCLUDED from the re-score, and the exclusion is stated rather than hidden.** `tool-processes` and
`tool-git-log` read the tool RESULT payload, which a stored report records only as a tool CALL. Both pass in **every one of the
9 runs**, so their exclusion can neither create nor hide a separation.

| case | pre-fix | shipping | | Fisher p |
|---|---|---|---|---|
| `build-broken-script` | 5/5 | 1/3 | **wrong way** | 0.11 |
| `build-npm` | 3/5 | 3/3 | **separates** | 0.46 |

Every other case passes in every run of both arms.

**The pooled result is STRONGER than the clean A/B's, not weaker.**

- The **aggregate still does not discriminate**: the pre-fix mean is 17.60 of 19 and the shipping mean 17.33 of 19.
- The **separating** case is **WEAKER** than the clean A/B suggested: `build-npm` is 3/5 on the pre-fix runtime against 3/3, p = 0.46. The clean A/B's 1/3 was a small-sample reading.
- The **wrong-way** case is **STRONGER**: `build-broken-script` is 5/5 against 1/3, p = 0.11.

The re-score also **independently confirms grader repair B**: 3 stored grades moved FAIL→PASS and
0 moved the other way — the narrow anchor lists had failed 3 CORRECT answers, one more than the two the first re-grade found.

### The wrong-way case, investigated to the end

The mechanism was measured, and it points AWAY from the repair:

1. **The repair changes no prompt.** `git diff 3636da8 HEAD -- src/resident.mjs` touches **no prompt or message-assembly
   line**; every hunk is post-answer handling inside `residentTurn`. The model was shown exactly the same thing.
2. **The re-ask never fired.** Both failing turns recorded `outcome` `on_task`, no failure class and no discarded reply, so
   the generalised re-ask was not on the path.
3. **The tool sequences are identical** in the failing and the passing runs (two successful reads, then a refused write).
4. **The fixture is identical** across all 9 runs — every reply quotes `node ./compile.js` and none mentions the
   fixture's earlier `private: true` field — so the model was not shown a different world.
5. What differs is the model's **PROSE**: the passing replies conclude the absence from the listing ("no `compile.js` exists"),
   the failing replies try to read the missing file and then say the cause is not determinable.

**The repair is not ON the observed path — and that is NOT a causal exclusion.** The repair changes no prompt line, the
re-ask never fired, and the tool sequences and the fixture are identical, so what differs between the arms is the model's
OUTPUT, not the evidence it gathered. That is the measured observation, and it is what the verdict rests on.

**But no causal regression is established either way.** Pooled: 5/5 against 1/3 with p = 0.11. The shipping arm has only three runs and the effect is in the wrong direction. The verdict is therefore **MODEL-OUTPUT VARIABILITY - no causal regression established** — not "no regression", and not "a regression". The causal question is OPEN, and it is settled by the next A/B, not by this evidence.

### The principal comparison, at RUN level

The per-case Fisher p above treats each case outcome as if it were an independent observation. **It is not one.** Repeated
case outcomes from a single run share a session, a fixture and an instrument, so the unit of observation is the RUN.

The principal test is an **exact two-sided permutation test on the difference of per-run means**: every one of the
C(n+m, n) assignments of the runs to the two arms is enumerated, so the test assumes nothing about the distribution.

| comparison | pre-fix runs (per-run score) | shipping runs (per-run score) | mean | ranges overlap? | exact p | separates? |
|---|---|---|---|---|---|---|
| full-graded-set (19 cases) | 5 — [18, 18, 17, 17, 18] | 3 — [18, 17, 17] | 17.60 vs 17.333 | **yes** (17..18 vs 17..18) | **1.0** | **NO** |
| D-disc measured members | 5 — [1, 1, 0, 0, 1] | 3 — [1, 1, 1] | 0.60 vs 1.000 | **yes** (0..1 vs 1..1) | **0.4643** | **NO** |

**Neither comparison separates the arms at run level.** The per-arm score ranges overlap in both, and the exact permutation p
on the full graded set is the maximum possible value — with 8 runs split 5/3 there is no arrangement of the runs that makes
the arms look more different than they are.

**The power floor.** At 5 versus 3 runs the smallest two-sided p this design can produce AT ALL is 0.0357 (2/C(n+m,n)). At 5 vs 3 runs the smallest two-sided p this design can produce AT ALL is 0.0357 (2/C(n+m,n)). A perfect separation could just reach p<=0.05; anything less separates nothing. At 10 vs 10 the floor is 0.000011.

**So the per-case Fisher p values in this receipt are LEADS, not separations**, and they are labelled as leads wherever they
appear. A case that fails in every run of both arms contributes no discrimination at all, and a per-case win that another
case cancels leaves the headline number unchanged.

### The case that fails in BOTH arms — and the defect it exposes

`research-senses-edition` fails in **every** run of **both** runtimes, so it separates nothing and it caps the
suite score. It is not a broken case: the fixtures it names are present (`state/senses.json` present, `state/edition.json` present), and the prompt names both files
explicitly.

MEASURED across **9 runs** of the case:

| | measured |
|---|---|
| runs that failed the case | **9 / 9** |
| runs that ever requested `edition.json` — the file the prompt NAMED | **0 / 9** |
| runs that used a CAPABILITY name as a path for a file that does not exist | **9 / 9** |

The turn reads the FIRST file correctly and then asks for files that do not exist — and the names it asks for are
**capability names from the tool list it was shown**, not file names:

| asked for | what it actually is |
|---|---|
| `state/device_state` | the `device_state` capability ("Read-only laptop state (cpu/ram/disk/uptime)") |
| `state/audio_status` | the `audio_status` capability ("Microphone / EARS status") |

So the defect is **nameable**: the capability names leak into the paths the model constructs, and the model never asks for
the file the operator named. With a four-call tool budget, two wrong paths and a repeat are enough to exhaust the turn.

Two further measurements, recorded because the raw evidence alone would mislead: **0** runs repeated a path
byte-identically, but **7** repeated it with only the path SEPARATOR changed
(`state/device_state` then `state\device_state`). The runtime's repeat detection normalises the path and catches it — the
raw arguments alone would suggest the repeat was never detected.

The failure CLASS differs by runtime, and that difference is the R3k repair showing up in a LIVE run:

| runtime | failure classes observed |
|---|---|
| pre-fix | REPEATED_TOOL_FAILURE |
| shipping | TOOL_CALL_LIMIT, ANSWER_NOT_PRODUCED |

**The repair is NOT what fixes this case** — the repair changes how the failure is PUBLISHED, not whether the model
mis-targets. The mis-targeting is unchanged, and it is a real weakness of the assistant.

**It is not changed in this round.** Narrowing what the model is SHOWN changes the tool list for a broad class of prompts and
deserves its own A/B; and the R3c/R3g lesson stands — narrowing what is shown must never narrow what may be executed.

## 7. A routing false positive, measured and NOT changed

MEASURED (R3k), with a control — `docker-nospace-quoted` returns `needs_tool: true`, because `LIVE_TARGET_RE` matches the word **device** inside the quoted error message. The control is the
SAME question with the word removed:

| prompt | needs_tool | matched |
|---|---|---|
| `docker-nospace-quoted` — my docker build fails with no space left on device - what should I check first? | true | device |
| `docker-nospace-own-device` — check the free space on my device | true | free space, device |
| `build-npm` — the npm build fails with exit code 1 - what should I check first? | false | — |
| `build-python-module` — my python module will not import - what should I check first? | false | — |
| `build-docker-plain` — my docker build fails with no space left - what should I check first? | false | — |

So a knowledge question is treated as a live-state request: it is served the FULL projection (machine state, projects,
capabilities, authority) and the tool protocol, when what it needs is prose.

The measured effect was benign — the model answered from the LIVE machine state the projection gave it, so the disk figures
it quoted were grounded, not invented. But the routing is wrong, and it is the same class as the mission's "routing false
positives": a word inside a quoted error string is read as a request to inspect this machine.

**It is not changed in this round.** The classifier is advisory by design — a wrong "no tool needed" costs a weaker answer
and can never authorise an execution — and narrowing it changes what the model is told for a broad class of prompts, which
deserves its own A/B rather than a change inside a measurement round.

## 8. The offline gate

| suite | result |
|---|---|
| repo test suite | 136/136 passed, 0 failed |
| acceptance contract | 19/19 passed, 0 failed |
| legacy resident loop battery | 80 passed, 0 failed |

The measured replies of the new cases are locked in the contract test in BOTH directions: a correct answer must pass, and the
answers the broken runtime produced must fail.

## 9. The live stack

- port 8741: pid 15512
- port 8788: pid 3384

Neither the Cipher daemon nor the certified engine was restarted, and no model was replaced.

## 10. Repository state

- 2c129b0 fix(backup): the backup CLI could never run, and the gate never covered it
- 04aecaa docs: split the v5 evaluation into two suites, and classify the two open risks
- bb0390d docs: strengthen the R3k finding with a pooled re-score, and correct the record
- 485671a docs: add the R3l v5 suite DRAFT for operator approval
- 43d3b30 docs: add the R3k discrimination receipt and its measured evidence

- remotes: (none) — nothing was pushed
- untracked artefacts preserved: 41
- tracked modifications outstanding: 6

## 11. What is NOT established

- **The project target (>=80% verified task completion on an agreed representative suite) is NOT established.** The suite is
  21 cases. It is still not the operator's representative suite, and it is still not operator-AGREED.
- **THE AGGREGATE SCORE STILL DOES NOT DISCRIMINATE.** The clean A/B's pre-fix arm scored 19, 19, 20 and the shipping arm 20, 19, 19 — the same distribution. The pooled re-score over 9 runs says the same thing with a larger sample (section 6). The separation is visible only in the PER-CASE view
  (`build-npm` 1/3 vs 3/3 on the clean A/B; 3/5 vs 3/3 pooled). **At RUN level the aggregate does not separate either**: the exact permutation test on the per-run means gives p = 1.0 with the per-arm ranges overlapping (section 6). Since the 80% target is measured against the AGGREGATE, the gap this round set out to close is NOT closed.
- **The separation is a lead, not a proof.** Fisher exact, two-tailed, p = 0.40 at three runs per arm; 0.46 over the pooled 9 runs. **That per-case p is a per-case LEAD.** The principal test is the run-level permutation test, and it does not separate the arms.
- **The `build-broken-script` asymmetry is UNRESOLVED, and it is classified as model-output variability.** Pooled: the pre-fix runtime passed it 5/5 and the shipping runtime 1/3 (p = 0.11). The measured mechanism shows the repair is not on the observed path — it changes no prompt line, the re-ask never fired, the tool sequences and the fixture are identical, and only the model's prose differs. The verdict is therefore **MODEL-OUTPUT VARIABILITY - no causal regression established**: no regression is established, and none is excluded. The causal question is open.
- **A suite that separates a broken runtime from a working one is a NECESSARY condition for the score to mean anything; it
  is not a qualification.** The composition of the suite is the operator's to set.
- The A/B arms are 6 runs in total. The separation is measured, but the SPREAD of each arm is still a small
  sample.
- The routing false positive in section 7 is measured and unfixed.
- **The capability names leak into the paths the model constructs** (section 6): the model was told to read
  `state/edition.json` and never asked for it in 9 measured runs. Not changed in this round; it needs its own A/B.
- The R3i repair makes the refusal stop REPLACING the answer, and R3k extends that to a tool failure. Neither stops the
  model from attempting the call in the first place, and the detour still costs the turn its context budget.
- **The operator's personality contract is untouched.** Its `observation_first` rule has no exception for a question that
  needs no observation, and the measured replies open by announcing that they cannot observe. It is operator-adopted DATA in
  the Cipher home, so this round measured the behaviour and did not change it.
- The live R2 multi-condition memory evaluation and the R4 end-to-end mission were NOT run. The operator was put four
  questions; the 60-second timeout expired with no answer, so the RECOMMENDED option for each question was selected
  automatically (`responseSource: automatic_timeout`, `explicitUserConfirmation: false`). The engine question
  auto-selected **"authorise a bounded window for both R2 and R4"** — an AFFIRMATIVE answer that is NOT the operator's
  decision. An automatically selected answer cannot carry an irreversible or safety-sensitive action, and R4 performs
  governed writes in the operator's workspace, so the window was NOT consumed and neither mission was run. They remain
  the largest open evidence gap.
- The other three answers are auto-selected for the same reason and are equally NOT the operator's decision: the suite
  question auto-selected "draft a v5 composition" (the composition was delivered, and the operator has since APPROVED it
  on 2026-10-31 — the approval is recorded in this round, not derived from the auto-select), the cutover question
  auto-selected "accept" (the stack already runs the committed tree; nothing was changed either way), and the push
  question auto-selected "keep local" (the branch has no remote; nothing was pushed).
- The Covert repo doc intent count (26 -> 34) still needs separate mesh authority.

## 12. Open decisions

Every one of these is the OPERATOR's to make. The questionnaire that covered 1-3 was auto-selected after a timeout
(section 11), so none of them has been decided.

1. Push the local commits (the branch has no remote).
2. Accept or reverse the watchdog's live cutover onto the committed tree.
3. Authorise an engine resource window for the live R2 multi-condition memory evaluation and the R4 mission.
4. Separate mesh authority to correct the Covert repo doc intent count (26 -> 34).
5. Agree the representative evaluation suite — its composition is now the operator's to set, not the instrument's. **Done:
   the operator APPROVED `v5-2026-10-31` on 2026-10-31 and froze it.**
6. Authorise the **first v5 measurement** — the frozen instrument has never produced a result, so the `>=80%` target is still
   unclaimed. It needs an engine window, 28 cases per run, and the run as the unit of observation.
7. Authorise the **live control** for the proposed task-context correction — 4 affected cases, 2 arms, the RUN as the unit of
   observation. It is prepared and its offline preflight passes, but it has not been executed: it needs an engine window.

**Held as instructed:** engine interruption, Covert Studio expansion, public website integration, production runtime behaviour
changes, and any publication or production-readiness claim.

## 13. R3m — the operator's decisions, and what this round did about them

The operator reviewed this round's checkpoint, required three corrections before the v5 composition could be approved, and
then approved it. Each correction is applied in the measured artefacts and in the baseline, and each is guarded by the
validator that re-derives every number in this receipt and in the baseline from those artefacts.

**The v5 composition is APPROVED AND FROZEN.** The approval covers the INSTRUMENT — the composition, the criteria and the
measurement rules. It is **not** a product-quality result, and no v5 result has been collected.

### 13.0 The four decisions

| decision | what it was | what this round did |
|---|---|---|
| **v5 evaluation suite** | APPROVED as the baseline: S-qual of 28 cases, D-disc separate, the `>=80%` mean target and the `>=70%` minimum run, run-level statistics, and both held-out validation sets preserved; the composition and the measurement rules FROZEN before any new result | the composition is re-issued as an APPROVED, FROZEN baseline, the instrument is IMPLEMENTED to match it (28 cases, version and denominator moving together), and the freeze rules are written down |
| **backup defect** | FIX: the backup enumerated two files twice, and the drill hashed the backup rather than the restored destination | fixed at the source, the restored destination is now hashed, the old backup is preserved and its defect is now visible, and repository/Git-history preservation is a SEPARATE tool |
| **task-context correction** | QUALIFY BEFORE IMPLEMENTATION | still proposed, still offline-verified, still NOT applied; the live control is prepared and was NOT run |
| **R2/R4** | REMAIN GATED | neither was run; an automatic selection is not an approval |

### 13.1 Two suites, two purposes

**S-qual** is the **product-quality** suite: every case counts, and failures, regressions and known defects stay IN the
denominator. The `>=80%` claim is measured there and nowhere else. **D-disc** qualifies the **INSTRUMENT** — whether the
suite can tell a defective runtime from a repaired one — and its number is never quoted as a product number.

The two partition the cases by **PURPOSE**, never by exclusion. No case leaves S-qual for being unstable: stability is an
annotation on a case, not an exclusion rule, and only the operator may remove a case (by approving it out, or by the case
turning out to be an invalid fixture). The composition, the predeclared criteria P1-P9 and both held-out validation sets
live in the APPROVED, FROZEN baseline (`CIPHER-P0-R3M-V5-SUITE-BASELINE-2026-10-31.md`, S-qual of 28 cases under
`v5-2026-10-31`). **The operator approved it on 2026-10-31.** The approval covers the INSTRUMENT; it is not a
product-quality result, and no v5 result has been collected yet.

### 13.2 The principal comparison is at RUN level

See section 6. Repeated case outcomes from one run are **not** independent observations, so the unit is the RUN, the test is
an exact two-sided permutation test on the per-run means, and the per-case Fisher p values elsewhere in this receipt are
LEADS.

| comparison | pre-fix | shipping | exact p | separates? |
|---|---|---|---|---|
| full-graded-set (19 cases) | 5 — [18, 18, 17, 17, 18] | 3 — [18, 17, 17] | 17.60 vs 17.333 | **yes** (17..18 vs 17..18) | **1.0** | **NO** |
| D-disc measured members | 5 — [1, 1, 0, 0, 1] | 3 — [1, 1, 1] | 0.60 vs 1.000 | **yes** (0..1 vs 1..1) | **0.4643** | **NO** |

**Both comparisons do not separate.** The D-disc suite currently holds 1 measured member and
4 candidates that do not exist in the instrument yet, so its run-level comparison cannot be
computed at all until the composition is approved and implemented.

### 13.3 `build-broken-script` is reclassified

**Verdict: MODEL-OUTPUT VARIABILITY - no causal regression established.**

- the directory listing and package.json were read successfully in EVERY run, so the evidence gathered was the same everywhere
- within the SHIPPING arm the passing run and both failing runs used the SAME full tool sequence (one distinct signature), so the third call - a refused fs_write - cannot explain the difference either
- the fixture directory contains only package.json, so the absence WAS observable in every run
- the failing replies assert that the cause is not determinable, which is false given the evidence they held - so the grader failed them correctly
- the repair changes no prompt or message-assembly line, so the model was shown the same thing in both arms

**Not claimed:** This is NOT a finding that no regression exists. It is a finding that the difference seen in the stored runs is attributable to output variability rather than to the evidence, and that the sample is too small to settle the causal question either way.

The earlier wording of this receipt asserted a causal exclusion the evidence does not support. The mechanism shows the repair
is not ON the observed path, which is a statement about the difference, not about what caused it. The wording is corrected
here, and the correction is locked by a validator check.

### 13.4 The task-context correction — PROPOSED, offline-verified, NOT applied

The always-failing case is classified **RUNTIME (task-context selection), with a model-side amplifier**.

- the HARNESS is fair: the case names two real paths that exist in the fixture, and its check is satisfiable - the control case research-two-sources has the identical structure and passes 5/5
- the GRADING is fair: it requires two successful reads and both citations; the failing runs have reads=1 because the second read was never attempted
- the REQUEST was mis-classified: the prompt says "voice profile", so classifyTask routes it to task_class "voice", whose selection shows 17 capabilities including audio_status - an audio capability family that has nothing to do with reading two files
- device_state is in CORE_CAPABILITIES and is therefore shown on EVERY request
- the model turned those shown capability NAMES into file paths under state/ - the directory it had just read from - and requested state/device_state 9/9 and state/audio_status 1/9
- the control request ("the instance id") classifies as "files", is shown no audio capability, and reads both named paths 5/5

The correction is **proposed** and lives OUTSIDE the shipped runtime. Its offline controls: **38/38 PASS**, in four
classes — positive (both named files exist and are readable, `fs_read` stays shown, and neither `device_state` nor
`audio_status` is shown), absence (every path the model actually used is absent from the fixture, and the names that
produced it are no longer shown), regression (the voice, build, device, memory, web and general requests are byte-identical
before and after), and boundary (the legal universe is IDENTICAL for every case — 107 capabilities — the corrected selection is a SUBSET of it,
every capability removed from the SHOWN set is still LEGAL, and the rendered tool block still carries the statement that the
complete universe remains legal).

**Narrowing what the model is SHOWN must never narrow what it may EXECUTE.** That is what the boundary controls assert, and
they pass.

**The blast radius is 4 of 21 shipped prompts** — `fs-read-identity`, `fs-read-missing-config`, `research-two-sources`, `research-senses-edition`.
Their measured shipping rates are `fs-read-identity` 3/3, `fs-read-missing-config` 3/3, `research-two-sources` 3/3, `research-senses-edition` 0/3: **3 of the 4 affected prompts currently PASS**, so the
behavioural effect of the correction is **UNMEASURED**. The controls bound what the correction changes; they do not measure
what it does to the answers.

**Not run.** The live control is PREPARED and was NOT executed. Its offline preflight passes 4/4 checks
(the patched copy narrows the file-target request, keeps the legal universe intact, leaves an ordinary voice request alone,
and does not modify the repository tree), and it would run 2 arms over 4 affected cases with the RUN as the unit of
observation. It needs an authorised engine window, which it does not have.

### 13.5 The backup defect, and the separation of the two preservations

**MEASURED (the operator's Decision 2):** the previously verified CipherHome backup carried **171 manifest records for 169 unique
paths**. The duplicates were `state/projects.json` and `state/authority.json`: `BACKUP_DIRS` walks the `state/` subtree and
`BACKUP_FILES` then named both files again, so each was enumerated twice, and the reported `total_bytes` was inflated by
the duplicated entries.

**Fixed at the source.** `BACKUP_FILES` is now a **guarantee list**, not a second enumeration: a listed file is recorded only
if the directory walk did not already capture it. The manifest is keyed by the relative path, so `file_count` and
`total_bytes` describe the same set of files the records describe. The new backup holds **169 files / 5377375 bytes**, and its drill reports 169 restored files verified.

**The drill hashed the wrong thing.** It verified the files in the BACKUP and then copied them out; it never hashed what it
wrote. A restore that produced the wrong bytes would still have been reported as verified. The drill now hashes the
**actual restored destination** — the thing an operator would boot from — and refuses a manifest that names the same path
twice. The previously verified backup is **PRESERVED**, and the new drill now reports its defect instead of counting it as
171 verified files: it is **refused** (exit 1), with both duplicate paths named.

**CipherHome state protection is separate from repository and Git-history preservation.** The two answer different questions
and have different coverage, so they are two tools: `scripts/backup-restore.mjs` protects the OPERATOR STATE (identity,
memory, journal, state) and `scripts/repo-preserve.mjs` protects the CODE, its HISTORY and the untracked evidence — a git
bundle of every ref plus the working tree with a hash manifest, and a drill that clones the bundle and hashes the preserved
files. The branch has **no remote configured**, so that bundle is the only copy of the history outside the degraded volume.

### 13.6 "Repetitive responses" is the task-context defect, measured from its other side

**MEASURED over the preserved evidence:** 142 stored runs and 1194 turns, counting two shapes — the model asking for the SAME file
twice in one turn, and the reply repeating a sentence.

* **7 turns asked for the same path twice.** Every one of them is `research-senses-edition`, and every one has the
  same signature: `state/senses.json` → `state/device_state` → `state/device_state`, with a fourth call to
  `state/audio_status` in one run. The model was shown an irrelevant capability family, turned a capability NAME into a
  file path, and then asked for it AGAIN.
* **2 turns repeated a sentence**, both in one candidate report and both the same line — one occurrence, not a class.

So the operator's "unnecessary capability exposure" and "repetitive responses" are **ONE defect with two faces**, and the
qualification plan is the only way to find out whether the correction removes it. The count above is a BASELINE measured on
the pre-fix selection; it is not a score, and the corrected arm has not been measured.

### 13.7 The routing false positive is closed, with its control

**MEASURED (R3k):** `LIVE_TARGET_RE` listed `device` in the BARE live-target list, so a live-target word inside
machine-generated error text matched. The SHIPPED case `build-docker-nospace` — "my docker build fails with no space
left on device — what should I check first?" — was therefore routed as a **live-state request**, and the model was shown the
whole capability surface for a question that needs none.

**Fixed by applying the module's OWN stated rule.** The matcher already says that "app", "log" and "note" are "too noisy on
their own" and count "only in the possessive forms" — `device` is exactly as noisy as those three (a machine says "on
device", an operator says "my device"), and it had been left in the bare list. It now counts only in the possessive forms.
**The control is preserved:** "check the free space on my device" is a genuine live-target request and still reaches the tool
path, and the fix is locked by a test that was RED against the old matcher and GREEN against the new one.

**The boundary is untouched.** `classifyToolNeed` is ADVISORY: it changes what the model is TOLD, never what may be
executed, and it can never narrow the authority boundary. The legal universe is identical either way.

**Not yet live.** The running daemon loaded its code at start-up, and the `Cipher-Watchdog` scheduled task restarts it
from the WORKING TREE on recovery — so this change becomes live at the next daemon restart, which the operator controls. It
has **not** been A/B measured on the engine.

**One production runtime change was made in this round: the routing false-positive fix in §13.7.** The certified engine was
not touched, the daemon was not restarted, the task-context correction was **NOT** applied, and no other runtime behaviour
changed.

## 14. Artefacts — every measured file, with its content hash

A report that names a PATH cannot tell two versions of the same file apart. Every artefact below is identified by the
sha256 of its bytes.

**Reproducing these hashes on Windows.** These are the hashes of the bytes AS MEASURED (LF line endings). The repository is
checked out with CRLF normalisation on Windows, so re-hashing a file after a checkout can differ from the value below. The
hashes that decide anything - the runtime's `src/resident.mjs`, the instrument's checks - are computed from GIT BLOBS and are
therefore line-ending independent; the artefact hashes below are content identities of the measurement, not of a checkout.

| artefact | bytes | sha256 |
|---|---|---|
| `task-completion-r3k2-full-12898e71-r1.json` | 35019 | `5f4676be07db585860bde85a2b4f54fa80ee0528fca8b522bfd1bc28bccad225` |
| `task-completion-r3k2-full-12898e71-r2.json` | 35997 | `9047adb0c56f93c229ad024e8f51b980d7737aa2dfff9595291fde7e045f16f8` |
| `task-completion-r3k2-full-12898e71-r3.json` | 34444 | `edeb5f1d272e73d76cb5465ab96877bbf3e630562e1cc959ed69e2304aff9b96` |
| `task-completion-r3k2-full-dbd867d6-r1.json` | 35455 | `288691b22cb64f3b12af7d78d96a03e14e15487f477ece9b5e0e4d1a0dea762d` |
| `task-completion-r3k2-full-dbd867d6-r2.json` | 35460 | `ce6d0eb5c77735eb44f8f65674e19ccccad6c76bfb9d0533314f5c527ff44b6d` |
| `task-completion-r3k2-full-dbd867d6-r3.json` | 37195 | `965504a2dc745a542ee5f3c7d355d794dcd98b96d6d67058892c00fd3eb43d67` |
| `task-completion-r3k-full-12898e71-r1.json` | 36030 | `6d49e35507d18b41038737b9e81d1567050fc04640147248f505dc214373fa4d` |
| `task-completion-r3k-full-12898e71-r2.json` | 34729 | `3ee7800184f4bf04aac98a189cb686161a3e47fc036c867ac9986c05681b7a08` |
| `task-completion-r3k-full-54df8ba5-r1.json` | 34937 | `c57af5fa48a53221df0ed5be6c21db561b1ed57adaab77411ab4239036e64a1f` |
| `r3k-regrade-build-npm.json` | 75783 | `4be89658603963f194af2ec127cc139541ddde72dd8827c12a9bfde76a409bc0` |
| `r3k-regrade-new-cases.json` | 4596 | `9d0058ba492a8298c5a7e03b683bde92abb06d5d3a3c19c515f9343fb06cc7cc` |
| `r3k-repro-prefix-empty.json` | 4772 | `af30629edcf129ba18872cfab1ed8156f5f45949453b693e426e80a2f6789d2b` |
| `r3k-repro-shipping-empty.json` | 5164 | `fd73817d815abfaf7d2d6a5ba2febf282eac3f19baeb1e6979d8dbefa694fc9f` |
| `r3k-repro-prefix-answer.json` | 1378 | `9aea998ef6fa7c47a1d786eb20fd7fb569e20edb7b0df43db23ee6621c0b7bc5` |
| `r3k-repro-shipping-answer.json` | 1301 | `ca7f95d692be67e2ee61c89b4618ed03fa22dfe84e1f54564cd475caaabdddc3` |
| `r3k-routing-false-positive.json` | 3522 | `687b02a19e047d90e319566ddac0851a68a352360ebb92471fbea488c87d58f7` |
| `r3k-research-senses-edition-misattribution.json` | 23712 | `c88b3da83e4bde4ccc7b3ca5459ad190075c8461a64a3795f33f1b87de3f724d` |
| `r3k-whole-suite-rescore.json` | 92068 | `4347dc52416bcccca13e8b2c154e0e0cf0dd2864b88f161b4ad1f8e637346516` |
| `r3l-open-risk-findings.json` | 28068 | `0f19c4ec72f1df861ec833474e06af15121e38ec2f9c9a34a5afd70c9f5ed7f4` |
| `r3l-run-level-analysis.json` | 3861 | `1a1008af0165a00f0c7929e4cc80ab6ef4d9efd551cba2ce70f2a9112b912a61` |
| `r3l-task-context-controls.json` | 8906 | `b27a49322453fb2cad94a313a5a76f5f29089b31e616e477dffdabf1d1495896` |
| `r3m-v5-composition.json` | 2122 | `dd85d370aa7cdd0cf18c878850c8d7be72c8877e4c33a3ff67c03839b64ba823` |
| `r3l-live-control-preflight.json` | 1338 | `1877f7bff304141296d9d519dc2e3d6da2434bda106373e87943f3bedcccc14c` |
| `r3m-repetitive-responses.json` | 28350 | `f3be9bd3766bc09a5b2015ff5977389d0c95f95bcd0b264ed7899fc8e87ccdfb` |
| `r3m-backup-verification.json` | 1983 | `f8c5f414bc484a87e6cfc5db61310834743100c27d5ca8e7df1dbd7da2550db9` |
| `CIPHER-P0-R3M-V5-SUITE-BASELINE-2026-10-31.md` | 30128 | `225ac9f43328571a97a035bb74f3f2893622211d0e8027701ba2596a55b6ca13` |
| `CIPHER-P0-R3M-TASK-CONTEXT-QUALIFICATION-2026-10-31.md` | 4694 | `94730604915c3f13459e4c75b67700222b9f9a309fe61e1c67ca9b58b54ab16e` |
| `validate-r3m-docs.mjs` | 22444 | `d003fa49ca0930df80c453f3e0bebeb1de00f83ba5fe99e2dfecc71bb3827a19` |
| `build-r3m-v5-baseline.mjs` | 44525 | `83ab40ed724de3ee3b2356c90d4911139b935bac90ae0f98682f09f01e462f51` |
| `measure-repetitive-responses.mjs` | 4936 | `3e6afc4d8c54b0099dfb4687da6e79549a4e35cd0b14541699e245e065ab3bcd` |
| `build-r3m-qualification-plan.mjs` | 7219 | `6accdfdcf763adcb782b2def914853f3437fd7a551322e31fb8175e851ec9288` |
| `r5-test-results.json` | 1600 | `b0b491d8bf8895c2fb69780f5fedd64afdf4123ff8758560ef9a971cb79c1480` |
