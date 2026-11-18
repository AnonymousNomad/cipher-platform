import { exec } from './proc.mjs';
import { terminalPreflight } from './storage.mjs';

// Terminal execution — the ONE place Cipher runs shell commands. Two envs under
// the SAME workstation identity:
//   windows  -> cmd.exe or powershell.exe (no shell-string; we build the argv)
//   wsl      -> wsl.exe -d <distro> -- <argv...>     (Windows Subsystem for Linux)
//
// Law (AWARENESS_CONTRACT §1.2): the Windows env and the WSL env are recognized
// SEPARATELY. A WSL command never masquerades as a Windows command.
//
// argv-vector: callers pass an array of args. We never interpolate into a shell
// string. `shell` is only ever a *binary path + argv*, never `cmd /c <string>`.

const ENVS = {
  windows: { kind: 'windows', label: 'Windows (cmd.exe)' },
  powershell: { kind: 'windows', label: 'Windows (PowerShell)' },
  wsl: { kind: 'linux', label: 'WSL (Ubuntu-24.04)' },
};

let _wslDistro = null;
export function wslDistro() {
  return _wslDistro || 'Ubuntu-24.04';
}
export function setWslDistro(d) {
  if (d) _wslDistro = String(d);
  return wslDistro();
}

export function environments() {
  return Object.entries(ENVS).map(([k, v]) => ({ env: k, ...v }));
}

// Execute in a chosen environment.
//   args: { env='windows', argv=[...], timeoutMs, cwd }
// Returns { env, kind, argv, code, stdout, stderr, timedOut, error, ms }.
export async function execute({ env = 'windows', argv, timeoutMs = 30000, cwd, approval = false } = {}) {
  const meta = ENVS[env];
  if (!meta) {
    return { env, kind: null, argv: null, code: -1, stdout: '', stderr: '', timedOut: false, error: 'UNKNOWN_ENV', ms: 0 };
  }
  if (!Array.isArray(argv) || argv.length === 0) {
    return { env, kind: meta.kind, argv: [], code: -1, stdout: '', stderr: '', timedOut: false, error: 'EMPTY_ARGV', ms: 0 };
  }
  // Shared storage-admission boundary: terminal execution cannot bypass the
  // same matrix that gates test_execute/build_execute. On a DEGRADED volume
  // only the read-only allowlist is light; tests/builds/scripts are denied
  // before any child process exists.
  const storage = await terminalPreflight({ cwd, argv, env, approval: !!approval });
  if (!storage.allowed) {
    return { env, kind: meta.kind, argv: [...argv], code: -1, stdout: '', stderr: '', timedOut: false, error: 'STORAGE_RESTRICTED', storage_preflight: storage, spawned: false, ms: 0 };
  }
  let file;
  let finalArgv;
  if (env === 'wsl') {
    file = 'wsl.exe';
    finalArgv = ['-d', wslDistro(), '--', ...argv];
  } else if (env === 'powershell') {
    file = 'powershell.exe';
    // -Command last so the argv after it is the script + its arguments.
    finalArgv = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ...argv];
  } else {
    // windows: run the argv directly (node builtins via execFile). If the caller
    // wants a .exe/.cmd they pass it as argv[0]. We do NOT wrap in cmd /c.
    file = argv[0];
    finalArgv = argv.slice(1);
  }
  const r = await exec(file, finalArgv, { timeoutMs, cwd });
  return { env, kind: meta.kind, argv: env === 'windows' ? argv : finalArgv, ...r, storage_preflight: storage, spawned: true };
}
