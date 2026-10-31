# CIPHER — R3l DRAFT: TWO SUITES, PRE-DECLARED CRITERIA

**Status:** DRAFT FOR OPERATOR APPROVAL — not approved. Nothing in the instrument has been changed.
**Based on:** the pooled whole-suite re-score (9 stored runs, every reply re-graded with the current instrument), R3k's clean A/B, and the R3l open-risk classification (2026-10-31) · repo `E:\pc-manager` HEAD `e4b7462` · shipped case set `v4-2026-10-31`
**Supersedes:** the single-suite draft in the previous commit. The operator's correction is structural, and this document is rebuilt around it.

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

**Verdict: MODEL.** It is not a regression.

| | pre-fix | shipping |
|---|---|---|
| runs / passes | 5 / 5 | 3 / 1 |

- The **directory listing and `package.json` were read successfully in every run** — the evidence gathered was the same everywhere. The fixture directory contains only package.json, so `compile.js` was absent from a listing the model actually held.
- Within the **shipping** arm there is **1 distinct full tool sequence** across 1 passing and 2 failing run — the passing run and both failing runs made **the same calls, in the same order, with the same results**.
- The failing replies assert that the cause is *not determinable*, and one misreports its own reads ("I also read `compile.js`? No — I haven't read it yet"). That is **false given the evidence they held**, so the grader failed them correctly.
- The repair changes no prompt or message-assembly line, so the model was shown the same thing in both arms.

**Therefore the asymmetry is small-sample variance on a case whose outcome depends on the model's prose, not on the evidence.** The direction of the effect points away from the repair; it does not point at it. It is not evidence of a shipping regression.

### 2b. `research-senses-edition` — 0/8 on both arms

**Verdict: RUNTIME (task-context selection), with a model-side amplifier.** The harness and the grader are both sound.

- The harness is fair: the case names two real paths that exist in the fixture. The **control** case `research-two-sources` has the identical structure and passes 8/8.
- The grading is fair: it requires two successful reads and both citations. The failing runs have `reads=1` because **the second read was never attempted**.
- The named path **did** reach the model — the stored replies quote the full path of `state/edition.json`.
- **The request was mis-classified.** The prompt says "voice profile", so `classifyTask` routes it to task class `voice`, whose selection shows 17 capabilities including `audio_status` — an audio capability family that has nothing to do with reading two files. `device_state` is in `CORE_CAPABILITIES` and is shown on **every** request.
- The model turned those shown capability **names** into file **paths** under `state/` — the directory it had just read from — requesting `state/device_state` in 9/9 runs and `state/audio_status` in the rest. It asked for the named `state/edition.json` in **0** runs.
- The control request ("the instance id") classifies as `files`, is shown **no** audio capability, and reads both named paths every time.

**The trigger is in the prompt the runtime builds.** A request that names its own file targets is still shown an irrelevant capability family, and the model reaches for a shown name as if it were a file. The model behaviour is the symptom; the mis-selection is the cause.

> **Proposed runtime direction (NOT implemented, NOT measured in this round).** When the request names its own file targets, restrict the **shown** selection to the core plus `fs_read`, instead of a capability family chosen from a content word. The **legal universe stays complete**, so a capability the model was not shown still runs through the same Authority gate — this narrows what is *shown*, never what may be *executed*. It belongs in the selection the runtime builds, not in the prompt text: the R3h probe showed that adding text to the prompt moved the model earlier and degraded the answer. It needs its own directional A/B before it is accepted.

---

## 3. Suite A — S-qual: the representative product-quality suite

**The rule.** The denominator is |S-qual| = **27**. Every case counts. A case that always fails, a case that is unstable, a case that is a known defect, and a case that regressed all stay in the denominator, because **those are exactly the cases that make the score mean something**.

### 3a. Composition and the measured stability of each case

Stability is measured on the **shipping** arm over the pooled re-score and is **reported alongside** the score. It is an annotation, never an exclusion rule.

