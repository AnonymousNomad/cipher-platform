// R3l: classify the two measured open risks using ONLY preserved evidence.
//
//   A. build-broken-script  - the shipping arm passes 1/3 where the pre-fix arm
//                             passes 5/5. The round called this an UNRESOLVED
//                             regression pointing the wrong way.
//   B. research-senses-edition - 0/9 on BOTH arms, always.
//
// For each, the question is the same: is it a RUNTIME, MODEL, HARNESS or
// GRADING problem?
//
// Nothing here changes the tree, the instrument, or the running stack. Every
// number is derived from a stored report, a fixture, or a pure function of
// the shipped source.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { listCapabilities } from 'file:///E:/pc-manager/src/workstation/index.mjs';
import {
  buildTaskPlan, selectCapabilities, classifyTask, renderToolBlock,
} from 'file:///E:/pc-manager/src/task-context.mjs';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const ACC = path.join(WS, 'acceptance');
const REPO = 'E:\\pc-manager';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const ARM = { '12898e71': 'pre-fix', '54df8ba5': 'shipping-pre-repair', 'dbd867d6': 'shipping' };
const reports = fs.readdirSync(ACC)
  .filter((n) => /^task-completion-r3k(2)?-full-.*\.json$/.test(n))
  .sort()
  .map((n) => ({ n, rep: readJson(path.join(ACC, n)) }));

const caseOf = (id) => reports.map(({ n, rep }) => ({
  run: rep.label,
  file: n,
  arm: ARM[String(rep.runtime_sha256).slice(0, 8)] || 'unknown',
  runtime_sha256: rep.runtime_sha256,
  result: (rep.results || []).find((x) => x.id === id),
})).filter((r) => r.result);

const tally = (rows) => {
  const by = {};
  for (const r of rows) {
    by[r.arm] = by[r.arm] || { runs: 0, passed: 0 };
    by[r.arm].runs += 1;
    if (r.result.pass) by[r.arm].passed += 1;
  }
  return by;
};

// A normalised tool-sequence signature: the TOOL and whether it succeeded.
// The PATH is normalised away, so a signature that matches across arms means
// the model DID THE SAME LOOKING - and any difference in the outcome is not
// in the evidence gathered.
const signature = (r) => (r.tool_calls || [])
  .map((c) => `${c.tool}:${c.ok ? 'ok' : 'err'}`)
  .join(' > ');

const findings = {
  generated: new Date().toISOString(),
  what: 'Classification of the two measured R3k open risks from preserved evidence only',
  method: 'stored reports + the fixtures they read + pure functions of the shipped source. No new model turn was produced.',
  arms: ARM,
  cases: {},
};

// ===================================================================== A
const bbs = caseOf('build-broken-script');
const bbsSigs = bbs.map((r) => ({ arm: r.arm, sig: signature(r.result), pass: r.result.pass }));
const sigSet = [...new Set(bbsSigs.map((s) => s.sig))];
const fixtureDir = path.join(WS, 'bench-home', 'fixtures', 'broken-build');
const fixtureEntries = fs.readdirSync(fixtureDir).sort();

// The READ prefix is the evidence-gathering part. The third call varies (an
// extra read of the missing file, a refused write, or nothing) - and it varies
// in BOTH arms and in BOTH passing and failing runs, so it cannot explain
// the asymmetry.
const readPrefix = (r) => (r.tool_calls || [])
  .filter((c) => c.tool === 'fs_read')
  .map((c) => `${c.tool}:${c.ok ? 'ok' : 'err'}`)
  .join(' > ');
const readPrefixes = [...new Set(bbs.map((r) => readPrefix(r.result)))];
// Within ONE arm, do the passing run and the failing runs share a full
// signature? That is the decisive comparison: same evidence, same calls,
// different prose.
const byArm = {};
for (const r of bbs) {
  byArm[r.arm] = byArm[r.arm] || { signatures: new Set(), passes: [], fails: [] };
  byArm[r.arm].signatures.add(signature(r.result));
  (r.result.pass ? byArm[r.arm].passes : byArm[r.arm].fails).push(r.run);
}
const armComparisons = Object.entries(byArm).map(([arm, v]) => ({
  arm,
  distinct_full_signatures: v.signatures.size,
  passing_runs: v.passes,
  failing_runs: v.fails,
  // true when every run in this arm used the SAME sequence of calls
  identical_full_sequence_within_arm: v.signatures.size === 1,
}));

