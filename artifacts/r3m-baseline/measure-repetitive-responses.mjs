// R3m — MEASURE "REPETITIVE RESPONSES" FROM THE PRESERVED EVIDENCE.
//
// The operator named "repetitive responses" as a class of real assistant
// failure to close. Before anything can be fixed, the class has to be
// MEASURED - otherwise "repetitive responses" is a phrase, not a defect.
//
// Two candidate shapes are measured over every stored run:
//
//   (A) REPEATED REQUEST - the model asks for the same file twice in one
//       turn. The known instance is the task-context defect: it read
//       `state/senses.json` and then asked for `state/device_state`, then for
//       `state\device_state` - the SAME path with the other separator.
//   (B) REPEATED PROSE - the reply says the same sentence twice, or repeats
//       the operator's own wording back at them.
//
// Everything is counted from the stored reports; nothing is transcribed.
import fs from 'node:fs';
import path from 'node:path';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const ACC = path.join(WS, 'acceptance');

/** The same path, written with either separator. */
const normPath = (p) => String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();

/** A sentence, for the repeated-prose measure. */
function sentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 25);
}

const files = fs.readdirSync(ACC).filter((n) => /^task-completion-.*\.json$/.test(n)).sort();
const runs = [];
for (const name of files) {
  let report;
  try { report = JSON.parse(fs.readFileSync(path.join(ACC, name), 'utf8')); } catch { continue; }
  const results = Array.isArray(report.results) ? report.results : [];
  if (!results.length) continue;
  runs.push({ name, report, results });
}

const perRun = [];
const repeatedRequests = [];
const repeatedProse = [];
let totalTurns = 0;

for (const run of runs) {
  const runEntry = { run: run.name, turns: run.results.length, repeated_request_turns: 0, repeated_prose_turns: 0 };
  for (const row of run.results) {
    totalTurns += 1;
    const calls = Array.isArray(row.tool_calls) ? row.tool_calls : [];
    const reads = calls
      .filter((c) => c.tool === 'fs_read')
      .map((c) => normPath(c.args?.path))
      .filter(Boolean);
    const dupReads = reads.filter((p, i) => reads.indexOf(p) !== i);
    if (dupReads.length) {
      runEntry.repeated_request_turns += 1;
      repeatedRequests.push({
        run: run.name, case: row.id,
        requested: reads, repeated: [...new Set(dupReads)],
        distinct_paths_requested: new Set(reads).size,
        tool_calls: calls.length,
      });
    }
    const s = sentences(row.reply);
    const dupSentences = s.filter((x, i) => s.indexOf(x) !== i);
    if (dupSentences.length) {
      runEntry.repeated_prose_turns += 1;
      repeatedProse.push({
        run: run.name, case: row.id,
        sentences: s.length, repeated: [...new Set(dupSentences)].slice(0, 2),
      });
    }
  }
  perRun.push(runEntry);
}

const byCase = {};
for (const r of repeatedRequests) {
  byCase[r.case] = byCase[r.case] || { turns_with_repeat: 0, runs: new Set() };
  byCase[r.case].turns_with_repeat += 1;
  byCase[r.case].runs.add(r.run);
}
const byCaseList = Object.entries(byCase)
  .map(([id, v]) => ({ case: id, turns_with_repeat: v.turns_with_repeat, runs: v.runs.size }))
  .sort((a, b) => b.turns_with_repeat - a.turns_with_repeat);

const results = {
  generated: new Date().toISOString(),
  what: 'R3m: "repetitive responses" measured over the preserved run reports. Two shapes: the model asking for the same file twice in one turn, and the reply repeating a sentence.',
  source: ACC,
  runs_measured: runs.length,
  turns_measured: totalTurns,
  shape_a_repeated_request: {
    turns: repeatedRequests.length,
    cases: byCaseList,
    detail: repeatedRequests.slice(0, 40),
  },
  shape_b_repeated_prose: {
    turns: repeatedProse.length,
    detail: repeatedProse.slice(0, 40),
  },
  per_run: perRun,
  finding: repeatedRequests.length
    ? 'A repeated request IS present in the preserved evidence: the model asks for the same path twice in one turn.'
    : 'No repeated request was found in the preserved evidence.',
  honest_limitation: 'The preserved runs were collected with the PRE-FIX task-context selection, so a repetition measured here is the DEFECT, not the fix. This is a baseline count, not a score.',
};
const out = path.join(WS, 'r3m-repetitive-responses.json');
fs.writeFileSync(out, JSON.stringify(results, null, 2), 'utf8');
console.log(`runs=${results.runs_measured} turns=${results.turns_measured}`);
console.log(`repeated REQUEST turns: ${repeatedRequests.length}`);
console.log(`repeated PROSE turns:   ${repeatedProse.length}`);
for (const c of byCaseList.slice(0, 12)) console.log(`  ${c.case}: ${c.turns_with_repeat} turn(s) across ${c.runs} run(s)`);
console.log('written:', out);
