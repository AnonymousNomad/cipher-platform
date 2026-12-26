import fs from 'node:fs';
const inv = JSON.parse(fs.readFileSync('E:/cipher-platform/evidence/r11-model-inventory-20261218.json', 'utf8'));
const reg = Array.isArray(inv.registry) ? inv.registry : [];
const rows = reg.map((r) => ({ id: r.id, tier: r.tier, role: r.role || null, file: r.file || null, exists: r.file ? fs.existsSync(r.file) : null }));
const local = rows.filter((r) => r.tier === 'local');
const summary = {
  total: rows.length, local: local.length, cloud: rows.filter((r) => r.tier !== 'local').length,
  localPresent: local.filter((r) => r.exists === true).map((r) => r.id),
  localMissing: local.filter((r) => r.exists === false).map((r) => r.id),
  localNoFile: local.filter((r) => r.exists === null).map((r) => r.id),
};
fs.writeFileSync('E:/cipher-platform/evidence/r11-registry-reconciliation-20261218.json', JSON.stringify({ at: new Date().toISOString(), summary, rows }, null, 2));
console.log(JSON.stringify(summary, null, 1));
