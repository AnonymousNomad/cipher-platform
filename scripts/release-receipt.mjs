// A RELEASE RECEIPT THAT CANNOT LIE.
//
// The old receipt (artifacts/desktop-release-artifact-20261028.json) said
// "backend_missing: []" and "backend_mismatch: []" while the package it
// described shipped a backend 48 files behind the source and 34 files
// diverged from it. Nobody had checked; the receipt was written by hand and
// never verified.
//
// This generator MEASURES the artifact that is actually on disk:
//   - the ZIP's own bytes and SHA-256,
//   - the BUILD.json inside it,
//   - every staged backend file against the live source, by content hash.
//
// What it cannot prove, it reports as unproven. The receipt it writes is a
// record of an observation, not a claim.
//
//   node scripts/release-receipt.mjs [zip]

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { execFileSync: _ } = { execFileSync };
const { ZipFile } = (() => {
  // No dependency: the ZIP is read with the .NET API through PowerShell when
  // the Node side cannot, or via the built-in zlib for stored entries. The
  // simplest correct route here is to shell to PowerShell for the listing and
  // to hash the file as a whole.
  return { ZipFile: null };
})();
void ZipFile;

const REPO = 'E:/pc-manager';
const zip = process.argv[2] || 'E:/pc-manager/desktop/dist/Cipher-1.0.0-win-x64.zip';
const artifacts = path.join(REPO, 'artifacts');

if (!fs.existsSync(zip)) { console.log(`  no artifact: ${zip}`); process.exit(1); }

/* ---- the artifact's own bytes -------------------------------------------- */
const zipBytes = fs.readFileSync(zip);
const zipSha = crypto.createHash('sha256').update(zipBytes).digest('hex');

/* ---- what is inside it ---------------------------------------------------- */
function listZipEntries(file) {
  const ps = `$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z=[System.IO.Compression.ZipFile]::OpenRead('${file.replace(/'/g, "''")}')
try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }`;
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
    encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024,
  });
  return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

function readZipEntry(file, entry) {
  const ps = `$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z=[System.IO.Compression.ZipFile]::OpenRead('${file.replace(/'/g, "''")}')
try {
  $e=$z.GetEntry('${entry.replace(/'/g, "''")}')
  if(-not $e){ exit 3 }
  $s=New-Object System.IO.MemoryStream
  $st=$e.Open(); $st.CopyTo($s); $st.Dispose()
  [Console]::Out.Write([Convert]::ToBase64String($s.ToArray()))
} finally { $z.Dispose() }`;
  const b64 = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
    encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024,
  });
  return Buffer.from(b64.trim(), 'base64');
}

const entries = listZipEntries(zip);
const backendEntries = entries.filter((e) => e.startsWith('backend/src/') && !e.endsWith('/'));
const buildJson = JSON.parse(readZipEntry(zip, 'BUILD.json').toString('utf8').replace(/^\uFEFF/, ''));

/* ---- MEASURE the staged backend against the live source ------------------ */
const sourceRoot = path.join(REPO, 'src');
const sourceFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else sourceFiles.push(full);
  }
})(sourceRoot);

const stagedHashes = new Map();
for (const entry of backendEntries) {
  const rel = entry.slice('backend/src/'.length);
  const buf = readZipEntry(zip, entry);
  stagedHashes.set(rel, crypto.createHash('sha256').update(buf).digest('hex'));
}

const missing = [];
const mismatch = [];
for (const full of sourceFiles) {
  const rel = path.relative(sourceRoot, full).replace(/\\/g, '/');
  const sha = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  if (!stagedHashes.has(rel)) { missing.push(rel); continue; }
  if (stagedHashes.get(rel) !== sha) mismatch.push(rel);
}
const extra = [...stagedHashes.keys()].filter((rel) => !fs.existsSync(path.join(sourceRoot, rel)));

/* ---- the receipt --------------------------------------------------------- */
const git = (args) => {
  try { return execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', timeout: 30000 }).trim(); }
  catch { return null; }
};

const receipt = {
  schema: 'cipher-release-receipt/1',
  artifact: zip,
  bytes: zipBytes.length,
  sha256: zipSha,
  measured_at: new Date().toISOString(),
  method: 'SHA-256 of the artifact bytes; every staged backend file compared to the live source by content hash; BUILD.json read from inside the archive',
  build: buildJson,
  backend_verification: {
    source_files: sourceFiles.length,
    staged_files: stagedHashes.size,
    missing,
    mismatch,
    extra,
    verified: missing.length === 0 && mismatch.length === 0 && extra.length === 0,
  },
  status: missing.length === 0 && mismatch.length === 0 && extra.length === 0
    ? 'BACKEND_MATCHES_SOURCE'
    : 'BACKEND_DIVERGED_FROM_SOURCE',
};

fs.mkdirSync(artifacts, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = path.join(artifacts, `desktop-release-artifact-${stamp}.json`);
fs.writeFileSync(out, JSON.stringify(receipt, null, 2));

/* ---- supersede the old receipts, honestly --------------------------------- */
const superseded = [];
for (const f of fs.readdirSync(artifacts)) {
  if (!/^desktop-release-artifact-.*\.json$/.test(f)) continue;
  const p = path.join(artifacts, f);
  if (p === out) continue;
  const old = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
  const tag = (old.sha256 || 'unknown').slice(0, 8);
  fs.renameSync(p, `${p}.SUPERSEDED-${tag}`);
  superseded.push(f);
}

console.log(`  artifact      : ${zip}`);
console.log(`  bytes         : ${zipBytes.length}`);
console.log(`  sha256        : ${zipSha}`);
console.log(`  backend files : ${stagedHashes.size} staged vs ${sourceFiles.length} in source`);
console.log(`  missing       : ${missing.length}`);
console.log(`  mismatch      : ${mismatch.length}`);
console.log(`  extra         : ${extra.length}`);
console.log(`  VERDICT       : ${receipt.status}`);
console.log(`  receipt       : ${out}`);
for (const s of superseded) console.log(`  superseded    : ${s}`);
if (!receipt.backend_verification.verified) {
  console.log('  NOT PUBLISHABLE - the package does not carry the source it claims.');
  process.exitCode = 1;
}
