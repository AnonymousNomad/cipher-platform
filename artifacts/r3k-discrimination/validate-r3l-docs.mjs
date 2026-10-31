// Validate the R3l v5 draft and the R3k receipt.
//
// A placeholder scan alone is not a validation: it catches `undefined` but not
// a number that is present, plausible, and WRONG. This script re-derives every
// figure the draft states from the measured rescore JSON and the shipped case
// file, and compares.
//
// Rule applied: every published number must be derivable from a measured
// artefact. A figure that cannot be re-derived is a transcription, and a
// transcription is a claim without evidence.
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

let failures = 0;
let checks = 0;
const ok = (cond, label, detail) => {
  checks += 1;
  if (!cond) failures += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ::  ' + detail : ''}`);
};

// ---------------------------------------------------------------- placeholder
// Case-SENSITIVE, and the token list is specific. `null` alone would match
// legitimate prose ("null device"), so it is only a failure inside a value
// position - which the table checks below cover explicitly.
const PLACEHOLDERS = ['undefined', 'NaN', 'Infinity', '[object', 'null,', '=null', '/undefined'];
for (const [name, file] of [['draft', DRAFT], ['receipt', RECEIPT]]) {
  const md = readText(file);
  const hits = PLACEHOLDERS.filter((p) => md.includes(p));
  ok(hits.length === 0, `${name}: no placeholder token`, hits.join(', '));
}

// ------------------------------------------------------- draft: per-case table
const md = readText(DRAFT);
const tableRe = /^\| `([a-z0-9-]+)` \| (\d+)\/(\d+) \| (\d+)\/(\d+) \| ([^|]+) \| ([^|]+) \|$/gm;
const rows = [...md.matchAll(tableRe)];
ok(rows.length === rescore.per_case.length,
  'draft: per-case table row count equals the rescore case count',
  `table=${rows.length} rescore=${rescore.per_case.length}`);

for (const r of rows) {
  const [, id, p, pn, s, sn] = r;
  const c = rescore.per_case.find((x) => x.id === id);
  if (!c) { ok(false, `draft: table row ${id} exists in the rescore`); continue; }
  const okRow = Number(p) === c['pre-fix'].hits && Number(pn) === c['pre-fix'].n
    && Number(s) === c.shipping.hits && Number(sn) === c.shipping.n;
  ok(okRow, `draft: table row ${id} matches the measured counts`,
    `draft=${p}/${pn} ${s}/${sn} measured=${c['pre-fix'].hits}/${c['pre-fix'].n} ${c.shipping.hits}/${c.shipping.n}`);
}

// The rate delta the draft quotes must be the arithmetic consequence of the
// counts it quotes.
const movers = rescore.per_case.filter((c) => c.separates || c.wrongWay);
const deltaText = movers
  .map((c) => {
    const d = c.shipping.hits / c.shipping.n - c['pre-fix'].hits / c['pre-fix'].n;
    return `\`${c.id}\` ${d >= 0 ? '+' : ''}${d.toFixed(2)}`;
  })
  .join(' and ');
ok(md.includes(deltaText), 'draft: quoted per-case rate deltas are derivable from the counts', deltaText);

// --------------------------------------------- draft: the keep list and totals
const caseSrc = readText(path.join(REPO, 'tests', 'acceptance', 'task-completion-cases.mjs'));
const areasBlock = caseSrc.slice(caseSrc.indexOf('export const GOAL_AREAS = {'));
const areaMap = new Map();
for (const m of areasBlock.matchAll(/^\s{2}([a-z_]+):\s*\[([\s\S]*?)\]/gm)) {
  areaMap.set(m[1], [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]));
}
const shippedCases = [...areaMap.values()].flat();
const caseSetVersion = (caseSrc.match(/CASE_SET_VERSION\s*=\s*'([^']+)'/) || [])[1];
ok(md.includes(`case set \`${caseSetVersion}\``), 'draft: quotes the shipped CASE_SET_VERSION', caseSetVersion);

const keepSection = md.split('### 4a.')[1]?.split('### 4b.')[0] || '';
const keepIds = [...keepSection.matchAll(/^- `([a-z0-9-]+)`$/gm)].map((m) => m[1]);
const departingIds = rescore.per_case.filter((c) => c.shipping.hits !== c.shipping.n).map((c) => c.id);
const excludedIds = rescore.excluded_cases.filter((e) => e.passes_in_every_stored_run).map((e) => e.id);

