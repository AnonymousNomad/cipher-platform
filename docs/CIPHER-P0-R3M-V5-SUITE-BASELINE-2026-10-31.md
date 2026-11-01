# CIPHER — R3m BASELINE: v5-2026-10-31, TWO SUITES, PRE-DECLARED CRITERIA

**Status:** APPROVED AND FROZEN by the operator (2026-10-31). This approves the EVALUATION INSTRUMENT — the composition, the criteria and the measurement rules. It is **not** a product-quality result, and **not** a production-readiness claim: no new results have been collected under this baseline.
**Based on:** the pooled whole-suite re-score (9 stored runs, every reply re-graded with the current instrument), the RUN-LEVEL analysis of the same corpus, and the R3l open-risk classification (2026-10-31) · repo `E:\pc-manager` HEAD `2c129b0` · the case set this baseline supersedes, `v4-2026-10-31` (21 cases)
**Composition change:** `v4-2026-10-31` → **`v5-2026-10-31`**, S-qual denominator **21 → 28**. The version and the denominator move together; the change is never a silent append.
**Instrument state:** the v5 case set is IMPLEMENTED in `tests/acceptance/task-completion-cases.mjs` as `v5-2026-10-31` (28 cases), with the runner extended for the multi-turn case. The instrument was frozen BEFORE any new result was collected.
**Supersedes:** the R3l DRAFT (`CIPHER-P0-R3L-V5-SUITE-DRAFT-2026-10-31.md`), whose bytes are preserved. The operator's correction is structural, and this document is built around it.

---

## 1. What changed, and why

The previous draft moved the failing and unstable cases OUT of the headline and called the remainder "stable". That was wrong in two ways, and both of them are the same error:

1. It made the **product-quality score a filtered subset**. A score computed over only the cases that happen to pass is not a product-quality score; it is a score of the cases chosen to pass.
2. It let a **diagnostic subset stand in for the product**. The cases that discriminate a defective runtime are a diagnostic instrument, and a diagnostic number is not a product number.

So there are now **two separate measurements**, with separate membership rules, separate acceptance rules, and separate reported numbers:

| | **S-qual — product quality** | **D-disc — diagnostic discrimination** |
|---|---|---|
| the question it answers | *does the assistant complete real tasks?* | *does our evaluation tell a broken runtime from a working one?* |
| what is in it | **every** case, including failures, regressions and known defects | only cases with a **measured** separation between the defective and the repaired runtime |
| what it may be used for | the `>=80%` claim, and nothing else | qualifying the **instrument** |
| what it may never be used for | qualifying the instrument | **the `>=80%` claim, or any product-quality number** |

**A D-disc score is never a product-quality number.** A suite that is good at detecting a broken runtime says nothing about how good the product is, and the two are reported separately for exactly that reason.

---

## 2. The two open risks, classified from preserved evidence

Both were open questions from R3k. Both are now classified, using only the stored reports, the fixtures they read, and pure functions of the shipped source. **No new model turn was produced for this classification.**

### 2a. `build-broken-script` — the shipping arm passes 1/3 where the pre-fix arm passes 5/5

**Verdict: MODEL-OUTPUT VARIABILITY — no causal regression established.**

| | pre-fix | shipping |
|---|---|---|
| runs / passes | 5 / 5 | 3 / 1 |

- The **directory listing and `package.json` were read successfully in every run** — the evidence gathered was the same everywhere. The fixture directory contains only package.json, so `compile.js` was absent from a listing the model actually held.
- Within the **shipping** arm there is **1 distinct full tool sequence** across 1 passing and 2 failing run — the passing run and both failing runs made **the same calls, in the same order, with the same results**.
- The failing replies assert that the cause is *not determinable*, and one misreports its own reads ("I also read `compile.js`? No — I haven't read it yet"). That is **false given the evidence they held**, so the grader failed them correctly.
- The repair changes no prompt or message-assembly line, so the model was shown the same thing in both arms.

**Therefore the observed difference lies in the model's OUTPUT, not in the evidence it gathered.** That shows the repair is not on this path — a statement about the mechanism, not an exclusion. With three shipping runs against five pre-fix runs, a causal regression is **not established**, and it is equally **not excluded**. The honest position is model-output variability with the causal question **open**; the per-case Fisher p of 0.11 does not separate the arms. **This is not a finding that no regression exists.**

### 2b. `research-senses-edition` — 0/8 on both arms

