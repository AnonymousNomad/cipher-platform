import fs from 'node:fs';
const p = 'E:/cipher-platform/evidence/computer-use-live-display-20261218.json';
const t0 = Date.now();
for (;;) {
  try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (j.final) { console.log(JSON.stringify(j.final).slice(0, 2500)); break; } } catch {}
  if (Date.now() - t0 > 270000) { console.log('TIMEOUT'); break; }
  await new Promise((r) => setTimeout(r, 3000));
}