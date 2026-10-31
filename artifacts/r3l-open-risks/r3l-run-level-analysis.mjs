// R3l: RUN-LEVEL statistical analysis for the D-disc principal comparison.
//
// The correction: repeated case outcomes are NOT independent observations. A
// run produces many case outcomes that share one model session, one fixture
// and one instrument; pooling them across cases and runs inflates the sample
// and hides the correlation. The unit of observation for the principal
// comparison is therefore the RUN.
//
//   - the principal test compares per-RUN D-disc scores between the arms,
//     using an exact two-sided permutation test (all C(n+m, n) assignments);
//   - a per-case comparison is reported only as a per-case lead, with its own
//     run-level Fisher p (each run contributes ONE binary outcome for that
//     case, so that test is itself run-level - but it cannot stand in for the
//     suite-level comparison).
//
// This reads the STORED runs only. It produces no model turn and changes no
// tree.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const rescore = readJson(path.join(WS, 'r3k-whole-suite-rescore.json'));
const findings = readJson(path.join(WS, 'r3l-open-risk-findings.json'));
function readJson(f) { return JSON.parse(fs.readFileSync(f, 'utf8')); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const range = (xs) => `${Math.min(...xs)}..${Math.max(...xs)}`;

// Exact two-sided permutation test on the difference of means.
// Every assignment of n1 of the pooled scores to arm A is enumerated.
function exactPermutationP(a, b) {
  const pooled = [...a, ...b];
  const n = pooled.length, k = a.length;
  const obs = Math.abs(mean(a) - mean(b));
  const idx = pooled.map((_, i) => i);
  let extreme = 0, total = 0;
  const walk = (start, chosen, acc) => {
    if (chosen.length === k) {
      const sum = acc;
      const rest = pooled.reduce((s, v) => s + v, 0) - sum;
      const diff = Math.abs(sum / k - rest / (n - k));
      total += 1;
      if (diff >= obs - 1e-12) extreme += 1;
      return;
    }
    for (let i = start; i < n; i++) walk(i + 1, [...chosen, i], acc + pooled[i]);
  };
  walk(0, [], 0);
  return { p: extreme / total, permutations: total, observed: mean(a) - mean(b) };
}

// The smallest two-sided p this design can produce at all - the POWER FLOOR.
function powerFloor(n1, n2) {
  const c = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return Math.round(r); };
  return 2 / c(n1 + n2, n1);
}

// The D-disc set: cases with a MEASURED separation, where the REPAIRED arm has
// the HIGHER pass rate. The rescore already computes `separates` on exactly
// that definition (defective rate < repaired rate) and `wrongWay` for the
// opposite; membership is read from those flags, never recomputed with the
// direction flipped.
const ddiscMeasured = rescore.per_case.filter((c) => c.separates === true).map((c) => c.id);
const ddiscWrongWay = rescore.per_case.filter((c) => c.wrongWay === true).map((c) => c.id);
const ddiscCandidates = ['build-gradle-offline-deps', 'build-make-missing-target', 'fix-css-specificity', 'fs-read-two-configs'];
const excluded = ['build-broken-script', 'research-senses-edition'];

// Per-run scores over a set of case ids.
const runScore = (row, ids) => {
  const map = new Map(row.cases.map((c) => [c.id, c]));
  let pass = 0, considered = 0;
  for (const id of ids) {
    const c = map.get(id);
    if (!c || c.excluded) continue;      // an excluded case cannot score
    considered += 1;
    if (c.graded_pass) pass += 1;
  }
  return considered ? pass : null;
};

const arms = ['pre-fix', 'shipping-pre-repair', 'shipping'];
const rowsFor = (arm) => rescore.rows.filter((r) => r.arm === arm);

const analysis = {
  generated: new Date().toISOString(),
  what: 'Run-level statistical analysis of the D-disc principal comparison',
  unit_of_observation: 'the RUN. Repeated case outcomes from one run share a session, a fixture and an instrument, so they are never pooled as if they were independent observations.',
  method: 'exact two-sided permutation test on the difference of per-run means; all C(n+m, n) assignments enumerated',
  ddisc: {
    measured_members: ddiscMeasured,
    candidates_not_yet_measurable: ddiscCandidates,
    excluded_with_reason: excluded,
  },
  comparisons: [],
};

for (const [name, ids] of [
  ['full-graded-set (19 cases)', null],
  ['D-disc measured members', ddiscMeasured],
]) {
  const setIds = ids || rescore.per_case.filter((c) => !c.excluded).map((c) => c.id);
  const a = rowsFor('pre-fix').map((r) => runScore(r, setIds)).filter((x) => x !== null);
  const b = rowsFor('shipping').map((r) => runScore(r, setIds)).filter((x) => x !== null);
  if (!a.length || !b.length) continue;
  const t = exactPermutationP(a, b);
  analysis.comparisons.push({
    comparison: name,
    cases_scored: setIds.length,
    n_pre_fix: a.length,
    n_shipping: b.length,
    per_run_pre_fix: a,
    per_run_shipping: b,
    mean_pre_fix: Number(mean(a).toFixed(3)),
    mean_shipping: Number(mean(b).toFixed(3)),
    median_pre_fix: median(a),
    median_shipping: median(b),
    range_pre_fix: range(a),
    range_shipping: range(b),
    ranges_overlap: !(Math.min(...b) > Math.max(...a) || Math.min(...a) > Math.max(...b)),
    observed_difference: Number(t.observed.toFixed(3)),
    exact_permutation_p: Number(t.p.toFixed(4)),
    permutations_enumerated: t.permutations,
    power_floor_two_sided_p: Number(powerFloor(a.length, b.length).toFixed(4)),
    separates_at_run_level: t.p <= 0.05,
  });
}

