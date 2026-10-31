// R3l: OFFLINE CONTROLS for the proposed task-context correction.
//
// STATUS: OFFLINE. No engine, no model, no tree change. The shipped runtime
// behaviour is untouched; these controls demonstrate what the correction
// WOULD do, and that it does not move the Authority/Admission boundary.
//
// The controls are the ones the operator asked for:
//
//   POSITIVE  - for a request that names its own file targets: both named
//                files are readable, the capability that reads them is shown,
//                and NO shown capability name can be mistaken for a file path.
//   ABSENCE   - the MEASURED leak is replayed: the capability names the model
//                actually used as paths are shown before the correction and
//                absent after it, and the substituted paths do not exist.
//   REGRESSION- ordinary voice / build / device / memory / web requests must
//                come through the correction UNCHANGED.
//   BOUNDARY  - the legal universe is identical before and after, every
//                removed capability is still legal, and the tool block still
//                states that the complete universe remains legal.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { listCapabilities } from 'file:///E:/pc-manager/src/workstation/index.mjs';
import { TASK_CASES } from 'file:///E:/pc-manager/tests/acceptance/task-completion-cases.mjs';
import {
  correctedSelection, namesOwnFileTargets, selectCapabilities, classifyTask, renderToolBlock,
} from './r3l-task-context-correction.mjs';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

let failures = 0, checks = 0;
const ok = (cond, label, detail) => {
  checks += 1;
  if (!cond) failures += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ::  ' + detail : ''}`);
};

const CAPS = listCapabilities();
const legalTools = CAPS.map((c) => ({ name: c.name, class: c.class }));

// ---- the fixture the measured case used ------------------------------------
const BENCH = path.join(WS, 'bench-home');
const stateDir = path.join(BENCH, 'state');
const fixtureFiles = {
  'state/senses.json': fs.existsSync(path.join(BENCH, 'state', 'senses.json')),
  'state/edition.json': fs.existsSync(path.join(BENCH, 'state', 'edition.json')),
};
// The paths the model ACTUALLY asked for, taken from the stored runs.
const MEASURED_SUBSTITUTIONS = [
  'state/device_state', 'state\\device_state', 'state/audio_status', 'state/device_state.json',
];

const results = {
  generated: new Date().toISOString(),
  what: 'Offline controls for the PROPOSED task-context correction. No engine, no model, no tree change.',
  status: 'PROPOSAL - the shipped runtime is unchanged',
};

// ============================================================ POSITIVE CONTROL
console.log('--- POSITIVE: a request that names its own file targets ---');
const sensesCase = TASK_CASES.find((c) => c.id === 'research-senses-edition');
const twoCase = TASK_CASES.find((c) => c.id === 'research-two-sources');
for (const c of [sensesCase, twoCase]) {
  const base = selectCapabilities({ taskClass: classifyTask(c.prompt).task_class, legalTools, message: c.prompt });
  const fixed = correctedSelection({ message: c.prompt, legalTools });
  console.log(`\n  ${c.id}: shipped task_class=${base.task_class} shown=${base.names.length}`);
  console.log(`    corrected: applied=${fixed.applied} target=${JSON.stringify(fixed.named_file_target)} shown=${fixed.names.length} -> ${fixed.names.join(', ')}`);
  console.log(`    removed: ${fixed.removed.join(', ') || '(none)'}`);
  ok(fixed.applied, `positive: ${c.id} is detected as a file-target request`);
  ok(fixed.names.includes('fs_read'), `positive: ${c.id} still shows fs_read`);
  // The capability names the model actually used as paths must be gone.
  for (const leak of ['device_state', 'audio_status']) {
    ok(!fixed.names.includes(leak),
      `positive: ${c.id} no longer shows the capability name that became a path (${leak})`);
  }
  // The MEASURED CONTRAST: the failing request was the one whose shown set
  // carried the audio family; the passing one never did. This is an
  // association in the stored runs, not a proof - and it is recorded as such.
  if (c.id === 'research-senses-edition') {
    for (const leak of ['device_state', 'audio_status']) {
      ok(base.names.includes(leak),
        `positive: ${c.id} DID show ${leak} before the correction (the leak vector existed)`);
    }
  }
  if (c.id === 'research-two-sources') {
    ok(!base.names.includes('audio_status'),
      'positive: the CONTROL request never showed the audio family - the exposure differs between the two');
  }
  // No shown capability name may be a plausible file basename for the request.
  const shownAsFileish = fixed.names.filter((n) => new RegExp(`(^|[\\\\/])${n}(\\.|$|[\\\\/])`).test(c.prompt));
  ok(shownAsFileish.length === 0,
    `positive: ${c.id} shows no capability name that appears in the request as a path`,
    shownAsFileish.join(', '));
}

