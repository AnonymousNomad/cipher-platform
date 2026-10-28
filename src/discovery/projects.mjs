import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { statusFast as gitStatusFast, upstream as gitUpstream, worktrees as gitWorktrees, commonDir as gitCommonDir, log as gitLog, trackedSecretFiles as gitTrackedSecretFiles, sizeEstimate as gitSize } from '../workstation/v0/git.mjs';
import { canonicalPath, shouldSkipDir } from './paths.mjs';

const MAX_READ = 16 * 1024;
const TEXT_MANIFESTS = ['Cargo.toml', 'pyproject.toml', 'setup.py', 'go.mod', 'CMakeLists.txt', 'build.gradle', 'build.gradle.kts', 'pubspec.yaml', 'Gemfile', 'composer.json'];

const MARKERS = [
  { file: 'package.json', tech: 'Node/JavaScript', build: 'npm' },
  { file: 'Cargo.toml', tech: 'Rust', build: 'cargo' },
  { file: 'pyproject.toml', tech: 'Python', build: 'python' },
  { file: 'setup.py', tech: 'Python', build: 'python' },
  { file: 'go.mod', tech: 'Go', build: 'go' },
  { file: 'CMakeLists.txt', tech: 'C/C++', build: 'cmake' },
  { file: 'build.gradle', tech: 'JVM/Android', build: 'gradle' },
  { file: 'build.gradle.kts', tech: 'JVM/Android', build: 'gradle' },
  { file: 'AndroidManifest.xml', tech: 'Android', build: 'gradle' },
  { file: 'pubspec.yaml', tech: 'Dart/Flutter', build: 'flutter' },
  { file: 'Gemfile', tech: 'Ruby', build: 'bundler' },
  { file: 'composer.json', tech: 'PHP', build: 'composer' },
  { file: 'project.godot', tech: 'Godot', build: 'godot' },
];

const LANG_BY_EXT = {
  '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.jsx': 'JavaScript',
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.py': 'Python', '.rs': 'Rust', '.go': 'Go',
  '.cs': 'C#', '.cpp': 'C++', '.cc': 'C++', '.c': 'C', '.h': 'C/C++', '.hpp': 'C++',
  '.java': 'Java', '.kt': 'Kotlin', '.swift': 'Swift', '.lua': 'Lua', '.gd': 'GDScript',
  '.sh': 'Shell', '.ps1': 'PowerShell', '.html': 'HTML', '.css': 'CSS', '.vue': 'Vue',
  '.dart': 'Dart', '.php': 'PHP', '.rb': 'Ruby',
};

const SECRET_NAME = [
  /(^|[\\/])\.env$/i,
  /(^|[\\/])id_(rsa|ed25519)$/i,
  /\.(pem|p12|pfx|key)$/i,
  /(^|[\\/])(credentials|secrets|passwords|tokens?)\.(json|ya?ml|txt)$/i,
  /(^|[\\/])\.npmrc$/i,
  /(^|[\\/])\.git-credentials$/i,
  /(^|[\\/])wallet/i,
];

function now() { return new Date().toISOString(); }

function readSmall(file, max = MAX_READ) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return null;
    const fd = fs.openSync(file, 'r');
    const len = Math.min(st.size, max);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    fs.closeSync(fd);
    return {
      path: file,
      bytes: st.size,
      truncated: st.size > len,
      text: sanitize(buf.toString('utf8')).text,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    };
  } catch { return null; }
}

function sanitize(input) {
  let text = String(input ?? '');
  let redactions = 0;
  const rules = [
    /(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|secret|password|passwd|authorization)\s*[:=]\s*['"]?[^\s'"]{4,}['"]?/gi,
    /sk-[A-Za-z0-9_-]{12,}/g,
    /gh[pousr]_[A-Za-z0-9]{20,}/g,
    /xox[baprs]-[A-Za-z0-9-]{10,}/g,
    /AKIA[0-9A-Z]{16}/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  ];
  for (const re of rules) {
    text = text.replace(re, () => { redactions++; return '<redacted>'; });
  }
  return { text, redactions };
}

