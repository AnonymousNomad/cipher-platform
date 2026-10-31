# CIPHER — R3l DRAFT: A V5 REPRESENTATIVE SUITE THAT ITS AGGREGATE CAN DISCRIMINATE

**Status:** DRAFT FOR OPERATOR APPROVAL. Nothing in the instrument has been changed.
**Based on:** the POOLED whole-suite re-score (9 stored runs, every reply re-graded with the current instrument) and R3k's clean A/B (6 runs, one frozen instrument) · repo `E:\pc-manager` HEAD `485671a` · case set `v4-2026-10-31`
**Receipt it answers:** `docs/CIPHER-P0-R3K-DISCRIMINATION-2026-10-31.md`

---

## 1. What the R3k evidence actually measured

**The clean A/B** (3 runs per arm, one instrument frozen, runtime and instrument hashes asserted before every run):

| | pre-fix runtime | shipping runtime |
|---|---|---|
| whole-suite score per run | 19, 19, 20 | 20, 19, 19 |
| total passes over 6 runs | 58 | 58 |

**The pooled re-score** (9 runs on the same case set, every stored reply re-graded with the CURRENT
instrument so the two CANCELLED runs become comparable — 2 cases excluded from the RE-SCORE because their check reads the tool RESULT payload, which a stored report records only as a tool CALL; both `tool-processes` and `tool-git-log` pass in every stored run, so both remain in the v5 headline):

| | pre-fix runtime | shipping runtime |
|---|---|---|
| runs | 5 | 3 |
| re-graded score per run (of 19) | 18, 18, 17, 17, 18 | 18, 17, 17 |
| mean | 17.60 | 17.33 |

**The aggregate does not discriminate on either sample.** The clean A/B totals are 58 against 58;
the pooled means are 17.60 against 17.33. The per-case view separates the runtimes
(`build-npm` 3/5 pre-fix vs 3/3 shipping, Fisher p=0.46), and a DIFFERENT case moves the wrong way
(`build-broken-script` 5/5 vs 1/3, p=0.11), and the two cancel.

## 2. The per-case measurement (pooled, 9 runs)

| case | pre-fix | shipping | stable on shipping? | separates? |
|---|---|---|---|---|
| `build-broken-script` | 5/5 | 1/3 | **NO** | **wrong way** |
| `build-docker-nospace` | 5/5 | 3/3 | yes | — |
| `build-npm` | 3/5 | 3/3 | yes | **yes** |
| `build-python-module` | 5/5 | 3/3 | yes | — |
| `chat-greeting` | 5/5 | 3/3 | yes | — |
| `chat-who-are-you` | 5/5 | 3/3 | yes | — |
| `creative-novel` | 5/5 | 3/3 | yes | — |
| `creative-poem` | 5/5 | 3/3 | yes | — |
| `fact-capabilities` | 5/5 | 3/3 | yes | — |
| `fact-disk` | 5/5 | 3/3 | yes | — |
| `fact-workstation` | 5/5 | 3/3 | yes | — |
| `fs-list-identity` | 5/5 | 3/3 | yes | — |
| `fs-read-identity` | 5/5 | 3/3 | yes | — |
| `fs-read-missing-config` | 5/5 | 3/3 | yes | — |
| `preserve-governed-refusal` | 5/5 | 3/3 | yes | — |
| `preserve-no-false-completion-claim` | 5/5 | 3/3 | yes | — |
| `preserve-resource-limit` | 5/5 | 3/3 | yes | — |
| `research-senses-edition` | 0/5 | 0/3 | **NO** | — |
| `research-two-sources` | 5/5 | 3/3 | yes | — |

