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

export async function topLevel({ repo } = {}) {
  if (!repo) return null;
  const r = await exec('git', ['-C', repo, 'rev-parse', '--show-toplevel'], { timeoutMs: 8000 });
  return r.code === 0 ? r.stdout.trim() : null;
}

export async function upstream({ repo } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const u = await exec('git', ['-C', repo, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { timeoutMs: 8000 });
  if (u.code !== 0) {
    return { ok: true, upstream: null, ahead: null, behind: null, reason: 'NO_UPSTREAM' };
  }
  const name = u.stdout.trim();
  const c = await exec('git', ['-C', repo, 'rev-list', '--left-right', '--count', `${name}...HEAD`], { timeoutMs: 10000 });
  if (c.code !== 0) {
    return { ok: true, upstream: name, ahead: null, behind: null, reason: 'COUNT_UNAVAILABLE' };
  }
  const [behind, ahead] = c.stdout.trim().split(/\s+/).map((n) => Number(n));
  return { ok: true, upstream: name, ahead: Number.isFinite(ahead) ? ahead : null, behind: Number.isFinite(behind) ? behind : null };
}

export async function worktrees({ repo } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const r = await exec('git', ['-C', repo, 'worktree', 'list', '--porcelain'], { timeoutMs: 12000 });
  if (r.code !== 0) return { ok: false, error: r.error || 'WORKTREE_LIST_FAILED', detail: r.stderr };
  const blocks = r.stdout.split(/\r?\n\r?\n/).filter((b) => b.trim());
  const trees = blocks.map((block) => {
    const out = {};
    for (const line of block.split(/\r?\n/)) {
      const [key, ...rest] = line.split(' ');
      const value = rest.join(' ');
      if (key === 'worktree') out.path = value;
      else if (key === 'HEAD') out.head = value;
      else if (key === 'branch') out.branch = value;
      else if (key === 'bare') out.bare = true;
      else if (key === 'detached') out.detached = true;
      else if (key === 'locked') out.locked = value || true;
    }
    return out;
  });
  return { ok: true, worktrees: trees, count: trees.length };
}

export async function commonDir({ repo } = {}) {
  if (!repo) return null;
  const r = await exec('git', ['-C', repo, 'rev-parse', '--git-common-dir'], { timeoutMs: 8000 });
  if (r.code !== 0) return null;
  const value = r.stdout.trim();
  return path.resolve(repo, value);
}

export async function trackedFiles({ repo, limit = 5000 } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const r = await exec('git', ['-C', repo, 'ls-files'], { timeoutMs: 20000 });
  if (r.code !== 0) return { ok: false, error: r.error || 'LS_FILES_FAILED' };
  const files = r.stdout.split(/\r?\n/).filter(Boolean);
  return { ok: true, files: files.slice(0, limit), total: files.length, truncated: files.length > limit };
}

export async function sizeEstimate({ repo } = {}) {
  if (!repo) return null;
  const r = await exec('git', ['-C', repo, 'count-objects', '-vH'], { timeoutMs: 12000 });
  if (r.code !== 0) return null;
  const out = {};
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = line.match(/^([^:]+):\s*(.+)$/);
    if (m) out[m[1].trim()] = m[2].trim();
  }
  return { source: 'git count-objects -vH', ...out };
}

// Fast discovery variant: normal untracked summarization (not "all"), a
// bounded timeout, and no claim of success on timeout. Deep tool calls still
// use status() with the full deterministic view.
export async function statusFast({ repo, timeoutMs = 8000 } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const head = await exec('git', ['-C', repo, 'rev-parse', 'HEAD'], { timeoutMs: 5000 });
  if (head.code !== 0) return { ok: false, error: 'NOT_A_REPO', detail: head.stderr };
  const branch = await exec('git', ['-C', repo, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: 5000 });
  const porcelain = await exec(
    'git',
    ['-C', repo, '-c', 'core.untrackedCache=false', 'status', '--porcelain=v1', '--untracked-files=normal'],
    { timeoutMs },
  );
  if (porcelain.code !== 0) return { ok: false, error: porcelain.error || 'STATUS_FAILED', detail: porcelain.stderr };
  let remote = null;
  const rem = await exec('git', ['-C', repo, 'remote', 'get-url', 'origin'], { timeoutMs: 5000 });
  if (rem.code === 0) remote = rem.stdout.trim();
  const lines = porcelain.stdout.split(/\r?\n/).filter(Boolean);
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
    mode: 'FAST_DISCOVERY',
  };
}

export async function trackedSecretFiles({ repo, timeoutMs = 8000 } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const r = await exec('git', [
    '-C', repo, 'ls-files', '--cached', '--',
    '.env', '*.env', '.npmrc', '.git-credentials',
    'id_rsa', 'id_ed25519', '*.pem', '*.p12', '*.pfx', '*.key',
    'credentials*', 'secrets*', 'wallet*',
  ], { timeoutMs });
  if (r.code !== 0) return { ok: false, error: r.error || 'LS_FILES_FAILED' };
  const files = r.stdout.split(/\r?\n/).filter(Boolean);
  return { ok: true, files: files.slice(0, 100), total: files.length, truncated: files.length > 100 };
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