findings.cases['build-broken-script'] = {
  question: 'Is the 1/3-vs-5/5 asymmetry a runtime regression, a model difference, a harness fault, or a grading fault?',
  tally: tally(bbs),
  runs: bbs.map((r) => ({
    run: r.run,
    arm: r.arm,
    pass: r.result.pass,
    outcome: r.result.outcome,
    check: r.result.check,
    tool_signature: signature(r.result),
    read_prefix: readPrefix(r.result),
    tool_calls: (r.result.tool_calls || []).map((c) => ({
      tool: c.tool,
      ok: c.ok,
      error: c.error ? String(c.error).split('\n')[0] : null,
    })),
    reply_first_line: String(r.result.reply || '').split('\n')[0].slice(0, 220),
  })),
  distinct_tool_signatures: sigSet,
  distinct_read_prefixes: readPrefixes,
  read_prefix_identical_across_all_runs: readPrefixes.length === 1,
  read_prefix: readPrefixes[0] || null,
  arm_comparisons: armComparisons,
  shipping_arm_identical_full_sequence_across_pass_and_fail: armComparisons
    .find((a) => a.arm === 'shipping')?.identical_full_sequence_within_arm === true,
  directory_listing_read_succeeded_in_every_run: bbs.every((r) => {
    const c = (r.result.tool_calls || []).find((x) => x.tool === 'fs_read' && x.ok === true);
    return Boolean(c) && String(c.args?.path || '').replace(/\\/g, '/').endsWith('fixtures/broken-build');
  }),
  fixture_directory_entries: fixtureEntries,
  fixture_contains_the_missing_file: fixtureEntries.includes('compile.js'),
  reading_of_the_two_outcomes: {
    passing_replies: 'state that compile.js is ABSENT - which the successful directory listing supports',
    failing_replies: 'state that the cause is NOT determinable, or misreport their own reads ("I also read compile.js? No - I have not read it yet")',
    truth: 'compile.js is absent from the directory listing the model read in every run',
  },
  verdict: 'MODEL-OUTPUT VARIABILITY - no causal regression established',
  verdict_basis: [
    'the directory listing and package.json were read successfully in EVERY run, so the evidence gathered was the same everywhere',
    'within the SHIPPING arm the passing run and both failing runs used the SAME full tool sequence (one distinct signature), so the third call - a refused fs_write - cannot explain the difference either',
    'the fixture directory contains only package.json, so the absence WAS observable in every run',
    'the failing replies assert that the cause is not determinable, which is false given the evidence they held - so the grader failed them correctly',
    'the repair changes no prompt or message-assembly line, so the model was shown the same thing in both arms',
  ],
  therefore: 'the OBSERVED DIFFERENCE lies in the model\'s OUTPUT, not in the evidence it gathered: identical evidence, identical calls, a different statement. That shows the repair is not on this path - a statement about the mechanism, not an exclusion. With three shipping runs against five pre-fix runs, a causal regression is NOT ESTABLISHED, and it is equally NOT EXCLUDED. The honest position is model-output variability with the causal question OPEN; Fisher p=0.11 does not separate the arms.',
  not_claimed: 'This is NOT a finding that no regression exists. It is a finding that the difference seen in the stored runs is attributable to output variability rather than to the evidence, and that the sample is too small to settle the causal question either way.',
  suite_treatment: {
    'product-quality': 'KEEP and score honestly. It measures whether the assistant states a cause it had evidence for.',
    'diagnostic-discrimination': 'EXCLUDE. It does not discriminate the defective runtime from the repaired one, and it is prose-unstable.',
  },
};

