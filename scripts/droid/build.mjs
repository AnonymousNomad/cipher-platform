// Build the Cipher Droid overlay.
//
// The overlay is a small native WPF executable. It is compiled with the
// .NET Framework C# compiler that ships IN THE BOX with Windows, so there is
// no download, no NuGet, no Rust toolchain, and no third-party runtime.
//
//   node scripts/droid/build.mjs
//
// Output: artifacts/cipher-droid/CipherDroid.exe

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'src', 'droid', 'overlay', 'CipherDroid.cs');
const OUT_DIR = path.join(ROOT, 'artifacts', 'cipher-droid');
// CIPHER_DROID_OUT env var: compile to a verification/temp path instead of
// the canonical output, so the live Droid executable is not locked by
// Windows while a running CipherDroid.exe process holds it.
const OUT = process.env.CIPHER_DROID_OUT
  ? path.resolve(process.env.CIPHER_DROID_OUT)
  : path.join(OUT_DIR, 'CipherDroid.exe');

// Two compilers are candidates:
//   - Roslyn from the VS Build Tools (modern C#) — preferred.
//   - the in-box .NET Framework csc (C# 5 only) — the fallback, which means
//     the source must stay C# 5 compatible.
const CSC_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft Visual Studio\\2022\\BuildTools\\MSBuild\\Current\\Bin\\Roslyn\\csc.exe',
  'C:\\Program Files\\Microsoft Visual Studio\\2022\\Community\\MSBuild\\Current\\Bin\\Roslyn\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
];

// WPF reference assemblies are NOT next to csc.exe — they live in the
// reference-assembly tree under .NETFramework\vX.Y. The highest installed
// version is used, because the in-box csc only knows the v2.0 mscorlib and
// cannot resolve the newer references by name.
const REF_ROOTS = [
  'C:\\Program Files (x86)\\Reference Assemblies\\Microsoft\\Framework\\.NETFramework',
  'C:\\Program Files\\Reference Assemblies\\Microsoft\\Framework\\.NETFramework',
];

function findRefRoot() {
  for (const root of REF_ROOTS) {
    try {
      if (!fs.existsSync(root)) continue;
      const versions = fs
        .readdirSync(root, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^v4\.\d+$/.test(d.name))
        .map((d) => d.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      for (const v of versions.reverse()) {
        const dir = path.join(root, v);
        if (fs.existsSync(path.join(dir, 'PresentationCore.dll'))) return dir;
      }
    } catch { /* try the next root */ }
  }
  return null;
}

function findCsc() {
  for (const p of CSC_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch { /* keep looking */ }
  }
  return null;
}

function run(file, args, timeoutMs = 120000) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? String(err.message || err).slice(0, 400) : null,
      });
    });
  });
}

const csc = findCsc();
if (!csc) {
  console.error(JSON.stringify({
    ok: false,
    error: 'NO_CSC',
    detail: `No in-box C# compiler found. Looked in:\n${CSC_CANDIDATES.join('\n')}`,
  }, null, 2));
  process.exit(2);
}

const refRoot = findRefRoot();
if (!refRoot) {
  console.error(JSON.stringify({
    ok: false,
    error: 'NO_WPF_REFERENCES',
    detail: `WPF reference assemblies not found under:\n${REF_ROOTS.join('\n')}`,
  }, null, 2));
  process.exit(2);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const WPF_REFS = ['PresentationCore.dll', 'PresentationFramework.dll', 'WindowsBase.dll', 'System.Xaml.dll'];
const args = [
  '/nologo',
  '/target:winexe',
  '/platform:anycpu',
  '/optimize+',
  '/langversion:latest',
  ...WPF_REFS.map((d) => `/reference:${path.join(refRoot, d)}`),
  '/reference:System.dll',
  '/reference:System.Core.dll',
  '/reference:System.Net.Http.dll',
  `/out:${OUT}`,
  SRC,
];

const r = await run(csc, args);

if (!r.ok) {
  console.error(JSON.stringify({ ok: false, error: 'COMPILE_FAILED', refRoot, stdout: r.stdout, stderr: r.stderr }, null, 2));
  process.exit(1);
}

const stat = fs.statSync(OUT);
console.log(JSON.stringify({
  ok: true,
  csc,
  refRoot,
  out: OUT,
  bytes: stat.size,
  stdout: r.stdout.trim() || null,
}, null, 2));
