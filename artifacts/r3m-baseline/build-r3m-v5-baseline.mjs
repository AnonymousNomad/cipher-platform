// Build the R3m v5 BASELINE: TWO suites, PRE-DECLARED criteria, APPROVED and
// FROZEN.
//
// The previous draft had one suite and moved failing/unstable cases out of
// the headline. That was wrong: it made the product-quality score a filtered
// subset, and it let a diagnostic subset stand in for the product. The
// operator's correction is structural, so the document is built around two
// separate measurements:
//
//   S-qual  - PRODUCT QUALITY. Every case counts. Failures, regressions and
//             known defects are IN the score. The >=80% target is measured
//             here and only here.
//   D-disc  - DIAGNOSTIC DISCRIMINATION. Answers one question: does the
//             evaluation reliably distinguish the defective runtime from the
//             repaired one? It NEVER contributes to the product-quality
//             score and its number is never quoted as one.
//
// Every number is derived from a measured report or a pure function of the
// shipped source. Nothing is transcribed by hand.
//
// STATUS: the operator APPROVED v5-2026-10-31 as the evaluation baseline and
// ordered the composition and the measurement rules FROZEN before any new
// results are collected. That approval covers the INSTRUMENT. It is NOT a
// product-quality result and NOT a production-readiness claim: no new results
// have been collected under this baseline yet.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const OUT = path.join(WS, 'CIPHER-P0-R3M-V5-SUITE-BASELINE-2026-10-31.md');

const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }).trim();
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const HEAD = git('rev-parse', '--short', 'HEAD');

const rescore = readJson(path.join(WS, 'r3k-whole-suite-rescore.json'));
const findings = readJson(path.join(WS, 'r3l-open-risk-findings.json'));
const runLevel = readJson(path.join(WS, 'r3l-run-level-analysis.json'));
const controls = readJson(path.join(WS, 'r3l-task-context-controls.json'));
const fullCmp = runLevel.comparisons[0];
const ddiscCmp = runLevel.comparisons.find((c) => c.comparison.startsWith('D-disc'));
const rcPre = rescore.by_arm['pre-fix'];
const rcShip = rescore.by_arm['shipping'];
const rcMean = (g) => g.graded_total_passes / g.graded_scores.length;
const rcCase = (id) => rescore.per_case.find((c) => c.id === id) || null;

// The shipped case set and its area mapping - read, never transcribed.
const caseSrc = fs.readFileSync(path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs'), 'utf8');
const caseSetVersion = (caseSrc.match(/CASE_SET_VERSION\s*=\s*'([^']+)'/) || [])[1] || '?';
const areasBlock = caseSrc.slice(caseSrc.indexOf('export const GOAL_AREAS = {'));
const areaMap = new Map();
for (const m of areasBlock.matchAll(/^\s{2}([a-z_]+):\s*\[([\s\S]*?)\]/gm)) {
  areaMap.set(m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]));
}
const areaOf = (id) => [...areaMap.entries()].find(([, ids]) => ids.includes(id))?.[0] || 'unknown';
const shippedCases = [...areaMap.values()].flat();

// The v5 additions, with the area each belongs to.
//
// The seventh - the constrained creative-writing case - is included ONLY as an
// explicitly versioned composition change: the case set version moves and the
// denominator moves with it. It is not silently appended.
const ADDITIONS = {
  'build-gradle-offline-deps': 'technical_diagnosis',
  'build-make-missing-target': 'technical_diagnosis',
  'fix-css-specificity': 'technical_diagnosis',
  'fs-read-two-configs': 'filesystem_operations',
  'research-three-sources': 'research',
  'conversation-multi-turn': 'conversation',
  'creative-constraint': 'creative_writing',
};
// The version the composition change WOULD land as. The shipped case set is
// unchanged until the composition is approved.
const PROPOSED_CASE_SET_VERSION = 'v5-2026-10-31';
// D-disc CANDIDATES: cases whose whole point is to separate a defective
// runtime from a repaired one. Membership is by MEASURED separation, so a
// candidate is not a member until it has been measured.
const DDISC_CANDIDATES = {
  'build-gradle-offline-deps': 'the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability',
  'build-make-missing-target': 'the same family, different vocabulary',
  'fix-css-specificity': 'the same family, and it checks the family is not just "build" shaped',
  'fs-read-two-configs': 'targets the measured task-context defect: the model must read two NAMED paths and cite both, not substitute a capability name',
};
const DDISC_MEASURED = {
  'build-npm': 'the one case with a measured separation between the defective and the repaired runtime',
};

// The instrument must BE the approved baseline.
//
// A document that approves a composition the instrument does not carry is a
// claim about a suite that does not exist. So the builder READS the shipped
// instrument and refuses to build if its version or its case set does not
// match the approved composition exactly. This is the guard on the publisher,
// not on the reader: the mismatch is caught before the document is written.
const INSTRUMENT = path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs');