const expectedKeep = shippedCases.filter((id) => !departingIds.includes(id)).sort();
ok(JSON.stringify(keepIds) === JSON.stringify(expectedKeep),
  'draft: the KEEP list is exactly the shipped suite minus the departing cases',
  `keep=${keepIds.length} expected=${expectedKeep.length} missing=${expectedKeep.filter((x) => !keepIds.includes(x)).join(',')} extra=${keepIds.filter((x) => !expectedKeep.includes(x)).join(',')}`);

// Every shipped case must be accounted for: kept, departing, or proposed.
const proposedIds = [...(md.split('### 4c.')[1]?.split('### 4d.')[0] || '').matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]);
const accounted = new Set([...keepIds, ...departingIds, ...proposedIds]);
const unaccounted = shippedCases.filter((id) => !accounted.has(id));
ok(unaccounted.length === 0, 'draft: every shipped v4 case is accounted for (kept, departing, or proposed)',
  unaccounted.join(', '));

// The totals sentence must match the lists it summarises.
const totalsRe = /That is (\d+) stable cases \+ (\d+) defect detectors \+ (\d+) new = (\d+) cases in the suite, of which (\d+) sit in the headline/;
const tm = md.match(totalsRe);
ok(!!tm, 'draft: the totals sentence is present');
if (tm) {
  const [, a, b, cN, d, e] = tm.map(Number);
  ok(a === keepIds.length, 'draft: "stable cases" equals the KEEP list length', `${a} vs ${keepIds.length}`);
  ok(b === departingIds.length, 'draft: "defect detectors" equals the departing count', `${b} vs ${departingIds.length}`);
  ok(cN === proposedIds.length, 'draft: "new" equals the proposed-case count', `${cN} vs ${proposedIds.length}`);
  ok(d === a + b + cN, 'draft: the total is the arithmetic sum of its three parts', `${d} vs ${a + b + cN}`);
  ok(e === a + cN, 'draft: the headline count is stable + new', `${e} vs ${a + cN}`);
}

// ------------------------------------------------- draft: the area tally table
// The table is scoped by its own header. An unscoped row regex also matches the
// `| runs | 5 | 3 |` row of the pooled table in section 1 - a validator that
// cannot tell the two tables apart reports failures that are not in the
// document.
const areaTableBlock = (md.split('| area | v4 | v5 proposed headline |')[1] || '').split('\n').slice(1);
const areaRows = [...areaTableBlock.join('\n').matchAll(/^\| ([a-z ]+) \| (\d+) \| (\d+) \|$/gm)];
const areaNames = [...areaMap.keys()];
ok(areaRows.length === areaNames.length, 'draft: one area row per shipped goal area',
  `${areaRows.length} vs ${areaNames.length}`);
let areaSumV4 = 0, areaSumV5 = 0;
for (const r of areaRows) {
  const [, name, v4, v5] = r;
  const key = name.replace(/ /g, '_');
  const ids = areaMap.get(key) || [];
  const leaving = departingIds.filter((d) => ids.includes(d)).length;
  const arriving = proposedIds.filter((p) => {
    const row = (md.split('### 4c.')[1] || '').split('\n').find((l) => l.startsWith(`| \`${p}\` |`));
    return row && row.includes(`| ${key} |`);
  }).length;
  const expectV4 = ids.length;
  const expectV5 = expectV4 - leaving + arriving;
  ok(Number(v4) === expectV4, `draft: area ${key} v4 count is the shipped mapping`, `${v4} vs ${expectV4}`);
  ok(Number(v5) === expectV5, `draft: area ${key} v5 count is v4 minus departing plus arriving`, `${v5} vs ${expectV5}`);
  areaSumV4 += Number(v4);
  areaSumV5 += Number(v5);
}
ok(areaSumV4 === shippedCases.length, 'draft: the v4 area tally sums to the shipped case count',
  `${areaSumV4} vs ${shippedCases.length}`);
ok(areaSumV5 === keepIds.length + proposedIds.length, 'draft: the v5 area tally sums to the headline count',
  `${areaSumV5} vs ${keepIds.length + proposedIds.length}`);

// --------------------------------------- draft: the aggregate claims it states
const rcPre = rescore.by_arm['pre-fix'];
const rcShip = rescore.by_arm['shipping'];
ok(md.includes(`| runs | ${rcPre.runs} | ${rcShip.runs} |`), 'draft: pooled run counts match the rescore',
  `${rcPre.runs} / ${rcShip.runs}`);
