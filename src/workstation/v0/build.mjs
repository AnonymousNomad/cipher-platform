import { exec } from './proc.mjs';
import { detectProject } from './git.mjs';
import { execPreflight } from './storage.mjs';
import { runInAppContainerAsync } from '../../sandbox/appcontainer.mjs';

// Storage-admission preflight — the SHARED boundary for build_execute and
// test_execute. Runs before any spawn; a RESTRICTED verdict prevents
// exec() from ever being called, so no child process is created.
// `approval` (operator-originated HTTP call) is the existing override
// mechanism — not a new entitlement.
async function storageGate(repo, workloadClass, approval) {
  const pre = await execPreflight(repo, workloadClass, { approval: !!approval });
  if (!pre.allowed) {
    return {
      ok: false,
      error: 'STORAGE_RESTRICTED',
      spawned: false,
      storage_preflight: { ...pre, spawned: false },
    };
  }
  return pre;
}

// Build + test execution (interfaces #6, #7). Long-running; bounded by timeout.
// The result carries the RAW exit code and a parsed summary. A run that could
// not start (binary missing) is reported as START_FAILED, never as a pass.

const BUILD_CMDS = {
  cargo: { file: 'cargo', args: ['build'] },
  npm: { file: 'npm.cmd', args: ['run', 'build'] },
  gradle: { file: 'gradle', args: ['build'] },
  cmake: { file: 'cmake', args: ['--build', 'build'] },
  python: { file: 'python', args: ['-m', 'compileall', '.'] },
};

const TEST_CMDS = {
  cargo: { file: 'cargo', args: ['test'] },
  npm: { file: 'npm.cmd', args: ['test'] },
  gradle: { file: 'gradle', args: ['test'] },
  cmake: { file: 'ctest', args: [] },
  python: { file: 'python', args: ['-m', 'pytest'] },
};

// ONE PLACE DECIDES WHICH LAYER RUNS A BUILD OR A TEST. The host path is
// unchanged; the sandbox is opt-in and runs the SAME argv vector inside the
// AppContainer. A sandboxed build has no network, so one that fetches
// dependencies will fail — that is the boundary, and the caller opted into it.
// The repository is read-granted by default; a write directory must be named,
// because a build that cannot write its outputs is not a build.
async function runCommand({ file, args, repo, timeoutMs, sandbox }) {
  if (!sandbox) {
    const r = await exec(file, args, { timeoutMs, cwd: repo });
    return { ...r, layer: 'host' };
  }
  const options = sandbox === true ? {} : (sandbox || {});
  const started = Date.now();
  const run = await runInAppContainerAsync({
    argv: [file, ...args],
    readDir: options.read || repo || undefined,
    workDir: options.write || undefined,
    cwd: repo || undefined,
    env: options.env || null,
    timeoutMs,
  });
  return {
    code: typeof run.exit_code === 'number' ? run.exit_code : -1,
    stdout: String(run.stdout || ''),
    stderr: String(run.stderr || ''),
    timedOut: run.timed_out === true,
    error: run.ok === true ? null : (run.reason || 'SANDBOX_RUN_FAILED'),
    ms: Date.now() - started,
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

function parseCargo(text) {
  const m = text.match(/test result: (\w+)\.\s+(\d+) passed;\s+(\d+) failed;\s+(\d+) ignored/);
  if (!m) return null;
  return { passed: Number(m[2]), failed: Number(m[3]), ignored: Number(m[4]), raw: m[0] };
}

function parseGeneric(text) {
  const nodePass = text.match(/pass[ ]+([0-9]+)/i);
  const nodeFail = text.match(/fail[ ]+([0-9]+)/i);
  const pass = text.match(/([0-9]+)[ ]+passing/) || nodePass;
  const fail = text.match(/([0-9]+)[ ]+failing/) || nodeFail;
  if (!pass && !fail) return null;
  return { passed: pass ? Number(pass[1]) : 0, failed: fail ? Number(fail[1]) : 0, ignored: 0 };
}

export async function build({ repo, system = null, target = null, package: pkg = null, args: argsOverride = null, timeoutMs = 900000, approval = null, sandbox = null } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const pre = await storageGate(repo, 'BUILD_HEAVY', approval);
  if (!pre.allowed) return pre; // STORAGE_RESTRICTED — spawn prevented
  const det = detectProject({ dir: repo });
  const sys = system || det.primary;
  const spec = BUILD_CMDS[sys];
  if (!spec) return { ok: false, error: 'NO_BUILD_SYSTEM', detected: det };
  // Scope: explicit args > package-scoped > target-scoped > full. Scoping a
  // workspace build to one package avoids compiling every bin/example member.
  let args;
  if (argsOverride) args = argsOverride;
  else if (pkg && sys === 'cargo') args = [...spec.args, '-p', pkg];
  else if (target) args = [...spec.args, '-p', target];
  else args = spec.args;
  const r = await runCommand({ file: spec.file, args, repo, timeoutMs, sandbox });
  return {
    ok: r.code === 0,
    system: sys,
    command: `${spec.file} ${args.join(' ')}`,
    exit_code: r.code,
    timed_out: r.timedOut,
    error: r.error,
    ms: r.ms,
    tail: tail(r.stderr || r.stdout),
    storage_preflight: { ...pre, spawned: true },
    layer: r.layer,
    ...(r.sandbox ? { sandbox: r.sandbox } : {}),
  };
}

export async function test({ repo, system = null, target = null, package: pkg = null, args: argsOverride = null, timeoutMs = 900000, approval = null, sandbox = null } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const pre = await storageGate(repo, 'VERIFY_HEAVY', approval);
  if (!pre.allowed) return pre; // STORAGE_RESTRICTED — spawn prevented
  const det = detectProject({ dir: repo });
  const sys = system || det.primary;
  const spec = TEST_CMDS[sys];
  if (!spec) return { ok: false, error: 'NO_TEST_SYSTEM', detected: det };
  let args;
  if (argsOverride) args = argsOverride;
  else if (sys === 'cargo') {
    const p = pkg || target;
    args = p ? [...spec.args, '-p', p] : spec.args;
  } else args = spec.args;
  const r = await runCommand({ file: spec.file, args, repo, timeoutMs, sandbox });
  const all = `${r.stdout}\n${r.stderr}`;
  const parsed = sys === 'cargo' ? parseCargo(all) : parseGeneric(all);
  return {
    ok: r.code === 0,
    system: sys,
    command: `${spec.file} ${args.join(' ')}`,
    exit_code: r.code,
    timed_out: r.timedOut,
    error: r.error,
    ms: r.ms,
    summary: parsed,
    passed: parsed ? parsed.passed : null,
    failed: parsed ? parsed.failed : null,
    tail: tail(r.stdout || r.stderr),
    storage_preflight: { ...pre, spawned: true },
    layer: r.layer,
    ...(r.sandbox ? { sandbox: r.sandbox } : {}),
  };
}

function tail(text, maxChars = 1200) {
  if (!text) return '';
  const t = String(text);
  return t.length > maxChars ? t.slice(-maxChars) : t;
}
