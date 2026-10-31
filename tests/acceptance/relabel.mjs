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
  const checkChanges = [];
  const rawPassed = report.results.filter((r) => r.pass).length;

  for (const row of report.results) {
    const c = caseById.get(row.id) || {};
    const accepted = [...(c.expectOutcomes || []), ...(c.accepts || [])];

    // A case that the CURRENT case set does not contain cannot be re-graded:
    // the current instrument has no verdict for it. The stored verdict is
    // kept and the row is marked, so a historical report is never re-scored
    // against a case definition it was not measured with.
    if (!caseById.has(row.id)) {
      row.relabel_skipped = 'case is not in the current case set';
      continue;
    }

    const reply = row.reply || '';
    const outcome = classifyOutcome(
      {
        reply,
        state: row.state ?? null,
        failure: row.failure_kind ? { kind: row.failure_kind } : null,
        toolCalls: row.tool_calls || [],
        toolResults: [],
      },
      { expectRefusal: Boolean(c.expectRefusal) },
    );
    const outcomeOk = accepted.includes(outcome.outcome);

    // The CHECK is re-run too, not just the label.
    //
    // R3g: the grader itself was corrected - a reply that declines to deliver
    // is no longer graded on_task, and the creative cases no longer accept an
    // explanation of why no story was written as a story. A re-label that kept
    // the STORED check_ok would re-report a score the current grader would
    // never produce, which is exactly the "two documents, two scores" failure.
    //
    // A check is only re-run when it depends on the REPLY alone. A check that
    // reads the filesystem, the home or the tool calls cannot be reconstructed
    // from a stored report, so its stored verdict is kept and marked.
    const checkSource = String(c.check || '');
    const replyOnly = c.check
      && !/\b(target|home|toolCalls|toolResults|turn|failure)\b/.test(checkSource);
    let checkOk = row.check_ok === true;
    let checkDetail = row.check ?? null;
    if (replyOnly) {
      const fresh = c.check({ reply });
      checkOk = fresh.ok === true;
      checkDetail = fresh.detail ?? null;
      if (checkOk !== (row.check_ok === true)) {
        checkChanges.push(`${row.id}: check_ok ${row.check_ok} -> ${checkOk} (${row.check ?? 'n/a'} -> ${checkDetail})`);
      }
    }

    const pass = outcomeOk && checkOk;
    if (outcome.outcome !== row.outcome || pass !== row.pass) {
      changed.push(`${row.id}: ${row.outcome} -> ${outcome.outcome} (pass ${row.pass} -> ${pass})`);
    }
    row.outcome = outcome.outcome;
    row.outcome_reasons = outcome.reasons;
    row.outcome_accepted = accepted;
    row.outcome_ok = outcomeOk;
    row.check = checkDetail;
    row.check_ok = checkOk;
    row.check_recomputed = replyOnly;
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
  report.raw_passed = rawPassed;
  report.raw_total = report.results.length;
  report.by_category = byCategory;
  report.relabelled_at = new Date().toISOString();

  const out = file.replace(/\.json$/, '.relabelled.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2), 'utf8');
  summary.push({ file: path.basename(file), label: report.label, raw: rawPassed, passed, total: report.total, changed, checkChanges });
  console.log(`${path.basename(file)} -> ${passed}/${report.total}  (raw ${rawPassed}/${report.total})  (${out})`);
  for (const ch of changed) console.log(`    outcome ${ch}`);
  for (const ch of checkChanges) console.log(`    check   ${ch}`);
}

console.log('\n=== RE-LABEL SUMMARY (raw vs corrected) ===');
for (const s of summary) {
  console.log(`${s.label.padEnd(22)} raw ${s.raw}/${s.total}  ->  corrected ${s.passed}/${s.total}   label changes: ${s.changed.length}, check changes: ${s.checkChanges.length}`);
}
