// Validate the R3l v5 DRAFT and the R3k receipt.
//
// A placeholder scan alone is not a validation: it catches `undefined` but not
// a number that is present, plausible, and WRONG. This script re-derives every
// figure the draft states from the measured rescore, the measured open-risk
// findings, and the shipped case file, and compares.
//
// It also LOCKS the operator's structural correction: the draft must keep two
// separate suites, must keep failing cases in the product-quality denominator,
// and must NOT reintroduce the old "move the failing cases out of the
// headline" structure.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const readText = (f) => fs.readFileSync(f, 'utf8');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const DRAFT = path.join(WS, 'CIPHER-P0-R3L-V5-SUITE-DRAFT-2026-10-31.md');
const RECEIPT = path.join(WS, 'CIPHER-P0-R3K-DISCRIMINATION-2026-10-31.md');
const rescore = readJson(path.join(WS, 'r3k-whole-suite-rescore.json'));
const findings = readJson(path.join(WS, 'r3l-open-risk-findings.json'));

let failures = 0;
let checks = 0;
const ok = (cond, label, detail) => {
  checks += 1;
  if (!cond) failures += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ::  ' + detail : ''}`);
};

// ---------------------------------------------------------------- placeholder
const PLACEHOLDERS = ['undefined', 'NaN', 'Infinity', '[object', 'null,', '=null', '/undefined'];
for (const [name, file] of [['draft', DRAFT], ['receipt', RECEIPT]]) {
  const md = readText(file);
  const hits = PLACEHOLDERS.filter((p) => md.includes(p));
  ok(hits.length === 0, `${name}: no placeholder token`, hits.join(', '));
}

// ------------------------------------------------------- the shipped case set
const caseSrc = readText(path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs'));
const caseSetVersion = (caseSrc.match(/CASE_SET_VERSION\s*=\s*'([^']+)'/) || [])[1];
const areasBlock = caseSrc.slice(caseSrc.indexOf('export const GOAL_AREAS = {'));
const areaMap = new Map();
for (const m of areasBlock.matchAll(/^\s{2}([a-z_]+):\s*\[([\s\S]*?)\]/gm)) {
  areaMap.set(m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]));
}
const shippedCases = [...areaMap.values()].flat();
const areaOf = (id) => [...areaMap.entries()].find(([, ids]) => ids.includes(id))?.[0] || 'unknown';

const md = readText(DRAFT);
ok(md.includes(`case set \`${caseSetVersion}\``), 'draft: quotes the shipped CASE_SET_VERSION', caseSetVersion);

// ------------------------------------------- LOCK 1: the two-suite structure
ok(/S-qual/.test(md) && /D-disc/.test(md), 'draft: defines both suites (S-qual, D-disc)');
ok(/never contributes/i.test(md), 'draft: states that D-disc never contributes to the product score');
ok(/never quoted/i.test(md) || /never a product-quality number/i.test(md),
  'draft: states that a D-disc number is never a product-quality number');
ok(!/Cases to KEEP unchanged/.test(md), 'draft: the old "KEEP unchanged" section is gone');
ok(!/MOVE to the stability report/i.test(md), 'draft: the old "move failing cases out" section is gone');
ok(/no exclusion rule/i.test(md), 'draft: states that the product-quality denominator has no exclusion rule');
ok(/operator/i.test(md) && /removes it/i.test(md), 'draft: states that only the operator may remove a case');

