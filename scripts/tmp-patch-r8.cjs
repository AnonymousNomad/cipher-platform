
const fs = require('fs');
function edit(file, pairs) {
  let s = fs.readFileSync(file, 'utf8');
  for (const [a, b] of pairs) {
    if (!s.includes(a)) { console.log('MISS', file, JSON.stringify(a.slice(0, 60))); continue; }
    s = s.split(a).join(b);
  }
  fs.writeFileSync(file, s);
  console.log('OK', file);
}
edit('E:/pc-manager/src/engine/supervisor.mjs', [
  ["  'E:\\\\covert-engine-r7\\\\covert-engine.exe';", "  'E:\\\\covert-engine-r8\\\\covert-engine.exe';"],
  ["String(process.env.COVERT_ENGINE_LLAMA_DLL || 'E:\\\\covert-engine-r7\\\\llama.dll')", "String(process.env.COVERT_ENGINE_LLAMA_DLL || 'E:\\\\covert-engine-r8\\\\llama.dll')"],
]);
edit('E:/pc-manager/src/models/profile.mjs', [
  ["  if (edition() === 'operator') roots.push('E:/covert-engine-r7/covert-engine.exe');", "  if (edition() === 'operator') {\n    roots.push('E:/covert-engine-r8/covert-engine.exe');\n    roots.push('E:/covert-engine-r7/covert-engine.exe');\n  }"],
]);
edit('E:/pc-manager/src/engine/certified-identity.mjs', [
  ["// names below (E:\\\\covert-engine-r7\\\\CERTIFICATION.json). Read 2026-12-03:\n//   status CERTIFIED, token COVERT_ENGINE_INPROCESS_RUNTIME_R7_FROZEN,\n//   build_id and binary_sha256 both equal the pins further down this file.", "// names below (E:\\\\covert-engine-r8\\\\CERTIFICATION.json). R8 (2026-12-22):\n//   status CERTIFIED, token COVERT_ENGINE_INPROCESS_RUNTIME_R8_FROZEN,\n//   build_id and binary_sha256 both equal the pins further down this file.\n//   R7 stays frozen on disk as the recovery artifact."],
]);
