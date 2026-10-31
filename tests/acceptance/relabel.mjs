/**
 * RE-LABEL a stored acceptance report with the CURRENT outcome classifier.
 *
 * Why this exists: the classifier was corrected after the first live run.
 * The correction does not change any PASS/FAIL (the accepted outcomes of the
 * affected cases exclude every failure label), but it does change the LABEL a
 * failed turn carries:
 *
 *   a turn that ended with a non-limit, non-governance failure class is a
 *   DEAD END - it is not a resource limit, and it is not a correct governed
 *   refusal.
 *
 * The old classifier called such a turn "refused_governed" whenever the reply
 * contained refusal-like wording and some tool attempt had failed. That
 * reported an orchestration defect as a working governance boundary.
 *
 * Re-labelling is done OFFLINE from the stored report, so every run is graded
 * by one instrument without re-running the engine.
 *
 * LIMITATION: the stored reply is truncated to 1200 characters by the runner,
 * so a re-label can differ from the live label if a decisive phrase sits
 * beyond that cut. Every failure class line is near the head of the reply,
 * so the class-based rules are unaffected.
 *
 *   node relabel.mjs <report.json> [<report.json> ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const { classifyOutcome } = await import(pathToFileURL(path.join(here, 'outcome.mjs')).href);
const { TASK_CASES } = await import(pathToFileURL(path.join(here, 'task-completion-cases.mjs')).href);

const caseById = new Map(TASK_CASES.map((c) => [c.id, c]));
const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node relabel.mjs <report.json> [...]');
  process.exit(2);
}

const summary = [];

for (const file of files) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const changed = [];

  for (const row of report.results) {
    const c = caseById.get(row.id) || {};
    const accepted = [...(c.expectOutcomes || []), ...(c.accepts || [])];
    const outcome = classifyOutcome(
      {
        reply: row.reply || '',
        state: row.state ?? null,
        failure: row.failure_kind ? { kind: row.failure_kind } : null,
        toolCalls: row.tool_calls || [],
        toolResults: [],
      },
      { expectRefusal: Boolean(c.expectRefusal) },
    );
    const outcomeOk = accepted.includes(outcome.outcome);
    const pass = outcomeOk && row.check_ok === true;
    if (outcome.outcome !== row.outcome || pass !== row.pass) {
      changed.push(`${row.id}: ${row.outcome} -> ${outcome.outcome} (pass ${row.pass} -> ${pass})`);
    }
    row.outcome = outcome.outcome;
    row.outcome_reasons = outcome.reasons;
    row.outcome_accepted = accepted;
    row.outcome_ok = outcomeOk;
    row.pass = pass;
    row.relabelled = true;
  }

  const passed = report.results.filter((r) => r.pass).length;
  const byCategory = {};
  for (const r of report.results) {
    const c = (byCategory[r.category] ??= { total: 0, pass: 0, outcomes: {} });
    c.total += 1;
    if (r.pass) c.pass += 1;
    c.outcomes[r.outcome] = (c.outcomes[r.outcome] || 0) + 1;
  }
  report.passed = passed;
  report.total = report.results.length;
  report.by_category = byCategory;
  report.relabelled_at = new Date().toISOString();

  const out = file.replace(/\.json$/, '.relabelled.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  summary.push({ file: path.basename(file), label: report.label, passed, total: report.total, changed });
  console.log(`${path.basename(file)} -> ${passed}/${report.total}  (${out})`);
  for (const ch of changed) console.log(`    ${ch}`);
}

console.log('\n=== RE-LABEL SUMMARY ===');
for (const s of summary) {
  console.log(`${s.label.padEnd(22)} ${s.passed}/${s.total}  label changes: ${s.changed.length}`);
}
