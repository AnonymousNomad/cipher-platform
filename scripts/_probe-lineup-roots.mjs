import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const { registryView } = await import(pathToFileURL('E:/pc-manager/src/models/registry.mjs').href);
function walk(root, depth = 0, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = root + '/' + e.name;
    if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1, out); }
    else if (/\.(gguf|safetensors|bin|pt|pth|onnx)$/i.test(e.name)) {
      let bytes = 0; try { bytes = fs.statSync(p).size; } catch {}
      out.push({ file: p, bytes });
    }
  }
  return out;
}
for (const root of ['L:/models', 'C:/CipherModels', 'E:/CipherModels']) {
  let exists = fs.existsSync(root);
  console.log('=== ' + root + ' exists=' + exists);
  if (exists) {
    const files = walk(root);
    console.log('MODEL_FILES ' + files.length);
    for (const f of files.slice(0, 40)) console.log('  ' + f.bytes + '  ' + f.file);
    if (files.length > 40) console.log('  ... and ' + (files.length - 40) + ' more');
  }
}
console.log('=== REGISTRY FILE CHECK ===');
for (const r of registryView()) {
  if (!r.file) continue;
  const present = (() => { try { return fs.statSync(r.file).isFile(); } catch { return false; } })();
  console.log((present ? 'OK      ' : 'ABSENT  ') + r.id + ' | ' + r.file + ' | ' + r.identity_state);
}