function detectMarkers(entries) {
  const names = entries.map((e) => e.name);
  const lower = new Set(names.map((n) => n.toLowerCase()));
  const found = MARKERS.filter((m) => lower.has(m.file.toLowerCase()));
  if (names.some((n) => n.toLowerCase().endsWith('.sln') || n.toLowerCase().endsWith('.csproj'))) {
    found.push({ file: '.sln/.csproj', tech: '.NET', build: 'msbuild' });
  }
  if (names.some((n) => n.toLowerCase().endsWith('.uproject'))) {
    found.push({ file: '*.uproject', tech: 'Unreal Engine', build: 'unreal' });
  }
  const git = lower.has('.git');
  return {
    git,
    is_project: git || found.length > 0,
    techs: [...new Set(found.map((f) => f.tech))],
    build_systems: [...new Set(found.map((f) => f.build))],
    manifests: [...new Set(found.map((f) => f.file))],
    entries,
  };
}

function topFiles(dir, limit = 80) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).slice(0, limit);
  } catch { return []; }
}

function lastModified(dir, entries) {
  let max = 0;
  for (const e of entries.slice(0, 50)) {
    try {
      const st = fs.statSync(path.join(dir, e.name));
      if (st.mtimeMs > max) max = st.mtimeMs;
    } catch { /* unreadable entries are ignored, not invented */ }
  }
  return max ? new Date(max).toISOString() : null;
}

function countLanguages(dir, maxFiles = 600) {
  const counts = new Map();
  let files = 0;
  const queue = [{ dir, depth: 0 }];
  const seen = new Set();
  while (queue.length && files < maxFiles) {
    const { dir: current, depth } = queue.shift();
    if (seen.has(current) || depth > 2) continue;
    seen.add(current);
    let entries;
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (files >= maxFiles) break;
      const full = path.join(current, e.name);
      if (e.isDirectory()) {
        if (!shouldSkipDir(e.name, full)) queue.push({ dir: full, depth: depth + 1 });
      } else if (e.isFile()) {
        const lang = LANG_BY_EXT[path.extname(e.name).toLowerCase()];
        if (lang) {
          counts.set(lang, (counts.get(lang) || 0) + 1);
          files++;
        }
      }
    }
  }
  return {
    by_language: Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)),
    sampled_files: files,
    truncated: files >= maxFiles,
  };
}

function readPackage(dir) {
  const p = path.join(dir, 'package.json');
  if (!fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf8').slice(0, 256 * 1024);
    const parsed = JSON.parse(raw);
    return {
      path: p,
      name: typeof parsed.name === 'string' ? parsed.name : null,
      version: typeof parsed.version === 'string' ? parsed.version : null,
      private: parsed.private === true,
      scripts: parsed.scripts && typeof parsed.scripts === 'object' ? parsed.scripts : {},
      engines: parsed.engines && typeof parsed.engines === 'object' ? parsed.engines : {},
      workspaces: parsed.workspaces ?? null,
    };
  } catch (e) {
    return { path: p, parse_error: String(e?.message || e) };
  }
}

