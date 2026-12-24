// BUILD THE PORTABLE ARTIFACT.
//
//   node scripts/portable/build-portable.mjs [--out <dir>] [--engine-dir <dir>]
//                                            [--no-node] [--node-zip <file>]
//
// A portable artifact is the TRACKED tree (the same manifest the clean-install
// gate uses), the certified Covert Engine runtime, a portable Node runtime, a
// BUILD.json, and a manifest of every file in the archive. It refuses to build
// from a dirty tree: a release is keyed to a commit.
//
// It removes only its own staging directory under --out.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { buildManifest } from '../phase10-artifact.mjs';
import { buildStampFromManifest } from '../write-build-json.mjs';
import { CERTIFIED_BUILD_ID, CERTIFIED_BINARY_SHA256 } from '../../src/engine/certified-identity.mjs';

export const PORTABLE_ARTIFACT_SCHEMA = 'cipher-portable-artifact/1';
export const NODE_VERSION = 'v26.4.0';
export const NODE_ZIP_NAME = 'node-v26.4.0-win-x64.zip';
export const NODE_ZIP_SHA256 = '5f87d038c6ec442aa46b9126f8ca170acbd2f3b9b9152ca798cf54596a31e214';
export const NODE_ZIP_URL = 'https://nodejs.org/dist/' + NODE_VERSION + '/' + NODE_ZIP_NAME;
export const DEFAULT_ENGINE_DIR = 'E:\\covert-engine-r8';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function fail(code, message) {
  const e = new Error(code + ': ' + message);
  e.code = code;
  throw e;
}

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    const s = fs.createReadStream(file);
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.isFile()) out.push(path.relative(base, full).replace(/\\/g, '/'));
  }
  return out.sort();
}

function fetchToFile(url, dest) {
  return new Promise((resolve, reject) => {
    let redirects = 0;
    const go = (u) => {
      const req = https.get(u, { headers: { 'user-agent': 'cipher-portable-build/1' } }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (++redirects > 8) return reject(new Error('NODE_DOWNLOAD_REDIRECT_LOOP'));
          return go(new URL(res.headers.location, u).toString());
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('NODE_DOWNLOAD_HTTP_' + res.statusCode)); }
        const file = fs.createWriteStream(dest);
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve(dest)));
        file.on('error', reject);
      });
      req.on('error', (e) => reject(new Error('NODE_DOWNLOAD_FAILED: ' + e.message)));
      req.setTimeout(60000, () => req.destroy(new Error('NODE_DOWNLOAD_STALLED')));
    };
    go(url);
  });
}

function run(cmd, args) {
  try {
    execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 600000 });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.stderr || e?.message || e).slice(0, 400) };
  }
}

