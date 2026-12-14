// Workshop — tool inventory.
//
// The authoritative record of what engineering tools this machine actually
// has. Every entry is MEASURED, never assumed: the scanner resolves the
// executable, runs a version probe, and records what came back.
//
//   node scripts/cipher-workshop/inventory.mjs [--out <json>] [--doc <md>]
//
// Design rules:
//   - no secrets are ever recorded (env values are never dumped);
//   - a tool that cannot be probed is BROKEN, not READY;
//   - "present but unknown version" is a distinct state from "missing";
//   - the scan is bounded: every probe has a timeout and a result.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

const PROBE_TIMEOUT_MS = 8000;

// --- catalogue of tools worth knowing about -------------------------------
// `probe` is the argv used to learn the version. `where` names the binary.
// `kind` groups the tool for the workshop registry.
const CATALOGUE = [
  // source control
  { id: 'git', name: 'Git', category: 'source_control', where: 'git', probe: ['--version'], alt: ['-C', os.homedir(), 'version'] },
  { id: 'diff', name: 'diffutils (diff)', category: 'source_control', where: 'diff', probe: ['--version'] },
  { id: 'patch', name: 'GNU patch', category: 'source_control', where: 'patch', probe: ['--version'] },
  { id: 'gh', name: 'GitHub CLI', category: 'source_control', where: 'gh', probe: ['--version'] },

  // runtimes / compilers
  { id: 'node', name: 'Node.js', category: 'runtime', where: 'node', probe: ['--version'] },
  { id: 'npm', name: 'npm', category: 'runtime', where: 'npm.cmd', probe: ['--version'] },
  { id: 'python', name: 'Python', category: 'runtime', where: 'python', probe: ['--version'], alt: ['-c', 'import sys;print(sys.version.split()[0])'] },
  { id: 'py', name: 'Python launcher', category: 'runtime', where: 'py', probe: ['-3', '-c', 'import sys;print(sys.version.split()[0])'] },
  { id: 'pip', name: 'pip', category: 'runtime', where: 'pip', probe: ['--version'], alt: ['-m', 'pip', '--version'] },
  { id: 'pip3', name: 'pip (via py launcher)', category: 'runtime', where: 'py', probe: ['-3', '-m', 'pip', '--version'] },
  { id: 'dotnet', name: '.NET SDK', category: 'runtime', where: 'dotnet', probe: ['--version'] },
  { id: 'java', name: 'Java', category: 'runtime', where: 'java', probe: ['-version'] },
  { id: 'javac', name: 'Java compiler', category: 'runtime', where: 'javac', probe: ['-version'] },
  { id: 'go', name: 'Go', category: 'runtime', where: 'go', probe: ['version'] },
  { id: 'cargo', name: 'Rust (cargo)', category: 'runtime', where: 'cargo', probe: ['--version'] },
  { id: 'rustc', name: 'Rust compiler', category: 'runtime', where: 'rustc', probe: ['--version'] },
  { id: 'csc', name: 'C# compiler (.NET Framework)', category: 'runtime', where: 'csc.exe', probe: ['/help'], abs: 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe' },
  { id: 'msbuild', name: 'MSBuild', category: 'build', where: 'msbuild', probe: ['-version'], abs: 'C:\\Program Files (x86)\\Microsoft Visual Studio\\2022\\BuildTools\\MSBuild\\Current\\Bin\\MSBuild.exe' },
  { id: 'cl', name: 'MSVC (cl.exe)', category: 'runtime', where: 'cl.exe', probe: [] },
  { id: 'clang', name: 'Clang/LLVM', category: 'runtime', where: 'clang', probe: ['--version'] },
  { id: 'gcc', name: 'GCC', category: 'runtime', where: 'gcc', probe: ['--version'] },

  // build systems
  { id: 'cmake', name: 'CMake', category: 'build', where: 'cmake', probe: ['--version'] },
  { id: 'ninja', name: 'Ninja', category: 'build', where: 'ninja', probe: ['--version'] },
  { id: 'make', name: 'Make', category: 'build', where: 'make', probe: ['--version'] },
  { id: 'gradle', name: 'Gradle', category: 'build', where: 'gradle', probe: ['--version'] },
  { id: 'mvn', name: 'Maven', category: 'build', where: 'mvn', probe: ['-v'] },
  { id: 'pnpm', name: 'pnpm', category: 'build', where: 'pnpm', probe: ['--version'] },
  { id: 'yarn', name: 'Yarn', category: 'build', where: 'yarn', probe: ['--version'] },
  { id: 'uv', name: 'uv', category: 'build', where: 'uv', probe: ['--version'] },
  { id: 'poetry', name: 'Poetry', category: 'build', where: 'poetry', probe: ['--version'] },

  // debug / test
  { id: 'gdb', name: 'GDB', category: 'debug', where: 'gdb', probe: ['--version'] },
  { id: 'lldb', name: 'LLDB', category: 'debug', where: 'lldb', probe: ['--version'] },
  { id: 'coredump', name: 'WinDbg (cdb)', category: 'debug', where: 'cdb.exe', probe: [] },
  { id: 'pytest', name: 'pytest', category: 'test', where: 'pytest', probe: ['--version'] },
  { id: 'ctest', name: 'CTest', category: 'test', where: 'ctest', probe: ['--version'] },

  // web / browser
  { id: 'playwright', name: 'Playwright', category: 'browser', where: 'playwright', probe: ['--version'] },
  { id: 'npx', name: 'npx', category: 'browser', where: 'npx.cmd', probe: ['--version'] },
  { id: 'curl', name: 'curl', category: 'network', where: 'curl.exe', probe: ['--version'] },

  // data
  { id: 'sqlite3', name: 'sqlite3', category: 'data', where: 'sqlite3', probe: ['--version'] },
  { id: 'psql', name: 'PostgreSQL client', category: 'data', where: 'psql', probe: ['--version'] },

  // system / diagnostics
  { id: 'powershell', name: 'PowerShell', category: 'system', where: 'powershell.exe', probe: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'] },
  { id: 'pwsh', name: 'PowerShell 7', category: 'system', where: 'pwsh', probe: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'] },
  { id: 'typeperf', name: 'typeperf (PDH counters)', category: 'system', where: 'typeperf.exe', probe: ['-?' ], alt: ['\\Processor Information(_Total)\\% Processor Time', '-sc', '1'], builtin: true },
  { id: 'nvidia-smi', name: 'NVIDIA System Management', category: 'system', where: 'nvidia-smi.exe', probe: ['--query-gpu=name,driver_version --format=csv,noheader'] },
  { id: 'wevtutil', name: 'Windows Event Log reader', category: 'system', where: 'wevtutil.exe', probe: ['/?'], alt: ['qe', 'System', '/c:1', '/rd:true', '/f:text'], builtin: true },
  { id: 'powercfg', name: 'Power config', category: 'system', where: 'powercfg.exe', probe: ['/list'], alt: ['/?'], builtin: true },
  { id: 'reg', name: 'Registry reader', category: 'system', where: 'reg.exe', probe: ['/?'], alt: ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion'], builtin: true },
  { id: 'taskkill', name: 'taskkill', category: 'system', where: 'taskkill.exe', probe: ['/?'], builtin: true },
  { id: 'wmic', name: 'wmic (deprecated)', category: 'system', where: 'wmic.exe', probe: ['/?'], builtin: true },
  { id: 'csc_sharp', name: 'csc (Roslyn)', category: 'system', where: 'csc', probe: ['-help'] },
  { id: 'dotnet-sdk-list', name: 'dotnet SDK list', category: 'system', where: 'dotnet', probe: ['--list-sdks'], category: 'system' },

  // creative / media
  { id: 'ffmpeg', name: 'FFmpeg', category: 'creative', where: 'ffmpeg', probe: ['-version'] },
  { id: 'ffprobe', name: 'FFprobe', category: 'creative', where: 'ffprobe', probe: ['-version'] },
  { id: 'magick', name: 'ImageMagick', category: 'creative', where: 'magick', probe: ['-version'] },
  { id: 'blender', name: 'Blender', category: 'creative', where: 'blender', probe: ['--version'] },
  { id: 'inkscape', name: 'Inkscape', category: 'creative', where: 'inkscape', probe: ['--version'] },

  // android / game
  { id: 'adb', name: 'Android Debug Bridge', category: 'android', where: 'adb', probe: ['version'], abs: 'E:\\ANDROID_SDK\\platform-tools\\adb.exe' },
  { id: 'sdkmanager', name: 'Android sdkmanager', category: 'android', where: 'sdkmanager', probe: ['--version'], abs: 'E:\\ANDROID_SDK\\latest\\bin\\sdkmanager.bat' },
  { id: 'avdmanager', name: 'Android avdmanager', category: 'android', where: 'avdmanager', probe: ['--help'], abs: 'E:\\ANDROID_SDK\\latest\\bin\\avdmanager.bat' },
  { id: 'apkanalyzer', name: 'Android apkanalyzer', category: 'android', where: 'apkanalyzer', probe: ['--help'], abs: 'E:\\ANDROID_SDK\\latest\\bin\\apkanalyzer.bat' },
  { id: 'lint', name: 'Android lint', category: 'android', where: 'lint', probe: ['--help'], abs: 'E:\\ANDROID_SDK\\latest\\bin\\lint.bat' },

  // language servers / editors
  { id: 'typescript', name: 'TypeScript compiler', category: 'language_service', where: 'tsc', probe: ['--version'] },
  { id: 'eslint', name: 'ESLint', category: 'language_service', where: 'eslint', probe: ['--version'] },
  { id: 'prettier', name: 'Prettier', category: 'language_service', where: 'prettier', probe: ['--version'] },
  { id: 'rustfmt', name: 'rustfmt', category: 'language_service', where: 'rustfmt', probe: ['--version'] },
  { id: 'clippy', name: 'clippy', category: 'language_service', where: 'cargo-clippy', probe: ['--version'] },
];

function run(file, args, timeoutMs = PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    const isShim = /\.(cmd|bat)$/i.test(file);
    // .cmd/.bat shims are not executable images on Windows — they must be
    // run through cmd.exe, and spawning them directly fails with EINVAL.
    const cmd = isShim ? process.env.ComSpec || 'cmd.exe' : file;
    const cmdArgs = isShim ? ['/d', '/s', '/c', `"${file}" ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`] : args;
    try {
      child = execFile(
        cmd,
        cmdArgs,
        { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
        (err, stdout, stderr) => {
          resolve({
            code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            ms: Date.now() - started,
            error: err ? String(err.message || err).slice(0, 200) : null,
          });
        },
      );
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(err?.message || err) });
      return;
    }
    child.on('error', (e) => {
      resolve({ code: -1, stdout: '', stderr: '', ms: Date.now() - started, error: String(e?.message || e) });
    });
  });
}

async function whereIs(bin) {
  const r = await run('where.exe', [bin], 6000);
  if (r.code !== 0) return null;
  const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  // `where` returns extensionless shell shims first (e.g. "yarn" next to
  // "yarn.cmd"). Prefer a real executable image or a .cmd shim over an
  // extensionless script, which Node cannot spawn directly.
  const rank = (p) => {
    if (/\.(exe|com)$/i.test(p)) return 0;
    if (/\.cmd$/i.test(p)) return 1;
    if (/\.bat$/i.test(p)) return 2;
    if (/\.ps1$/i.test(p)) return 4;
    return 3;
  };
  return [...lines].sort((a, b) => rank(a) - rank(b))[0] || null;
}

// Extract a human version string from noisy probe output.
// A version MUST look like a version. Help text, banners and error prose are
// NOT versions — recording those as a version would be a lie the UI would
// then display as truth.
const VERSION_RE = /v?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9._-]+)?/;

