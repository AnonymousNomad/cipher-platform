import fs from 'node:fs';
import path from 'node:path';
import { exec } from './proc.mjs';

// Git + project detection. Git runs via execFile with -C <repo> and no shell.
// Status/HEAD/branch are read from porcelain so the shape is stable.
//
// Project detection infers the build/test system from marker files only — it
// never claims a system the repo does not have (AWARENESS_CONTRACT §1.3).

const MARKERS = [
  { system: 'cargo', build: 'cargo build', test: 'cargo test', files: ['Cargo.toml'] },
  { system: 'npm', build: 'npm run build', test: 'npm test', files: ['package.json'] },
  { system: 'gradle', build: 'gradle build', test: 'gradle test', files: ['build.gradle', 'build.gradle.kts', 'settings.gradle'] },
  { system: 'cmake', build: 'cmake --build build', test: 'ctest', files: ['CMakeLists.txt'] },
  { system: 'msbuild', build: 'msbuild', test: 'vstest', files: ['.sln'] },
  { system: 'python', build: null, test: 'pytest', files: ['pyproject.toml', 'setup.py', 'pytest.ini'] },
];

export async function status({ repo } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const head = await exec('git', ['-C', repo, 'rev-parse', 'HEAD'], { timeoutMs: 10000 });
  if (head.code !== 0) return { ok: false, error: 'NOT_A_REPO', detail: head.stderr };
  const branch = await exec('git', ['-C', repo, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: 10000 });
  // Deterministic status: disable the untracked cache and read ALL untracked
  // files so the count cannot flap between invocations (cache-race flakiness).
  const porcelain = await exec(
    'git',
    ['-C', repo, '-c', 'core.untrackedCache=false', '-c', 'status.showUntrackedFiles=all', 'status', '--porcelain=v1'],
    { timeoutMs: 20000 },
  );
  let remote = null;
  const rem = await exec('git', ['-C', repo, 'remote', 'get-url', 'origin'], { timeoutMs: 8000 });
  if (rem.code === 0) remote = rem.stdout.trim();
  const lines = porcelain.stdout.split(/\r?\n/).filter(Boolean);
  // Distinguish tracked changes from untracked files. A repo whose only
  // porcelain lines are `??` (untracked) is TRACKED-CLEAN — untracked evidence
  // directories must not read as a dirty working tree.
  const tracked = lines.filter((l) => !l.startsWith('??'));
  const untracked = lines.filter((l) => l.startsWith('??'));
  return {
    ok: true,
    repo: path.resolve(repo),
    head: head.stdout.trim(),
    branch: branch.stdout.trim(),
    remote,
    dirty: tracked.length > 0,
    tracked_changes: tracked.length,
    untracked: untracked.length,
    changes: lines.length,
  };
}

export async function diff({ repo, path: p, staged = false } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const args = ['-C', repo, 'diff'];
  if (staged) args.push('--staged');
  if (p) args.push('--', p);
  const r = await exec('git', args, { timeoutMs: 20000 });
  return { ok: r.code === 0, diff: r.stdout, code: r.code, error: r.code === 0 ? null : r.error };
}

export async function log({ repo, n = 10 } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const r = await exec('git', ['-C', repo, 'log', `-n${Number(n) || 10}`, '--pretty=format:%h\t%H\t%an\t%ad\t%s'], { timeoutMs: 15000 });
  if (r.code !== 0) return { ok: false, error: r.error, detail: r.stderr };
  const entries = r.stdout.split(/\r?\n/).filter(Boolean).map((line) => {
    const [short, full, author, date, ...rest] = line.split('\t');
    return { short, full, author, date, subject: rest.join('\t') };
  });
  return { ok: true, count: entries.length, entries };
}

// Class-2 destructive-adjacent; Authority + assignment gates are upstream.
// Workstation-Grounded Truth law: the commit is planned against a LIVE
// preflight reading (not remembered state) and its effect is VERIFIED by
// asking the repository afterward — exit code alone is not proof.
export async function commit({ repo, message, add = [] } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  if (!message) return { ok: false, error: 'MESSAGE_REQUIRED' };

  // W2 preflight: refresh repo state live before mutating.
  const pre = await status({ repo });
  const preflight = pre?.ok
    ? { availability: 'CURRENT', branch: pre.branch, head: pre.head, dirty: pre.dirty }
    : { availability: 'UNAVAILABLE', error: pre?.error || 'preflight git status failed' };
  if (!pre?.ok) return { ok: false, error: 'PREFLIGHT_FAILED', preflight, detail: 'repository state could not be refreshed; refusing to mutate against remembered state' };

  if (Array.isArray(add) && add.length) {
    const a = await exec('git', ['-C', repo, 'add', '--', ...add], { timeoutMs: 15000 });
    if (a.code !== 0) return { ok: false, error: 'ADD_FAILED', detail: a.stderr, preflight };
  }
  const c = await exec('git', ['-C', repo, 'commit', '-m', String(message)], { timeoutMs: 30000 });
  if (c.code !== 0) return { ok: false, error: 'COMMIT_FAILED', detail: c.stdout + c.stderr, preflight };

  // W7 post-verification: ask the repo whether HEAD actually moved.
  const head = await exec('git', ['-C', repo, 'rev-parse', 'HEAD'], { timeoutMs: 8000 });
  const newHead = head.stdout.trim();
  const verified = !!newHead && newHead !== pre.head;
  return {
    ok: true,
    head: newHead,
    output: c.stdout.trim(),
    preflight,
    verification: {
      verified,
      verdict: verified ? 'VERIFIED' : 'NOT_VERIFIED',
      previous_head: pre.head,
      head_changed: verified,
      note: verified
        ? 'repository confirms HEAD moved'
        : 'command returned success but HEAD did not change; intended state change NOT_VERIFIED',
    },
  };
}

// Infer build/test system from marker files. Returns null system if none match.
export function detectProject({ dir } = {}) {
  if (!dir || !fs.existsSync(dir)) return { ok: false, error: 'DIR_NOT_FOUND', dir };
  const found = [];
  for (const m of MARKERS) {
    for (const f of m.files) {
      if (f === '.sln') {
        const slns = fs.readdirSync(dir).filter((x) => x.toLowerCase().endsWith('.sln'));
        if (slns.length) found.push({ system: m.system, marker: slns[0], build: m.build, test: m.test });
      } else if (fs.existsSync(path.join(dir, f))) {
        found.push({ system: m.system, marker: f, build: m.build, test: m.test });
      }
    }
  }
  return { ok: true, dir: path.resolve(dir), systems: found, primary: found[0]?.system || null };
}
