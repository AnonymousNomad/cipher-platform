const fs = require('node:fs');
const p = 'E:/pc-manager/tests/model-lineup-closure.test.mjs';
let s = fs.readFileSync(p, 'utf8');
const a = "  assert.deepEqual(tiers.map((t) => t.id), ['cipher', 'cipher-omni', 'nemotron-3.5-bolt-e4b']);";
const b = "  // GLM ADD 2026-12-23: glm-4.7-flash-reap-23b-a3b loaded READY on r8 at ngl 23 / ctx 2048 (chat pong).\n  assert.deepEqual(tiers.map((t) => t.id), ['cipher', 'cipher-omni', 'nemotron-3.5-bolt-e4b', 'glm-4.7-flash-reap-23b-a3b']);";
if (!s.includes(a)) { console.log('anchor missing:', s.includes("['cipher', 'cipher-omni', 'nemotron-3.5-bolt-e4b']")); process.exit(1); }
s = s.replace(a, b);
fs.writeFileSync(p, s);
console.log('lineup test pin updated');