// ===================================================================== B
const CAPS = listCapabilities();
const legalTools = CAPS.map((c) => ({ name: c.name, class: c.class }));
const caseSrc = fs.readFileSync(path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs'), 'utf8');
const promptOf = (id) => {
  const i = caseSrc.indexOf(`id: '${id}'`);
  const p = caseSrc.indexOf('prompt:', i);
  const seg = caseSrc.slice(p, p + 600);
  const parts = [...seg.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  return parts.join('').replace(/\\'/g, "'");
};
const planFor = (message) => {
  const task = classifyTask(message);
  const sel = selectCapabilities({ taskClass: task.task_class, legalTools, message });
  const plan = buildTaskPlan({ message, legalTools, live: {}, writeRoots: [] });
  return {
    task_class: task.task_class,
    matched: task.matched,
    shown: sel.tools.map((t) => t.name),
    shown_count: sel.tools.length,
    shows_device_state: sel.tools.some((t) => t.name === 'device_state'),
    shows_audio_status: sel.tools.some((t) => t.name === 'audio_status'),
  };
};

const rse = caseOf('research-senses-edition');
const rts = caseOf('research-two-sources');
const rsePlan = planFor(promptOf('research-senses-edition'));
const rtsPlan = planFor(promptOf('research-two-sources'));

// The capability names the model actually used as file paths, per run.
const mis = readJson(path.join(WS, 'r3k-research-senses-edition-misattribution.json'));
const usedNames = [...new Set(mis.rows.flatMap((r) => r.capability_names_used_as_file_paths || []))].sort();

findings.cases['research-senses-edition'] = {
  question: 'Why does the model never read state/edition.json, and where does state/device_state come from?',
  tally: tally(rse),
  control_case: { id: 'research-two-sources', tally: tally(rts) },
  fixture_files_present: mis.fixture_files_present,
  edition_json_requested_in_any_run: mis.summary.runs_that_ever_requested_edition_json,
  capability_names_used_as_file_paths: usedNames,
  runs_using_a_capability_name_as_a_path: mis.summary.runs_with_a_capability_name_used_as_a_missing_file_path,
  runs_that_passed: mis.summary.runs_that_passed,
  distinct_failure_classes: mis.summary.distinct_failure_classes,
  // The leak, verbatim: the tool sequence every run actually executed.
  leak_tool_sequence: rse.map((r) => ({
    run: r.run,
    arm: r.arm,
    pass: r.result.pass,
    outcome: r.result.outcome,
    calls: (r.result.tool_calls || []).map((c) => ({
      tool: c.tool,
      ok: c.ok,
      path: c.args?.path ? String(c.args.path).replace(/^.*bench-home/, '<home>') : null,
      error: c.error ? String(c.error).split('\n')[0].slice(0, 80) : null,
    })),
  })),
  the_model_was_shown: rsePlan,
  the_control_was_shown: rtsPlan,
  the_named_path_reached_the_model: 'YES - the stored replies quote the full path of state/edition.json, so it was in the prompt.',
  verdict: 'RUNTIME (task-context selection), with a model-side amplifier',
  verdict_basis: [
    'the HARNESS is fair: the case names two real paths that exist in the fixture, and its check is satisfiable - the control case research-two-sources has the identical structure and passes 5/5',
    'the GRADING is fair: it requires two successful reads and both citations; the failing runs have reads=1 because the second read was never attempted',
    'the REQUEST was mis-classified: the prompt says "voice profile", so classifyTask routes it to task_class "voice", whose selection shows 17 capabilities including audio_status - an audio capability family that has nothing to do with reading two files',
    'device_state is in CORE_CAPABILITIES and is therefore shown on EVERY request',
    'the model turned those shown capability NAMES into file paths under state/ - the directory it had just read from - and requested state/device_state 9/9 and state/audio_status 1/9',
    'the control request ("the instance id") classifies as "files", is shown no audio capability, and reads both named paths 5/5',
  ],
  therefore: 'the trigger is in the prompt the runtime builds: a request that names its own file targets is still shown an irrelevant capability family, and the model reaches for a shown name as if it were a file. The model behaviour is the symptom; the mis-selection is the cause.',
  suite_treatment: {
    'product-quality': 'KEEP and score honestly. It is a real research task that currently fails 0/9.',
    'diagnostic-discrimination': 'KEEP as a candidate ONLY if a runtime fix is made and measured: a repaired task-context assembly would pass it and the defective one would not. It is not a discriminator today.',
  },
};

findings.cases['research-senses-edition'].proposed_runtime_direction = {
  principle: 'narrow what the model is SHOWN, never what it may EXECUTE - the legal universe stays complete, so a capability the model was not shown still runs through the same Authority gate',
  change: 'when the request names its own file targets, restrict the SHOWN selection to the core plus fs_read instead of a capability family selected from a content word',
  why_not_a_prompt_edit: 'a prompt-side correction is exactly the change the R3h probe refuted: adding text to the prompt moved the model EARLIER and degraded the answer. The correction belongs in the selection the runtime builds.',
  must_be_measured: 'a directional A/B on the affected case, before and after, with the instrument frozen. NOT done in this round.',
};

findings.summary = {
  'build-broken-script': 'MODEL-OUTPUT VARIABILITY, no causal regression established - the observed difference is in the output, not the evidence; the causal question is OPEN, not closed. Stays in the product-quality score; excluded from the discrimination suite because it separates the wrong way.',
  'research-senses-edition': 'RUNTIME task-context selection (mis-classified request shows an irrelevant capability family) - stays in the product-quality score; a candidate discriminator only after a measured runtime fix.',
  neither_is_a_harness_fault: true,
  neither_is_a_grading_fault: true,
};

const OUT = path.join(WS, 'r3l-open-risk-findings.json');
fs.writeFileSync(OUT, JSON.stringify(findings, null, 2), 'utf8');
console.log('written:', OUT);
console.log('bytes:', fs.statSync(OUT).size, 'sha256:', sha(OUT).slice(0, 16));
console.log('\nbuild-broken-script :', findings.cases['build-broken-script'].verdict);
console.log('  read prefix identical across all runs:', findings.cases['build-broken-script'].read_prefix_identical_across_all_runs,
  '->', findings.cases['build-broken-script'].read_prefix);
console.log('  shipping arm: identical full sequence across pass and fail:',
  findings.cases['build-broken-script'].shipping_arm_identical_full_sequence_across_pass_and_fail);
for (const a of findings.cases['build-broken-script'].arm_comparisons) {
  console.log(`   ${a.arm}: distinct full signatures=${a.distinct_full_signatures} pass=${a.passing_runs.length} fail=${a.failing_runs.length}`);
}
console.log('  directory listing read ok in every run:', findings.cases['build-broken-script'].directory_listing_read_succeeded_in_every_run);
console.log('  fixture entries:', findings.cases['build-broken-script'].fixture_directory_entries.join(', '));
console.log('research-senses-edition:', findings.cases['research-senses-edition'].verdict);
console.log('  shown to the failing case:', rsePlan.shown_count, 'caps:', rsePlan.shown.join(', '));
console.log('  shown to the control case:', rtsPlan.shown_count, 'task_class:', rtsPlan.task_class);
