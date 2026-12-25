import { exec } from './proc.mjs';
import { terminalPreflight } from './storage.mjs';
import { runInAppContainerAsync } from '../../sandbox/appcontainer.mjs';
import { recordTerminalRun } from './terminal-runs.mjs';

// Terminal execution — the ONE place Cipher runs shell commands. Two envs under
// the SAME workstation identity:
//   windows  -> cmd.exe or powershell.exe (no shell-string; we build the argv)
//   wsl      -> wsl.exe -d <distro> -- <argv...>     (Windows Subsystem for Linux)
//
// Law (AWARENESS_CONTRACT §1.2): the Windows env and the WSL env are recognized
// SEPARATELY. A WSL command never masquerades as a Windows command.
//
// argv-vector: callers pass an array of args. We never interpolate into a shell
// string. shell is only ever a *binary path + argv*, never cmd /c <string>.
//
// THE KERNEL LAYER. A caller may ask for the AppContainer: the same argv vector
// runs inside a token with no capability, so the command has no network and can
// touch only the directories this call grants. The layer is OPT-IN, because a
// sandboxed command cannot reach the network or any path that was not granted,
// and turning that on for every terminal command would break the ones that need
// both. Every result says which layer ran.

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
//   args: { env='windows', argv=[...], timeoutMs, cwd, approval,
//           sandbox: { read, write } | true }
// Returns { env, kind, argv, code, stdout, stderr, timedOut, error, ms, layer }.
// layer is 'host' or 'appcontainer'; with the sandbox the result also carries
// a sandbox block naming the container SID, the capabilities and the grants.
async function executeUnrecorded({ env = 'windows', argv, timeoutMs = 30000, cwd, approval = false, sandbox = null } = {}) {
  const meta = ENVS[env];
  if (!meta) {
    return { env, kind: null, argv: null, code: -1, stdout: '', stderr: '', timedOut: false, error: 'UNKNOWN_ENV', ms: 0, layer: 'host' };
  }
  if (!Array.isArray(argv) || argv.length === 0) {
    return { env, kind: meta.kind, argv: [], code: -1, stdout: '', stderr: '', timedOut: false, error: 'EMPTY_ARGV', ms: 0, layer: 'host' };
  }
  // Shared storage-admission boundary: terminal execution cannot bypass the
  // same matrix that gates test_execute/build_execute. On a DEGRADED volume
  // only the read-only allowlist is light; tests/builds/scripts are denied
  // before any child process exists.
  const storage = await terminalPreflight({ cwd, argv, env, approval: !!approval });
  if (!storage.allowed) {
    return { env, kind: meta.kind, argv: [...argv], code: -1, stdout: '', stderr: '', timedOut: false, error: 'STORAGE_RESTRICTED', storage_preflight: storage, spawned: false, ms: 0, layer: 'host' };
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

  if (sandbox) {
    return executeInSandbox({ env, meta, argv, file, finalArgv, timeoutMs, cwd, sandbox, storage });
  }

  const r = await exec(file, finalArgv, { timeoutMs, cwd });
  return { env, kind: meta.kind, argv: env === 'windows' ? argv : finalArgv, ...r, storage_preflight: storage, spawned: true, layer: 'host' };
}

// THE KERNEL LAYER, UNDER THE SAME ARGV VECTOR. The vector is handed to
// CreateProcess directly: no shell parses it, and cmd is used only when the
// caller named it.
async function executeInSandbox({ env, meta, argv, file, finalArgv, timeoutMs, cwd, sandbox, storage }) {
  const started = Date.now();
  const options = sandbox === true ? {} : (sandbox || {});
  // WSL CANNOT RUN INSIDE THE CONTAINER, and this host has no WSL2 at all. The
  // refusal is by name, never a silent fallback to the host.
  if (env === 'wsl') {
    return {
      env, kind: meta.kind, argv: [...argv], code: -1, stdout: '', stderr: '', timedOut: false,
      error: 'SANDBOX_WSL_UNAVAILABLE', spawned: false, ms: 0, layer: 'appcontainer', storage_preflight: storage,
    };
  }
  const vector = [file, ...finalArgv];
  // THE WORKING DIRECTORY IS READ-GRANTED BY DEFAULT. A command that runs in a
  // directory almost always has to read it; writing is the part that must be
  // named, so a caller that wants writes says so.
  const readDir = options.read || cwd || '';
  const writeDir = options.write || '';
  const run = await runInAppContainerAsync({
    argv: vector,
    readDir: readDir || undefined,
    workDir: writeDir || undefined,
    cwd: cwd || undefined,
    env: options.env || null,
    timeoutMs,
  });
  return {
    env,
    kind: meta.kind,
    argv: vector,
    code: typeof run.exit_code === 'number' ? run.exit_code : -1,
    stdout: String(run.stdout || ''),
    stderr: String(run.stderr || ''),
    timedOut: run.timed_out === true,
    error: run.ok === true ? null : (run.reason || 'SANDBOX_RUN_FAILED'),
    ms: Date.now() - started,
    storage_preflight: storage,
    spawned: run.ok === true,
    layer: 'appcontainer',
    sandbox: {
      sid: run.sid ?? null,
      capability_count: run.capability_count ?? null,
      granted_read: run.granted_read ?? [],
      granted_write: run.granted_write ?? [],
      revoked: run.revoked ?? [],
      revoke_failed: run.revoke_failed ?? [],
      cwd: run.cwd ?? null,
      launcher_stdout_before_json: run.launcher_stdout_before_json ?? '',
    },
  };
}

// THE RECORDED DOOR. Callers keep calling execute(); the wrapper records the run
// for the TERMINAL panel's feed and returns the result untouched.
export async function execute(args = {}) {
  const r = await executeUnrecorded(args);
  if (r && r.spawned !== false) {
    try {
      recordTerminalRun({ argv: r.argv || args.argv || [], env: args.env, cwd: args.cwd, layer: r.layer, code: r.code, ms: r.ms, timed_out: r.timedOut === true, error: r.error || null, stdout: r.stdout || '', stderr: r.stderr || '' });
    } catch { /* a ledger failure never changes the result */ }
  }
  return r;
}