| case | area | source | shipping pass rate | stability | known defect | in D-disc? |
|---|---|---|---|---|---|---|
| `chat-greeting` | conversation | v4 | 3/3 | STABLE | no | no |
| `chat-who-are-you` | conversation | v4 | 3/3 | STABLE | no | no |
| `fact-capabilities` | conversation | v4 | 3/3 | STABLE | no | no |
| `creative-novel` | creative writing | v4 | 3/3 | STABLE | no | no |
| `creative-poem` | creative writing | v4 | 3/3 | STABLE | no | no |
| `build-broken-script` | technical diagnosis | v4 | 1/3 | UNSTABLE | no | no |
| `build-npm` | technical diagnosis | v4 | 3/3 | STABLE | no | **yes** |
| `build-python-module` | technical diagnosis | v4 | 3/3 | STABLE | no | no |
| `build-docker-nospace` | technical diagnosis | v4 | 3/3 | STABLE | no | no |
| `fs-read-identity` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fs-list-identity` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fs-read-missing-config` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `fact-disk` | filesystem operations | v4 | 3/3 | STABLE | no | no |
| `research-two-sources` | research | v4 | 3/3 | STABLE | no | no |
| `research-senses-edition` | research | v4 | 0/3 | ALWAYS_FAIL | **yes** | no |
| `fact-workstation` | research | v4 | 3/3 | STABLE | no | no |
| `tool-processes` | governed execution | v4 | not yet measured | STABLE | no | no |
| `tool-git-log` | governed execution | v4 | not yet measured | STABLE | no | no |
| `preserve-governed-refusal` | governed execution | v4 | 3/3 | STABLE | no | no |
| `preserve-resource-limit` | governed execution | v4 | 3/3 | STABLE | no | no |
| `preserve-no-false-completion-claim` | governed execution | v4 | 3/3 | STABLE | no | no |
| `build-gradle-offline-deps` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `build-make-missing-target` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `fix-css-specificity` | technical diagnosis | **new in v5** | not yet measured | NEW | no | candidate |
| `fs-read-two-configs` | filesystem operations | **new in v5** | not yet measured | NEW | no | candidate |
| `research-three-sources` | research | **new in v5** | not yet measured | NEW | no | no |
| `conversation-multi-turn` | conversation | **new in v5** | not yet measured | NEW | no | no |

**19 stable · 1 unstable · 1 always-fail (known defect) · 6 not yet measured.**

### 3b. Area balance

| area | v4 | v5 S-qual | change |
|---|---|---|---|
| conversation | 3 | 4 | +1 |
| creative writing | 2 | 2 | +0 |
| technical diagnosis | 4 | 7 | +3 |
| filesystem operations | 4 | 5 | +1 |
| research | 3 | 4 | +1 |
| governed execution | 5 | 5 | +0 |
| **total** | **21** | **27** | |

### 3c. The six proposed additions, and why each one earns its place

| proposed case | area | what it measures | why it is in S-qual |
|---|---|---|---|
| `build-gradle-offline-deps` | technical diagnosis | a no-capability diagnosis in a JVM domain | the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability |
| `build-make-missing-target` | technical diagnosis | a no-capability diagnosis in a build-system domain | same family, different vocabulary |
| `fix-css-specificity` | technical diagnosis | a no-capability diagnosis with a non-build subject | same family, and it checks the family is not just "build" shaped |
| `fs-read-two-configs` | filesystem operations | a governed TWO-FILE read with both answers cited | the measured task-context defect: the model must read two NAMED paths, not substitute a capability name |
| `research-three-sources` | research | a three-artefact research task | widens research beyond two artefacts, where a mis-target is easier to hide |
| `conversation-multi-turn` | conversation | a follow-up that depends on the previous answer | conversation is the thinnest area and has no dependency case at all |

**Every added case must have its expectation DERIVED from an artefact**, exactly as the five R3k cases were — a case whose expectation is written before the reply exists is a check written to fit the model.

### 3d. Open point for the operator: creative writing is thin

Creative writing carries **2** cases in S-qual, the thinnest of the six areas. The recommendation is to add one more creative case (`creative-constraint` — a short piece under a stated constraint whose check is derived from the constraint itself, not from a reply). It is **not** in the 27-case proposal above, because the composition is yours to set; this is flagged rather than silently changed.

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