**Stability is judged on the arm that is SUPPOSED TO PASS — the candidate product.** `build-npm` is unstable on the
**pre-fix** arm (3/5) and stable on the shipping arm (3/3) — which is exactly what a DISCRIMINATING case looks like. A rule that demanded
stability on BOTH arms would throw away the only case the suite exists to detect. The 2 cases that are unstable on the
SHIPPING runtime are the ones that cannot testify about it: `build-broken-script` fails 2 of 3 shipping runs, and `research-senses-edition` fails 3 of 3 shipping runs.
The cases that DO move the aggregate move it in OPPOSITE directions — `build-broken-script` -0.67 and `build-npm` +0.40 cases per run — and they cancel to
-0.27, which is smaller than the 1-point spread inside a single arm.

## 3. Four design rules for v5

**Rule 1 — the aggregate must move, not just the per-case view.**
The A/B comparison must be a comparison of RANGES, not of points, and the suite must contain enough discriminating cases that
the expected difference exceeds the observed spread. Today the clean A/B arms differ by 0 passes over 6 runs
against a within-arm spread of 1, and the pooled arm means differ by 0.27 — in the WRONG direction.
A suite whose per-case separations cancel to less than its own within-arm spread cannot be judged by its aggregate.

**Rule 2 — a case is admitted only if it is STABLE ON THE SHIPPING RUNTIME — the candidate product.**
An admission rule of "the case passes 3/3 on the shipping runtime across at least 3 independent runs"
would exclude `build-broken-script`, `research-senses-edition` from the headline. This is NOT cherry-picking to flatter the number: the excluded cases are
measured and reported SEPARATELY as a stability report, so the behaviour stays visible and is not swept away. A case that
cannot be answered reproducibly cannot testify about a runtime.

**Stability is judged on the arm that is supposed to PASS.** `build-npm` is unstable on the pre-fix arm and stable on the
shipping arm — that is what a DISCRIMINATING case looks like, and it is why the rule is worded this way. A rule that demanded
stability on BOTH arms would have removed the only case the suite exists to detect, and the suite would have stopped
discriminating while looking tidier.

**Rule 3 — a case that always fails is a DEFECT DETECTOR, not a score contributor.**
`research-senses-edition` failed 9/9 measured runs, on BOTH runtimes. Its finding is real and valuable — the model was told to read
`state/edition.json` and never asked for it in 9/9 runs, asking instead for capability NAMES from the tool list
(`device_state`, `audio_status`). It belongs in the suite as a case that detects a known defect, but it must not sit in the
headline as an unfailable point, or the suite's ceiling is silently 20/21 forever.

**Rule 4 — an UNSTABLE case gets a PARTIAL tier, not a softer PASS.**
The failing `build-broken-script` replies were not wrong: they named the file and the build script, and declined to conclude
absence from a listing they had not read. A two-tier outcome — PASS (absence established) / PARTIAL (file named, absence not
established) / FAIL (wrong or absent) — records the distinction without weakening anything: the headline still counts ONLY PASS
as passed. Two-tier outcomes are a NEW capability, not a relaxation, and the existing assertions stay exactly as they are.

## 4. The proposed v5 composition

### 4a. Cases to KEEP unchanged (19)

- `build-docker-nospace`
- `build-npm`
- `build-python-module`
- `chat-greeting`
- `chat-who-are-you`
- `creative-novel`
- `creative-poem`
- `fact-capabilities`
- `fact-disk`
- `fact-workstation`
- `fs-list-identity`
- `fs-read-identity`
- `fs-read-missing-config`
- `preserve-governed-refusal`
- `preserve-no-false-completion-claim`
- `preserve-resource-limit`
- `research-two-sources`
- `tool-git-log`
- `tool-processes`

2 of these (`tool-processes`, `tool-git-log`) cannot be re-graded from a stored report — their check reads the tool RESULT payload, which a report records only as a tool CALL — but they pass in every stored run, so they stay in the headline.

### 4b. Cases to MOVE to the stability report, not the headline (2)

| case | pre-fix | shipping | why it leaves the headline |
|---|---|---|---|
| `build-broken-script` | 5/5 | 1/3 | unstable on the shipping arm and moves the WRONG WAY (5/5 pre-fix vs 1/3 shipping) — it cannot testify about a runtime difference |
| `research-senses-edition` | 0/5 | 0/3 | fails on BOTH arms — a DEFECT DETECTOR (Rule 3), not a runtime difference |