const meanPre = (rcPre.graded_total_passes / rcPre.graded_scores.length).toFixed(2);
const meanShip = (rcShip.graded_total_passes / rcShip.graded_scores.length).toFixed(2);
ok(md.includes(`| mean | ${meanPre} | ${meanShip} |`), 'draft: pooled means match the rescore',
  `${meanPre} / ${meanShip}`);
ok(md.includes(rcPre.graded_scores.join(', ')) && md.includes(rcShip.graded_scores.join(', ')),
  'draft: pooled per-run scores match the rescore');

// The rescore delta claim: 3 moved to pass, 0 moved to fail.
ok(rescore.delta.moved_to_fail === 0, 'rescore: no stored reply moved FAIL on re-grade',
  `moved_to_fail=${rescore.delta.moved_to_fail}`);
console.log(`\nrescore delta: ${rescore.delta.moved_to_pass} FAIL->PASS, ${rescore.delta.moved_to_fail} PASS->FAIL over ${rescore.rows.length} runs`);

// --------------------------------------------------------------- receipt check
const receipt = readText(RECEIPT);
ok(receipt.includes('r3k-whole-suite-rescore.json') || receipt.includes('pooled'),
  'receipt: cites the pooled re-score');

// The questionnaire record: the 60s timeout expired with no answer, so the
// RECOMMENDED option was selected automatically. The engine question
// auto-selected "authorise a bounded window for both R2 and R4" - an
// AFFIRMATIVE answer - and the window was withheld because an auto-selected
// answer cannot carry a safety-sensitive action.
//
// A receipt that says the engine window was auto-selected as "not authorised"
// states the OPPOSITE of what happened: it implies the operator declined,
// when in fact an affirmative auto-select was deliberately not acted on. That
// hides a safety hold that was actually exercised, so it is locked here.
ok(!receipt.includes('auto-selected as "not authorised"'),
  'receipt: does not misstate the auto-selected engine answer',
  'the engine answer auto-selected "authorise both", not "not authorised"');
ok(receipt.includes('auto-selected') && /auto-selected/i.test(receipt),
  'receipt: records that the answers were auto-selected');
ok(receipt.includes('authorise a bounded window for both R2 and R4'),
  'receipt: states the affirmative auto-selected engine answer');

// The pooled figures the receipt quotes must be the ones in the rescore.
const receiptPreMean = (rcPre.graded_total_passes / rcPre.graded_scores.length).toFixed(2);
const receiptShipMean = (rcShip.graded_total_passes / rcShip.graded_scores.length).toFixed(2);
ok(receipt.includes(receiptPreMean) && receipt.includes(receiptShipMean),
  'receipt: quotes the pooled arm means from the rescore',
  `${receiptPreMean} / ${receiptShipMean}`);
ok(receipt.includes(rcPre.graded_scores.join(', ')) && receipt.includes(rcShip.graded_scores.join(', ')),
  'receipt: quotes the pooled per-run scores from the rescore');
// The Fisher values quoted in the receipt must be the rescore's own.
for (const id of ['build-npm', 'build-broken-script']) {
  const c = rescore.per_case.find((x) => x.id === id);
  ok(receipt.includes(c.fisher_p.toFixed(2)),
    `receipt: quotes the measured Fisher p for ${id}`, c.fisher_p.toFixed(2));
}

// The receipt's artefact table lists THIS validator by hash. If the validator
// changes and the receipt is not rebuilt, the table is stale - a report that
// names a file whose bytes have moved on. Close that loop.
const selfSha = sha(path.join(WS, 'validate-r3l-docs.mjs'));
ok(receipt.includes(selfSha),
  'receipt: the artefact table lists the CURRENT bytes of this validator',
  selfSha.slice(0, 16));

// The same staleness applies to the gate evidence the receipt quotes: if the
// gate is re-run, its result file gets new bytes (the measured_at stamp), and
// a receipt that still hashes the previous bytes is quoting a superseded run.
const gateSha = sha(path.join(WS, 'acceptance', 'r5-test-results.json'));
ok(receipt.includes(gateSha),
  'receipt: the artefact table lists the CURRENT bytes of the gate result',
  gateSha.slice(0, 16));

const receiptHead = sha(RECEIPT);
console.log(`\nreceipt bytes=${fs.statSync(RECEIPT).size} sha256=${receiptHead.slice(0, 16)}`);
console.log(`draft   bytes=${fs.statSync(DRAFT).size} sha256=${sha(DRAFT).slice(0, 16)}`);

console.log(`\n${checks - failures}/${checks} checks passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
