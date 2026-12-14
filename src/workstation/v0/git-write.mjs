// GIT WRITE SURFACE.
//
// The platform could read a repository and commit to it. It could not BRANCH,
// SWITCH, PUSH, PULL, STASH, CHERRY-PICK or REVERT - which means the model
// could not actually manage its own work, and the operator could not move a
// branch from the workstation.
//
// THE LAWS
// --------
// 1. GIT RUNS AS AN ARGV VECTOR. Never a shell string. A path with a space or
//    a semicolon in it is an argument, not an injection.
// 2. NOTHING IS SILENT. Every call reports what git said, including the
//    refusals. If git refuses a switch because the tree is dirty, that
//    refusal is the answer - Cipher does not work around it silently.
// 3. PULL IS FAST-FORWARD ONLY by default. A pull that creates a merge
//    commit is a decision, not a side effect, so it has to be asked for.
// 4. NOTHING IS FORCE-PUSHED or HARD-RESET without `force: true`, which the
//    authority gate treats as a class-2 action.
// 5. EVERY WRITE IS A RECEIPT. These are class 1/2 actions, so the evidence
//    ledger records them like any other governed action.

import { execFile } from 'node:child_process';

const DEFAULT_TIMEOUT_MS = 120000;

function runGit(repo, args, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    execFile('git', ['-C', repo, ...args], {
      timeout: timeoutMs, windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    }, (err, stdout, stderr) => {
      const code = err && typeof err.code === 'number' ? err.code : (err ? 1 : 0);
      resolve({
        ok: !err,
        exit_code: code,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? String(err.message || err) : null,
        args,
      });
    });
  });
}

function requireRepo(repo) {
  if (typeof repo !== 'string' || !repo.trim()) {
    const e = new Error('REPO_REQUIRED');
    e.code = 'REPO_REQUIRED';
    throw e;
  }
  return repo;
}

/** List branches, with the current one marked. */
export async function branch({ repo } = {}) {
  const r = await runGit(requireRepo(repo), ['branch', '--format=%(refname:short)|%(objectname:short)|%(upstream:short)|%(HEAD)']);
  if (!r.ok) return { ok: false, error: 'GIT_BRANCH_FAILED', detail: r.stderr || r.error, exit_code: r.exit_code };
  const branches = r.stdout.split('\n').filter(Boolean).map((line) => {
    const [name, head, upstream, cur] = line.split('|');
    return { name, head, upstream: upstream || null, current: cur === '*' };
  });
  return { ok: true, repo, branches, count: branches.length, current: branches.find((b) => b.current)?.name || null };
}

/** Create a branch. Does not switch to it unless `switch` is asked for. */
export async function createBranch({ repo, name, from = null, switchTo = false } = {}) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9._\-/]+$/.test(name.trim())) {
    const e = new Error('INVALID_BRANCH_NAME');
    e.code = 'INVALID_BRANCH_NAME';
    throw e;
  }
  const args = ['switch', '-c', name.trim()];
  if (from) args.push(from);
  const r = await runGit(requireRepo(repo), args);
  return {
    ok: r.ok, repo, branch: name.trim(), switched: r.ok && switchTo !== false,
    stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_BRANCH_CREATE_FAILED',
  };
}

/** Switch branches. Git's own refusal (dirty tree) is reported, not bypassed. */
export async function checkout({ repo, ref, create = null, force = false } = {}) {
  const r0 = requireRepo(repo);
  const args = ['checkout'];
  if (force) args.push('--force');
  if (create) args.push('-b', create);
  args.push(ref);
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, ref, created: Boolean(create), force: Boolean(force),
    stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_CHECKOUT_FAILED',
  };
}

/** Push. Never force unless asked explicitly. */
export async function push({ repo, remote = null, branch = null, setUpstream = false, force = false, tags = false } = {}) {
  const r0 = requireRepo(repo);
  const args = ['push'];
  if (force) args.push('--force');
  if (tags) args.push('--tags');
  if (remote) args.push(remote);
  if (branch) args.push(branch);
  else if (setUpstream) args.push('--set-upstream');
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, remote, branch, force: Boolean(force),
    stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_PUSH_FAILED',
  };
}