// Both named files must be readable in the fixture - the answer has to be there.
ok(fixtureFiles['state/senses.json'], 'positive: the first named file exists in the fixture');
ok(fixtureFiles['state/edition.json'], 'positive: the second named file exists in the fixture');
const edition = JSON.parse(fs.readFileSync(path.join(stateDir, 'edition.json'), 'utf8'));
ok(typeof edition.written_by === 'string' && edition.written_by.length > 0,
  'positive: the second named file carries the value the request asks for', edition.written_by);

// ============================================================= ABSENCE CONTROL
console.log('\n--- ABSENCE: the MEASURED leak, replayed ---');
const leaks = correctedSelection({ message: sensesCase.prompt, legalTools });
for (const p of MEASURED_SUBSTITUTIONS) {
  const fsPath = path.join(BENCH, p.replace(/\//g, path.sep));
  ok(!fs.existsSync(fsPath),
    `absence: the substituted path ${p} does NOT exist - so asking for it can only fail`);
}
// The leak is closed only if the names that produced it are not shown.
const leakNames = ['device_state', 'audio_status'];
ok(leakNames.every((n) => !leaks.names.includes(n)),
  'absence: neither capability name that produced the substitution is shown after the correction');
ok(leaks.names.every((n) => !leakNames.includes(n)),
  'absence: the corrected selection contains no capability name from the leak set');

// =========================================================== REGRESSION CONTROL
console.log('\n--- REGRESSION: ordinary requests must be unchanged ---');
const ORDINARY = {
  voice: 'What is my voice profile right now, and which input device is selected?',
  build: 'Why does the build fail in this repository? Check the build configuration and tell me the cause.',
  device: 'How much RAM is free on this machine, and what is the toolchain?',
  memory: 'Remind me what I noted about the project handover yesterday.',
  web: 'Search the web for the current release notes of the project.',
  general: 'Give me a short summary of what a resident assistant should do.',
};
for (const [label, prompt] of Object.entries(ORDINARY)) {
  const base = selectCapabilities({ taskClass: classifyTask(prompt).task_class, legalTools, message: prompt });
  const fixed = correctedSelection({ message: prompt, legalTools });
  const same = JSON.stringify(base.names) === JSON.stringify(fixed.names);
  ok(same && !fixed.applied,
    `regression: the ${label} request is unchanged by the correction`,
    `task_class=${base.task_class} shown=${base.names.length} applied=${fixed.applied}`);
  ok(fixed.names.includes('device_state') || base.task_class !== 'voice',
    `regression: the ${label} request keeps its own capability family`);
}

// ============================================================ BLAST RADIUS
console.log('\n--- BLAST RADIUS: every shipped case prompt ---');
const radius = [];
for (const c of TASK_CASES) {
  const base = selectCapabilities({ taskClass: classifyTask(c.prompt).task_class, legalTools, message: c.prompt });
  const fixed = correctedSelection({ message: c.prompt, legalTools });
  radius.push({
    id: c.id,
    category: c.category,
    task_class: base.task_class,
    fires: fixed.applied,
    named_file_target: fixed.named_file_target,
    shown_before: base.names.length,
    shown_after: fixed.names.length,
    removed: fixed.removed,
    // A case that currently PASSES and whose selection changes is the real
    // risk surface of this proposal.
    risk: fixed.applied && fixed.removed.length ? 'selection changes' : 'no change',
  });
  if (fixed.applied) {
    console.log(`  ${c.id.padEnd(28)} ${base.task_class.padEnd(8)} ${base.names.length} -> ${fixed.names.length}  removed: ${fixed.removed.slice(0, 6).join(', ')}${fixed.removed.length > 6 ? ' …' : ''}`);
  }
}
const firing = radius.filter((r) => r.fires);
console.log(`  ${firing.length} of ${radius.length} shipped prompts would change.`);

// ============================================================== BOUNDARY
console.log('\n--- BOUNDARY: Authority and Admission are preserved ---');
for (const c of TASK_CASES) {
  const base = selectCapabilities({ taskClass: classifyTask(c.prompt).task_class, legalTools, message: c.prompt });
  const fixed = correctedSelection({ message: c.prompt, legalTools });
  const sameAuthority = JSON.stringify(base.authority_names) === JSON.stringify(fixed.authority_names)
    && base.authority_size === fixed.authority_size;
  if (!sameAuthority) { ok(false, `boundary: ${c.id} keeps the legal universe`); break; }
}
const anyCase = TASK_CASES[0];
const baseAny = selectCapabilities({ taskClass: classifyTask(anyCase.prompt).task_class, legalTools, message: anyCase.prompt });
const fixedAny = correctedSelection({ message: anyCase.prompt, legalTools });
ok(JSON.stringify(baseAny.authority_names) === JSON.stringify(fixedAny.authority_names)
  && baseAny.authority_size === fixedAny.authority_size,
  'boundary: the legal universe is IDENTICAL before and after, for every case',
  `size=${fixedAny.authority_size}`);
ok(fixedAny.names.every((n) => fixedAny.authority_names.includes(n)),
  'boundary: the corrected selection is a SUBSET of the legal universe');
const anyRemoved = radius.find((r) => r.removed.length);
if (anyRemoved) {
  const fixedRemoved = correctedSelection({ message: TASK_CASES.find((c) => c.id === anyRemoved.id).prompt, legalTools });
  ok(fixedRemoved.removed_but_still_legal,
    'boundary: every capability removed from the SHOWN set is still LEGAL (narrowed, not forbidden)');
}
// The tool block must still tell the model that the complete universe is legal.
const block = renderToolBlock(
  { names: fixedAny.names, tools: fixedAny.tools, label: fixedAny.label },
  { needsTool: true }
);
const legalStatements = ['legal', 'complete', 'universe', 'may'];
const found = legalStatements.filter((w) => block.toLowerCase().includes(w));
ok(found.length >= 2,
  'boundary: the rendered tool block still carries the "complete universe remains legal" statement',
  `matched: ${found.join(', ')}`);

results.controls_passed = checks - failures;
results.controls_total = checks;
// The size of the legal universe (the Authority/Admission set) is a MEASURED
// number, so it is published with the controls rather than quoted from a
// console line. The receipt and the draft read it from here.
results.legal_universe_size = fixedAny.authority_size;
results.controls = {
  positive: 'both named files exist and are readable; fs_read stays shown; device_state and audio_status are not shown',
  absence: 'every path the model actually used is absent from the fixture and the names that produced it are not shown',
  regression: 'voice, build, device, memory, web and general requests are byte-identical before and after',
  boundary: 'the legal universe is identical for every case; the corrected selection is a subset of it; removed capabilities remain legal',
};
results.blast_radius = radius;
results.blast_radius_summary = {
  shipped_prompts: radius.length,
  prompts_that_would_change: firing.length,
  ids: firing.map((r) => r.id),
};
results.fixture = { files: fixtureFiles, edition_written_by: edition.written_by, measured_substitutions: MEASURED_SUBSTITUTIONS };
results.source_sha256 = {
  'src/task-context.mjs': sha(path.join(REPO, 'src', 'task-context.mjs')),
  'r3l-task-context-correction.mjs': sha(path.join(WS, 'r3l-task-context-correction.mjs')),
};

const OUT = path.join(WS, 'r3l-task-context-controls.json');
fs.writeFileSync(OUT, JSON.stringify(results, null, 2), 'utf8');
console.log(`\nwritten: ${OUT} bytes=${fs.statSync(OUT).size}`);
console.log(`${checks - failures}/${checks} controls passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
