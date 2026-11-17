// PLUGIN: git-review
//
// Reads the workspace's Git state and returns a structured review of what
// changed. It is a READ-ONLY review: it never commits, never stages, never
// touches the working tree. It declares exactly what it needs - read access
// to the workspace, and the ability to run git - and the sandbox grants
// exactly that and nothing else.
//
// Input  (stdin): { workspace, repo?, max_files? }
// Output (stdout): one JSON object.

import { spawn } from 'node:child_process';
import path from 'node:path';

function git(cwd, args, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill(); resolve({ ok: false, error: 'git timed out', stdout: '', stderr: '' }); }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.once('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: String(e?.message || e), stdout: '', stderr: '' }); });
    child.once('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, code, stdout: out, stderr: err }); });
  });
}

const input = await new Promise((resolve) => {
  let buf = '';
  process.stdin.on('data', (d) => { buf += d; });
  process.stdin.on('end', () => {
    try { resolve(JSON.parse(buf || '{}')); } catch { resolve({}); }
  });
});

const workspace = input.workspace ? path.resolve(input.workspace) : process.cwd();
const repo = input.repo ? path.resolve(input.repo) : workspace;
const maxFiles = Number(input.max_files) || 200;

const result = { plugin: 'git-review', workspace, repo, checked_at: new Date().toISOString() };

const inside = await git(repo, ['rev-parse', '--show-toplevel']);
if (!inside.ok) {
  result.ok = false;
  result.error = 'the workspace is not inside a git repository';
  result.detail = (inside.stderr || inside.error || '').trim().slice(0, 300);
  process.stdout.write(JSON.stringify(result));
  process.exit(0);
}
result.repository_root = inside.stdout.trim();

const status = await git(repo, ['status', '--porcelain=v1', '--branch']);
result.status = status.stdout.trim().split(/\r?\n/).filter(Boolean).slice(0, maxFiles);
result.branch = (status.stdout.match(/^##\s+(.+)$/m) || [])[1] || null;
result.dirty = result.status.some((l) => !l.startsWith('##'));

const stat = await git(repo, ['diff', '--stat']);
result.diff_stat = stat.stdout.trim();

const names = await git(repo, ['diff', '--name-status']);
result.files = names.stdout.trim().split(/\r?\n/).filter(Boolean).slice(0, maxFiles)
  .map((line) => {
    const parts = line.split('\t');
    return { status: parts[0], path: parts[parts.length - 1] };
  });

// The actual patch, bounded. A review needs the diff, not a file list.
const diff = await git(repo, ['diff', '--unified=3']);
const maxDiff = 200_000;
result.diff = diff.stdout.length > maxDiff
  ? diff.stdout.slice(0, maxDiff) + `\n... [truncated at ${maxDiff} characters]`
  : diff.stdout;
result.diff_truncated = diff.stdout.length > maxDiff;

const recent = await git(repo, ['log', '-5', '--pretty=format:%h %ad %s', '--date=short']);
result.recent_commits = recent.stdout.trim().split(/\r?\n/).filter(Boolean);

result.ok = true;
result.summary = `${result.files.length} changed file(s) on ${result.branch || 'an unknown branch'}`;
process.stdout.write(JSON.stringify(result));
