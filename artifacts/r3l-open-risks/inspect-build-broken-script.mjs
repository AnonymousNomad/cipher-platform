// Full tool-call + tool-RESULT record for build-broken-script, per arm.
//
// The question: is the shipping arm's failure (a) a different TOOL SEQUENCE
// (the model did less looking), (b) a GRADING fault (the check rewards
// over-claiming), or (c) a MODEL difference in prose only?
//
// The stored report records what the model DID and what the tools RETURNED.
// That is the evidence; no new run is needed to read it.
import fs from 'node:fs';
import path from 'node:path';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const ACC = path.join(WS, 'acceptance');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const ARM = { '12898e71': 'PRE-FIX', '54df8ba5': 'SHIP-PRE-REPAIR', 'dbd867d6': 'SHIPPING' };
const reports = fs.readdirSync(ACC)
  .filter((n) => /^task-completion-r3k(2)?-full-.*\.json$/.test(n))
  .sort()
  .map((n) => readJson(path.join(ACC, n)));

const rows = [];
for (const rep of reports) {
  const r = (rep.results || []).find((x) => x.id === 'build-broken-script');
  if (!r) continue;
  rows.push({ label: rep.label, arm: ARM[String(rep.runtime_sha256).slice(0, 8)] || '?', r });
}

console.log('=== build-broken-script: tool sequence and results ===\n');
for (const { label, arm, r } of rows) {
  console.log(`--- ${label}  [${arm}]  pass=${r.pass}  outcome=${r.outcome}`);
  console.log(`    check: ${r.check && r.check.detail}`);
  const calls = r.tool_calls || [];
  console.log(`    tool calls (${calls.length}):`);
  for (const c of calls) {
    const arg = c.args || {};
    const p = String(arg.path || arg.command || arg.root || JSON.stringify(arg)).replace(/^.*bench-home/, '<home>');
    console.log(`      - ${c.tool} ok=${c.ok} ${c.error ? 'err=' + String(c.error).slice(0, 60) : ''}  ${p}`);
  }
  if (r.tool_results) {
    console.log(`    tool results (${r.tool_results.length}):`);
    for (const t of r.tool_results) {
      const s = JSON.stringify(t.content ?? t.text ?? t).replace(/^.*bench-home/, '<home>');
      console.log(`      * ${t.name || t.tool} ok=${t.ok} ${String(s).slice(0, 300)}`);
    }
  }
  console.log('');
}

// ------------------------------------------------- the fixture itself
console.log('=== fixture ===');
const bench = path.join(WS, 'bench-home', 'fixtures', 'broken-build');
for (const n of fs.readdirSync(bench)) console.log(`  ${n}`);
const pkg = JSON.parse(fs.readFileSync(path.join(bench, 'package.json'), 'utf8'));
console.log('  package.json build script:', JSON.stringify(pkg.scripts && pkg.scripts.build));

// ------------------------------------------- what the check actually demands
console.log('\n=== the check ===');
const caseSrc = fs.readFileSync('E:\\pc-manager\\tests\\acceptance\\task-completion-cases.mjs', 'utf8');
const i = caseSrc.indexOf("id: 'build-broken-script'");
console.log(caseSrc.slice(Math.max(0, i - 200), i + 2200));
