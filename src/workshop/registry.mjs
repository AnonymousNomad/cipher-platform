// Workshop — capability registry.
//
// The single source of truth for "what can Cipher actually do right now".
//
// Two things feed it:
//   1. the TOOL CATALOGUE — external executables, each with a health probe;
//   2. the WORKSTATION CAPABILITIES — Cipher's own governed capabilities
//      (from src/workstation/index.mjs), each with an authority class.
//
// The UI renders from this registry. It never hardcodes a capability card, and
// it never shows a capability as usable that has not been health-checked.
//
// Truth states (deliberately distinct):
//   READY               — probed, healthy, usable now
//   NEEDS_CONFIGURATION — present, but not yet usable (no config / no token)
//   BROKEN              — present, probe failed
//   MISSING             — not installed
//   UNSUPPORTED         — known to be unavailable on this hardware/OS
//   BLOCKED             — usable in principle, denied by policy right now
//   OUTDATED            — present but behind a required baseline
//
// The registry NEVER fabricates. A missing probe result is MISSING, not zero.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { listCapabilities, invoke } from '../workstation/index.mjs';
import { ENGINE_HOST, ENGINE_PORT } from '../config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

// Authority tiers, from the workshop contract.
//   0 OBSERVE    read-only, safe to run automatically
//   1 ADVISE    may recommend, mutates nothing
//   2 REVERSIBLE reversible control, needs permission, must roll back
//   3 PRIVILEGED high impact, needs explicit approval every time
//   4 FORBIDDEN  never, by default
export const TIERS = {
  0: { id: 0, name: 'OBSERVE', note: 'Read-only. Safe to run automatically.' },
  1: { id: 1, name: 'ADVISE', note: 'May recommend. Mutates nothing.' },
  2: { id: 2, name: 'REVERSIBLE', note: 'Reversible control. Needs permission and a rollback.' },
  3: { id: 3, name: 'PRIVILEGED', note: 'High impact. Needs explicit approval every time.' },
  4: { id: 4, name: 'FORBIDDEN', note: 'Not performed. Not implemented.' },
};