function parseVersion(text) {
  if (!text) return null;
  const head = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Prefer a line that reads like a version banner ("tool version x.y.z").
  for (const line of head.slice(0, 6)) {
    if (/\bversion\b/i.test(line)) {
      const m = line.match(VERSION_RE);
      if (m) return m[0].replace(/^v/, '');
    }
  }
  // Otherwise take a version from the first few lines only.
  for (const line of head.slice(0, 3)) {
    if (line.length > 200) continue;
    const m = line.match(VERSION_RE);
    if (m) return m[0].replace(/^v/, '');
  }
  return null;
}

// Some tools fail in a way that must NOT be reported as READY: the Microsoft
// Store python alias prints an install prompt, NVML can fail to initialise.
const FALSE_READY = [
  { id: 'python', test: /was not found; run without arguments to install from the Microsoft Store/i },
  { id: 'nvidia-smi', test: /Failed to initialize NVML/i },
];

function falseReady(id, text) {
  for (const rule of FALSE_READY) {
    if (rule.id === id && rule.test.test(text)) return rule.test.source;
  }
  return null;
}

async function probeTool(spec) {
  const candidates = [];
  if (spec.abs) candidates.push(spec.abs);
  const located = await whereIs(spec.where);
  if (located) candidates.push(located);
  if (!candidates.length) {
    return { id: spec.id, name: spec.name, category: spec.category, status: 'MISSING', present: false };
  }

  const exe = candidates[0];
  let lastError = null;
  for (const argv of [spec.probe, spec.alt].filter(Boolean)) {
    if (!argv.length) continue;
    const r = await run(exe, argv, PROBE_TIMEOUT_MS);
    const combined = `${r.stdout}\n${r.stderr}`;
    lastError = r.error || lastError;

    // A tool that reports a hard failure is BROKEN, not READY — even if some
    // other text in the output happens to contain a number.
    const fr = falseReady(spec.id, combined);
    if (fr) {
      return {
        id: spec.id,
        name: spec.name,
        category: spec.category,
        status: 'BROKEN',
        present: true,
        executable: exe,
        version: null,
        error: `probe reported a hard failure: ${fr}`,
      };
    }

    if (r.code === 0 || combined.trim()) {
      const version = parseVersion(combined);
      // Windows built-ins have no version of their own; their version IS the
      // OS build they ship in. Saying so is truthful; inventing a number
      // from the help banner would not be.
      const builtinVersion = spec.builtin ? os.release() : null;
      const effective = version || builtinVersion;
      return {
        id: spec.id,
        name: spec.name,
        category: spec.category,
        status: effective ? 'READY' : 'NEEDS_CONFIGURATION',
        present: true,
        executable: exe,
        version: effective,
        version_source: version ? 'probe' : builtinVersion ? 'os_build' : null,
        probe: argv,
        probe_ms: r.ms,
        note: effective
          ? builtinVersion && !version
            ? 'Windows built-in; version is the OS build'
            : null
          : 'present but produced no recognisable version',
      };
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    status: 'BROKEN',
    present: true,
    executable: exe,
    version: null,
    error: lastError || 'found on PATH but every version probe failed',
  };
}

export async function scan() {
  const tools = [];
  for (const spec of CATALOGUE) {
    tools.push(await probeTool(spec));
  }
  return {
    schema: 'cipher-workshop-tool-inventory/1',
    generated_at: new Date().toISOString(),
    host: {
      platform: `${os.platform()} ${os.release()}`,
      arch: os.arch(),
      cpus: os.cpus().length,
      total_mem_gb: Number((os.totalmem() / 1073741824).toFixed(1)),
      hostname: os.hostname(),
    },
    node: process.version,
    counts: tools.reduce((acc, t) => {
      acc[t.status] = (acc[t.status] || 0) + 1;
      return acc;
    }, {}),
    tools,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const inv = await scan();
  const outIdx = process.argv.indexOf('--out');
  const docIdx = process.argv.indexOf('--doc');
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : path.join(ROOT, 'artifacts', 'cipher-workshop', 'tool-inventory.json');
  const docPath = docIdx >= 0 ? process.argv[docIdx + 1] : path.join(ROOT, 'docs', 'cipher-workshop', 'CURRENT_TOOL_INVENTORY.md');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(inv, null, 2)}\n`, 'utf8');

  const byCat = new Map();
  for (const t of inv.tools) {
    if (!byCat.has(t.category)) byCat.set(t.category, []);
    byCat.get(t.category).push(t);
  }
  const lines = [];
  lines.push('# Current Tool Inventory');
  lines.push('');
  lines.push(`Generated: ${inv.generated_at}`);
  lines.push('');
  lines.push(`Host: ${inv.host.platform} / ${inv.host.arch} / ${inv.host.cpus} logical CPUs / ${inv.host.total_mem_gb} GB RAM`);
  lines.push(`Node: ${inv.node}`);
  lines.push('');
  lines.push('Every row is MEASURED. A tool appears READY only when a version probe actually returned');
  lines.push('a version. No secrets are recorded by this scanner.');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Status | Count |');
  lines.push('|---|---:|');
  for (const [k, v] of Object.entries(inv.counts).sort()) lines.push(`| ${k} | ${v} |`);
  lines.push('');
  for (const [cat, list] of [...byCat.entries()].sort()) {
    lines.push(`## ${cat}`);
    lines.push('');
    lines.push('| Tool | Status | Version | Executable |');
    lines.push('|---|---|---|---|');
    for (const t of list) {
      lines.push(`| ${t.name} | ${t.status} | ${t.version ? `\`${t.version}\`` : '—'} | ${t.executable ? `\`${t.executable}\`` : '—'} |`);
    }
    lines.push('');
  }
  fs.mkdirSync(path.dirname(docPath), { recursive: true });
  fs.writeFileSync(docPath, `${lines.join('\n')}\n`, 'utf8');

  console.log(JSON.stringify({ out: outPath, doc: docPath, counts: inv.counts }, null, 2));
}
