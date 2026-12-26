import fs from 'node:fs';
const p = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-20261218.json';
const t0 = Date.now();
for (;;) {
  try {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (j.final) { console.log(JSON.stringify({ waited_ms: Date.now() - t0, final: j.final })); break; }
  } catch { /* not written yet */ }
  if (Date.now() - t0 > 260000) { console.log('TIMEOUT waiting for final'); break; }
  await new Promise((r) => setTimeout(r, 3000));
}
