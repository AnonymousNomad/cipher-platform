import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { exec, which } from './proc.mjs';

const PS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');

// ---- GPU + network (single PowerShell probe) ---------------------------
let _hwCache = null;
let _hwAt = 0;
const HW_TTL = 15000;

export async function hardware({ fresh = false } = {}) {
  if (!fresh && _hwCache && Date.now() - _hwAt < HW_TTL) return _hwCache;
  const r = await exec(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS_DIR, 'gpu-network.ps1')],
    { timeoutMs: 30000 },
  );
  let parsed = null;
  try {
    parsed = JSON.parse(r.stdout);
  } catch {
    parsed = null;
  }
  const out = parsed && typeof parsed === 'object'
    ? parsed
    : {
        gpu: { availability: 'UNKNOWN', devices: [], source: null, error: r.error || 'PROBE_FAILED' },
        network: { availability: 'UNKNOWN', adapters: [], default_route: null, error: r.error || 'PROBE_FAILED' },
      };
  _hwCache = out;
  _hwAt = Date.now();
  return out;
}

// ---- Development environment -------------------------------------------
// Detect availability + version + path for each known tool. A tool that is not
// found is UNAVAILABLE with the probe reason — never invented.
const DEV_TOOLS = [
  { key: 'git', cmd: 'git', versionArgs: ['--version'] },
  { key: 'git_lfs', cmd: 'git-lfs', versionArgs: ['version'] },
  { key: 'gh', cmd: 'gh', versionArgs: ['--version'] },
  { key: 'powershell', cmd: 'powershell.exe', versionArgs: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'] },
  { key: 'cmd', cmd: 'cmd.exe', versionArgs: ['/c', 'ver'] },
  { key: 'wt', cmd: 'wt.exe', versionArgs: ['--version'] },
  { key: 'wsl', cmd: 'wsl.exe', versionArgs: ['--status'] },
  { key: 'bash', cmd: 'bash', versionArgs: ['--version'], re: /version\s+\d+\.\d+/ },
  { key: 'python', cmd: 'py', versionArgs: ['-3', '--version'], re: /Python\s+\d+\.\d+/ },
  { key: 'pip', cmd: 'py', versionArgs: ['-3', '-m', 'pip', '--version'], re: /pip\s+\d+\.\d+/ },
  { key: 'node', cmd: 'node', versionArgs: ['--version'] },
  { key: 'npm', cmd: 'npm.cmd', versionArgs: ['--version'] },
  { key: 'npx', cmd: 'npx.cmd', versionArgs: ['--version'] },
  { key: 'pnpm', cmd: 'pnpm.cmd', versionArgs: ['--version'] },
  { key: 'yarn', cmd: 'yarn.cmd', versionArgs: ['--version'] },
  { key: 'tsc', cmd: 'npx.cmd', versionArgs: ['--no-install', 'tsc', '--version'], re: /Version\s+\d+\.\d+/ },
  { key: 'rustc', cmd: 'rustc', versionArgs: ['--version'] },
  { key: 'cargo', cmd: 'cargo', versionArgs: ['--version'] },
  { key: 'rustup', cmd: 'rustup', versionArgs: ['--version'], re: /rustup\s+\d+\.\d+/ },
  { key: 'cmake', cmd: 'cmake', versionArgs: ['--version'] },
  { key: 'ninja', cmd: 'ninja', versionArgs: ['--version'] },
  { key: 'clang', cmd: 'clang', versionArgs: ['--version'], re: /clang version\s+\d+\.\d+/ },
  { key: 'java', cmd: 'java', versionArgs: ['-version'], re: /version "\d+[^\"]*"/ },
  { key: 'gradle', cmd: 'gradle', versionArgs: ['--version'] },
  { key: 'adb', cmd: 'adb', versionArgs: ['version'], fallbacks: [
    path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
  ] },
  { key: 'ffmpeg', cmd: 'ffmpeg', versionArgs: ['-version'] },
  { key: 'docker', cmd: 'docker', versionArgs: ['--version'] },
  { key: 'rg', cmd: 'rg', versionArgs: ['--version'] },
  { key: 'code', cmd: 'code.cmd', versionArgs: ['--version'] },
];

let _devCache = null;
let _devAt = 0;
const DEV_TTL = 60000;

export async function devEnvironment({ fresh = false } = {}) {
  if (!fresh && _devCache && Date.now() - _devAt < DEV_TTL) return _devCache;
  const results = await Promise.all(
    DEV_TOOLS.map(async (t) => {
      let p = await which(t.cmd);
      if (!p && t.fallbacks) {
        for (const f of t.fallbacks) {
          if (f && fs.existsSync(f)) { p = f; break; }
        }
      }
      if (!p) {
        return { key: t.key, availability: 'UNAVAILABLE', path: null, version: null, error: 'NOT_FOUND' };
      }
      // Version probe with one retry: under heavy workstation load (builds,
      // Epic extraction) a 12s window can time out — that is UNKNOWN, not
      // UNAVAILABLE, and retrying once usually resolves it.
      const probeOnce = () => exec(p, t.versionArgs, { timeoutMs: 30000 });
      let r = await probeOnce();
      if (r.timedOut || r.error === 'TIMEOUT') r = await probeOnce();
      const combined = stripNulls(`${r.stdout}\n${r.stderr}`);
      let version;
      if (t.re) {
        const m = combined.match(t.re);
        version = m ? m[0] : null;
      } else {
        version = firstVersionLine(combined.slice(0, 400));
      }
      if (r.timedOut || r.error === 'TIMEOUT') {
        // probe didn't complete: UNKNOWN with reason — never a fake NOT_FOUND
        return {
          key: t.key,
          availability: 'UNKNOWN',
          path: p,
          version: version || null,
          error: 'PROBE_TIMEOUT',
        };
      }
      // availability is honest: a defined version regex that did not match
      // means the tool itself is absent even if its launcher resolved
      // (e.g. npx exists but tsc is not installed).
      const available = t.re ? !!version : !!(version || combined.trim());
      return {
        key: t.key,
        availability: available ? 'AVAILABLE' : 'UNAVAILABLE',
        path: p,
        version: version || null,
        error: version
          ? (r.code === 0 ? null : 'VERSION_PROBE_NONZERO')
          : (available ? null : 'PROBE_NO_VERSION_MATCH'),
      };
    }),
  );
  const out = {};
  for (const r of results) out[r.key] = r;
  _devCache = out;
  _devAt = Date.now();
  return out;
}

function firstVersionLine(text) {
  if (!text) return null;
  const line = String(text).split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  return line ? line.slice(0, 200) : null;
}

// wsl.exe emits UTF-16LE; strip embedded NUL bytes so the text is readable.
function stripNulls(text) {
  return String(text || '').replace(/\u0000/g, '');
}
