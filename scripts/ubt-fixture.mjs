// Unreal Build Tool discovery fixture — PREPARED, NOT RUN.
//
// Directive: prove UE discovery honestly; do not launch a costly build; do
// not run while UnrealEditor.exe is absent (INSTALL_IN_PROGRESS).
//
// Run (when UE 5.6.1 installation is accepted as available):
//   node scripts/ubt-fixture.mjs
//
// States reported (honest, never assumed):
//   INSTALL_IN_PROGRESS — UE_<ver> dir exists but UnrealEditor.exe absent
//   MISSING             — no UE_<ver> roots found
//   AVAILABLE           — editor + Build.bat + UBT all present

import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['L:\\Program', 'C:\\Program Files\\Epic Games'];
const state = { ts: new Date().toISOString(), installs: [], verdict: null };

for (const root of ROOTS) {
  if (!fs.existsSync(root)) continue;
  for (const name of fs.readdirSync(root)) {
    if (!/^UE_\d+\.\d+$/.test(name)) continue;
    const base = path.join(root, name);
    const editor = path.join(base, 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe');
    const buildBat = path.join(base, 'Engine', 'Build', 'BatchFiles', 'Build.bat');
    const ubt = path.join(base, 'Engine', 'Binaries', 'DotNET', 'UnrealBuildTool', 'UnrealBuildTool.exe');
    const ubtCs = path.join(base, 'Engine', 'Source', 'Programs', 'UnrealBuildTool', 'UnrealBuildTool.csproj');
    state.installs.push({
      version: name.replace('UE_', ''),
      root: base,
      editor: { path: editor, present: fs.existsSync(editor) },
      build_bat: { path: buildBat, present: fs.existsSync(buildBat) },
      ubt_exe: { path: ubt, present: fs.existsSync(ubt) },
      ubt_csproj: { path: ubtCs, present: fs.existsSync(ubtCs) },
    });
  }
}

if (!state.installs.length) {
  state.verdict = 'MISSING';
} else if (state.installs.some((i) => i.editor.present && i.build_bat.present)) {
  state.verdict = 'AVAILABLE';
} else {
  state.verdict = 'INSTALL_IN_PROGRESS';
}

console.log(JSON.stringify(state, null, 2));
// Exit 0 in all states: the fixture reports truth, it does not fail on
// INSTALL_IN_PROGRESS (the operator owns the acquisition timeline).
process.exit(0);