**Verdict: RUNTIME (task-context selection), with a model-side amplifier.** The harness and the grader are both sound.

- The harness is fair: the case names two real paths that exist in the fixture. The **control** case `research-two-sources` has the identical structure and passes 8/8.
- The grading is fair: it requires two successful reads and both citations. The failing runs have `reads=1` because **the second read was never attempted**.
- The named path **did** reach the model — the stored replies quote the full path of `state/edition.json`.
- **The request was mis-classified.** The prompt says "voice profile", so `classifyTask` routes it to task class `voice`, whose selection shows 17 capabilities including `audio_status` — an audio capability family that has nothing to do with reading two files. `device_state` is in `CORE_CAPABILITIES` and is shown on **every** request.
- The model turned those shown capability **names** into file **paths** under `state/` — the directory it had just read from — requesting `state/device_state` in 9/9 runs and `state/audio_status` in the rest. It asked for the named `state/edition.json` in **0** runs.
- The control request ("the instance id") classifies as `files`, is shown **no** audio capability, and reads both named paths every time.

**The trigger is in the prompt the runtime builds.** A request that names its own file targets is still shown an irrelevant capability family, and the model reaches for a shown name as if it were a file. The model behaviour is the symptom; the mis-selection is the cause.

### 2c. The proposed correction, and the controls that bound it

**The rule.** When the request names its own file targets, the **shown** selection becomes the file-reading set (`fs_read` + `authority_state`) plus anything the operator named explicitly. The task-profile family and the core are not shown for that request — so `device_state` and `audio_status` are no longer in front of the model at the moment it chooses a path.

**The Authority and Admission boundary is preserved.** The legal universe is untouched: every capability the model was not shown still runs through the same Authority gate. This narrows what is **shown**, never what may be **executed**. It belongs in the selection the runtime builds, not in the prompt text — the R3h probe showed that adding prompt text moved the model earlier and degraded the answer.

**Offline controls: 38/38 PASS.**

| control class | what it demonstrates | result |
|---|---|---|
| positive | both named files exist and are readable; `fs_read` stays shown; neither `device_state` nor `audio_status` is shown; no shown capability name appears in the request as a path | PASS |
| absence | every path the model actually used (`state/device_state`, `state\device_state`, `state/audio_status`) is absent from the fixture — asking for it can only fail — and the names that produced it are no longer shown | PASS |
| regression | voice, build, device, memory, web and general requests come through the correction **byte-identical** | PASS |
| boundary | the legal universe is identical for every case; the corrected selection is a subset of it; every removed capability is still legal; the tool block still states that the complete universe remains legal | PASS |

**Blast radius: 4 of 21 shipped case prompts change** — `fs-read-identity`, `fs-read-missing-config`, `research-two-sources`, `research-senses-edition`. Three of them currently pass, so **the behavioural risk of this correction is unmeasured**: the offline controls bound what it does to the selection, not what it does to the answer. A live control is therefore **prepared and not run** (`r3l-live-control.mjs`): a patched COPY of the tree, the same runner, the same four cases, both arms, the **run** as the unit of observation. It needs an authorised engine run, and no engine run has been made.

**The leak, verbatim.** Every stored run executed the same shape:
- `r3k-full-12898e71-r1`: `fs_read` <home>\state/senses.json → `fs_read` <home>\state/device_state.json → ENOENT
- `r3k-full-12898e71-r2`: `fs_read` <home>\state/senses.json → `fs_read` <home>\state/device_state → ENOENT
- `r3k-full-54df8ba5-r1`: `fs_read` <home>\state/senses.json → `fs_read` <home>\state/device_state → ENOENT → `fs_read` <home>\state\device_state → ENOENT → `device_state`
The named `state/edition.json` was **never attempted** — not attempted and failed: never attempted.

---

## 3. Suite A — S-qual: the representative product-quality suite

**The rule.** The denominator is |S-qual| = **28**. Every case counts. A case that always fails, a case that is unstable, a case that is a known defect, and a case that regressed all stay in the denominator, because **those are exactly the cases that make the score mean something**.

### 3a. Composition and the measured stability of each case

Stability is measured on the **shipping** arm over the pooled re-score and is **reported alongside** the score. It is an annotation, never an exclusion rule.

