/**
 * CIPHER-01 ROUTE-CLASSIFICATION REGRESSION SUITE
 *
 * Asserts the REAL routing table against a labelled fixture:
 *   - no FALSE NEGATIVE: an explicit request for an intent must reach it
 *   - no FALSE POSITIVE: an ordinary message must fall through to the model
 *
 * Run:      node --test tests/
 * Report:   set CIPHER_ROUTE_REPORT=<path> to also write a JSON report.
 *
 * The suite imports src/router.mjs for real. Importing that module is
 * side-effect free (no owner state is written on import) — verified against
 * E:\CipherHome state/memory hashes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { INTENTS, matchIntent } from '../src/router.mjs';
import { EXPLICIT, ORDINARY } from './route-cases.mjs';

const intentNames = new Set(INTENTS.map((i) => i.name));

function classify() {
  const falseNegatives = [];
  const falsePositives = [];
  const misroutes = [];

  for (const c of EXPLICIT) {
    const got = matchIntent(c.prompt);
    if (got === c.intent) continue;
    falseNegatives.push({ prompt: c.prompt, expected: c.intent, got });
    if (got && got !== c.intent) misroutes.push({ prompt: c.prompt, expected: c.intent, got });
  }

  for (const c of ORDINARY) {
    const got = matchIntent(c.prompt);
    if (got === null) continue;
    falsePositives.push({ prompt: c.prompt, expected: null, got, kind: c.kind || null });
  }

  return { falseNegatives, falsePositives, misroutes };
}

const { falseNegatives, falsePositives, misroutes } = classify();

function report() {
  const lines = [];
  lines.push(`CIPHER-01 route classification — intent table: ${INTENTS.length} intents`);
  lines.push(`EXPLICIT cases: ${EXPLICIT.length}   ORDINARY cases: ${ORDINARY.length}`);
  lines.push(`FALSE NEGATIVES (explicit request not routed): ${falseNegatives.length}`);
  lines.push(`FALSE POSITIVES (ordinary message hijacked):  ${falsePositives.length}`);
  for (const f of falsePositives) {
    lines.push(`  FP [${f.kind ?? '-'}] ${JSON.stringify(f.prompt)} -> ${f.got}`);
  }
  for (const f of falseNegatives) {
    lines.push(`  FN expected=${f.expected} got=${f.got} ${JSON.stringify(f.prompt)}`);
  }
  return lines.join('\n');
}

test('CIPHER-01: route classification', (t) => {
  t.diagnostic(report());

  const reportPath = process.env.CIPHER_ROUTE_REPORT;
  if (reportPath) {
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          generated_at: new Date().toISOString(),
          intent_count: INTENTS.length,
          explicit_cases: EXPLICIT.length,
          ordinary_cases: ORDINARY.length,
          false_negatives: falseNegatives,
          false_positives: falsePositives,
          misroutes,
        },
        null,
        2,
      ),
      'utf8',
    );
  }

  assert.equal(
    falseNegatives.length,
    0,
    `route classification: ${falseNegatives.length} false negative(s)\n${report()}`,
  );
  assert.equal(
    falsePositives.length,
    0,
    `route classification: ${falsePositives.length} false positive(s)\n${report()}`,
  );
});

test('CIPHER-01: every intent in the table has route coverage', () => {
  const covered = new Set(EXPLICIT.map((c) => c.intent));
  const uncovered = [...intentNames].filter((n) => !covered.has(n));
  assert.deepEqual(uncovered, [], `intents with no explicit route case: ${uncovered.join(', ')}`);
});

test('CIPHER-01: fixture only references intents that exist', () => {
  const unknown = EXPLICIT.map((c) => c.intent).filter((n) => !intentNames.has(n));
  assert.deepEqual([...new Set(unknown)], [], `fixture references unknown intents: ${unknown.join(', ')}`);
});

test('CIPHER-01: intent names are unique', () => {
  const seen = new Set();
  const dupes = [];
  for (const i of INTENTS) {
    if (seen.has(i.name)) dupes.push(i.name);
    seen.add(i.name);
  }
  assert.deepEqual(dupes, [], `duplicate intent names: ${dupes.join(', ')}`);
});
