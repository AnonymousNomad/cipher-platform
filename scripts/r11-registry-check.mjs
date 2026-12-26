import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync('E:/cipher-platform/evidence/r11-model-inventory-20261218.json', 'utf8'));
const reg = Array.isArray(j.registry) ? j.registry : [];
const rows = reg.map((r) => ({ id: r.id, tier: r.tier, file: r.file || null, exists: r.file ? fs.existsSync(r.file) : null }));
const local = rows.filter((r) => r.tier === 'local');
console.log(JSON.stringify({ total: rows.length, local: local.length,
  localExists: local.filter((r) => r.exists === true).map((r) => r.id),
  localMissingCount: local.filter((r) => r.exists === false).length, localNoFileCount: local.filter((r) => r.exists === null).length }));
