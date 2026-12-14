// THE APP-CONTAINER SANDBOX - a kernel-enforced boundary for workspace code.
//
// The product's path policy is user-space: it compares real paths and refuses
// symlink escapes, which is better than the pattern that failed publicly, and it
// is still a guardrail rather than a boundary. This module runs a command inside
// an AppContainer token, which the kernel enforces: with no capability in the
// list the process has no network at all, and it can touch only the paths whose
// ACL names its package SID.
//
// The process runs in the package's own AC folder, because an AppContainer token
// cannot traverse the user's profile into a temp directory. A caller may name a
// directory to write and a directory to read; each is granted only if the grant
// succeeds, and every grant is revoked when the run ends.
//
// THE COMMAND IS NAMED ONE WAY OR THE OTHER. A string goes to cmd.exe, for a
// caller that wants a shell. An argv vector goes to CreateProcess directly, for
// a caller whose law is no shell string.
//
// THE CHILD'S STANDARD HANDLES ARE REAL HANDLES, and the launcher's handle list
// makes them the only handles it inherits - so a sandboxed process cannot reach
// the launcher's own stdout, which is the stream this module parses as the
// result.
//
// It installs nothing and reboots nothing, and it removes the directory and the
// profile it created.
//
// TWO RUNNERS, ONE LAUNCHER. runInAppContainer is synchronous and blocks this
// process's event loop for the whole run. runInAppContainerAsync does not, and
// it is the one to use from the daemon: a measurement taken with the
// synchronous runner while this process owns a listener proves nothing, because
// the listener cannot answer while the runner holds the loop.

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_CONTAINER_SCHEMA = 'cipher-appcontainer-run/2';

const LAUNCHER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'appcontainer-launcher.ps1');
const POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';

// Every run in one process gets its own container name, so two concurrent runs
// cannot delete each other's profile.
let sequence = 0;
const nextContainerName = () => 'cipher-sandbox-' + process.pid + '-' + (++sequence);

// THE VECTOR TRAVELS AS BASE64. JSON on the command line would carry quote
// characters through PowerShell's -File parser, which does not read them the way
// the C runtime does; base64 has neither quotes nor spaces.
function launcherArgs({ workDir = '', readDir = '', cwd = '', command = '', argv = null, env = null, timeoutMs = 60000, containerName }) {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', LAUNCHER];
  if (Array.isArray(argv) && argv.length) {
    args.push('-ArgvB64', Buffer.from(JSON.stringify(argv.map((value) => String(value))), 'utf8').toString('base64'));
  } else {
    args.push('-Command', String(command));
  }
  args.push('-ContainerName', String(containerName || nextContainerName()));
  args.push('-TimeoutSeconds', String(Math.max(1, Math.ceil(timeoutMs / 1000))));
  if (workDir) args.push('-WorkDir', String(workDir));
  if (readDir) args.push('-ReadDir', String(readDir));
  if (cwd) args.push('-Cwd', String(cwd));
  return args;
}

// The launcher prints one JSON line. Whatever it printed BEFORE that line is
// returned as well: if a sandboxed process could reach the launcher's stdout it
// would appear there, and a test can prove that it does not.
// AN ENVIRONMENT OVERRIDE IS REFUSED BY NAME. Three methods were measured and
// all three failed: a block marshalled from a string, a block built as bytes
// (both ERROR_ENVVAR_NOT_FOUND, 203), and a minimal environment for the launcher
// itself (which broke 10 of 16 runs and stopped the toolchain resolving). The
// child still inherits the host's environment, and this refuses rather than
// silently ignoring an override a caller asked for. (MEASURED 2026-12-08.)
const hasEnvOverrides = (env) => Boolean(env) && typeof env === 'object' && Object.keys(env).length > 0;

function parseLauncherOutput(stdout) {
  const lines = String(stdout || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const last = lines.length ? lines[lines.length - 1] : '';
  let parsed = null;
  try { parsed = JSON.parse(last); } catch { parsed = null; }
  return { parsed, before: lines.slice(0, -1).join('\n').slice(-400) };
}

const hasWork = (command, argv) => Boolean(command) || (Array.isArray(argv) && argv.length > 0);

export function runInAppContainer({ workDir = '', readDir = '', cwd = '', command = '', argv = null, env = null, timeoutMs = 60000, containerName } = {}) {
  if (!hasWork(command, argv)) return { ok: false, reason: 'COMMAND_OR_ARGV_REQUIRED' };
  if (hasEnvOverrides(env)) return { ok: false, reason: 'ENVIRONMENT_NOT_SUPPORTED', detail: 'the child inherits the host environment; an override is not implemented' };
  const r = spawnSync(POWERSHELL, launcherArgs({ workDir, readDir, cwd, command, argv, env, timeoutMs, containerName }), {
    encoding: 'utf8', timeout: timeoutMs + 30000, windowsHide: true,
  });
  const { parsed, before } = parseLauncherOutput(r.stdout);
  if (!parsed) {
    return {
      ok: false, reason: 'LAUNCHER_DID_NOT_ANSWER', exit_code: r.status ?? null,
      stderr: String(r.stderr || '').slice(-400), stdout: String(r.stdout || '').slice(-400),
      launcher_stdout_before_json: before,
    };
  }
  return { schema: APP_CONTAINER_SCHEMA, ...parsed, launcher_stdout_before_json: before };
}

// The same run, without holding the event loop. Resolves with the same shape.
export function runInAppContainerAsync({ workDir = '', readDir = '', cwd = '', command = '', argv = null, env = null, timeoutMs = 60000, containerName } = {}) {
  if (!hasWork(command, argv)) return Promise.resolve({ ok: false, reason: 'COMMAND_OR_ARGV_REQUIRED' });
  if (hasEnvOverrides(env)) return Promise.resolve({ ok: false, reason: 'ENVIRONMENT_NOT_SUPPORTED', detail: 'the child inherits the host environment; an override is not implemented' });
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    let child;
    try {
      child = spawn(POWERSHELL, launcherArgs({ workDir, readDir, cwd, command, argv, env, timeoutMs, containerName }), { windowsHide: true });
    } catch (err) {
      finish({ ok: false, reason: 'LAUNCHER_SPAWN_FAILED', error: String(err?.message || err) });
      return;
    }
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    // The launcher enforces its own timeout and always answers; this is only the
    // backstop for a launcher that dies without printing.
    const backstop = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish({ ok: false, reason: 'LAUNCHER_TIMEOUT', stderr: stderr.slice(-400), stdout: stdout.slice(-400) });
    }, timeoutMs + 30000);
    child.on('error', (err) => {
      clearTimeout(backstop);
      finish({ ok: false, reason: 'LAUNCHER_SPAWN_FAILED', error: String(err?.message || err) });
    });
    child.on('close', (code) => {
      clearTimeout(backstop);
      const { parsed, before } = parseLauncherOutput(stdout);
      if (!parsed) {
        finish({
          ok: false, reason: 'LAUNCHER_DID_NOT_ANSWER', exit_code: code ?? null,
          stderr: stderr.slice(-400), stdout: stdout.slice(-400),
          launcher_stdout_before_json: before,
        });
        return;
      }
      finish({ schema: APP_CONTAINER_SCHEMA, ...parsed, launcher_stdout_before_json: before });
    });
  });
}
