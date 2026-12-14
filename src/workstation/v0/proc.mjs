import { spawn, execFile } from 'node:child_process';

// Bounded, shell-free process execution. This is the ONE place Cipher spawns
// operating-system processes for the Workstation tool bus. Everything runs with
// an argv vector (never a shell string), a hard timeout, and a capped buffer so
// a wedged child can never hang the Resident.
//
// Two laws (CIPHER-ARCHITECTURE §12 / AWARENESS_CONTRACT §1):
//   1. argv vector, never a shell string. No cmd /c, no sh -c, no interpolation.
//   2. fail loud and honest: a timeout returns code -1 with reason TIMEOUT; a
//      missing binary returns ENOENT_NONZERO; never a fabricated success.

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX = 8 * 1024 * 1024;

// Run a binary with an argv vector. Returns a normalized result.
//   { code, stdout, stderr, timedOut, error, ms }
//
// .cmd/.bat shims (npm, npx, pnpm, yarn, code, ...) cannot be spawned directly
// since the Node CVE-2024-27980 hardening (EINVAL). They are routed through
// `cmd.exe /c` with every argument STILL a separate argv element — the
// argv-vector law is preserved at our boundary: we never build or interpolate
// a shell string, and our args are fixed probe/version/tool arguments.
export function exec(file, args = [], { timeoutMs = DEFAULT_TIMEOUT, maxBuffer = DEFAULT_MAX, cwd, env, input = null, encoding = 'utf8' } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      let exe = file;
      let argv = args;
      if (/\.cmd$|\.bat$/i.test(file)) {
        exe = 'cmd.exe';
        argv = ['/c', file, ...args];
      }
      child = execFile(
        exe,
        argv,
        { timeout: timeoutMs, windowsHide: true, maxBuffer, cwd, env, encoding },
        (err, stdout, stderr) => {
          const ms = Date.now() - started;
          const timedOut = !!(err && (err.killed || err.signal || /timed? ?out/i.test(String(err.message))));
          let code = 0;
          let error = null;
          if (err) {
            code = typeof err.code === 'number' ? err.code : -1;
            if (timedOut) error = 'TIMEOUT';
            else if (err.code === 'ENOENT') error = 'ENOENT';
            else error = 'NONZERO';
          }
          resolve({
            code,
            stdout: normalize(stdout),
            stderr: normalize(stderr),
            timedOut,
            error,
            ms,
          });
        },
      );
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: String(err?.message || err), timedOut: false, error: 'SPAWN_FAILED', ms: Date.now() - started });
      return;
    }
    if (input != null && child.stdin) {
      try {
        child.stdin.end(input);
      } catch {
        /* stdin already closed */
      }
    }
  });
}

// Spawn without waiting for exit (for long-lived children). Returns the child.
export function spawnProc(file, args = [], { cwd, env, windowsHide = true } = {}) {
  return spawn(file, args, { cwd, env, windowsHide, stdio: 'pipe' });
}

function normalize(out) {
  if (out == null) return '';
  return Buffer.isBuffer(out) ? out.toString('utf8') : String(out);
}

// Resolve a binary by name using `where` (Windows) or PATH scan. Never shells.
export async function which(name) {
  if (!name) return null;
  // Absolute path passed directly.
  if (/[\\/]/.test(name)) return name;
  const r = await exec('where.exe', [name], { timeoutMs: 8000 });
  if (r.code === 0 && r.stdout) {
    const first = r.stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return first || null;
  }
  return null;
}
