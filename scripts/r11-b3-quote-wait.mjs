import fs from 'node:fs';
const p = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/B3-quote-repaired-20261218.json';
const t0 = Date.now();
for (;;) {
  try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (j.final) { console.log(JSON.stringify(j.final)); break; } } catch {}
  if (Date.now() - t0 > 280000) { console.log('TIMEOUT'); break; }
  await new Promise((r) => setTimeout(r, 3000));
}