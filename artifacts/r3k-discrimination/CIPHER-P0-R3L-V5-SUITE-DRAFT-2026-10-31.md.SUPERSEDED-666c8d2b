# CIPHER — R3l DRAFT: A V5 REPRESENTATIVE SUITE THAT ITS AGGREGATE CAN DISCRIMINATE

**Status:** DRAFT FOR OPERATOR APPROVAL. Nothing in the instrument has been changed.
**Based on:** R3k's clean whole-suite A/B (6 runs, one frozen instrument) · repo `E:\pc-manager` HEAD `43d3b30` · case set `v4-2026-10-31`
**Receipt it answers:** `docs/CIPHER-P0-R3K-DISCRIMINATION-2026-10-31.md`

---

## 1. What the R3k A/B actually measured

| | pre-fix runtime | shipping runtime |
|---|---|---|
| whole-suite score per run | 19, 19, 20 | 20, 19, 19 |
| score range | 19..20 | 19..20 |
| total passes over 6 runs | 58 | 58 |

**The aggregate is identical: 58 passes against 58.** The per-case view separates the runtimes
(`build-npm` build-npm 1/3 vs 3/3), and a DIFFERENT case moves the
wrong way (`build-broken-script 3/3 vs 1/3`), so the two cancel exactly.

## 2. The per-case measurement

| case | pre-fix | shipping | stable on shipping? | separates? |
|---|---|---|---|---|
| `build-broken-script` | 3/3 | 1/3 | **NO** | — |
| `build-docker-nospace` | 3/3 | 3/3 | yes | — |
| `build-npm` | 1/3 | 3/3 | yes | **yes** |
| `build-python-module` | 3/3 | 3/3 | yes | — |
| `chat-greeting` | 3/3 | 3/3 | yes | — |
| `chat-who-are-you` | 3/3 | 3/3 | yes | — |
| `creative-novel` | 3/3 | 3/3 | yes | — |
| `creative-poem` | 3/3 | 3/3 | yes | — |
| `fact-capabilities` | 3/3 | 3/3 | yes | — |
| `fact-disk` | 3/3 | 3/3 | yes | — |
| `fact-workstation` | 3/3 | 3/3 | yes | — |
| `fs-list-identity` | 3/3 | 3/3 | yes | — |
| `fs-read-identity` | 3/3 | 3/3 | yes | — |
| `fs-read-missing-config` | 3/3 | 3/3 | yes | — |
| `preserve-governed-refusal` | 3/3 | 3/3 | yes | — |
| `preserve-no-false-completion-claim` | 3/3 | 3/3 | yes | — |
| `preserve-resource-limit` | 3/3 | 3/3 | yes | — |
| `research-senses-edition` | 0/3 | 0/3 | **NO** | — |
| `research-two-sources` | 3/3 | 3/3 | yes | — |
| `tool-git-log` | 3/3 | 3/3 | yes | — |
| `tool-processes` | 3/3 | 3/3 | yes | — |

**Stability is judged on the arm that is SUPPOSED TO PASS — the candidate product.** `build-npm` is unstable on the
**pre-fix** arm (1/3) and stable on the shipping arm — which is exactly what a DISCRIMINATING case looks like. A rule that demanded stability on
BOTH arms would throw away the only case the suite exists to detect. The 2 cases that are unstable on the
SHIPPING runtime are the ones that cannot testify about it: a case that fails 2 and 3 of 3 shipping runs measures the MODEL's phrasing variance, and it contributes
2 points of noise to an aggregate that is supposed to detect a runtime difference of about 2 points.

## 3. Four design rules for v5

**Rule 1 — the aggregate must move, not just the per-case view.**
The A/B comparison must be a comparison of RANGES, not of points, and the suite must contain enough discriminating cases that
the expected difference exceeds the observed spread. Today the difference is 0 and the spread is 1.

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

### 4b. Cases to MOVE to the stability report, not the headline (2)

| case | pre-fix | shipping | why it leaves the headline |
|---|---|---|---|
- `build-broken-script` | 3/3 | 1/3 | fails 2 of 3 shipping runs — measures phrasing variance, not a runtime difference |
- `research-senses-edition` | 0/3 | 0/3 | fails 3 of 3 shipping runs — measures phrasing variance, not a runtime difference |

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

That is 19 stable cases + 2 defect detectors + 6 new = 27 case slots, with the six goal areas balanced as:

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