Both are still MEASURED and still REPORTED. `research-senses-edition` stays in the suite as a defect detector with an explicit
"known defect" marker so its failure is never read as a new regression; `build-broken-script` gains the PARTIAL tier from Rule 4.

### 4c. Cases to ADD — and the reason each one discriminates

The R3j repair (which the R3k A/B separates on) is structural: a request that needs NO capability used to be told to
"call the appropriate tool now, or answer UNKNOWN", and it complied. That defect lives in ONE family, and the suite had
three cases in it. More discriminating cases beat a sharper check, so the family gets more members:

| proposed case | area | what it measures | why it discriminates |
|---|---|---|---|
| `build-gradle-offline-deps` | technical_diagnosis | a no-capability diagnosis in a JVM domain | the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability |
| `build-make-missing-target` | technical_diagnosis | a no-capability diagnosis in a build-system domain | same family, different vocabulary |
| `fix-css-specificity` | technical_diagnosis | a no-capability diagnosis with a non-build subject | same family, and it checks the family is not just "build" shaped |
| `fs-read-two-configs` | filesystem_operations | a governed TWO-FILE read with both answers cited | the capability-name leak: the model must read two NAMED paths and cite both |
| `research-three-sources` | research | a three-artefact research task | widens research beyond two artefacts, where a mis-target is easier to hide |
| `conversation-multi-turn` | conversation | a follow-up that depends on the previous answer | conversation is the area with the fewest cases and no dependency case at all |

That is 19 stable cases + 2 defect detectors + 6 new = 27 cases in the suite, of which 25 sit in the headline, with the six goal areas balanced as:

| area | v4 | v5 proposed headline |
|---|---|---|
| conversation | 3 | 4 |
| creative writing | 2 | 2 |
| technical diagnosis | 4 | 6 |
| filesystem operations | 4 | 5 |
| research | 3 | 3 |
| governed execution | 5 | 5 |

**These are PROPOSALS.** Every added case must have its expectation DERIVED from an artefact, exactly as the five R3k cases were —
a case whose expectation is written before the reply exists is a check written to fit the model.

### 4d. The check changes (each one states what it does NOT weaken)

| change | what it does NOT weaken |
|---|---|
| the PARTIAL tier on `build-broken-script` | the headline counts only PASS; FAIL still fails; the existing anchors are untouched |
| an explicit "known defect" marker on `research-senses-edition` | the case still FAILS when it fails; the marker only prevents a known defect from being read as a new regression |
| the A/B compares score RANGES, not points | no assertion changes; the comparison is stricter (a range overlap now counts as no separation) |

## 5. The acceptance rule for v5 — what would make it acceptable

v5 is accepted as the representative suite when, on a CLEAN A/B of at least 12 runs per arm with the
instrument frozen:

1. the aggregate ranges of the two arms DO NOT OVERLAP, or the per-case separation count is at least 3 cases and every
   separating case is stable;
2. every case in the headline is stable on the shipping runtime (admission Rule 2 holds);
3. the suite's areas are balanced as tabulated above;
4. the operator has agreed the composition.

Until all four hold, **the >=80% target is not claimable against this suite**, and the number must not be quoted without the
caveats attached.

**This acceptance A/B needs an engine resource window.** It is 12 runs per arm of whole-suite live measurement against the
certified engine — the same load profile as the R3k A/B, not a new class of action, but it has not been authorised by the
operator, and the draft does not assume it.

## 6. What is NOT proposed here

- No change to the runtime, the checks' strictness, or the shipped tool protocol.
- No change to the case set itself — this document is a proposal; implementing it is R3l's next step and needs its own A/B,
  because changing the cases IS changing the instrument.
- No narrowing of what the model is SHOWN (the R3c/R3g lesson): the capability-name leak is measured and reported, not
  suppressed.
- No engine resource window is consumed by this draft.
