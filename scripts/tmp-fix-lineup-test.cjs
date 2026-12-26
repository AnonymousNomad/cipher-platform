const fs = require('node:fs');
const p = 'E:/pc-manager/tests/model-lineup-closure.test.mjs';
let s = fs.readFileSync(p, 'utf8');
const a = "test('every roster tier is either on disk at its pinned size or honestly NOT READY — and the roster is the TWO live models', () => {";
const b = "test('every roster tier is either on disk at its pinned size or honestly NOT READY — and the roster is the THREE measured models', () => {";
if (!s.includes(a)) { console.log('title anchor missing'); process.exit(1); }
s = s.replace(a, b);
const a2 = "  assert.deepEqual(tiers.map((t) => t.id), ['cipher', 'cipher-omni']);";
const b2 = "  // ROSTER ADD 2026-12-22 (D209): nemotron-3.5-bolt-e4b joined after a measured\n  // r8 load test (READY at ngl 40 / ctx 4096, chat HTTP 200 in 410 ms).\n  assert.deepEqual(tiers.map((t) => t.id), ['cipher', 'cipher-omni', 'nemotron-3.5-bolt-e4b']);";
if (!s.includes(a2)) { console.log('ids anchor missing'); process.exit(1); }
s = s.replace(a2, b2);
fs.writeFileSync(p, s);
console.log('test patched');