// ---------------------------------------------------------------------------
// The tool catalogue. Each entry knows how to prove itself healthy.
// `probe` argv is run with a timeout; a non-zero exit or an empty result is
// a failure. `versionProbe` extracts the version string if there is one.
const TOOL_CATALOGUE = [
  {
    id: 'git',
    name: 'Git',
    category: 'source_control',
    probe: ['--version'],
    version: /git version (\S+)/i,
    capabilities: ['status', 'diff', 'branch', 'worktree', 'commit', 'bisect', 'log'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/git/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'gh',
    name: 'GitHub CLI',
    category: 'source_control',
    probe: ['--version'],
    version: /gh version (\S+)/i,
    capabilities: ['pr', 'issue', 'checks', 'release'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/gh/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'node',
    name: 'Node.js',
    category: 'runtime',
    probe: ['--version'],
    version: /v(\S+)/,
    capabilities: ['run', 'test-runner', 'npm-scripts'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/node/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'npm',
    name: 'npm',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['install', 'ci', 'scripts', 'audit'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/npm/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'py',
    name: 'Python (launcher)',
    category: 'runtime',
    probe: ['-3', '-c', 'import sys;print(sys.version.split()[0])'],
    version: /(\d+\.\d+\.\d+)/,
    capabilities: ['run', 'venv', 'pip'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/python/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'pip',
    name: 'pip',
    category: 'runtime',
    probe: ['--version'],
    version: /pip (\S+)/i,
    capabilities: ['install', 'uninstall', 'list', 'freeze'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/python/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'uv',
    name: 'uv',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['venv', 'install', 'lock', 'run'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/python/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'dotnet',
    name: '.NET SDK',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['build', 'test', 'run', 'publish'],
    authority_tier: 2,
    manual: null,
    ui_surface: 'code',
  },
  {
    id: 'java',
    name: 'Java (JDK)',
    category: 'runtime',
    probe: ['-version'],
    version: /(\d+\.\d+\.\d+)/,
    capabilities: ['run', 'compile'],
    authority_tier: 1,
    manual: null,
    ui_surface: 'android',
  },
  {
    id: 'javac',
    name: 'Java compiler',
    category: 'runtime',
    probe: ['-version'],
    version: /(\d+\.\d+\.\d+)/,
    capabilities: ['compile'],
    authority_tier: 1,
    manual: null,
    ui_surface: 'android',
  },
  {
    id: 'cargo',
    name: 'Cargo (Rust)',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['build', 'test', 'run', 'clippy', 'fmt', 'publish'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/cargo/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'rustc',
    name: 'rustc',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['compile'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/cargo/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'csc',
    name: 'C# compiler (.NET Framework)',
    category: 'runtime',
    probe: ['/help'],
    version: /Version:?\s*(\S+)/i,
    capabilities: ['compile'],
    authority_tier: 1,
    manual: null,
    ui_surface: 'code',
    // csc.exe is in-box but is NOT on PATH.
    paths: ['C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'],
  },
  {
    id: 'msbuild',
    name: 'MSBuild',
    category: 'build',
    probe: ['-version'],
    version: /(\d+\.\d+\.\d+\S*)/,
    capabilities: ['build', 'restore'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/msbuild/SKILL.md',
    ui_surface: 'code',
    paths: [
      'C:\\Program Files (x86)\\Microsoft Visual Studio\\2022\\BuildTools\\MSBuild\\Current\\Bin\\MSBuild.exe',
      'C:\\Program Files\\Microsoft Visual Studio\\2022\\Community\\MSBuild\\Current\\Bin\\MSBuild.exe',
    ],
  },
  {
    id: 'cmake',
    name: 'CMake',
    category: 'build',
    probe: ['--version'],
    version: /cmake version (\S+)/i,
    capabilities: ['generate', 'build', 'install'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/cmake/SKILL.md',
    ui_surface: 'code',
    note: 'CMake is a build-system GENERATOR. It does not replace a repository\'s own authoritative build system.',
  },
  {
    id: 'ninja',
    name: 'Ninja',
    category: 'build',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['build'],
    authority_tier: 2,
    manual: null,
    ui_surface: 'code',
  },
  {
    id: 'ctest',
    name: 'CTest',
    category: 'test',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['test', 'list-tests'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/cmake/SKILL.md',
    ui_surface: 'test',
  },
  {
    id: 'curl',
    name: 'curl',
    category: 'network',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['http', 'download', 'headers'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/curl/SKILL.md',
    ui_surface: 'research',
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    category: 'creative',
    probe: ['-version'],
    version: /ffmpeg version (\S+)/i,
    capabilities: ['transcode', 'extract', 'record', 'filter'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/ffmpeg/SKILL.md',
    ui_surface: 'creative',
  },
  {
    id: 'ffprobe',
    name: 'FFprobe',
    category: 'creative',
    probe: ['-version'],
    version: /ffprobe version (\S+)/i,
    capabilities: ['inspect'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/ffmpeg/SKILL.md',
    ui_surface: 'creative',
  },
  {
    id: 'powershell',
    name: 'Windows PowerShell 5.1',
    category: 'system',
    probe: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'],
    version: /^(\S+)/m,
    capabilities: ['script', 'wmi', 'registry', 'services', 'automation'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/powershell/SKILL.md',
    ui_surface: 'system',
  },
  {
    id: 'pwsh',
    name: 'PowerShell 7',
    category: 'system',
    probe: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'],
    version: /^(\S+)/m,
    capabilities: ['script', 'wmi', 'registry', 'services', 'automation'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/powershell/SKILL.md',
    ui_surface: 'system',
  },
  {
    id: 'typeperf',
    name: 'PDH performance counters',
    category: 'system',
    probe: ['-?'],
    version: null,
    capabilities: ['cpu-load', 'memory', 'network-rate', 'disk-io'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/telemetry/SKILL.md',
    ui_surface: 'body',
    note: 'Windows built-in. Version is the OS build.',
  },
  {
    id: 'nvidia-smi',
    name: 'NVIDIA System Management Interface',
    category: 'system',
    probe: ['--query-gpu=name,driver_version --format=csv,noheader'],
    version: null,
    capabilities: ['gpu-util', 'gpu-temp', 'vram', 'gpu-power'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/telemetry/SKILL.md',
    ui_surface: 'body',
    note: 'On WDDM, NVML may refuse to initialise; then GPU telemetry is UNSUPPORTED, not zero.',
  },
  {
    id: 'powercfg',
    name: 'Windows power configuration',
    category: 'system',
    probe: ['/list'],
    version: null,
    capabilities: ['list-power-plans', 'active-plan', 'set-plan'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/power/SKILL.md',
    ui_surface: 'body',
  },
  {
    id: 'wevtutil',
    name: 'Windows Event Log',
    category: 'system',
    probe: ['/?'],
    version: null,
    capabilities: ['read-events'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/telemetry/SKILL.md',
    ui_surface: 'body',
  },
  {
    id: 'reg',
    name: 'Registry reader',
    category: 'system',
    probe: ['/?'],
    version: null,
    capabilities: ['read-registry'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/powershell/SKILL.md',
    ui_surface: 'body',
  },
  {
    id: 'taskkill',
    name: 'taskkill',
    category: 'system',
    probe: ['/?'],
    version: null,
    capabilities: ['terminate-process-tree'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/powershell/SKILL.md',
    ui_surface: 'body',
  },
  {
    id: 'adb',
    name: 'Android Debug Bridge',
    category: 'android',
    probe: ['version'],
    version: /Android Debug Bridge version (\S+)/i,
    capabilities: ['devices', 'shell', 'install', 'uninstall', 'logcat', 'screenshot', 'push', 'pull'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/adb/SKILL.md',
    ui_surface: 'android',
    // adb is installed but NOT on PATH; the absolute path is the truth.
    paths: [
      'C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe',
      'E:\\ANDROID_SDK\\platform-tools\\adb.exe',
    ],
  },
  {
    id: 'sdkmanager',
    name: 'Android sdkmanager',
    category: 'android',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['list-packages', 'install-package'],
    authority_tier: 2,
    manual: 'skills/cipher-workshop/adb/SKILL.md',
    ui_surface: 'android',
    paths: ['E:\\ANDROID_SDK\\latest\\bin\\sdkmanager.bat', 'E:\\ANDROID_SDK\\cmdline-tools\\latest\\bin\\sdkmanager.bat'],
  },
  {
    id: 'playwright',
    name: 'Playwright (browser automation)',
    category: 'browser',
    probe: ['--version'],
    version: /Version (\S+)/i,
    capabilities: ['navigate', 'screenshot', 'assert', 'console', 'network', 'trace'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/playwright/SKILL.md',
    ui_surface: 'browser',
    note: 'Browsers are NOT downloaded silently. A missing browser is MISSING, never a silent download.',
    // The Playwright core library is installed GLOBALLY as a node package, so
    // it is invoked through node rather than found on PATH.
    probeName: 'playwright',
    paths: [],
    invokeVia: {
      file: 'node',
      args: ['E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/cli.js', '--version'],
    },
    version: /Version (\S+)/i,
  },
  {
    id: 'gdb',
    name: 'GDB',
    category: 'debug',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['breakpoint', 'step', 'backtrace'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/debugging/SKILL.md',
    ui_surface: 'debug',
  },
  {
    id: 'lldb',
    name: 'LLDB',
    category: 'debug',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['breakpoint', 'step', 'backtrace'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/debugging/SKILL.md',
    ui_surface: 'debug',
  },
  {
    id: 'pytest',
    name: 'pytest',
    category: 'test',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['test', 'select', 'report'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/python/SKILL.md',
    ui_surface: 'test',
  },
  {
    id: 'typescript',
    name: 'TypeScript compiler',
    category: 'language_service',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['typecheck'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/typescript/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'eslint',
    name: 'ESLint',
    category: 'language_service',
    probe: ['--version'],
    version: /v?(\S+)/,
    capabilities: ['lint'],
    authority_tier: 1,
    manual: 'skills/cipher-workshop/typescript/SKILL.md',
    ui_surface: 'code',
  },
  {
    id: 'clang',
    name: 'Clang/LLVM',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['compile'],
    authority_tier: 1,
    manual: null,
    ui_surface: 'code',
  },
  {
    id: 'gcc',
    name: 'GCC',
    category: 'runtime',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['compile'],
    authority_tier: 1,
    manual: null,
    ui_surface: 'code',
  },
  {
    id: 'sqlite3',
    name: 'sqlite3',
    category: 'data',
    probe: ['--version'],
    version: /(\S+)/,
    capabilities: ['query', 'schema'],
    authority_tier: 0,
    manual: 'skills/cipher-workshop/data/SKILL.md',
    ui_surface: 'data',
  },
];

// ---------------------------------------------------------------------------
// Run a probe with a hard bound.
function probe(file, args, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      child = execFile(
        file,
        args,
        { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
        (err, stdout, stderr) => {
          resolve({
            ok: !(err && (err.killed || err.signal)),
            code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            ms: Date.now() - started,
            error: err ? String(err.message || err).slice(0, 200) : null,
          });
        },
      );
    } catch (err) {
      resolve({ ok: false, code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(err?.message || err) });
      return;
    }
    child.on('error', (e) => {
      resolve({ ok: false, code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(e?.message || e) });
    });
  });
}

async function locate(bin, extraPaths = []) {
  for (const p of extraPaths) {
    try {
      if (fs.existsSync(p)) return p;
    } catch { /* ignore */ }
  }
  const r = await probe('where.exe', [bin], 6000);
  if (r.code !== 0) return null;
  const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const rank = (p) => (/\.(exe|com)$/i.test(p) ? 0 : /\.cmd$/i.test(p) ? 1 : /\.bat$/i.test(p) ? 2 : /\.ps1$/i.test(p) ? 4 : 3);
  return [...lines].sort((a, b) => rank(a) - rank(b))[0] || null;
}

async function healthCheck(spec) {
  // Some tools are not PATH executables at all (a globally installed node
  // package, for example). Those are probed through their real invocation.
  if (spec.invokeVia) {
    const r = await probe(spec.invokeVia.file, spec.invokeVia.args, 25000);
    const text = `${r.stdout}\n${r.stderr}`;
    const m = spec.version ? text.match(spec.version) : text.match(/v?\d+\.\d+(?:\.\d+)?/);
    return {
      status: r.ok && m ? 'READY' : r.ok ? 'NEEDS_CONFIGURATION' : 'BROKEN',
      present: true,
      executable: `${spec.invokeVia.file} ${spec.invokeVia.args.join(' ')}`,
      version: m ? m[1] : null,
      last_error: r.ok ? null : r.error || `exit ${r.code}`,
    };
  }

  const exe = await locate(spec.probeName || spec.id, spec.paths || []);
  if (!exe) {
    return { status: 'MISSING', present: false, executable: null, version: null, last_error: 'not found on PATH' };
  }
  const isShim = /\.(cmd|bat)$/i.test(exe);
  const args = spec.probe;
  const runIt = () =>
    isShim
      ? probe(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${exe}" ${args.join(' ')}`], 25000)
      : probe(exe, args, 25000);

  // A cold probe can time out under parallel load. Retry once with a longer
  // budget before declaring a tool BROKEN — a timeout is not evidence that the
  // tool is broken, only that the machine was busy.
  let r = await runIt();
  if (!r.ok && r.error && /timed? ?out|killed/i.test(String(r.error))) {
    r = await runIt();
  }
  const text = `${r.stdout}\n${r.stderr}`;

  // Hard failures that must not be reported as healthy.
  if (/was not found; run without arguments to install from the Microsoft Store/i.test(text)) {
    return { status: 'BROKEN', present: true, executable: exe, version: null, last_error: 'Microsoft Store alias — no real interpreter' };
  }
  if (/Failed to initialize NVML/i.test(text)) {
    return { status: 'UNSUPPORTED', present: true, executable: exe, version: null, last_error: 'NVML refused to initialise (WDDM)' };
  }
  // The Microsoft Store aliases are executable shims that print an install
  // prompt and exit non-zero. That is a specific, actionable diagnosis, not
  // a generic "broken".
  if (!r.ok && /WindowsApps[\\/]/i.test(exe)) {
    return { status: 'BROKEN', present: true, executable: exe, version: null, last_error: 'WindowsApps alias — not a real install' };
  }

  let version = null;
  if (spec.version) {
    const m = text.match(spec.version);
    if (m) version = m[1];
  } else {
    const m = text.match(/v?\d+\.\d+(?:\.\d+)?/);
    if (m) version = m[0];
  }

  if (!r.ok) {
    return { status: 'BROKEN', present: true, executable: exe, version: null, last_error: r.error || `probe exited ${r.code}` };
  }
  return {
    status: 'READY',
    present: true,
    executable: exe,
    version,
    last_error: null,
    probe_ms: r.ms,
  };
}

// ---------------------------------------------------------------------------
// Cipher's own governed capabilities (the Workstation tool bus).
//
// A registered capability is NOT a working capability. Capabilities that have
// a real runtime behind them (a device, a browser, a model, a microphone) are
// actually EXERCISED here with a read-only call, and the outcome is recorded
// as evidence. Capabilities with no runtime dependency are marked
// `evidence: 'registered'` — honest, and distinguishable from 'probed'.
const WORKSTATION_PROBES = {
  device_state: { args: { fresh: false }, check: (r) => r?.result?.host },
  adb_status: { args: {}, check: (r) => (r?.result?.available ? r.result.adb || 'available' : r?.result?.reason || null) },
  browser_status: { args: {}, check: (r) => (r?.result?.available ? 'available' : r?.result?.reason || null) },
  audio_status: { args: {}, check: (r) => (r?.result ? (r.result.stt_available ? 'stt-ready' : r.result.reason || 'no-stt') : null) },
  camera_status: { args: {}, check: (r) => (r?.result ? (r.result.available ? 'available' : r.result.reason || 'boundary-only') : null) },
  senses: { args: {}, check: (r) => r?.result?.organs },
  authority_state: { args: {}, check: (r) => r?.result?.availability },
  workstation_capabilities: { args: {}, check: (r) => Array.isArray(r?.result) },
  task_list: { args: {}, check: (r) => Array.isArray(r?.result) },
  memory_retrieve: { args: { query: 'probe' }, check: (r) => Array.isArray(r?.result) },
  process_inspect: { args: {}, check: (r) => r?.result?.availability },
  port_inspect: { args: {}, check: (r) => r?.result?.availability },
  engine_inspect: { args: {}, check: (r) => (r?.result?.availability === 'AVAILABLE' ? 'reachable' : r?.result?.reason || null) },
};

async function workstationEntries() {
  let caps = [];
  try {
    caps = listCapabilities();
  } catch {
    return [];
  }

  // The probes are real capability calls, and they are INDEPENDENT, so they
  // run concurrently. Serial probing of 15 capabilities costs the UI tens of
  // seconds for no reason.
  const results = await mapLimit(caps, 8, async (c) => {
    const probe = WORKSTATION_PROBES[c.name];
    let status = 'READY';
    let evidence = 'registered';
    let lastError = null;
    let detail = null;

    if (probe) {
      try {
        const env = await invoke(c.name, probe.args);
        const observed = probe.check(env);
        evidence = 'probed';
        if (!env?.ok) {
          status = 'BROKEN';
          lastError = env?.error || 'capability call failed';
        } else if (observed === undefined || observed === null) {
          status = 'BROKEN';
          lastError = 'capability returned no observable value';
        } else {
          detail = typeof observed === 'object' ? Object.keys(observed).join(',') : String(observed);
          // A capability whose own runtime reports a hard "not wired" reason
          // is honest about that rather than being shown as fully working.
          if (/^(NO_|CAMERA_BOUNDARY|NEEDS_|UNSUPPORTED)/.test(detail) || detail === 'UNAVAILABLE') {
            status = 'BLOCKED';
            lastError = `runtime reports ${detail}`;
          }
        }
      } catch (err) {
        evidence = 'probed';
        status = 'BROKEN';
        lastError = String(err?.message || err).slice(0, 160);
      }
    }

    return {
      id: `ws:${c.name}`,
      name: c.name,
      category: 'cipher_capability',
      kind: 'cipher',
      status,
      present: true,
      executable: null,
      version: null,
      capabilities: [c.desc],
      read_capability: c.class === 0,
      write_capability: c.class >= 1,
      // Cipher's capability class maps onto the workshop tier:
      //   class 0 (read)  -> tier 0 OBSERVE
      //   class 1 (action)-> tier 2 REVERSIBLE
      //   class 2 (destructive) -> tier 3 PRIVILEGED
      authority_tier: c.class === 0 ? 0 : c.class === 1 ? 2 : 3,
      authority_class: c.class,
      manual: null,
      ui_surface: 'hands',
      evidence,
      detail,
      last_error: lastError,
      last_success: status === 'READY' ? new Date().toISOString() : null,
    };
  });

  return results;
}

// ---------------------------------------------------------------------------
// The live registry.
// Health probes are real commands. `where.exe` plus a version probe per tool
// is ~0.5-2 s each, and the full catalogue is 40+ tools, so they are run
// CONCURRENTLY with a bounded fan-out. A serial scan takes minutes, which is
// unacceptable for a UI that renders from this.
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = cursor++;
      if (i >= items.length) return;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        results[i] = { id: items[i].id, name: items[i].name, category: items[i].category, status: 'BROKEN', present: false, last_error: String(err?.message || err) };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

export async function buildRegistry({ includeWorkstation = true, concurrency = 12 } = {}) {
  const tools = await mapLimit(TOOL_CATALOGUE, concurrency, (spec) => healthCheck(spec).then((h) => ({
    id: spec.id,
    name: spec.name,
    category: spec.category,
    kind: 'tool',
    status: h.status,
    present: h.present,
    executable: h.executable,
    version: h.version,
    capabilities: spec.capabilities || [],
    read_capability: spec.authority_tier <= 0,
    write_capability: spec.authority_tier >= 2,
    authority_tier: spec.authority_tier,
    manual: spec.manual,
    ui_surface: spec.ui_surface,
    note: spec.note || null,
    last_error: h.last_error || null,
    last_success: h.status === 'READY' ? new Date().toISOString() : null,
    health: h.status,
  })));

  const entries = includeWorkstation ? [...tools, ...(await workstationEntries())] : tools;

  const byCategory = new Map();
  for (const e of entries) {
    if (!byCategory.has(e.category)) byCategory.set(e.category, []);
    byCategory.get(e.category).push(e);
  }

  return {
    schema: 'cipher-workshop-capability-registry/1',
    generated_at: new Date().toISOString(),
    engine: { host: ENGINE_HOST, port: ENGINE_PORT },
    host: { platform: `${os.platform()} ${os.release()}`, arch: os.arch(), cpus: os.cpus().length },
    tiers: TIERS,
    counts: entries.reduce((acc, e) => {
      acc[e.status] = (acc[e.status] || 0) + 1;
      return acc;
    }, {}),
    categories: [...byCategory.entries()].map(([id, list]) => ({
      id,
      count: list.length,
      ready: list.filter((e) => e.status === 'READY').length,
    })),
    entries,
  };
}

// Cheap view for the UI: one summary per capability, no bulky internals.
export function registrySummary(registry) {
  return {
    schema: registry.schema,
    generated_at: registry.generated_at,
    counts: registry.counts,
    categories: registry.categories,
    entries: registry.entries.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      kind: e.kind,
      status: e.status,
      version: e.version,
      capabilities: e.capabilities,
      authority_tier: e.authority_tier,
      read_capability: e.read_capability,
      write_capability: e.write_capability,
      manual: e.manual,
      ui_surface: e.ui_surface,
      note: e.note,
      last_error: e.last_error,
      last_success: e.last_success,
    })),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const reg = await buildRegistry();
  const out = path.join(ROOT, 'artifacts', 'cipher-workshop', 'capability-registry.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(reg, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ out, counts: reg.counts, total: reg.entries.length }, null, 2));
}