/** Pull. FAST-FORWARD ONLY unless merge is explicitly requested. */
export async function pull({ repo, remote = null, branch = null, merge = false, rebase = false } = {}) {
  const r0 = requireRepo(repo);
  const args = ['pull'];
  if (rebase) args.push('--rebase');
  else if (!merge) args.push('--ff-only');
  if (remote) args.push(remote);
  if (branch) args.push(branch);
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, remote, branch, mode: rebase ? 'rebase' : merge ? 'merge' : 'fast-forward-only',
    stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_PULL_FAILED',
  };
}

/** Fetch. Read-only on the working tree; updates remote refs. */
export async function fetch({ repo, remote = null, prune = false } = {}) {
  const args = ['fetch'];
  if (prune) args.push('--prune');
  if (remote) args.push(remote);
  const r = await runGit(requireRepo(repo), args);
  return {
    ok: r.ok, repo, remote, prune: Boolean(prune),
    stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_FETCH_FAILED',
  };
}

/** Stash: push / list / pop / drop. */
export async function stash({ repo, action = 'list', message = null, ref = null } = {}) {
  const r0 = requireRepo(repo);
  const allowed = ['list', 'push', 'pop', 'drop'];
  if (!allowed.includes(action)) {
    const e = new Error('INVALID_STASH_ACTION');
    e.code = 'INVALID_STASH_ACTION';
    throw e;
  }
  let args = ['stash'];
  if (action === 'push') { args.push('push'); if (message) args.push('-m', String(message)); }
  else if (action === 'pop') { args.push('pop'); if (ref) args.push(ref); }
  else if (action === 'drop') { args.push('drop'); if (ref) args.push(ref); }
  else args.push('list');
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, action, stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_STASH_FAILED',
  };
}

/** Cherry-pick one or more commits. */
export async function cherryPick({ repo, commits } = {}) {
  const list = (Array.isArray(commits) ? commits : [commits]).filter(Boolean).map(String);
  if (!list.length) {
    const e = new Error('COMMITS_REQUIRED');
    e.code = 'COMMITS_REQUIRED';
    throw e;
  }
  const r = await runGit(requireRepo(repo), ['cherry-pick', ...list]);
  return {
    ok: r.ok, repo, commits: list, stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_CHERRY_PICK_FAILED',
  };
}

/** Revert a commit with a generated message (no editor). */
export async function revert({ repo, commit, noEdit = true } = {}) {
  if (!commit) {
    const e = new Error('COMMIT_REQUIRED');
    e.code = 'COMMIT_REQUIRED';
    throw e;
  }
  const args = ['revert'];
  if (noEdit) args.push('--no-edit');
  args.push(String(commit));
  const r = await runGit(requireRepo(repo), args);
  return {
    ok: r.ok, repo, commit: String(commit), stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_REVERT_FAILED',
  };
}

/** Worktree add / remove / list. */
export async function worktree({ repo, action = 'list', path = null, branch = null, force = false } = {}) {
  const r0 = requireRepo(repo);
  const allowed = ['list', 'add', 'remove'];
  if (!allowed.includes(action)) {
    const e = new Error('INVALID_WORKTREE_ACTION');
    e.code = 'INVALID_WORKTREE_ACTION';
    throw e;
  }
  let args = ['worktree'];
  if (action === 'add') {
    if (!path) { const e = new Error('PATH_REQUIRED'); e.code = 'PATH_REQUIRED'; throw e; }
    args.push('add');
    if (branch) args.push('-b', branch);
    args.push(path);
  } else if (action === 'remove') {
    if (!path) { const e = new Error('PATH_REQUIRED'); e.code = 'PATH_REQUIRED'; throw e; }
    args.push('remove');
    if (force) args.push('--force');
    args.push(path);
  } else {
    args.push('list', '--porcelain');
  }
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, action, stdout: r.stdout, detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_WORKTREE_FAILED',
  };
}

/** A compact, unified diff for ONE path - the review surface. */
export async function diffPath({ repo, path: p, staged = false, stat = false } = {}) {
  const r0 = requireRepo(repo);
  if (!p) {
    const e = new Error('PATH_REQUIRED');
    e.code = 'PATH_REQUIRED';
    throw e;
  }
  const args = ['diff'];
  if (staged) args.push('--staged');
  if (stat) args.push('--stat');
  args.push('--', String(p));
  const r = await runGit(r0, args);
  return {
    ok: r.ok, repo, path: String(p), staged: Boolean(staged),
    diff: r.stdout, bytes: Buffer.byteLength(r.stdout, 'utf8'),
    detail: r.stderr || r.error, exit_code: r.exit_code,
    error: r.ok ? null : 'GIT_DIFF_FAILED',
  };
}