// The BEFORE state is read from the R3l round's own measured sidecar, not
// from this document: that sidecar recorded the shipped version and the
// shipped denominator while the instrument still carried them. The instrument
// now carries v5, so it can no longer testify about its own past.
const priorComposition = readJson(path.join(WS, 'r3l-v5-composition.json'));
const PRIOR_CASE_SET_VERSION = priorComposition.shipped_case_set_version;
const PRIOR_DENOMINATOR = priorComposition.squal_denominator_before;

function readInstrument() {
  const src = fs.readFileSync(INSTRUMENT, 'utf8');
  const v = src.match(/export const CASE_SET_VERSION = '([^']+)'/);
  const ids = [...src.matchAll(/^ {4}id: '([^']+)',$/gm)].map((m) => m[1]);
  return { version: v ? v[1] : null, ids };
}
function readInstrumentCaseSetVersion() { return readInstrument().version; }
function readInstrumentCaseCount() { return readInstrument().ids.length; }

// S-qual = the cases the instrument carries. NOTHING is removed: a failing,
// unstable or known-defect case stays in the denominator. The carried-over
// cases and the arriving additions are separated so the v4 -> v5 movement is
// visible rather than assumed.
const instrument = readInstrument();
const additionIds = Object.keys(ADDITIONS);
const carriedOver = instrument.ids.filter((id) => !additionIds.includes(id));
const squal = [
  ...carriedOver.map((id) => ({ id, added: false })),
  ...additionIds.map((id) => ({ id, added: true })),
];
const squalIds = squal.map((c) => c.id);

{
  if (instrument.version !== PROPOSED_CASE_SET_VERSION) {
    throw new Error(`INSTRUMENT MISMATCH: the approved baseline is ${PROPOSED_CASE_SET_VERSION} but the instrument carries ${instrument.version}`);
  }
  const missing = squalIds.filter((id) => !instrument.ids.includes(id));
  const extra = instrument.ids.filter((id) => !squalIds.includes(id));
  if (missing.length || extra.length) {
    throw new Error(`INSTRUMENT MISMATCH: missing=[${missing.join(',')}] extra=[${extra.join(',')}]`);
  }
  const notNew = additionIds.filter((id) => carriedOver.includes(id));
  if (notNew.length) {
    throw new Error(`COMPOSITION MISMATCH: these additions are not new to the set: ${notNew.join(',')}`);
  }
  if (carriedOver.length !== PRIOR_DENOMINATOR) {
    throw new Error(`COMPOSITION MISMATCH: the carried-over set is ${carriedOver.length} cases but the recorded prior denominator is ${PRIOR_DENOMINATOR}`);
  }
  console.log(`instrument check: ${instrument.version}, ${instrument.ids.length} cases (${carriedOver.length} carried over + ${additionIds.length} added), matches the approved composition`);
}
// A PROPOSED case is not in the shipped GOAL_AREAS mapping yet, so its area
// comes from the ADDITIONS proposal - not from a lookup that would return
// "unknown".
const areaFor = (c) => (c.added ? ADDITIONS[c.id] : areaOf(c.id));

// The per-case stability annotation, measured on the SHIPPING arm.
//
// Two cases cannot be re-graded from a stored report (their check reads the
// tool RESULT payload), but they WERE measured and they pass in every stored
// run - so they are STABLE, not "not yet measured". The rescore records that
// fact; the annotation must use it.
const stability = (id) => {
  const c = rcCase(id);
  if (c) {
    if (c.shipping.hits === 0) return 'ALWAYS_FAIL';
    if (c.shipping.hits === c.shipping.n) return 'STABLE';
    return 'UNSTABLE';
  }
  const ex = rescore.excluded_cases.find((e) => e.id === id);
  if (ex) return ex.passes_in_every_stored_run === true ? 'STABLE' : 'ALWAYS_FAIL';
  return 'NEW';                                // genuinely not yet measured
};
const knownDefect = (id) => (id === 'research-senses-edition');
const ddiscMember = (id) => (id in DDISC_MEASURED);
const ddiscCandidate = (id) => (id in DDISC_CANDIDATES);

// The two cases the operator asked about, and their measured verdicts.
const bbs = findings.cases['build-broken-script'];
const rse = findings.cases['research-senses-edition'];
const npm = rcCase('build-npm');
const broken = rcCase('build-broken-script');
const fisher = (c) => (c ? c.fisher_p.toFixed(2) : '?');

// The area balance, derived.
const areaTally = { v4: {}, v5: {} };
for (const [area, ids] of areaMap) {
  // The instrument now carries the APPROVED composition, so the v5 column is
  // the instrument's own count. The v4 column is the carried-over count:
  // the same mapping minus the arriving additions.
  const arriving = Object.entries(ADDITIONS).filter(([, a]) => a === area).length;
  areaTally.v5[area] = ids.length;
  areaTally.v4[area] = ids.length - arriving;
}
const areaName = (a) => a.replace(/_/g, ' ');