function brokenBuildRefs(dir, pkg) {
  if (!pkg?.scripts) return [];
  const out = [];
  const patterns = [
    /^(?:node|tsx|ts-node|bun)\s+(.+)$/i,
    /^(?:python|py)\s+(.+)$/i,
  ];
  for (const [name, command] of Object.entries(pkg.scripts)) {
    if (typeof command !== 'string') continue;
    for (const part of command.split(/&&|\|\||;/)) {
      const cmd = part.trim();
      const m = patterns.map((re) => cmd.match(re)).find(Boolean);
      if (!m) continue;
      const token = m[1].trim().split(/\s+/)[0].replace(/^['"]|['"]$/g, '');
      if (!token || token.startsWith('-') || token.includes('$') || token.includes('http://') || token.includes('https://') || token.includes('node_modules')) continue;
      if (!/\.(mjs|cjs|js|ts|py)$/i.test(token)) continue;
      const resolved = path.resolve(dir, token);
      if (!fs.existsSync(resolved)) {
        out.push({ script: name, command: cmd, missing: resolved });
      }
    }
  }
  return out;
}

function secretFiles(tracked) {
  return (tracked?.files || []).filter((f) => SECRET_NAME.some((re) => re.test(f))).slice(0, 40);
}

async function inspectGit(dir) {
  const status = await gitStatusFast({ repo: dir, timeoutMs: 8000 });
  if (!status?.ok) {
    return { repo: true, availability: 'UNREADABLE', error: status?.error || 'GIT_STATUS_FAILED' };
  }
  const [upstream, worktrees, commonDir, log, secrets, size] = await Promise.all([
    gitUpstream({ repo: dir }),
    gitWorktrees({ repo: dir }),
    gitCommonDir({ repo: dir }),
    gitLog({ repo: dir, n: 5 }),
    gitTrackedSecretFiles({ repo: dir, timeoutMs: 8000 }),
    gitSize({ repo: dir }),
  ]);
  return {
    repo: true,
    availability: 'AVAILABLE',
    head: status.head,
    branch: status.branch,
    remote: status.remote,
    dirty: status.dirty,
    tracked_changes: status.tracked_changes,
    untracked: status.untracked,
    changes: status.changes,
    upstream: upstream?.upstream ?? null,
    ahead: upstream?.ahead ?? null,
    behind: upstream?.behind ?? null,
    upstream_reason: upstream?.reason ?? null,
    worktrees: worktrees?.ok ? worktrees.worktrees : [],
    worktree_count: worktrees?.ok ? worktrees.count : 0,
    common_dir: commonDir,
    recent_commits: log?.ok ? log.entries : [],
    secret_scan: secrets?.ok ? 'TARGETED_PATHSPECS' : `UNAVAILABLE:${secrets?.error || 'unknown'}`,
    size_estimate: size,
    secret_files: secrets?.ok ? (secrets.files || []).slice(0, 40) : [],
  };
}

async function inspectProject(dir, markers) {
  const entries = markers.entries;
  const pkg = readPackage(dir);
  const git = markers.git ? await inspectGit(dir) : { repo: false, availability: 'NOT_A_REPO' };
  // The filesystem basename is the stable human identity. Two worktrees of one
  // package share a package.json name; using that as the display name would
  // make them indistinguishable. The package name is retained as an alias.
  const name = path.basename(dir);

  const readmeFile = ['README.md', 'README.MD', 'readme.md', 'README'].map((n) => path.join(dir, n)).find((p) => fs.existsSync(p));
  const agentsFile = ['AGENTS.md', 'agents.md'].map((n) => path.join(dir, n)).find((p) => fs.existsSync(p));
  const readme = readmeFile ? readSmall(readmeFile, 12 * 1024) : null;
  const agents = agentsFile ? readSmall(agentsFile, 12 * 1024) : null;

  const docs = (() => {
    const docsDir = path.join(dir, 'docs');
    try {
      if (!fs.statSync(docsDir).isDirectory()) return [];
      return fs.readdirSync(docsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && /\.(md|txt)$/i.test(e.name))
        .slice(0, 20)
        .map((e) => path.join(docsDir, e.name));
    } catch { return []; }
  })();

  const ci = [];
  const workflows = path.join(dir, '.github', 'workflows');
  try {
    for (const e of fs.readdirSync(workflows, { withFileTypes: true })) {
      if (e.isFile() && /\.ya?ml$/i.test(e.name)) ci.push(path.join(workflows, e.name));
    }
  } catch { /* no GitHub workflows */ }
  for (const f of ['.gitlab-ci.yml', 'azure-pipelines.yml', '.circleci/config.yml']) {
    const p = path.join(dir, f);
    if (fs.existsSync(p)) ci.push(p);
  }

  const top = entries.map((e) => e.name);
  const tests = top.filter((n) => /^(test|tests|spec|__tests__)(\.|$)/i.test(n));
  const languages = countLanguages(dir);
  const packageName = pkg?.name || null;
  const aliases = [...new Set([name, path.basename(dir), packageName, git.remote].filter(Boolean))];

  return {
    project_id: crypto.createHash('sha256').update(canonicalPath(dir).toLowerCase()).digest('hex').slice(0, 16),
    name,
    path: canonicalPath(dir),
    aliases,
    status: 'DISCOVERED_UNASSIGNED',
    type: markers.techs[0] || (git.repo ? 'Git repository' : 'Project'),
    techs: markers.techs,
    build_systems: markers.build_systems,
    manifests: markers.manifests,
    git,
    readme: readme ? { path: readme.path, bytes: readme.bytes, truncated: readme.truncated, excerpt: readme.text.slice(0, 4000), sha256: readme.sha256, redactions: sanitize(readme.text).redactions } : null,
    agents: agents ? { path: agents.path, bytes: agents.bytes, excerpt: agents.text.slice(0, 4000), sha256: agents.sha256 } : null,
    docs,
    ci,
    tests,
    languages,
    last_modified: lastModified(dir, entries),
    last_commit_at: git.recent_commits?.[0]?.date || null,
    last_commit_subject: git.recent_commits?.[0]?.subject || null,
    broken_build_refs: brokenBuildRefs(dir, pkg),
    package: pkg ? {
      name: pkg.name, version: pkg.version, private: pkg.private,
      scripts: pkg.scripts, engines: pkg.engines,
      parse_error: pkg.parse_error ?? null,
    } : null,
    size: git.size_estimate ?? null,
    size_note: git.size_estimate ? 'Git object store size (git count-objects -vH)' : 'Not measured; bounded discovery avoids full-tree size walks',
    provenance: {
      observed_at: now(),
      source: 'bounded local scan',
      commands: ['git status --porcelain=v1 --untracked-files=normal', 'git rev-parse --abbrev-ref --symbolic-full-name @{u}', 'git rev-list --left-right --count @{u}...HEAD', 'git worktree list --porcelain', 'git log -n5', 'git ls-files --cached -- <credential filename patterns>', 'README/AGENTS/manifest reads capped at 16 KiB'],
      policy: 'read-only; no writes to the project',
    },
  };
}

function relate(projects) {
  const relationships = [];
  const byRemote = new Map();
  const byName = new Map();
  for (const p of projects) {
    const remote = p.git?.remote ? p.git.remote.replace(/\.git$/i, '').toLowerCase() : null;
    if (remote) {
      if (!byRemote.has(remote)) byRemote.set(remote, []);
      byRemote.get(remote).push(p);
    }
    const key = p.name.toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(p);
  }
  for (const [remote, group] of byRemote) {
    if (group.length < 2) continue;
    const relation = {
      type: group.some((p) => p.git?.worktree_count > 1) ? 'WORKTREES_SHARING_REMOTE' : 'SHARED_GIT_REMOTE',
      remote,
      projects: group.map((p) => ({ name: p.name, path: p.path, branch: p.git?.branch ?? null })),
      evidence: 'github/git remote URL equality plus git worktree metadata',
      observed_at: now(),
    };
    relationships.push(relation);
    for (const p of group) p.relationships = [...(p.relationships || []), relation];
  }
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    const relation = {
      type: 'SAME_NAME_DIFFERENT_PATH',
      name,
      projects: group.map((p) => ({ name: p.name, path: p.path })),
      evidence: 'same basename/package name at distinct canonical paths',
      observed_at: now(),
    };
    relationships.push(relation);
    for (const p of group) p.relationships = [...(p.relationships || []), relation];
  }
  return relationships;
}

export async function discoverProjects({
  roots = [],
  maxDepth = 4,
  maxDirs = 2500,
  maxProjects = 150,
  timeBudgetMs = 45000,
  onProgress = null,
} = {}) {
  const started = Date.now();
  const normalizedRoots = roots.map(canonicalPath).filter((r) => {
    try { return fs.statSync(r).isDirectory(); } catch { return false; }
  });
  const queue = normalizedRoots.map((dir) => ({ dir, depth: 0 }));
  // Project-bearing directories are processed before generic tree descent.
  // Alphabetical filesystem order must never decide which of hundreds of
  // worktrees is discovered before the real projects.
  const priority = [];
  const seen = new Set();
  const projects = [];
  const errors = [];
  let dirsScanned = 0;
  let truncatedReason = null;
  const quickProjectCandidate = (child) => {
    try {
      const entries = fs.readdirSync(child, { withFileTypes: true });
      const names = entries.map((e) => e.name.toLowerCase());
      if (names.includes('.git')) return true;
      if (names.some((n) => ['package.json', 'cargo.toml', 'pyproject.toml', 'setup.py', 'go.mod', 'cmakelists.txt', 'build.gradle', 'build.gradle.kts', 'androidmanifest.xml', 'project.godot', 'pubspec.yaml', 'gemfile', 'composer.json'].includes(n))) return true;
      return names.some((n) => n.endsWith('.uproject') || n.endsWith('.sln') || n.endsWith('.csproj'));
    } catch { return false; }
  };

  while (priority.length || queue.length) {
    if (projects.length >= maxProjects) { truncatedReason = 'MAX_PROJECTS'; break; }
    if (dirsScanned >= maxDirs) { truncatedReason = 'MAX_DIRECTORIES'; break; }
    if (Date.now() - started > timeBudgetMs) { truncatedReason = 'TIME_BUDGET'; break; }
    const { dir, depth } = priority.length ? priority.shift() : queue.shift();
    const real = canonicalPath(dir);
    if (seen.has(real)) continue;
    seen.add(real);
    dirsScanned++;

    let entries;
    try {
      entries = fs.readdirSync(real, { withFileTypes: true });
    } catch (e) {
      if (errors.length < 20) errors.push({ path: real, error: String(e?.message || e) });
      continue;
    }
    const markers = detectMarkers(entries);
    if (markers.is_project) {
      try {
        const project = await inspectProject(real, markers);
        projects.push(project);
      } catch (e) {
        if (errors.length < 20) errors.push({ path: real, error: String(e?.message || e) });
      }
      // A repository/worktree owns its tree. Descending into it would turn
      // node_modules and build output into fake projects.
      continue;
    }

    if (depth >= maxDepth) continue;
    const candidates = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = path.join(real, entry.name);
      if (shouldSkipDir(entry.name, full)) continue;
      if (quickProjectCandidate(full)) {
        let mtime = 0;
        try { mtime = fs.statSync(full).mtimeMs; } catch { /* unreadable */ }
        candidates.push({ dir: full, depth: depth + 1, mtime });
      } else {
        queue.push({ dir: full, depth: depth + 1 });
      }
    }
    candidates.sort((a, b) => b.mtime - a.mtime);
    priority.push(...candidates);
    if (onProgress && dirsScanned % 25 === 0) {
      onProgress({ directories_scanned: dirsScanned, projects_found: projects.length, queued: queue.length + priority.length });
    }
  }

  const relationships = relate(projects);
  return {
    schema: 'cipher-project-scan/1',
    generated_at: now(),
    roots: normalizedRoots,
    elapsed_ms: Date.now() - started,
    scan: {
      directories_scanned: dirsScanned,
      projects_found: projects.length,
      max_depth: maxDepth,
      max_directories: maxDirs,
      max_projects: maxProjects,
      time_budget_ms: timeBudgetMs,
      truncated: Boolean(truncatedReason),
      truncated_reason: truncatedReason,
      policy: 'read-only bounded traversal; no writes; no secrets read',
    },
    projects,
    relationships,
    errors,
  };
}