// The per-case view, explicitly labelled as a PER-CASE lead that cannot
// substitute for the run-level comparison.
// The per-case view. `fisher_p` is null in the rescore when the two arms have
// the SAME pass RATE: there is no separation to test, and that is reported as
// null rather than turned into a number.
analysis.per_case_leads = rescore.per_case
  .filter((c) => c.separates === true || c.wrongWay === true)
  .map((c) => ({
    id: c.id,
    pre_fix: `${c['pre-fix'].hits}/${c['pre-fix'].n}`,
    shipping: `${c.shipping.hits}/${c.shipping.n}`,
    pre_rate: Number(c.pre_rate.toFixed(4)),
    ship_rate: Number(c.ship_rate.toFixed(4)),
    // Each run contributes ONE binary outcome for this case, so this test is
    // itself run-level - but it covers one case, so it can never stand in for
    // the suite-level comparison.
    fisher_p_two_sided: c.fisher_p === null || c.fisher_p === undefined ? null : Number(c.fisher_p.toFixed(4)),
    direction: c.wrongWay ? 'defective-arm-higher (wrong way)' : 'repaired-arm-higher',
    is_a_lead_not_a_separation: c.fisher_p === null || c.fisher_p === undefined || c.fisher_p > 0.05,
  }));
analysis.per_case_equal_rate_count = rescore.per_case.filter(
  (c) => c.separates !== true && c.wrongWay !== true).length;

analysis.practical_statement = {
  principal_comparison_now:
    'With ' + analysis.comparisons[0].n_pre_fix + ' pre-fix runs and ' + analysis.comparisons[0].n_shipping
    + ' shipping runs, the run-level exact permutation p is ' + analysis.comparisons[0].exact_permutation_p
    + ' and the per-arm score ranges overlap (' + analysis.comparisons[0].range_pre_fix + ' vs ' + analysis.comparisons[0].range_shipping + ').'
    + ' The aggregate does NOT discriminate at run level.',
  power_floor_note:
    'At ' + analysis.comparisons[0].n_pre_fix + ' vs ' + analysis.comparisons[0].n_shipping
    + ' runs the smallest two-sided p this design can produce AT ALL is ' + analysis.comparisons[0].power_floor_two_sided_p
    + ' (2/C(n+m,n)). A perfect separation could just reach p<=0.05; anything less separates nothing.'
    + ' At 10 vs 10 the floor is ' + Number(powerFloor(10, 10).toFixed(6)) + '.',
  ddisc_note:
    'The D-disc suite currently holds ' + ddiscMeasured.length + ' MEASURED member'
    + (ddiscMeasured.length === 1 ? '' : 's') + ' and ' + ddiscCandidates.length + ' candidates that do not exist in the instrument yet,'
    + ' so its run-level comparison cannot be computed until the composition is approved and implemented.',
  why_this_is_not_a_product_number:
    'A D-disc score qualifies the INSTRUMENT. It is never a product-quality number and never contributes to the 80% claim.',
};

analysis.revised_open_risk_position = {
  'build-broken-script': findings.cases['build-broken-script'].verdict,
  'research-senses-edition': findings.cases['research-senses-edition'].verdict,
};

const OUT = path.join(WS, 'r3l-run-level-analysis.json');
fs.writeFileSync(OUT, JSON.stringify(analysis, null, 2), 'utf8');
console.log('written:', OUT, 'bytes=' + fs.statSync(OUT).size, 'sha256=' + sha(OUT).slice(0, 16));
for (const c of analysis.comparisons) {
  console.log(`\n${c.comparison}`);
  console.log(`  n: pre-fix ${c.n_pre_fix} ${JSON.stringify(c.per_run_pre_fix)} | shipping ${c.n_shipping} ${JSON.stringify(c.per_run_shipping)}`);
  console.log(`  mean ${c.mean_pre_fix} vs ${c.mean_shipping} | ranges ${c.range_pre_fix} vs ${c.range_shipping} | overlap=${c.ranges_overlap}`);
  console.log(`  exact permutation p=${c.exact_permutation_p} (${c.permutations_enumerated} permutations) | power floor ${c.power_floor_two_sided_p} | separates=${c.separates_at_run_level}`);
}
console.log('\nD-disc measured members:', ddiscMeasured.join(', ') || 'none');
console.log('per-case leads:', analysis.per_case_leads.map((l) => `${l.id} ${l.pre_fix}->${l.shipping} p=${l.fisher_p_two_sided}`).join('; '));
