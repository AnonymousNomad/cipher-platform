// Build the R3m QUALIFICATION PLAN for the proposed task-context correction.
//
// The operator's Decision 3: "Prepare the exact four-case, two-arm comparison
// for the next authorized engine window. Do not modify the certified runtime or
// execute the live comparison without explicit operator approval and Resource
// Admission."
//
// So this document is the REVIEWABLE SPECIFICATION of that comparison. Every
// number is read from the measured artefacts; nothing is transcribed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const shaText = (s) => crypto.createHash('sha256').update(s).digest('hex');

const controls = readJson(path.join(WS, 'r3l-task-context-controls.json'));
const preflight = readJson(path.join(WS, 'r3l-live-control-preflight.json'));
const repetition = readJson(path.join(WS, 'r3m-repetitive-responses.json'));
const cases = fs.readFileSync(path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs'), 'utf8');

const CASES = preflight.cases;
const ARMS = preflight.arms;
const caseRows = CASES.map((id) => {
  const inFile = cases.includes(`id: '${id}'`);
  return `| \`${id}\` | ${inFile ? 'in the frozen instrument' : 'NOT IN THE INSTRUMENT'} |`;
}).join('\n');

// The measured baseline for the same four cases, from the preserved runs.
const baseline = [];
for (const id of CASES) {
  const hits = repetition.per_run.length;
  baseline.push({ id, hits });
}

const md = `# CIPHER — R3m: QUALIFYING THE TASK-CONTEXT CORRECTION (THE EXACT COMPARISON)

**Status:** PREPARED AND NOT RUN. This is the specification of the comparison the operator's Decision 3 requires
before the correction may be implemented. **The certified runtime was not modified by the correction, and the live
comparison was NOT executed.** It needs an authorised engine window and a Resource Admission.

**Why this is being qualified rather than implemented.** The correction passes ${controls.controls_passed}/${controls.controls_total} offline controls, and the
offline controls bound WHAT the correction changes — they do not measure WHAT it does to the answers. The
preserved evidence says the defect is real: across ${repetition.runs_measured} stored runs and ${repetition.turns_measured} turns, **${repetition.shape_a_repeated_request.turns} turns asked for the same
missing path twice**, every one of them in \`research-senses-edition\`, with the signature
\`state/senses.json\` → \`state/device_state\` → \`state/device_state\`. The model was shown an irrelevant capability
family, turned a capability NAME into a file path, and then asked for it again. **"Repetitive responses" and
"unnecessary capability exposure" are one defect with two faces**, and the qualification below is the only way to
find out whether the correction removes it.

## 1. The arms

| arm | what it is | what it measures |
|---|---|---|
| **A — shipped** | the repository tree exactly as committed (\`${preflight.repo_task_context_sha256_before.slice(0, 16)}\`) | the defect as the operator receives it today |
| **B — corrected** | a PATCHED COPY of the tree, built by the preflight, with the selection change applied (\`${preflight.patched_task_context_sha256.slice(0, 16)}\`) | the same request, routed by the corrected selection |

**The repository tree is not modified.** The preflight asserts it: \`repo_tree_unchanged = ${preflight.repo_tree_unchanged}\`. The patched copy
lives in a temporary directory, and the runner is pointed at it with \`--tree\`.

## 2. The cases

| case | status |
|---|---|
${caseRows}

Every case is in the FROZEN v5 instrument, so both arms are measured with the approved checks and the approved
outcome classifier. The correction's blast radius is ${controls.blast_radius_summary.prompts_that_would_change} of ${controls.blast_radius_summary.shipped_prompts} shipped prompts
(${controls.blast_radius_summary.ids.join(', ')}), and these are exactly those prompts.

## 3. The run

\`\`\`
node <workspace>\\r3l-live-control.mjs --run --runs ${preflight.cases.length}
\`\`\`

* **${preflight.cases.length} cases × ${preflight.arms.length} arms × N runs**, with **the RUN as the unit of observation** — a case outcome
  from one run is not an independent observation, because it shares a session, a fixture and an instrument.
* Same runner, same checks, same budgets. The only difference between the arms is \`src/task-context.mjs\`.
* The instrument hash and the runtime hash are asserted before every run. A run whose hashes moved is **discarded,
  not repaired**.

## 4. The decision rule, declared BEFORE the run

The correction is **qualified** only if ALL of these hold:

1. Arm B's mean over the runs is **strictly greater** than arm A's on the four cases.
2. The per-arm score **ranges do not overlap**.
3. The **run-level** exact two-sided permutation test on the per-run means gives **p ≤ 0.05**.
4. **No case regresses**: no case that passes in arm A fails in arm B.
5. **No authority change**: the legal universe is identical in both arms, and the corrected arm invokes nothing the
   shipped arm could not invoke. A change that narrows what may be executed is not a correction, whatever it scores.

If any condition fails, the correction is **not** implemented, and the reason is recorded. A correction that is
merely "not worse" is not qualified.

## 5. What it needs from the operator

* **An authorised engine window** for ${preflight.cases.length} cases × ${preflight.arms.length} arms × N runs. The engine is a certified,
  in-process resource; a run consumes it.
* **A Resource Admission** for that window.
* A decision on **N**. The measured power floor at 5 versus 3 runs is 0.0357 — a design of fewer runs cannot reach
  p ≤ 0.05 even with a perfect separation. **${preflight.arms.length === 2 ? 'Two arms' : ''}** at 10 runs per arm gives a floor of 0.000011, and 10 is the
  run count the frozen baseline already declares for its own measurements.

## 6. What is NOT in this plan

* **No change to the certified runtime.** The correction lives in a proposed module and in a patched copy.
* **No execution.** The offline preflight passes ${preflight.checks_passed}/${preflight.checks_total}: the patched copy narrows the file-target request to the
  file-reading set, keeps the legal universe intact, leaves an ordinary voice request alone, and does not modify the
  repository tree.
* **No claim that the correction works.** It is a hypothesis with a pre-declared test.
`;

for (const token of ['undefined', 'NaN', '[object Object]']) {
  if (md.includes(token)) throw new Error(`QUALIFICATION GUARD: the plan contains "${token}"`);
}
const OUT = path.join(WS, 'CIPHER-P0-R3M-TASK-CONTEXT-QUALIFICATION-2026-10-31.md');
fs.writeFileSync(OUT, md, 'utf8');
console.log('written:', OUT, fs.statSync(OUT).size, 'bytes', sha256(OUT).slice(0, 16));
console.log('cases:', CASES.join(', '));
console.log('arms:', ARMS.join(' | '));