export async function buildPortable({ outDir, engineDir, noNode = false, nodeZip = null, log = () => {} } = {}) {
  const out = path.resolve(outDir || path.join(ROOT, 'artifacts', 'portable'));
  const engine = path.resolve(engineDir || process.env.COVERT_ENGINE_DIR || DEFAULT_ENGINE_DIR);
  const manifest = buildManifest(ROOT);
  if (manifest.source.dirty) fail('PORTABLE_SOURCE_DIRTY', 'the working tree has changes; commit first so the artifact names a commit');
  if (!manifest.source.commit) fail('PORTABLE_SOURCE_UNKNOWN', 'the commit could not be read');

  // --- engine: verify against its own certification record before copying ---
  const certPath = path.join(engine, 'CERTIFICATION.json');
  if (!fs.existsSync(certPath)) fail('ENGINE_CERTIFICATION_MISSING', certPath);
  const cert = JSON.parse(fs.readFileSync(certPath, 'utf8'));
  const exePath = path.join(engine, 'covert-engine.exe');
  const dllPath = path.join(engine, 'llama.dll');
  if (!fs.existsSync(exePath) || !fs.existsSync(dllPath)) fail('ENGINE_FILES_MISSING', engine);
  const exeSha = await sha256File(exePath);
  const dllSha = await sha256File(dllPath);
  if (exeSha !== cert.binary_sha256) fail('ENGINE_BINARY_HASH_MISMATCH', exeSha + ' != ' + cert.binary_sha256);
  if (cert.llama_runtime && dllSha !== cert.llama_runtime.library_sha256) fail('ENGINE_LLAMA_HASH_MISMATCH', dllSha);
  if (cert.build_id !== CERTIFIED_BUILD_ID) fail('ENGINE_BUILD_NOT_CERTIFIED', String(cert.build_id));
  if (cert.binary_sha256 !== CERTIFIED_BINARY_SHA256) fail('ENGINE_BINARY_NOT_PINNED', String(cert.binary_sha256));

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.version || '0.0.0';
  const topName = 'cipher-portable-' + version;
  fs.mkdirSync(out, { recursive: true });
  const stagingParent = path.join(out, '.staging-' + process.pid);
  const staging = path.join(stagingParent, topName);
  fs.rmSync(stagingParent, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });

  try {
    // --- tracked tree ---
    for (const f of manifest.files) {
      const src = path.join(ROOT, ...f.path.split('/'));
      const dst = path.join(staging, ...f.path.split('/'));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
    log('tracked files copied: ' + manifest.files.length);

    // --- engine runtime ---
    const engOut = path.join(staging, 'runtime', 'covert-engine');
    fs.mkdirSync(engOut, { recursive: true });
    let engineBytes = 0;
    for (const entry of fs.readdirSync(engine, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (/^vulkan-1\.dll$/i.test(entry.name)) fail('ENGINE_BUNDLES_VULKAN_LOADER', 'vulkan-1.dll must not be shipped');
      fs.copyFileSync(path.join(engine, entry.name), path.join(engOut, entry.name));
      engineBytes += fs.statSync(path.join(engine, entry.name)).size;
    }
    // THE LICENCE THAT BELONGS WITH libomp.dll. The upstream llama.cpp build
    // installs LICENSE-LLVM-OpenMP beside it; the engine runtime directory does
    // not carry it, so the artifact takes the repository copy whose SHA-256 was
    // verified against the official release asset. Shipping the DLL without it
    // is refused by name.
    if (fs.existsSync(path.join(engOut, 'libomp.dll'))) {
      const libompLicence = path.join(ROOT, 'licenses', 'LICENSE-LLVM-OpenMP');
      if (!fs.existsSync(libompLicence)) fail('LIBOMP_LICENCE_MISSING', 'libomp.dll ships only with licenses/LICENSE-LLVM-OpenMP beside it');
      fs.copyFileSync(libompLicence, path.join(engOut, 'LICENSE-LLVM-OpenMP'));
      engineBytes += fs.statSync(libompLicence).size;
    }
    log('engine runtime copied: ' + engineBytes + ' bytes');

    // --- portable Node ---
    let nodeBytes = 0;
    if (!noNode) {
      const cacheDir = path.join(out, '.cache');
      fs.mkdirSync(cacheDir, { recursive: true });
      let zip = nodeZip;
      if (!zip) {
        zip = path.join(cacheDir, NODE_ZIP_NAME);
        if (!fs.existsSync(zip) || (await sha256File(zip)) !== NODE_ZIP_SHA256) {
          log('downloading ' + NODE_ZIP_URL);
          await fetchToFile(NODE_ZIP_URL, zip + '.part');
          const got = await sha256File(zip + '.part');
          if (got !== NODE_ZIP_SHA256) fail('NODE_ZIP_HASH_MISMATCH', got);
          fs.renameSync(zip + '.part', zip);
        }
      }
      if ((await sha256File(zip)) !== NODE_ZIP_SHA256) fail('NODE_ZIP_HASH_MISMATCH', zip);
      const extract = path.join(stagingParent, '.node-extract');
      fs.mkdirSync(extract, { recursive: true });
      let r = run('tar.exe', ['-xf', zip, '-C', extract]);
      if (!r.ok) {
        r = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Expand-Archive -LiteralPath '" + zip.replace(/'/g, "''") + "' -DestinationPath '" + extract.replace(/'/g, "''") + "' -Force"]);
        if (!r.ok) fail('NODE_EXTRACT_FAILED', r.error);
      }
      const inner = fs.readdirSync(extract, { withFileTypes: true }).find((d) => d.isDirectory() && /^node-v/.test(d.name));
      if (!inner) fail('NODE_EXTRACT_UNEXPECTED', 'no node-v* directory');
      const nodeOut = path.join(staging, 'runtime', 'node');
      fs.cpSync(path.join(extract, inner.name), nodeOut, { recursive: true });
      if (!fs.existsSync(path.join(nodeOut, 'node.exe'))) fail('NODE_EXE_MISSING', nodeOut);
      nodeBytes = walk(nodeOut).reduce((n, rel) => n + fs.statSync(path.join(nodeOut, rel)).size, 0);
      fs.rmSync(extract, { recursive: true, force: true });
      log('node runtime bundled: ' + nodeBytes + ' bytes');
    }

    // --- BUILD.json and the manifest of every file in the archive ---
    const stamp = buildStampFromManifest(manifest);
    fs.writeFileSync(path.join(staging, 'BUILD.json'), JSON.stringify(stamp, null, 2) + '\n', 'utf8');

    const entries = [];
    for (const rel of walk(staging)) {
      const full = path.join(staging, ...rel.split('/'));
      entries.push({ path: rel, bytes: fs.statSync(full).size, sha256: await sha256File(full) });
    }
    const portableManifest = {
      schema: PORTABLE_ARTIFACT_SCHEMA,
      built_at: new Date().toISOString(),
      version,
      source: manifest.source,
      tree_sha256: manifest.tree_sha256,
      engine: { build_id: cert.build_id, files: fs.readdirSync(engOut).length, bytes: engineBytes },
      node: noNode ? null : { version: NODE_VERSION, zip_sha256: NODE_ZIP_SHA256, bytes: nodeBytes },
      entries,
    };
    fs.writeFileSync(path.join(staging, 'PORTABLE-MANIFEST.json'), JSON.stringify(portableManifest, null, 2) + '\n', 'utf8');

    // --- zip ---
    const zipPath = path.join(out, topName + '.zip');
    if (fs.existsSync(zipPath)) fs.rmSync(zipPath);
    let zr = run('tar.exe', ['-a', '-c', '-f', zipPath, '-C', stagingParent, topName]);
    if (!zr.ok) {
      zr = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Compress-Archive -Path '" + staging.replace(/'/g, "''") + "' -DestinationPath '" + zipPath.replace(/'/g, "''") + "' -Force"]);
      if (!zr.ok) fail('PORTABLE_ZIP_FAILED', zr.error);
    }
    if (!fs.existsSync(zipPath)) fail('PORTABLE_ZIP_MISSING', zipPath);
    const zipBytes = fs.statSync(zipPath).size;
    const zipSha = await sha256File(zipPath);
    return { zip: zipPath, bytes: zipBytes, sha256: zipSha, version, files: entries.length, engine_build_id: cert.build_id, source: manifest.source, tree_sha256: manifest.tree_sha256 };
  } finally {
    fs.rmSync(stagingParent, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const a = { outDir: null, engineDir: null, noNode: false, nodeZip: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') a.outDir = argv[++i];
    else if (argv[i] === '--engine-dir') a.engineDir = argv[++i];
    else if (argv[i] === '--no-node') a.noNode = true;
    else if (argv[i] === '--node-zip') a.nodeZip = argv[++i];
  }
  return a;
}

function isMain() {
  const e = process.argv[1];
  return e ? path.resolve(e).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase() : false;
}

if (isMain()) {
  try {
    const a = parseArgs(process.argv.slice(2));
    const r = await buildPortable({ ...a, log: (m) => console.error('[portable] ' + m) });
    console.log(JSON.stringify(r, null, 2));
  } catch (err) {
    console.error(err?.message || String(err));
    process.exit(1);
  }
}