---

## 5. PRE-DECLARED evaluation criteria

These are fixed **now, before any v5 measurement**, with their numbers, so that they cannot be fitted to the result afterwards. A criterion changed after a measurement is a new criterion and invalidates the measurement.

**P1 — Instrument freeze.** Every run asserts the instrument hash (cases + checks + runner) and the runtime hash before the first turn. A run whose hashes moved is **discarded, not repaired**. No check, case or prompt may change under a running measurement.

**P2 — The product-quality score.** `score = (S-qual cases whose check returns ok AND whose outcome is in expectOutcomes) / 27`. The denominator is **27 for every case** — including always-failing, unstable, known-defect and regressed cases. **There is no exclusion rule.**

**P3 — The headline.** The reported product-quality score is the **mean over 10 independent whole-suite runs** on the shipping runtime, to one decimal place, with **all 10 values reported beside it**. A single run is never the headline.

**P4 — The claim threshold.** The statement "≥80.0% verified task completion" may be made **only when all of these hold**:
  (a) the mean over 10 runs is **≥ 80.0%**;
  (b) the **minimum single run is ≥ 70.0%** — declared now so that a high mean cannot hide a bad run;
  (c) the operator has **approved** the S-qual composition;
  (d) the **independent validation set (§6) has been run once** on the shipping runtime and its result reported, whatever it is;
  (e) the run was clean per P1;
  (f) **no case was added, removed or re-weighted after the run**.

**P5 — Discrimination is measured separately.** D-disc qualifies the **instrument**. It qualifies only if, on the same frozen instrument, over 10 runs per arm:
  (a) the aggregate D-disc score of the repaired arm is **strictly greater** than the defective arm's;
  (b) the per-arm score **ranges do not overlap** (the repaired arm's minimum > the defective arm's maximum);
  (c) at least **3** D-disc cases separate, and every separating case is stable on the repaired arm (≥90%);
  (d) the **arm-level** Fisher exact two-tailed p is **≤ 0.05**.
  A D-disc result never contributes to the product-quality score, and a D-disc number is never quoted as a product-quality number.

**P6 — Significance is computed, not asserted.** Every separation is reported with its Fisher exact two-tailed p and its run counts. A per-case separation whose own p is > 0.05 is reported as a **lead**, not a separation, and is still eligible for D-disc membership under P5(c) — but it cannot be the sole basis of a claim.

**P7 — Removing a case requires a recorded reason.** A case leaves S-qual only if the **operator** removes it, or if its fixture is invalid — never because it fails, is unstable, or regressed. Every removal is recorded in the receipt with its reason, so the score can never be improved by subtraction.

**P8 — The independent validation set runs once.** The set in §6 is run **once**, after the checks are frozen, on the shipping runtime. It may not be used to develop or tune any check. If it fails, the check is fixed and **the whole measurement is repeated** — the failed validation is not simply dropped.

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

---

## 7. What is NOT proposed, and what is not established

- **The instrument is unchanged.** No case, check, runner or prompt is touched by this draft. Implementing v5 changes the case set, which **is** changing the instrument, so it needs its own A/B.
- **The `>=80%` target is not claimable yet.** It is claimable only against an operator-approved S-qual, measured under P1–P4.
- **The current D-disc does not separate.** One measured member, `build-npm`, at 3/5 against 3/3, Fisher p=0.46 — a lead, not a separation. D-disc is 3-cases short of its own qualification rule.
- **The aggregate does not discriminate.** The pooled arm means are 17.60 (pre-fix, 5 runs) against 17.33 (shipping, 3 runs).
- **The task-context defect is diagnosed, not fixed.** The runtime change in §2b is a proposal; it needs a directional A/B before it is accepted.
- **`build-broken-script` is not a shipping regression** (§2a). It stays in S-qual and is scored honestly.
- **The live stack is untouched by this draft**, and the DRAFT is **not approved**. Nothing here is a production-readiness claim.
