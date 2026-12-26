import fs from 'node:fs';
import path from 'node:path';
const ROOT = 'E:/models';
const OUT = 'E:/cipher-platform/evidence/r11-model-inventory-20261218.json';
const ART = /\.(gguf|safetensors|bin|pt|onnx)$/i;
const DOC = /(licen[cs]e|readme|model.*\.json|config\.json|\.md$)/i;
const dirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const models = [];
for (const name of dirs) {
  const dir = path.join(ROOT, name);
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true, recursive: true }); } catch { /* skip */ }
  let fileCount = 0;
  const artifacts = []; const docs = [];
  for (const ent of entries) {
    if (!ent.isFile()) continue;
    fileCount += 1;
    const full = path.join(ent.parentPath || dir, ent.name);
    const rel = path.relative(dir, full).replace(/\\/g, '/');
    if (ART.test(ent.name)) {
      let mb = null;
      try { mb = Math.round(fs.statSync(full).size / 1048576); } catch { /* size unavailable */ }
      artifacts.push({ file: rel, mb });
    } else if (DOC.test(ent.name) && docs.length < 10) {
      docs.push(rel);
    }
  }
  artifacts.sort((a, b) => (b.mb || 0) - (a.mb || 0));
  models.push({ folder: name, fileCount, artifacts: artifacts.slice(0, 12), artifactCount: artifacts.length, docs });
}
let registry = null;
try {
  const mod = await import('file:///E:/pc-manager/src/models/registry.mjs');
  const reg = mod.MODEL_REGISTRY || mod.default || [];
  registry = reg.map((r) => ({ id: r.id, tier: r.tier || 'local', role: r.role || null, status: r.status || null, file: r.file || r.path || r.artifact || null, keys: Object.keys(r).slice(0, 12) }));
} catch (e) { registry = { error: String((e && e.message) || e) }; }
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), root: ROOT, folderCount: dirs.length, models, registry }, null, 2));
for (const m of models) console.log(m.folder + ' | files=' + m.fileCount + ' | artifacts=' + m.artifactCount + ' | ' + (m.artifacts[0] ? m.artifacts[0].file + ' (' + m.artifacts[0].mb + ' MB)' : 'no artifact at top list') + ' | docs=' + m.docs.length);
console.log('REGISTRY ' + (Array.isArray(registry) ? registry.length + ' entries' : JSON.stringify(registry).slice(0, 200)));