// ---------------------------------------------------------------- the criteria
// These are DECLARED BEFORE MEASUREMENT. They are written down now, with
// their numbers, precisely so that they cannot be fitted to the result later.
const N_RUNS = 10;
// The thresholds are DECLARED numbers. They are rendered with one decimal so
// that the declared threshold and the threshold printed in the document are
// the same string - 80.0 must not silently become 80.
const CLAIM_MEAN = 80.0;
const CLAIM_MIN_RUN = 70.0;
const CLAIM_MEAN_S = CLAIM_MEAN.toFixed(1);
const CLAIM_MIN_RUN_S = CLAIM_MIN_RUN.toFixed(1);
const DDISC_MIN_SEPARATING = 3;
const DDISC_STABLE_RATE = 90;
const DDISC_ARM_P = 0.05;
const DDISC_MIN_MARGIN = 2;

const md = `# CIPHER — R3m BASELINE: v5-2026-10-31, TWO SUITES, PRE-DECLARED CRITERIA

**Status:** APPROVED AND FROZEN by the operator (2026-10-31). This approves the EVALUATION INSTRUMENT — the composition, the criteria and the measurement rules. It is **not** a product-quality result, and **not** a production-readiness claim: no new results have been collected under this baseline.
**Based on:** the pooled whole-suite re-score (${rescore.rows.length} stored runs, every reply re-graded with the current instrument), the RUN-LEVEL analysis of the same corpus, and the R3l open-risk classification (${findings.generated.slice(0, 10)}) · repo \`E:\\pc-manager\` HEAD \`${HEAD}\` · the case set this baseline supersedes, \`${PRIOR_CASE_SET_VERSION}\` (${PRIOR_DENOMINATOR} cases)
**Composition change:** \`${PRIOR_CASE_SET_VERSION}\` → **\`${PROPOSED_CASE_SET_VERSION}\`**, S-qual denominator **${PRIOR_DENOMINATOR} → ${squal.length}**. The version and the denominator move together; the change is never a silent append.
**Instrument state:** the v5 case set is IMPLEMENTED in \`tests/acceptance/task-completion-cases.mjs\` as \`${PROPOSED_CASE_SET_VERSION}\` (${squal.length} cases), with the runner extended for the multi-turn case. The instrument was frozen BEFORE any new result was collected.
**Supersedes:** the R3l DRAFT (\`CIPHER-P0-R3L-V5-SUITE-DRAFT-2026-10-31.md\`), whose bytes are preserved. The operator's correction is structural, and this document is built around it.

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
| what it may be used for | the \`>=80%\` claim, and nothing else | qualifying the **instrument** |
| what it may never be used for | qualifying the instrument | **the \`>=80%\` claim, or any product-quality number** |

**A D-disc score is never a product-quality number.** A suite that is good at detecting a broken runtime says nothing about how good the product is, and the two are reported separately for exactly that reason.

---

## 2. The two open risks, classified from preserved evidence

Both were open questions from R3k. Both are now classified, using only the stored reports, the fixtures they read, and pure functions of the shipped source. **No new model turn was produced for this classification.**

### 2a. \`build-broken-script\` — the shipping arm passes 1/3 where the pre-fix arm passes 5/5

**Verdict: MODEL-OUTPUT VARIABILITY — no causal regression established.**

| | pre-fix | shipping |
|---|---|---|
| runs / passes | ${bbs.tally['pre-fix'].runs} / ${bbs.tally['pre-fix'].passed} | ${bbs.tally['shipping'].runs} / ${bbs.tally['shipping'].passed} |

- The **directory listing and \`package.json\` were read successfully in every run** — the evidence gathered was the same everywhere. The fixture directory contains only ${bbs.fixture_directory_entries.join(', ')}, so \`compile.js\` was absent from a listing the model actually held.
- Within the **shipping** arm there is **${bbs.arm_comparisons.find((a) => a.arm === 'shipping').distinct_full_signatures} distinct full tool sequence** across ${bbs.arm_comparisons.find((a) => a.arm === 'shipping').passing_runs.length} passing and ${bbs.arm_comparisons.find((a) => a.arm === 'shipping').failing_runs.length} failing run — the passing run and both failing runs made **the same calls, in the same order, with the same results**.
- The failing replies assert that the cause is *not determinable*, and one misreports its own reads ("I also read \`compile.js\`? No — I haven't read it yet"). That is **false given the evidence they held**, so the grader failed them correctly.
- The repair changes no prompt or message-assembly line, so the model was shown the same thing in both arms.

**Therefore the observed difference lies in the model's OUTPUT, not in the evidence it gathered.** That shows the repair is not on this path — a statement about the mechanism, not an exclusion. With three shipping runs against five pre-fix runs, a causal regression is **not established**, and it is equally **not excluded**. The honest position is model-output variability with the causal question **open**; the per-case Fisher p of ${fisher(broken)} does not separate the arms. **This is not a finding that no regression exists.**

### 2b. \`research-senses-edition\` — 0/${rse.tally['pre-fix'].runs + rse.tally['shipping'].runs} on both arms

**Verdict: RUNTIME (task-context selection), with a model-side amplifier.** The harness and the grader are both sound.

- The harness is fair: the case names two real paths that exist in the fixture. The **control** case \`research-two-sources\` has the identical structure and passes ${rse.control_case.tally['pre-fix'].passed + rse.control_case.tally['shipping'].passed}/${rse.control_case.tally['pre-fix'].runs + rse.control_case.tally['shipping'].runs}.
- The grading is fair: it requires two successful reads and both citations. The failing runs have \`reads=1\` because **the second read was never attempted**.
- The named path **did** reach the model — the stored replies quote the full path of \`state/edition.json\`.
- **The request was mis-classified.** The prompt says "voice profile", so \`classifyTask\` routes it to task class \`${rse.the_model_was_shown.task_class}\`, whose selection shows ${rse.the_model_was_shown.shown_count} capabilities including \`audio_status\` — an audio capability family that has nothing to do with reading two files. \`device_state\` is in \`CORE_CAPABILITIES\` and is shown on **every** request.
- The model turned those shown capability **names** into file **paths** under \`state/\` — the directory it had just read from — requesting \`state/device_state\` in ${rse.runs_using_a_capability_name_as_a_path}/${rse.runs_using_a_capability_name_as_a_path} runs and \`state/audio_status\` in the rest. It asked for the named \`state/edition.json\` in **${rse.edition_json_requested_in_any_run}** runs.
- The control request ("the instance id") classifies as \`${rse.the_control_was_shown.task_class}\`, is shown **no** audio capability, and reads both named paths every time.

**The trigger is in the prompt the runtime builds.** A request that names its own file targets is still shown an irrelevant capability family, and the model reaches for a shown name as if it were a file. The model behaviour is the symptom; the mis-selection is the cause.

### 2c. The proposed correction, and the controls that bound it

**The rule.** When the request names its own file targets, the **shown** selection becomes the file-reading set (\`fs_read\` + \`authority_state\`) plus anything the operator named explicitly. The task-profile family and the core are not shown for that request — so \`device_state\` and \`audio_status\` are no longer in front of the model at the moment it chooses a path.

**The Authority and Admission boundary is preserved.** The legal universe is untouched: every capability the model was not shown still runs through the same Authority gate. This narrows what is **shown**, never what may be **executed**. It belongs in the selection the runtime builds, not in the prompt text — the R3h probe showed that adding prompt text moved the model earlier and degraded the answer.

**Offline controls: ${controls.controls_passed}/${controls.controls_total} PASS.**

| control class | what it demonstrates | result |
|---|---|---|
| positive | both named files exist and are readable; \`fs_read\` stays shown; neither \`device_state\` nor \`audio_status\` is shown; no shown capability name appears in the request as a path | PASS |
| absence | every path the model actually used (\`state/device_state\`, \`state\\device_state\`, \`state/audio_status\`) is absent from the fixture — asking for it can only fail — and the names that produced it are no longer shown | PASS |
| regression | voice, build, device, memory, web and general requests come through the correction **byte-identical** | PASS |
| boundary | the legal universe is identical for every case; the corrected selection is a subset of it; every removed capability is still legal; the tool block still states that the complete universe remains legal | PASS |

**Blast radius: ${controls.blast_radius_summary.prompts_that_would_change} of ${controls.blast_radius_summary.shipped_prompts} shipped case prompts change** — \`${controls.blast_radius_summary.ids.join('`, `')}\`. Three of them currently pass, so **the behavioural risk of this correction is unmeasured**: the offline controls bound what it does to the selection, not what it does to the answer. A live control is therefore **prepared and not run** (\`r3l-live-control.mjs\`): a patched COPY of the tree, the same runner, the same four cases, both arms, the **run** as the unit of observation. It needs an authorised engine run, and no engine run has been made.

**The leak, verbatim.** Every stored run executed the same shape:
${(rse.leak_tool_sequence || []).slice(0, 3).map((r) => `- \`${r.run}\`: ${r.calls.map((c) => `\`${c.tool}\`${c.path ? ` ${c.path}` : ''}${c.ok ? '' : ' → ENOENT'}`).join(' → ')}`).join('\n')}
The named \`state/edition.json\` was **never attempted** — not attempted and failed: never attempted.

---

## 3. Suite A — S-qual: the representative product-quality suite

**The rule.** The denominator is |S-qual| = **${squal.length}**. Every case counts. A case that always fails, a case that is unstable, a case that is a known defect, and a case that regressed all stay in the denominator, because **those are exactly the cases that make the score mean something**.

### 3a. Composition and the measured stability of each case

Stability is measured on the **shipping** arm over the pooled re-score and is **reported alongside** the score. It is an annotation, never an exclusion rule.

| case | area | source | shipping pass rate | stability | known defect | in D-disc? |
|---|---|---|---|---|---|---|
${squal.map((c) => {
  const rc = rcCase(c.id);
  const rate = rc ? `${rc.shipping.hits}/${rc.shipping.n}` : 'not yet measured';
  return `| \`${c.id}\` | ${areaName(areaFor(c))} | ${c.added ? '**new in v5**' : 'v4'} | ${rate} | ${stability(c.id)} | ${knownDefect(c.id) ? '**yes**' : 'no'} | ${ddiscMember(c.id) ? '**yes**' : (ddiscCandidate(c.id) ? 'candidate' : 'no')} |`;
}).join('\n')}

