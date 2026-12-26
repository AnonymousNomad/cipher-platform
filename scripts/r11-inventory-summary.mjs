import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync('E:/cipher-platform/evidence/r11-model-inventory-20261218.json', 'utf8'));
const withArt = j.models.filter((m) => m.artifactCount > 0).map((m) => ({ folder: m.folder, artifacts: m.artifacts.map((a) => a.file + ' ' + a.mb + 'MB') }));
const emptyFolders = j.models.filter((m) => m.fileCount === 0).map((m) => m.folder);
const noArt = j.models.filter((m) => m.fileCount > 0 && m.artifactCount === 0).map((m) => ({ folder: m.folder, files: m.fileCount, docs: m.docs.slice(0, 4) }));
const reg = Array.isArray(j.registry) ? j.registry.map((r) => ({ id: r.id, tier: r.tier, role: r.role, status: r.status, file: r.file })) : j.registry;
console.log(JSON.stringify({ withArt, emptyFolders, noArt, registryCount: Array.isArray(reg) ? reg.length : null, registry: Array.isArray(reg) ? reg.slice(0, 40) : reg }, null, 1));