// ------------------------------------------------ LOCK 2: every case is in
const squalTable = (md.split('### 3a.')[1] || '').split('### 3b.')[0] || '';
const squalRows = [...squalTable.matchAll(/^\| `([a-z0-9-]+)` \| ([a-z ]+) \| ([^|]+) \| ([^|]+) \| ([A-Z_]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
ok(squalRows.length > 0, 'draft: the S-qual composition table is present', `rows=${squalRows.length}`);

// The S-qual set is every shipped case plus the proposed additions. A failing
// case MUST still be present - that is the whole point of the correction.
const addedIds = [...squalRows.map((r) => r[1])].filter((id) => !shippedCases.includes(id));
const expectedSqual = [...shippedCases, ...addedIds];
ok(squalRows.length === expectedSqual.length,
  'draft: the S-qual table has one row per case', `rows=${squalRows.length}`);
for (const id of shippedCases) {
  ok(squalRows.some((r) => r[1] === id), `draft: shipped case ${id} is in S-qual`);
}
for (const id of ['build-broken-script', 'research-senses-edition']) {
  ok(squalRows.some((r) => r[1] === id),
    `draft: the failing case ${id} is STILL in the product-quality suite`);
}

// The per-case rate and stability must be the measured ones.
const rcCase = (id) => rescore.per_case.find((c) => c.id === id);
for (const r of squalRows) {
  const [, id, , , rate, stab] = r;
  const c = rcCase(id);
  const expectRate = c ? `${c.shipping.hits}/${c.shipping.n}` : 'not yet measured';
  ok(rate.trim() === expectRate,
    `draft: ${id} rate is the measured shipping rate`, `${rate.trim()} vs ${expectRate}`);
  const expectStab = !c
    ? (rescore.excluded_cases.find((e) => e.id === id)?.passes_in_every_stored_run === true ? 'STABLE' : 'NEW')
    : c.shipping.hits === 0 ? 'ALWAYS_FAIL'
      : c.shipping.hits === c.shipping.n ? 'STABLE' : 'UNSTABLE';
  ok(stab.trim() === expectStab, `draft: ${id} stability annotation is derived`, `${stab.trim()} vs ${expectStab}`);
  ok(r[2].trim() === areaOf(id).replace(/_/g, ' ') || addedIds.includes(id),
    `draft: ${id} area is the shipped mapping`, r[2].trim());
}

// ------------------------------------------------------------- area balance
const areaTable = (md.split('### 3b.')[1] || '').split('### 3c.')[0] || '';
const areaRows = [...areaTable.matchAll(/^\| ([a-z ]+) \| (\d+) \| (\d+) \| ([+-]\d+) \|$/gm)];
ok(areaRows.length === areaMap.size, 'draft: one area row per shipped goal area', `${areaRows.length} vs ${areaMap.size}`);
let sumV4 = 0, sumV5 = 0;
for (const r of areaRows) {
  const [, name, v4, v5] = r;
  const key = name.replace(/ /g, '_');
  const ids = areaMap.get(key) || [];
  const arriving = addedIds.filter((id) => {
    const row = squalRows.find((x) => x[1] === id);
    return row && row[2].trim() === name;
  }).length;
  ok(Number(v4) === ids.length, `draft: area ${key} v4 count is the shipped mapping`, `${v4} vs ${ids.length}`);
  ok(Number(v5) === ids.length + arriving, `draft: area ${key} v5 count is v4 + arriving`, `${v5} vs ${ids.length + arriving}`);
  sumV4 += Number(v4); sumV5 += Number(v5);
}
ok(sumV4 === shippedCases.length, 'draft: the v4 area tally sums to the shipped case count', `${sumV4} vs ${shippedCases.length}`);
ok(sumV5 === squalRows.length, 'draft: the v5 area tally sums to the S-qual count', `${sumV5} vs ${squalRows.length}`);

// ---------------------------------------------------------- the D-disc table
const ddisc = (md.split('### 4a.')[1] || '').split('### 4b.')[0] || '';
const ddiscRows = [...ddisc.matchAll(/^\| `([a-z0-9-]+)` \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
for (const id of ['build-npm']) {
  const row = ddiscRows.find((r) => r[1] === id);
  ok(!!row, `D-disc: ${id} is listed`);
  if (row) {
    const c = rcCase(id);
    ok(row[2].trim() === `${c['pre-fix'].hits}/${c['pre-fix'].n}`, `D-disc: ${id} defective rate is measured`, row[2].trim());
    ok(row[3].trim() === `${c.shipping.hits}/${c.shipping.n}`, `D-disc: ${id} repaired rate is measured`, row[3].trim());
    ok(row[4].trim() === c.fisher_p.toFixed(2), `D-disc: ${id} Fisher p is measured`, row[4].trim());
  }
}
for (const id of ['build-broken-script', 'research-senses-edition']) {
  const row = ddiscRows.find((r) => r[1] === id);
  ok(!!row, `D-disc: the excluded case ${id} is listed WITH its reason`);
  ok(!!row && /excluded/i.test(row[5]), `D-disc: ${id} is marked excluded`, row ? row[5].trim() : '');
}

// The cases excluded from D-disc must still be in S-qual.
for (const id of ['build-broken-script', 'research-senses-edition']) {
  ok(squalRows.some((r) => r[1] === id), `draft: ${id} is excluded from D-disc but KEPT in S-qual`);
}

// --------------------------------------------------- the predeclared criteria
ok(/## 5\. PRE-DECLARED/.test(md), 'draft: has a PRE-DECLARED criteria section');
for (const [label, re] of [
  ['the claim threshold', /80\.0%/],
  ['the minimum-run floor', /70\.0%/],
  ['the run count', /10 independent whole-suite runs|over 10 runs|10 runs/],
  ['the separating-case count', /at least \*\*3\*\* D-disc cases|at least 3 D-disc cases/],
  ['the per-case stability rate', /90%/],
  ['the arm-level p', /0\.05/],
  ['the instrument freeze', /Instrument freeze/],
  ['the no-exclusion rule', /no exclusion rule/i],
  ['the removal rule', /Removing a case requires a recorded reason/],
  ['the one-shot validation rule', /run \*\*once\*\*/],
]) {
  ok(re.test(md), `draft: predeclares ${label}`);
}

// -------------------------------------------------- the independent validation
ok(/## 6\. Independent validation data/.test(md), 'draft: has an independent validation section');
const ivSection = (md.split('## 6.')[1] || '').split('## 7.')[0] || '';
const ivRows = [...ivSection.matchAll(/^\| `(iv-[a-z-]+)` \| ([a-z ]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
ok(ivRows.length >= 6, 'draft: the independent validation set has at least 6 cases', `rows=${ivRows.length}`);
const ivAreas = new Set(ivRows.map((r) => r[2].trim()));
ok(ivAreas.size === ivRows.length, 'draft: each independent validation case covers a different area',
  [...ivAreas].join(', '));
for (const a of areaMap.keys()) {
  ok(ivAreas.has(a.replace(/_/g, ' ')), `draft: the independent validation set covers ${a}`);
}
for (const id of ivRows.map((r) => r[1])) {
  ok(!squalRows.some((r) => r[1] === id), `draft: the held-out case ${id} is NOT in S-qual`);
}
ok(/not\s+part of S-qual/i.test(ivSection.replace(/\*/g, ' ')),
  'draft: the validation set is stated as outside S-qual');

// ------------------------------- the open-risk verdicts must match the findings
const bbs = findings.cases['build-broken-script'];
const rse = findings.cases['research-senses-edition'];
ok(md.includes('**Verdict: MODEL-OUTPUT VARIABILITY — no causal regression established.**'),
  'draft: states the build-broken-script verdict as model-output variability with no causal regression established');
ok(md.includes('**Verdict: RUNTIME (task-context selection), with a model-side amplifier.**'),
  'draft: states the research-senses-edition verdict as a task-context selection defect');
// The definitive "no regression" claim must be GONE. The mechanism evidence
// stays; the causal exclusion must not.
ok(!/It is not a regression/i.test(md), 'draft: no longer declares "it is not a regression"');
ok(!/is not a shipping regression/i.test(md), 'draft: no longer declares "not a shipping regression"');
ok(/not established/i.test(md) && /not excluded|equally \*\*not excluded\*\*/i.test(md),
  'draft: states the causal question is open, not closed');
ok(md.includes(String(bbs.arm_comparisons.find((a) => a.arm === 'shipping').distinct_full_signatures)),
  'draft: quotes the measured distinct-signature count for the shipping arm');
ok(md.includes(`${rse.edition_json_requested_in_any_run}** runs`) || md.includes(`**${rse.edition_json_requested_in_any_run}** runs`),
  'draft: quotes the measured number of runs that requested edition.json');
ok(md.includes(rse.the_model_was_shown.task_class), 'draft: quotes the measured task class of the failing case');
ok(md.includes(rse.the_control_was_shown.task_class), 'draft: quotes the measured task class of the control case');
// The leak must be quoted from the measured tool sequence, not described.
const leakRun = (rse.leak_tool_sequence || [])[0];
if (leakRun) {
  ok(leakRun.calls.some((c) => c.path && c.path.includes('device_state')),
    'draft: the leak sequence is present in the measured findings');
  ok(md.includes('never attempted'), 'draft: states that the named file was never attempted');
}

// ---------------------------------------- the pooled numbers the draft quotes
const rcPre = rescore.by_arm['pre-fix'];
const rcShip = rescore.by_arm['shipping'];
const meanPre = (rcPre.graded_total_passes / rcPre.graded_scores.length).toFixed(2);
const meanShip = (rcShip.graded_total_passes / rcShip.graded_scores.length).toFixed(2);
ok(md.includes(`${meanPre}`) && md.includes(`${meanShip}`), 'draft: quotes the pooled arm means', `${meanPre} / ${meanShip}`);
ok(new RegExp(`${rescore.rows.length} stored runs`).test(md), 'draft: quotes the pooled run count');
ok(md.includes('DRAFT FOR OPERATOR APPROVAL'), 'draft: is still marked DRAFT');
ok(md.includes('Nothing in the instrument has been changed'), 'draft: states the instrument is unchanged');

// --------------------------------------------------------------- receipt check
const receipt = readText(RECEIPT);
ok(receipt.includes('r3k-whole-suite-rescore.json') || receipt.includes('pooled'),
  'receipt: cites the pooled re-score');
ok(!receipt.includes('auto-selected as "not authorised"'),
  'receipt: does not misstate the auto-selected engine answer',
  'the engine answer auto-selected "authorise both", not "not authorised"');
ok(receipt.includes('auto-selected') && receipt.includes('authorise a bounded window for both R2 and R4'),
  'receipt: records that the answers were auto-selected and states the affirmative engine answer');
ok(receipt.includes(meanPre) && receipt.includes(meanShip),
  'receipt: quotes the pooled arm means from the rescore', `${meanPre} / ${meanShip}`);
ok(receipt.includes(rcPre.graded_scores.join(', ')) && receipt.includes(rcShip.graded_scores.join(', ')),
  'receipt: quotes the pooled per-run scores from the rescore');
for (const id of ['build-npm', 'build-broken-script']) {
  const c = rescore.per_case.find((x) => x.id === id);
  ok(receipt.includes(c.fisher_p.toFixed(2)), `receipt: quotes the measured Fisher p for ${id}`, c.fisher_p.toFixed(2));
}
const selfSha = sha(path.join(WS, 'validate-r3l-docs.mjs'));
ok(receipt.includes(selfSha), 'receipt: the artefact table lists the CURRENT bytes of this validator', selfSha.slice(0, 16));
const gateSha = sha(path.join(WS, 'acceptance', 'r5-test-results.json'));
ok(receipt.includes(gateSha), 'receipt: the artefact table lists the CURRENT bytes of the gate result', gateSha.slice(0, 16));

// ------------------------------------------------- LOCK 3: the R3l corrections
// The receipt is a PUBLISHED document. The operator required three corrections
// to be carried by it as well as by the draft, and these checks make each one
// unregressable: the reclassification, the run-level principal comparison, and
// the proposed-but-not-applied task-context correction.
const runLevel = readJson(path.join(WS, 'r3l-run-level-analysis.json'));
const controls = readJson(path.join(WS, 'r3l-task-context-controls.json'));
const composition = readJson(path.join(WS, 'r3l-v5-composition.json'));
const preflight = readJson(path.join(WS, 'r3l-live-control-preflight.json'));

const bbsVerdict = findings.cases['build-broken-script'].verdict;
ok(receipt.includes(bbsVerdict),
  'receipt: states the build-broken-script verdict as model-output variability with no causal regression established',
  bbsVerdict);
ok(!/the repair is not the cause/i.test(receipt),
  'receipt: no longer claims the repair is not the cause (a causal exclusion the evidence does not support)');
ok(/no causal regression is established either way/i.test(receipt),
  'receipt: states that no causal regression is established either way');
ok(/causal question is OPEN/i.test(receipt),
  'receipt: states the causal question is open, not closed');

for (const c of runLevel.comparisons) {
  const pText = c.exact_permutation_p === 1 ? '1.0' : c.exact_permutation_p.toFixed(4);
  ok(receipt.includes(pText),
    `receipt: quotes the run-level exact permutation p for ${c.comparison}`, pText);
}
ok(/unit of observation is the RUN/i.test(receipt),
  'receipt: states that the unit of observation is the RUN');
ok(/LEADS, not separations/i.test(receipt),
  'receipt: labels the per-case Fisher p as a lead, not a separation');
ok(receipt.includes(String(runLevel.ddisc.measured_members.length)),
  'receipt: states how many D-disc members are measured');

ok(receipt.includes(`${controls.controls_passed}/${controls.controls_total}`),
  'receipt: quotes the measured control count',
  `${controls.controls_passed}/${controls.controls_total}`);
ok(receipt.includes(String(controls.blast_radius_summary.prompts_that_would_change))
  && receipt.includes(String(controls.blast_radius_summary.shipped_prompts)),
  'receipt: quotes the measured blast radius',
  `${controls.blast_radius_summary.prompts_that_would_change}/${controls.blast_radius_summary.shipped_prompts}`);
ok(receipt.includes(String(controls.legal_universe_size)),
  'receipt: quotes the measured legal-universe size', String(controls.legal_universe_size));
ok(/NOT executed/i.test(receipt) && /authorised engine window|authorized engine window/i.test(receipt),
  'receipt: states the live control is prepared and was NOT executed');
ok(!fs.existsSync(path.join(WS, 'r3l-live-control-results.json')),
  'live control: no live run artefact exists, so "not executed" is true');
ok(preflight.live_run_executed === false && preflight.repo_tree_unchanged === true,
  'live control: the offline preflight ran no live turn and left the repo tree unchanged');
ok(receipt.includes(`${preflight.checks_passed}/${preflight.checks_total}`),
  'receipt: quotes the measured preflight check count',
  `${preflight.checks_passed}/${preflight.checks_total}`);

ok(receipt.includes(composition.proposed_case_set_version),
  'receipt: quotes the proposed case set version', composition.proposed_case_set_version);
ok(receipt.includes(`S-qual of ${composition.squal_denominator_after} cases`),
  'receipt: quotes the proposed S-qual denominator', String(composition.squal_denominator_after));
ok(/remains a DRAFT/i.test(receipt),
  'receipt: states that the composition remains a DRAFT');

// The sidecar must describe the draft that actually exists.
ok(composition.draft_sha256 === sha(DRAFT),
  'composition: the sidecar names the CURRENT bytes of the draft', composition.draft_sha256.slice(0, 16));

// The receipt's artefact table must name the CURRENT bytes of every R3l
// artefact it rests on - the same staleness class this round already caught
// once, in the other direction.
for (const name of ['r3l-open-risk-findings.json', 'r3l-run-level-analysis.json',
  'r3l-task-context-controls.json', 'r3l-v5-composition.json', 'r3l-live-control-preflight.json']) {
  const h = sha(path.join(WS, name));
  ok(receipt.includes(h), `receipt: the artefact table lists the CURRENT bytes of ${name}`, h.slice(0, 16));
}

console.log(`\n${checks - failures}/${checks} checks passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