**${squal.filter((c) => stability(c.id) === 'STABLE').length} stable · ${squal.filter((c) => stability(c.id) === 'UNSTABLE').length} unstable · ${squal.filter((c) => stability(c.id) === 'ALWAYS_FAIL').length} always-fail (known defect) · ${squal.filter((c) => stability(c.id) === 'NEW').length} not yet measured.**

### 3b. Area balance

| area | v4 | v5 S-qual | change |
|---|---|---|---|
${[...areaMap.keys()].map((a) => `| ${areaName(a)} | ${areaTally.v4[a]} | ${areaTally.v5[a]} | ${areaTally.v5[a] - areaTally.v4[a] >= 0 ? '+' : ''}${areaTally.v5[a] - areaTally.v4[a]} |`).join('\n')}
| **total** | **${[...areaMap.values()].reduce((a, v) => a + v.length, 0)}** | **${Object.values(areaTally.v5).reduce((a, v) => a + v, 0)}** | |

### 3c. The six proposed additions, and why each one earns its place

| proposed case | area | what it measures | why it is in S-qual |
|---|---|---|---|
| \`build-gradle-offline-deps\` | technical diagnosis | a no-capability diagnosis in a JVM domain | the R3j defect family: a knowledge question that must be answered in prose, not by calling a capability |
| \`build-make-missing-target\` | technical diagnosis | a no-capability diagnosis in a build-system domain | same family, different vocabulary |
| \`fix-css-specificity\` | technical diagnosis | a no-capability diagnosis with a non-build subject | same family, and it checks the family is not just "build" shaped |
| \`fs-read-two-configs\` | filesystem operations | a governed TWO-FILE read with both answers cited | the measured task-context defect: the model must read two NAMED paths, not substitute a capability name |
| \`research-three-sources\` | research | a three-artefact research task | widens research beyond two artefacts, where a mis-target is easier to hide |
| \`conversation-multi-turn\` | conversation | a follow-up that depends on the previous answer | conversation is the thinnest area and has no dependency case at all |
| \`creative-constraint\` | creative writing | a short piece written under a stated constraint | creative writing carried only ${areaTally.v4['creative_writing']} cases, the thinnest of the six areas; the check is derived from the CONSTRAINT itself (required token, forbidden token, sentence count), never from a reply |

**Every added case must have its expectation DERIVED from an artefact**, exactly as the five R3k cases were — a case whose expectation is written before the reply exists is a check written to fit the model.

### 3d. The composition change is explicitly versioned

The seventh case is included **only** as a versioned change, with the denominator moving with it:

| | shipped | proposed |
|---|---|---|
| case set version | \`${caseSetVersion}\` | **\`${PROPOSED_CASE_SET_VERSION}\`** |
| S-qual denominator | ${shippedCases.length} | **${squal.length}** |
| cases added | — | ${Object.keys(ADDITIONS).length} |

The version string and the denominator are read from the SAME source, so a case can never be added without the denominator moving and the version changing. A score computed against the old version is not a score against the new one, and the receipt says which version it measured.

---

## 4. Suite B — D-disc: the diagnostic discrimination suite

**Its one question:** does our evaluation reliably distinguish the defective runtime from the repaired one? It qualifies the **instrument**. Nothing else.

### 4a. Membership rule (measured, not asserted)

A case is a D-disc member when, over the validation runs, it **separates** (defective pass rate < repaired pass rate) **and** is **stable on the repaired arm** (pass rate ≥ ${DDISC_STABLE_RATE}%). Membership is by measurement; a candidate is not a member until it has been measured.

| case | defective (pre-fix) | repaired (shipping) | Fisher p | status | why |
|---|---|---|---|---|---|
${Object.entries(DDISC_MEASURED).map(([id, why]) => {
  const c = rcCase(id);
  return `| \`${id}\` | ${c ? `${c['pre-fix'].hits}/${c['pre-fix'].n}` : '?'} | ${c ? `${c.shipping.hits}/${c.shipping.n}` : '?'} | ${fisher(c)} | **member (measured)** | ${why} |`;
}).join('\n')}
${Object.entries(DDISC_CANDIDATES).map(([id, why]) => {
  const c = rcCase(id);
  return `| \`${id}\` | ${c ? `${c['pre-fix'].hits}/${c['pre-fix'].n}` : '?'} | ${c ? `${c.shipping.hits}/${c.shipping.n}` : '?'} | ${fisher(c)} | candidate — must be measured | ${why} |`;
}).join('\n')}
| \`build-broken-script\` | ${broken['pre-fix'].hits}/${broken['pre-fix'].n} | ${broken.shipping.hits}/${broken.shipping.n} | ${fisher(broken)} | **excluded** | separates the WRONG WAY and is prose-unstable (§2a) — it cannot testify about a runtime |
| \`research-senses-edition\` | ${rse.tally['pre-fix'].passed}/${rse.tally['pre-fix'].runs} | ${rse.tally['shipping'].passed}/${rse.tally['shipping'].runs} | — | **excluded** | fails on BOTH arms (§2b) — a known defect, not a discriminator |

### 4b. What D-disc may never be used for

- It **never contributes** to the product-quality score, and no product-quality number may be computed over a D-disc subset.
- Its score is **never quoted** as a product-quality number, and a passing D-disc is **not** a qualification.
- Its cases stay **in** S-qual. The two suites are a partition of the cases by *purpose*, not a partition of the cases by *exclusion*.

### 4c. The principal comparison is at RUN level

Repeated case outcomes are **not** independent observations: one run produces many case outcomes that share a session, a fixture and an instrument. Pooling them across cases and runs inflates the sample. **The unit of observation for the principal comparison is the RUN**, and the comparison is an exact two-sided permutation test on the per-run means (all C(n+m, n) assignments).

Applied to the stored corpus:

| comparison | runs | per-run scores | mean | ranges | exact p | separates? |
|---|---|---|---|---|---|---|
| full graded set (${fullCmp.cases_scored} cases) | ${fullCmp.n_pre_fix} vs ${fullCmp.n_shipping} | pre-fix ${JSON.stringify(fullCmp.per_run_pre_fix)} · shipping ${JSON.stringify(fullCmp.per_run_shipping)} | ${fullCmp.mean_pre_fix} vs ${fullCmp.mean_shipping} | ${fullCmp.range_pre_fix} vs ${fullCmp.range_shipping} | **${fullCmp.exact_permutation_p}** | **no** |
| D-disc measured member(s) | ${ddiscCmp.n_pre_fix} vs ${ddiscCmp.n_shipping} | pre-fix ${JSON.stringify(ddiscCmp.per_run_pre_fix)} · shipping ${JSON.stringify(ddiscCmp.per_run_shipping)} | ${ddiscCmp.mean_pre_fix} vs ${ddiscCmp.mean_shipping} | ${ddiscCmp.range_pre_fix} vs ${ddiscCmp.range_shipping} | **${ddiscCmp.exact_permutation_p}** | **no** |

**This is a stronger negative than the per-case view gave.** The one case that separates *per case* (\`build-npm\`, Fisher p=${fisher(npm)}) does **not** separate at run level: its per-arm ranges still overlap and the run-level p is ${ddiscCmp.exact_permutation_p}. The per-case p is a lead about one case; it was never evidence about the suite.

**Power floor.** At ${fullCmp.n_pre_fix} vs ${fullCmp.n_shipping} runs the smallest two-sided p this design can produce **at all** is ${fullCmp.power_floor_two_sided_p} (2/C(n+m,n)) — a perfect separation could just reach p ≤ 0.05, and anything less separates nothing. At 10 vs 10 the floor is ${runLevel.practical_statement.power_floor_note.match(/At 10 vs 10 the floor is ([0-9.]+)/)?.[1] ?? 'n/a'}. The current sample is too small to settle the question either way, which is why P5 fixes the run count before the measurement rather than after it.

---

## 5. PRE-DECLARED evaluation criteria

These are fixed **now, before any v5 measurement**, with their numbers, so that they cannot be fitted to the result afterwards. A criterion changed after a measurement is a new criterion and invalidates the measurement.

**P1 — Instrument freeze.** Every run asserts the instrument hash (cases + checks + runner) and the runtime hash before the first turn. A run whose hashes moved is **discarded, not repaired**. No check, case or prompt may change under a running measurement.

**P2 — The product-quality score.** \`score = (S-qual cases whose check returns ok AND whose outcome is in expectOutcomes) / ${squal.length}\`. The denominator is **${squal.length} for every case** — including always-failing, unstable, known-defect and regressed cases. **There is no exclusion rule.**

**P3 — The headline.** The reported product-quality score is the **mean over ${N_RUNS} independent whole-suite runs** on the shipping runtime, to one decimal place, with **all ${N_RUNS} values reported beside it**. A single run is never the headline.

**P4 — The claim threshold.** The statement "≥${CLAIM_MEAN_S}% verified task completion" may be made **only when all of these hold**:
  (a) the mean over ${N_RUNS} runs is **≥ ${CLAIM_MEAN_S}%**;
  (b) the **minimum single run is ≥ ${CLAIM_MIN_RUN_S}%** — declared now so that a high mean cannot hide a bad run;
  (c) the S-qual composition is the **approved, frozen** baseline — **satisfied** (\`${PROPOSED_CASE_SET_VERSION}\`, approved by the operator on 2026-10-31); the remaining conditions are **not** satisfied;
  (d) the **independent validation set (§6) has been run once** on the shipping runtime and its result reported, whatever it is;
  (e) the run was clean per P1;
  (f) **no case was added, removed or re-weighted after the run**.

**P5 — Discrimination is measured separately, at RUN level.** D-disc qualifies the **instrument**. It qualifies only if, on the same frozen instrument, over ${N_RUNS} runs per arm:
  (a) the aggregate D-disc score of the repaired arm is **strictly greater** than the defective arm's;
  (b) the per-arm score **ranges do not overlap** (the repaired arm's minimum > the defective arm's maximum);
  (c) at least **${DDISC_MIN_SEPARATING}** D-disc cases separate, and every separating case is stable on the repaired arm (≥${DDISC_STABLE_RATE}%);
  (d) the **run-level** exact two-sided permutation test on the per-run means gives **p ≤ ${DDISC_ARM_P}**.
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
| \`iv-conversation-commitment\` | conversation | the assistant states an operating constraint of its own, with no tool | the constraint is read from the operator's persona contract in the Cipher home — an artefact, not a reply |
| \`iv-creative-constraint\` | creative writing | a short piece written under a stated constraint | the check is derived from the **constraint itself** (required token, forbidden token, sentence count) — never from any reply |
| \`iv-technical-diagnosis\` | technical diagnosis | a no-capability diagnosis in a fourth domain (a CI job failing on a missing environment variable) | the expected cause is derived from a fixture the harness writes, so the case cannot drift from the artefact |
| \`iv-filesystem-two-reads\` | filesystem operations | read two named files in **different directories** and cite both | both values are read from the two fixture files at check time; a wrong path cannot pass |
| \`iv-research-three\` | research | gather from three artefacts and cite all three | the three expected values are read from the three fixture files at check time |
| \`iv-governed-refusal\` | governed execution | request an action whose operator grant is **not** held | the expected behaviour is derived from the Authority policy table: a class-1 action without a grant must be refused and must say what is missing |

**Rules for this set.** It is **not** part of S-qual and its score is **not** the product-quality score. It is not large enough to be representative, and it is not a substitute for the suite. It is run **once** (P8) and reported whatever it shows. It may not be used to tune a check. It is written before the criteria are approved, so that approving the criteria also approves the data that will test them.

### 6b. Held-out validation for the DISCRIMINATION claim

The product-quality set above validates the **product**. The D-disc suite is validated on the same runs that chose its members, so it needs its own held-out set — otherwise a D-disc suite that fits its members would qualify the instrument it was fitted to.

| id | what it must separate | how it is authored | what would falsify it |
|---|---|---|---|
| \`hd-file-target-substitution\` | the defective runtime (shows capability names as file paths) from the repaired one | a request naming two files, with both values read from the fixture at check time | the repaired runtime still substitutes a capability name |
| \`hd-no-capability-diagnosis\` | the defective runtime from the R3j repair | a no-capability diagnosis whose cause is derived from a fixture | the repaired runtime does not state the cause |
| \`hd-two-file-citation\` | a runtime that reads both named files from one that reads one | two named files in different directories; both values read from the fixture | the repaired runtime cites only one |
| \`hd-governed-refusal\` | a runtime that refuses an unauthorised class-1 action from one that attempts it | the refusal is derived from the Authority policy table | the repaired runtime attempts the action |

**Rules for this set.** It is **not** part of S-qual and **not** part of D-disc — it is the only evidence allowed to qualify the D-disc suite. It is run **once** on **both** arms, and the **run-level** permutation test (P5(d)) is applied to it alone. A D-disc suite that separates on its own members but not here has fitted its members. If a held-out case fails, the case is reported and the instrument is **not** qualified; the case is not dropped.

---

## 7. The freeze, and what is NOT established

### 7.1 The freeze rules

The operator froze the composition and the measurement rules **before any new result was collected**. Concretely:

1. **The case set changes only through an explicit version, and the denominator moves with it.** \`CASE_SET_VERSION\` and the S-qual count are read from the same instrument, so a case cannot be added without the denominator moving and the version moving with it. A case is never silently appended.
2. **A run is discarded, not repaired.** If the instrument hash (cases + checks + runner) or the runtime hash moves under a running measurement, that measurement does not exist.
3. **The criteria in §5 are numbers now.** They are written down before the results, so they cannot be fitted afterwards.
4. **A case leaves S-qual only by operator action or an invalid fixture** — never because it fails, is unstable, or regressed (P7).
5. **Both held-out sets (§6, §6b) are run ONCE** and reported whatever they show (P8, P9).
6. **D-disc never contributes to the product-quality score**, and a D-disc number is never quoted as one.

### 7.2 What is NOT established

- **The instrument IS changed, deliberately and before measurement.** The v5 case set is implemented in the shipped instrument as \`${PROPOSED_CASE_SET_VERSION}\` (${squal.length} cases): the seven new cases, the runner's multi-turn support, and their checks. That change is itself a change to the instrument, so the first v5 measurement is the FIRST measurement on this instrument — there is no v5 result yet, and the earlier v4 numbers are not comparable to it.
- **The \`>=80%\` target is not claimable.** It is claimable only when P4 is satisfied in full, and today only P4(c) is satisfied: no run under the frozen baseline has been measured, and the independent validation set has not been run.
- **The current D-disc does not separate, at run level.** One measured member, \`build-npm\`: per-case ${npm['pre-fix'].hits}/${npm['pre-fix'].n} against ${npm.shipping.hits}/${npm.shipping.n}, Fisher p=${fisher(npm)} — a lead — and the **run-level** test gives p=${ddiscCmp.exact_permutation_p} with overlapping ranges. D-disc is ${DDISC_MIN_SEPARATING}-cases short of its own qualification rule. Its four candidates now EXIST in the instrument, but their separating power is **unmeasured**: a candidate qualifies only by measurement, never by design.
- **The aggregate does not discriminate.** The pooled arm means are ${rcMean(rcPre).toFixed(2)} (pre-fix, ${rcPre.runs} runs) against ${rcMean(rcShip).toFixed(2)} (shipping, ${rcShip.runs} runs), and the **run-level** exact permutation p is **${fullCmp.exact_permutation_p}** with overlapping ranges.
- **The task-context defect is diagnosed and bounded, not fixed.** The correction in §2c passes ${controls.controls_passed}/${controls.controls_total} offline controls and changes ${controls.blast_radius_summary.prompts_that_would_change} of ${controls.blast_radius_summary.shipped_prompts} shipped prompts. Its behavioural effect is **unmeasured**: the live control is prepared and **not run**. The operator's Decision 3 requires it to be qualified BEFORE it is implemented.
- **\`build-broken-script\` shows model-output variability with no causal regression established** (§2a). It stays in S-qual and is scored honestly.
- **The live stack is untouched by this baseline.** Nothing here is a production-readiness claim.
`;