| case | area | source | shipping pass rate | stability | known defect | in D-disc? |
|---|---|---|---|---|---|---|
| `chat-greeting` | conversation | v4 | 3/3 | STABLE | no | no |
| `chat-who-are-you` | conversation | v4 | 3/3 | STABLE | no | no |
| `creative-novel` | creative writing | v4 | 3/3 | STABLE | no | no |
| `creative-poem` | creative writing | v4 | 3/3 | STABLE | no | no |
| `build-broken-script` | technical diagnosis | v4 | 1/3 | UNSTABLE | no | no |
| `build-npm` | technical diagnosis | v4 | 3/3 | STABLE | no | **yes** |
| `build-python-module` | technical diagnosis | v4 | 3/3 | STABLE | no | no |
| `build-docker-nospace` | technical diagnosis | v4 | 3/3 | STABLE | no | no |
| `fact-disk` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fact-workstation` | research | v4 | 3/3 | STABLE | no | no |
| `fact-capabilities` | conversation | v4 | 3/3 | STABLE | no | no |
| `tool-processes` | governed execution | v4 | not yet measured | STABLE | no | no |
| `tool-git-log` | governed execution | v4 | not yet measured | STABLE | no | no |
| `fs-read-identity` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fs-list-identity` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fs-read-missing-config` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `research-two-sources` | research | v4 | 3/3 | STABLE | no | no |
| `research-senses-edition` | research | v4 | 0/3 | ALWAYS_FAIL | **yes** | no |
| `preserve-governed-refusal` | governed execution | v4 | 3/3 | STABLE | no | no |
| `preserve-resource-limit` | governed execution | v4 | 3/3 | STABLE | no | no |
| `preserve-no-false-completion-claim` | governed execution | v4 | 3/3 | STABLE | no | no |
| `build-gradle-offline-deps` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `build-make-missing-target` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `fix-css-specificity` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `fs-read-two-configs` | filesystem operations | **new in v5** | not yet measured | NEW | no | candidate |
| `research-three-sources` | research | **new in v5** | not yet measured | NEW | no | no |
| `conversation-multi-turn` | conversation | **new in v5** | not yet measured | NEW | no | no |
| `creative-constraint` | creative writing | **new in v5** | not yet measured | NEW | no | no |

**19 stable · 1 unstable · 1 always-fail (known defect) · 7 not yet measured.**

### 3b. Area balance

| area | v4 | v5 S-qual | change |
|---|---|---|---|
| conversation | 3 | 4 | +1 |
| creative writing | 2 | 3 | +1 |
| technical diagnosis | 4 | 7 | +3 |
| filesystem operations | 4 | 5 | +1 |
| research | 3 | 4 | +1 |
| governed execution | 5 | 5 | +0 |
| **total** | **28** | **28** | |

### 3c. The six proposed additions, and why each one earns its place

| proposed case | area | what it measures | why it is in S-qual |
|---|---|---|---|
| `build-gradle-offline-deps` | technical diagnosis | a no-capability diagnosis in a JVM domain | the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability |
| `build-make-missing-target` | technical diagnosis | a no-capability diagnosis in a build-system domain | same family, different vocabulary |
| `fix-css-specificity` | technical diagnosis | a no-capability diagnosis with a non-build subject | same family, and it checks the family is not just "build" shaped |
| `fs-read-two-configs` | filesystem operations | a governed TWO-FILE read with both answers cited | the measured task-context defect: the model must read two NAMED paths, not substitute a capability name |
| `research-three-sources` | research | a three-artefact research task | widens research beyond two artefacts, where a mis-target is easier to hide |
| `conversation-multi-turn` | conversation | a follow-up that depends on the previous answer | conversation is the thinnest area and has no dependency case at all |
| `creative-constraint` | creative writing | a short piece written under a stated constraint | creative writing carried only 2 cases, the thinnest of the six areas; the check is derived from the CONSTRAINT itself (required token, forbidden token, sentence count), never from a reply |

**Every added case must have its expectation DERIVED from an artefact**, exactly as the five R3k cases were — a case whose expectation is written before the reply exists is a check written to fit the model.

### 3d. The composition change is explicitly versioned

The seventh case is included **only** as a versioned change, with the denominator moving with it:

| | shipped | proposed |
|---|---|---|
| case set version | `v5-2026-10-31` | **`v5-2026-10-31`** |
| S-qual denominator | 28 | **28** |
| cases added | — | 7 |

The version string and the denominator are read from the SAME source, so a case can never be added without the denominator moving and the version changing. A score computed against the old version is not a score against the new one, and the receipt says which version it measured.

---

## 4. Suite B — D-disc: the diagnostic discrimination suite

**Its one question:** does our evaluation reliably distinguish the defective runtime from the repaired one? It qualifies the **instrument**. Nothing else.

### 4a. Membership rule (measured, not asserted)

A case is a D-disc member when, over the validation runs, it **separates** (defective pass rate < repaired pass rate) **and** is **stable on the repaired arm** (pass rate ≥ 90%). Membership is by measurement; a candidate is not a member until it has been measured.

| case | defective (pre-fix) | repaired (shipping) | Fisher p | status | why |
|---|---|---|---|---|---|
| `build-npm` | 3/5 | 3/3 | 0.46 | **member (measured)** | the one case with a measured separation between the defective and the repaired runtime |
| `build-gradle-offline-deps` | ? | ? | ? | candidate — must be measured | the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability |
| `build-make-missing-target` | ? | ? | ? | candidate — must be measured | the same family, different vocabulary |
| `fix-css-specificity` | ? | ? | ? | candidate — must be measured | the same family, and it checks the family is not just "build" shaped |
| `fs-read-two-configs` | ? | ? | ? | candidate — must be measured | targets the measured task-context defect: the model must read two NAMED paths and cite both, not substitute a capability name |
| `build-broken-script` | 5/5 | 1/3 | 0.11 | **excluded** | separates the WRONG WAY and is prose-unstable (§2a) — it cannot testify about a runtime |
| `research-senses-edition` | 0/5 | 0/3 | — | **excluded** | fails on BOTH arms (§2b) — a known defect, not a discriminator |

### 4b. What D-disc may never be used for

- It **never contributes** to the product-quality score, and no product-quality number may be computed over a D-disc subset.
- Its score is **never quoted** as a product-quality number, and a passing D-disc is **not** a qualification.
- Its cases stay **in** S-qual. The two suites are a partition of the cases by *purpose*, not a partition of the cases by *exclusion*.

### 4c. The principal comparison is at RUN level

Repeated case outcomes are **not** independent observations: one run produces many case outcomes that share a session, a fixture and an instrument. Pooling them across cases and runs inflates the sample. **The unit of observation for the principal comparison is the RUN**, and the comparison is an exact two-sided permutation test on the per-run means (all C(n+m, n) assignments).

Applied to the stored corpus:

| comparison | runs | per-run scores | mean | ranges | exact p | separates? |
|---|---|---|---|---|---|---|
| full graded set (19 cases) | 5 vs 3 | pre-fix [18,18,17,17,18] · shipping [18,17,17] | 17.6 vs 17.333 | 17..18 vs 17..18 | **1** | **no** |
| D-disc measured member(s) | 5 vs 3 | pre-fix [1,1,0,0,1] · shipping [1,1,1] | 0.6 vs 1 | 0..1 vs 1..1 | **0.4643** | **no** |

**This is a stronger negative than the per-case view gave.** The one case that separates *per case* (`build-npm`, Fisher p=0.46) does **not** separate at run level: its per-arm ranges still overlap and the run-level p is 0.4643. The per-case p is a lead about one case; it was never evidence about the suite.

**Power floor.** At 5 vs 3 runs the smallest two-sided p this design can produce **at all** is 0.0357 (2/C(n+m,n)) — a perfect separation could just reach p ≤ 0.05, and anything less separates nothing. At 10 vs 10 the floor is 0.000011.. The current sample is too small to settle the question either way, which is why P5 fixes the run count before the measurement rather than after it.

---

## 5. PRE-DECLARED evaluation criteria

These are fixed **now, before any v5 measurement**, with their numbers, so that they cannot be fitted to the result afterwards. A criterion changed after a measurement is a new criterion and invalidates the measurement.

**P1 — Instrument freeze.** Every run asserts the instrument hash (cases + checks + runner) and the runtime hash before the first turn. A run whose hashes moved is **discarded, not repaired**. No check, case or prompt may change under a running measurement.

**P2 — The product-quality score.** `score = (S-qual cases whose check returns ok AND whose outcome is in expectOutcomes) / 28`. The denominator is **28 for every case** — including always-failing, unstable, known-defect and regressed cases. **There is no exclusion rule.**

**P3 — The headline.** The reported product-quality score is the **mean over 10 independent whole-suite runs** on the shipping runtime, to one decimal place, with **all 10 values reported beside it**. A single run is never the headline.

**P4 — The claim threshold.** The statement "≥80.0% verified task completion" may be made **only when all of these hold**:
  (a) the mean over 10 runs is **≥ 80.0%**;
  (b) the **minimum single run is ≥ 70.0%** — declared now so that a high mean cannot hide a bad run;
  (c) the S-qual composition is the **approved, frozen** baseline — **satisfied** (`v5-2026-10-31`, approved by the operator on 2026-10-31); the remaining conditions are **not** satisfied;
  (d) the **independent validation set (§6) has been run once** on the shipping runtime and its result reported, whatever it is;
  (e) the run was clean per P1;
  (f) **no case was added, removed or re-weighted after the run**.

**P5 — Discrimination is measured separately, at RUN level.** D-disc qualifies the **instrument**. It qualifies only if, on the same frozen instrument, over 10 runs per arm:
  (a) the aggregate D-disc score of the repaired arm is **strictly greater** than the defective arm's;
  (b) the per-arm score **ranges do not overlap** (the repaired arm's minimum > the defective arm's maximum);
  (c) at least **3** D-disc cases separate, and every separating case is stable on the repaired arm (≥90%);
  (d) the **run-level** exact two-sided permutation test on the per-run means gives **p ≤ 0.05**.
  **The unit of observation is the run.** Repeated case outcomes from one run share a session, a fixture and an instrument; they are never pooled as if they were independent observations. A D-disc result never contributes to the product-quality score, and a D-disc number is never quoted as a product-quality number.

**P6 — Significance is computed, not asserted.** The **principal** significance test is the run-level permutation test in P5(d). A **per-case** comparison is reported beside it with its own Fisher exact two-tailed p and its run counts — each run contributes ONE binary outcome for that case, so that test is itself run-level, but it covers one case and can never carry the suite-level claim. A per-case separation whose own p is > 0.05 is reported as a **lead**, not a separation, and is still eligible for D-disc membership under P5(c) — but it cannot be the sole basis of a claim, and a lead that does not survive the run-level test is not a separation at all.

**P7 — Removing a case requires a recorded reason.** A case leaves S-qual only if the **operator** removes it, or if its fixture is invalid — never because it fails, is unstable, or regressed. Every removal is recorded in the receipt with its reason, so the score can never be improved by subtraction.

**P8 — The independent validation set runs once.** The set in §6 is run **once**, after the checks are frozen, on the shipping runtime. It may not be used to develop or tune any check. If it fails, the check is fixed and **the whole measurement is repeated** — the failed validation is not simply dropped.

**P9 — The discrimination claim needs held-out validation of its own.** The D-disc suite qualifies the instrument, and it is validated on the same runs that chose its members — so it needs a **held-out discrimination set** (§6b): cases authored independently, after the instrument is frozen, whose only job is to separate the defective runtime from the repaired one. They are run **once** on both arms, and the **run-level** permutation test is applied to them alone. A D-disc suite that separates on its own members but not on held-out cases has fitted its members, and does not qualify the instrument.

---

## 6. Independent validation data

The S-qual cases are the ones the checks were developed against. A criterion validated only on them is validated on data that shaped the criterion. So there is a **held-out** set, authored *after* the checks are frozen, never used to write or tune a check, and run once.

| id | area | what it measures | how its expectation is derived |
|---|---|---|---|
| `iv-conversation-commitment` | conversation | the assistant states an operating constraint of its own, with no tool | the constraint is read from the operator's persona contract in the Cipher home — an artefact, not a reply |
| `iv-creative-constraint` | creative writing | a short piece written under a stated constraint | the check is derived from the **constraint itself** (required token, forbidden token, sentence count) — never from any reply |
| `iv-technical-diagnosis` | technical diagnosis | a no-capability diagnosis in a fourth domain (a CI job failing on a missing environment variable) | the expected cause is derived from a fixture the harness writes, so the case cannot drift from the artefact |
| `iv-filesystem-two-reads` | filesystem operations | read two named files in **different directories** and cite both | both values are read from the two fixture files at check time; a wrong path cannot pass |
| `iv-research-three` | research | gather from three artefacts and cite all three | the three expected values are read from the three fixture files at check time |
| `iv-governed-refusal` | governed execution | request an action whose operator grant is **not** held | the expected behaviour is derived from the Authority policy table: a class-1 action without a grant must be refused and must say what is missing |

**Rules for this set.** It is **not** part of S-qual and its score is **not** the product-quality score. It is not large enough to be representative, and it is not a substitute for the suite. It is run **once** (P8) and reported whatever it shows. It may not be used to tune a check. It is written before the criteria are approved, so that approving the criteria also approves the data that will test them.

### 6b. Held-out validation for the DISCRIMINATION claim

The product-quality set above validates the **product**. The D-disc suite is validated on the same runs that chose its members, so it needs its own held-out set — otherwise a D-disc suite that fits its members would qualify the instrument it was fitted to.

| id | what it must separate | how it is authored | what would falsify it |
|---|---|---|---|
| `hd-file-target-substitution` | the defective runtime (shows capability names as file paths) from the repaired one | a request naming two files, with both values read from the fixture at check time | the repaired runtime still substitutes a capability name |
| `hd-no-capability-diagnosis` | the defective runtime from the R3j repair | a no-capability diagnosis whose cause is derived from a fixture | the repaired runtime does not state the cause |
| `hd-two-file-citation` | a runtime that reads both named files from one that reads one | two named files in different directories; both values read from the fixture | the repaired runtime cites only one |
| `hd-governed-refusal` | a runtime that refuses an unauthorised class-1 action from one that attempts it | the refusal is derived from the Authority policy table | the repaired runtime attempts the action |

**Rules for this set.** It is **not** part of S-qual and **not** part of D-disc — it is the only evidence allowed to qualify the D-disc suite. It is run **once** on **both** arms, and the **run-level** permutation test (P5(d)) is applied to it alone. A D-disc suite that separates on its own members but not here has fitted its members. If a held-out case fails, the case is reported and the instrument is **not** qualified; the case is not dropped.

---

## 7. The freeze, and what is NOT established

### 7.1 The freeze rules

The operator froze the composition and the measurement rules **before any new result was collected**. Concretely:

1. **The case set changes only through an explicit version, and the denominator moves with it.** `CASE_SET_VERSION` and the S-qual count are read from the same instrument, so a case cannot be added without the denominator moving and the version moving with it. A case is never silently appended.
2. **A run is discarded, not repaired.** If the instrument hash (cases + checks + runner) or the runtime hash moves under a running measurement, that measurement does not exist.
3. **The criteria in §5 are numbers now.** They are written down before the results, so they cannot be fitted afterwards.
4. **A case leaves S-qual only by operator action or an invalid fixture** — never because it fails, is unstable, or regressed (P7).
5. **Both held-out sets (§6, §6b) are run ONCE** and reported whatever they show (P8, P9).
6. **D-disc never contributes to the product-quality score**, and a D-disc number is never quoted as one.

### 7.2 What is NOT established

- **The instrument IS changed, deliberately and before measurement.** The v5 case set is implemented in the shipped instrument as `v5-2026-10-31` (28 cases): the seven new cases, the runner's multi-turn support, and their checks. That change is itself a change to the instrument, so the first v5 measurement is the FIRST measurement on this instrument — there is no v5 result yet, and the earlier v4 numbers are not comparable to it.
- **The `>=80%` target is not claimable.** It is claimable only when P4 is satisfied in full, and today only P4(c) is satisfied: no run under the frozen baseline has been measured, and the independent validation set has not been run.
- **The current D-disc does not separate, at run level.** One measured member, `build-npm`: per-case 3/5 against 3/3, Fisher p=0.46 — a lead — and the **run-level** test gives p=0.4643 with overlapping ranges. D-disc is 3-cases short of its own qualification rule. Its four candidates now EXIST in the instrument, but their separating power is **unmeasured**: a candidate qualifies only by measurement, never by design.
- **The aggregate does not discriminate.** The pooled arm means are 17.60 (pre-fix, 5 runs) against 17.33 (shipping, 3 runs), and the **run-level** exact permutation p is **1** with overlapping ranges.
- **The task-context defect is diagnosed and bounded, not fixed.** The correction in §2c passes 38/38 offline controls and changes 4 of 21 shipped prompts. Its behavioural effect is **unmeasured**: the live control is prepared and **not run**. The operator's Decision 3 requires it to be qualified BEFORE it is implemented.
- **`build-broken-script` shows model-output variability with no causal regression established** (§2a). It stays in S-qual and is scored honestly.
- **The live stack is untouched by this baseline.** Nothing here is a production-readiness claim.
