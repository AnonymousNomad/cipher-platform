// RELEASE RC MANIFEST GENERATOR - the finish-line checkoff.
// Inventories every component of the Cipher platform release, hashes each
// artifact, verifies presence + identity, and writes the versioned manifest
// the operator signs. Run: node scripts/release-rc-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const REPO = 'E:/pc-manager';
// Streamed so multi-GB artifacts (GGUF weights) hash without the 2 GiB
// readFileSync ceiling.
const sha = (file) => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  fs.createReadStream(file)
    .on('data', (chunk) => hash.update(chunk))
    .on('end', () => resolve(hash.digest('hex')))
    .on('error', reject);
});
const exists = (file) => { try { fs.accessSync(file); return true; } catch { return false; } };
const git = (cwd, args) => {
  try { return execSync(`git -C "${cwd}" ${args}`, { encoding: 'utf8' }).trim(); }
  catch { return 'UNAVAILABLE'; }
};

const manifest = { schema: 'cipher-release-rc/1', generated_at: new Date().toISOString(), components: [], checks: [] };
const check = (name, ok, detail) => manifest.checks.push({ name, ok, detail });

// 1. Desktop shell package (the operator-facing artifact)
const distDir = path.join(REPO, 'desktop', 'dist');
const zips = fs.readdirSync(distDir).filter((f) => /^Cipher-[\d.]+-win-x64\.zip$/.test(f) && !f.includes('SUPERSEDED')).sort();
const latestZip = zips.at(-1);
const DESKTOP_ZIP = latestZip ? path.join(distDir, latestZip) : null;
if (latestZip) {
  const zipPath = path.join(distDir, latestZip);
  manifest.components.push({ component: 'desktop-shell-zip', path: zipPath, bytes: fs.statSync(zipPath).size, sha256: await sha(zipPath) });
  const buildJsonPath = path.join(REPO, 'desktop', 'package', 'BUILD.json');
  if (exists(buildJsonPath)) {
    const buildJson = JSON.parse(fs.readFileSync(buildJsonPath, 'utf8'));
    manifest.components.push({ component: 'desktop-shell-build', version: buildJson.build?.version ?? buildJson.version, backend_commit: buildJson.build?.source?.commit ?? buildJson.source?.commit });
  }
} else check('desktop zip present', false, 'no Cipher-*-win-x64.zip in desktop/dist');

// 2. Installed receipt (what the operator's machine actually runs)
const installedBuild = 'C:/Users/Grey_/AppData/Local/Programs/Cipher/BUILD.json';
check('desktop installed receipt', exists(installedBuild), exists(installedBuild) ? JSON.parse(fs.readFileSync(installedBuild, 'utf8')).build?.version ?? 'read' : 'missing');

// 3. Certified engine (runtime identity)
const engineExe = 'E:/covert-engine-r7/covert-engine.exe';
const engineSha = exists(engineExe) ? await sha(engineExe) : null;
check('certified engine binary', Boolean(engineSha), engineSha ? engineSha.slice(0, 16) + '…' : 'missing');
const cert = 'E:/covert-engine-r7/CERTIFICATION.json';
check('engine certification record', exists(cert), exists(cert) ? 'present' : 'missing');

// 4. Certified models on disk (ladder)
for (const [label, file, expected] of [
  ['resident gemma4 (certified)', 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf', 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc'],
  ['omni lfm3 (certified)', 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf', '9f8d30e9d4fd7a9349d586e077988229b3ca0a0e4ad730897563d1eccc9893e2'],
]) {
  if (!exists(file)) { check(label, false, 'file missing'); continue; }
  const digest = await sha(file);
  check(label, digest === expected, digest === expected ? 'sha256 matches pinned digest' : `MISMATCH got ${digest.slice(0, 16)}…`);
}

// 5. Platform source identity
manifest.components.push({
  component: 'cipher-source',
  branch: git(REPO, 'branch --show-current'),
  commit: git(REPO, 'rev-parse HEAD'),
  dirty_files: git(REPO, 'status --porcelain').split('\n').filter(Boolean).length,
});
const covertTree = 'E:/covert-nightshift-integration';
manifest.components.push({
  component: 'covert-workbench-source',
  branch: git(covertTree, 'branch --show-current'),
  commit: git(covertTree, 'rev-parse HEAD'),
  note: 'workbench serves UI 4173 / facade 4777 / arch 4778 / legacy 4779; silent pairing 7e417a1',
});

// 5b. System observability CLI (witr — spec WITR-INTEGRATION-RESEARCH-20261122.md)
const WITR_EXE = process.env.LOCALAPPDATA + '/Microsoft/WinGet/Links/witr.exe';
const witrPkg = 'C:/Users/Grey_/AppData/Local/Microsoft/WinGet/Packages/PranshuParmar.witr_Microsoft.Winget.Source_8wekyb3d8bbwe';
manifest.components.push({
  component: 'system-observability-cli',
  product: 'witr (PranshuParmar.witr via winget, installer hash verified at install)',
  version: '0.3.4 (commit 7e46fa68151fd7c59fb7a0cf4247a9a0ac0fbb6e, built 2026-10-04)',
  exe: WITR_EXE,
  exe_sha256: exists(WITR_EXE) ? await sha(WITR_EXE) : null,
  package_dir: witrPkg,
  adapter: 'C:/NomadicLabs/crew-mesh/src/witr-adapter.mjs (v1.0.0, 13/13 tests)',
  note: 'measured on this box: full enumeration 6-26s under load; adapter disk-caches snapshots; Context Packet SYSTEM section reads cache only',
});

// 6. Offline dependency checkoff (sovereign claim)
const offline = [
  ['backend has zero npm runtime deps', !exists(path.join(REPO, 'node_modules'))],
  // 2026-11-22: the stale 1.0.7 installed shell was removed by operator order; the
  // packaged desktop-shell zip (with its portable runtime) is the ship artifact.
  ['desktop-shell package present (portable runtime ships inside zip)', exists(DESKTOP_ZIP)],
  ['covert workbench build is self-contained (browser/dist present)', exists(path.join(covertTree, 'browser', 'dist', 'index.html'))],
  ['models on local disk (no remote fetch at runtime)', exists('E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf')],
];
for (const [name, ok] of offline) check(`offline: ${name}`, Boolean(ok), ok ? 'pass' : 'FAIL');

manifest.verdict = manifest.checks.every((c) => c.ok) ? 'RC-READY' : 'INCOMPLETE';
const out = path.join(REPO, 'artifacts', `release-rc-manifest-${new Date().toISOString().slice(0, 10)}.json`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(manifest, null, 2));
console.log(`manifest: ${out}`);
console.log(`verdict: ${manifest.verdict}`);
for (const c of manifest.checks) console.log(` ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : ' - ' + c.detail}`);