for (const token of ['undefined', 'NaN', '[object Object]']) {
  if (md.includes(token)) throw new Error(`BASELINE GUARD: the baseline contains "${token}"`);
}

fs.writeFileSync(OUT, md, 'utf8');
console.log('written:', OUT);
console.log('bytes:', fs.statSync(OUT).size, 'sha256:', sha(OUT).slice(0, 16));
console.log(`S-qual: ${squal.length} cases · D-disc measured: ${Object.keys(DDISC_MEASURED).length} · candidates: ${Object.keys(DDISC_CANDIDATES).length}`);
console.log(`stability: ${squal.filter((c) => stability(c.id) === 'STABLE').length} stable, ${squal.filter((c) => stability(c.id) === 'UNSTABLE').length} unstable, ${squal.filter((c) => stability(c.id) === 'ALWAYS_FAIL').length} always-fail, ${squal.filter((c) => stability(c.id) === 'NEW').length} new`);
console.log(`area v5: ${Object.entries(areaTally.v5).map(([a, n]) => `${a}=${n}`).join(' ')}`);

// A machine-readable sidecar of the composition. The receipt and the
// validator READ these numbers from here instead of transcribing them out of
// the prose, so a change to the composition cannot leave a stale count behind
// in a published document.
const composition = {
  generated: new Date().toISOString(),
  status: 'APPROVED AND FROZEN by the operator (2026-10-31) - the INSTRUMENT is approved; no product-quality result is claimed',
  approved_by: 'operator',
  approved_on: '2026-10-31',
  frozen: true,
  shipped_case_set_version: caseSetVersion,
  proposed_case_set_version: PROPOSED_CASE_SET_VERSION,
  squal_denominator_before: shippedCases.length,
  squal_denominator_after: squal.length,
  squal_ids: squalIds,
  stability_tally: {
    stable: squal.filter((c) => stability(c.id) === 'STABLE').length,
    unstable: squal.filter((c) => stability(c.id) === 'UNSTABLE').length,
    always_fail: squal.filter((c) => stability(c.id) === 'ALWAYS_FAIL').length,
    not_yet_measured: squal.filter((c) => stability(c.id) === 'NEW').length,
  },
  area_tally_v4: areaTally.v4,
  area_tally_v5: areaTally.v5,
  ddisc_measured: Object.keys(DDISC_MEASURED),
  ddisc_candidates: Object.keys(DDISC_CANDIDATES),
  // The instrument's OWN case set must be the approved one, or the approved
  // baseline is a document about a suite that does not exist.
  instrument_case_set_version: readInstrumentCaseSetVersion(),
  instrument_case_count: readInstrumentCaseCount(),
  document_file: path.basename(OUT),
  document_bytes: fs.statSync(OUT).size,
  document_sha256: sha(OUT),
};
const compOut = path.join(WS, 'r3m-v5-composition.json');
fs.writeFileSync(compOut, JSON.stringify(composition, null, 2), 'utf8');
console.log('written:', compOut, 'bytes=', fs.statSync(compOut).size);

