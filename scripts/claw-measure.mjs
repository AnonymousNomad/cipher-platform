// CIPHER CLAW - THE CAPABILITY MEASUREMENT.
//
// The question is not "does the loop work" (that is pinned by
// tests/claw-loop.test.mjs). The question is:
//
//   CAN THE LOCAL E4B RESIDENT ACTUALLY DRIVE THE LOOP?
//
// The Resident's measured weakness is that it narrates a plan instead of
// emitting a tool call (four goal attempts, zero tool calls, L3 S1 evidence).
// The Claw's prompt is radically narrower - one objective, one tool contract,
// one JSON object per turn - but that is a HYPOTHESIS, and this measures it.
//
// The measurement is honest by construction: the specialist's work is judged by
// running the project's own test suite, not by what the model says.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const WORK = path.join('E:\\CipherHome\\state', 'claw-measure-' + Date.now());
fs.mkdirSync(path.join(WORK, 'src'), { recursive: true });
fs.mkdirSync(path.join(WORK, 'test'), { recursive: true });
fs.writeFileSync(path.join(WORK, 'package.json'), JSON.stringify({
  name: 'claw-measure', version: '1.0.0', private: true,
  scripts: { test: 'node --test "test/**/*.test.js"' },
}, null, 2));
fs.writeFileSync(path.join(WORK, 'README.md'), '# claw measure\n\nA tiny library.\n');
fs.writeFileSync(path.join(WORK, 'src', 'parse.js'),
  "// TODO: implement parseAmount\nmodule.exports = { parseAmount: () => { throw new Error('not implemented'); } };\n");
fs.writeFileSync(path.join(WORK, 'test', 'parse.test.js'), [
  "const test = require('node:test');",
  "const assert = require('node:assert/strict');",
  "const { parseAmount } = require('../src/parse.js');",
  "test('plain', () => { assert.equal(parseAmount('12'), 12); });",
  "test('currency', () => { assert.equal(parseAmount('$3.50'), 3.5); });",
  "test('junk', () => { assert.throws(() => parseAmount('abc')); });",
  '',
].join('\n'));

console.log('=== CIPHER CLAW - CAN THE LOCAL RESIDENT DRIVE THE LOOP? ===');
console.log(`workspace: ${WORK}`);
console.log('baseline suite (must fail):');
const pre = spawnSync('cmd.exe', ['/c', 'npm test'], { cwd: WORK, encoding: 'utf8', timeoutMs: 120000 });
console.log(`  exit=${pre.status}`);

const { runClawTask, status } = await import('file:///E:/pc-manager/src/delegation/claw-adapter.mjs');
const st = await status();
console.log(`adapter: available=${st.available} engine=${st.engine} qualified=${JSON.stringify(st.qualified_tiers)}`);

const t0 = Date.now();
const out = await runClawTask({
  objective: 'Implement parseAmount in src/parse.js so that the existing test in test/parse.test.js passes. parseAmount takes a string and returns a number: a plain number string returns that number, a string with a leading $ returns the number without it, and anything else must throw. Do not modify test/parse.test.js.',
  workspace: WORK,
  acceptance: ['test passes'],
  constraints: [
    'Work only inside the workspace.',
    'Do not modify test/parse.test.js.',
    'Read test/parse.test.js before implementing.',
  ],
  maxSteps: 10,
  maxToolCalls: 20,
  timeoutMs: 9 * 60 * 1000,
  // The measurement runs a scratch workspace on a DEGRADED volume, so the
  // storage-risk authorisation is EXPLICIT and carried by the operator path -
  // never by the model.
  storageApproval: true,
});
const wall = Math.round((Date.now() - t0) / 1000);

console.log('\n--- THE CLAW RUN ---');
console.log(`  stopReason : ${out.stopReason}`);
console.log(`  ok         : ${out.ok}`);
console.log(`  steps      : ${out.steps}   toolCalls: ${out.toolCalls}   wall: ${wall}s`);
console.log(`  tier/model : ${out.tier} / ${out.model}`);
console.log(`  egress     : ${out.egress}`);
console.log(`  lastIntent : ${JSON.stringify(out.lastIntent)}`);
console.log('  trace:');
for (const t of out.trace || []) {
  console.log(`    step ${t.step} ${t.kind}${t.tool ? ' ' + t.tool : ''}${t.reason ? ' ' + t.reason : ''}${t.ok === false ? ' FAILED' : ''}`);
}
if (out.summary) console.log(`  summary    : ${String(out.summary).slice(0, 300)}`);

console.log('\n--- THE INDEPENDENT VERDICT (we run the suite, not the model) ---');
const post = spawnSync('cmd.exe', ['/c', 'npm test'], { cwd: WORK, encoding: 'utf8', timeoutMs: 120000 });
console.log(`  npm test exit=${post.status}`);
console.log(String(post.stdout || '').split(/\r?\n/).slice(0, 12).map((l) => '    ' + l).join('\n'));
console.log('  src/parse.js now:');
console.log(String(fs.readFileSync(path.join(WORK, 'src', 'parse.js'), 'utf8')).split(/\r?\n/).slice(0, 12).map((l) => '    ' + l).join('\n'));

const passed = post.status === 0;
console.log(`\nVERDICT: ${passed ? 'THE LOCAL RESIDENT CAN DRIVE THE CLAW LOOP' : 'THE LOCAL RESIDENT CANNOT (yet) DRIVE THE CLAW LOOP'}`);
console.log(`  stopReason=${out.stopReason} steps=${out.steps} toolCalls=${out.toolCalls} suiteExit=${post.status}`);
process.exit(passed ? 0 : 1);
