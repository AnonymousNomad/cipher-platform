import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { canonicalPath, pathKey } from './paths.mjs';

export const REGISTRY_SCHEMA = 'cipher-project-registry/1';
export const REGISTRY_PATH = path.join(CIPHER_HOME, 'state', 'projects.json');

function now() { return new Date().toISOString(); }

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function normalizeProject(p, when) {
  if (!p || typeof p !== 'object') return null;
  const projectPath = p.path || p.project_path;
  if (!projectPath) return null;
  return {
    ...p,
    name: p.name || path.basename(projectPath),
    path: canonicalPath(projectPath),
    first_seen: p.first_seen || when,
    last_seen: p.last_seen || when,
    last_grounded: p.last_grounded || p.provenance?.observed_at || when,
  };
}

export function loadRegistry() {
  const raw = readJson(REGISTRY_PATH, null);
  if (!raw) return null;
  if (raw.schema === REGISTRY_SCHEMA) {
    return {
      ...raw,
      projects: (raw.projects || []).map((p) => normalizeProject(p, raw.generated_at || now())).filter(Boolean),
      missing: Array.isArray(raw.missing) ? raw.missing : [],
    };
  }
  // Legacy registry: { projects: ["E:\\path", ...] } or a bare array. Preserve
  // it as DISCOVERED/UNVERIFIED rather than pretending it was scanned.
  const legacyList = Array.isArray(raw) ? raw : Array.isArray(raw.projects) ? raw.projects : [];
  const projects = legacyList.map((entry) => {
    const p = typeof entry === 'string' ? { path: entry } : entry;
    return normalizeProject({ ...p, status: 'LEGACY_UNVERIFIED', provenance: { source: 'legacy projects.json', policy: 'not re-scanned' } }, now());
  }).filter(Boolean);
  return {
    schema: REGISTRY_SCHEMA,
    generated_at: raw.generated_at || null,
    legacy: true,
    roots: raw.roots || [],
    projects,
    missing: [],
    relationships: [],
    history: [],
    scan: { policy: 'legacy registry imported; run commissioning to ground it' },
  };
}

export function saveRegistry(registry) {
  fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
  if (fs.existsSync(REGISTRY_PATH)) {
    const previous = readJson(REGISTRY_PATH, null);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    if (previous && previous.schema !== REGISTRY_SCHEMA) {
      fs.copyFileSync(REGISTRY_PATH, path.join(path.dirname(REGISTRY_PATH), `projects.json.legacy-${stamp}.bak`));
    } else {
      fs.copyFileSync(REGISTRY_PATH, path.join(path.dirname(REGISTRY_PATH), 'projects.json.bak'));
    }
  }
  atomicWrite(REGISTRY_PATH, JSON.stringify(registry, null, 2));
  return REGISTRY_PATH;
}

function normalizedRemote(remote) {
  return remote ? String(remote).replace(/\.git$/i, '').toLowerCase() : null;
}

export function reconcileRegistry(previous, scan) {
  const at = scan?.generated_at || now();
  const prevProjects = previous?.projects || [];
  const prevByPath = new Map();
  const prevByRemoteName = new Map();
  for (const p of prevProjects) {
    prevByPath.set(pathKey(p.path), p);
    const remote = normalizedRemote(p.git?.remote || p.remote);
    if (remote) prevByRemoteName.set(`${remote}|${String(p.name || '').toLowerCase()}`, p);
  }

  const current = [];
  const matchedPrev = new Set();
  for (const raw of scan?.projects || []) {
    const project = normalizeProject(raw, at);
    const byPath = prevByPath.get(pathKey(project.path));
    const remote = normalizedRemote(project.git?.remote);
    const byRemote = remote ? prevByRemoteName.get(`${remote}|${String(project.name).toLowerCase()}`) : null;
    const prior = byPath || byRemote || null;
    if (prior) {
      matchedPrev.add(prior.path || prior.project_id);
      const moved = pathKey(prior.path) !== pathKey(project.path);
      project.first_seen = prior.first_seen || at;
      project.first_grounded = prior.first_grounded || prior.first_seen || at;
      project.last_seen = at;
      project.last_grounded = at;
      if (moved) project.moved_from = prior.path;
      project.status = project.status || 'DISCOVERED_UNASSIGNED';
      project.changes = {
        since: prior.last_seen || prior.provenance?.observed_at || null,
        moved: moved ? { from: prior.path, to: project.path } : null,
        head_changed: Boolean(prior.git?.head && project.git?.head && prior.git.head !== project.git.head),
        branch_changed: Boolean(prior.git?.branch && project.git?.branch && prior.git.branch !== project.git.branch),
        dirty_changed: Boolean(prior.git && project.git && Boolean(prior.git.dirty) !== Boolean(project.git.dirty)),
        ahead_changed: Boolean(prior.git && project.git && prior.git.ahead !== project.git.ahead),
      };
    } else {
      project.first_seen = at;
      project.last_seen = at;
      project.last_grounded = at;
      project.status = project.status || 'DISCOVERED_UNASSIGNED';
      project.changes = { since: null, newly_discovered: true };
    }
    current.push(project);
  }

  const missing = [];
  for (const p of prevProjects) {
    const key = p.path || p.project_id;
    if (matchedPrev.has(key)) continue;
    missing.push({
      project_id: p.project_id || null,
      name: p.name || path.basename(p.path || ''),
      path: p.path || null,
      last_seen: p.last_seen || p.provenance?.observed_at || null,
      missing_since: at,
      status: 'MISSING',
      note: 'Previously observed path is absent from the latest bounded scan; stale path truth is not retained.',
    });
  }

  const changes = {
    added: current.filter((p) => p.changes?.newly_discovered).map((p) => ({ name: p.name, path: p.path })),
    moved: current.filter((p) => p.changes?.moved).map((p) => ({ name: p.name, from: p.changes.moved.from, to: p.path })),
    missing,
    head_changed: current.filter((p) => p.changes?.head_changed).map((p) => ({ name: p.name, path: p.path, head: p.git?.head })),
    branch_changed: current.filter((p) => p.changes?.branch_changed).map((p) => ({ name: p.name, path: p.path, branch: p.git?.branch })),
    dirty_changed: current.filter((p) => p.changes?.dirty_changed).map((p) => ({ name: p.name, path: p.path, dirty: p.git?.dirty })),
  };

  const history = Array.isArray(previous?.history) ? previous.history.slice(-9) : [];
  history.push({
    generated_at: at,
    counts: {
      projects: current.length,
      repositories: current.filter((p) => p.git?.repo).length,
      dirty: current.filter((p) => p.git?.dirty).length,
      suggestions: null,
    },
    heads: current.slice(0, 50).map((p) => ({ name: p.name, path: p.path, head: p.git?.head || null, branch: p.git?.branch || null })),
  });

  return {
    schema: REGISTRY_SCHEMA,
    generated_at: at,
    previous_generated_at: previous?.generated_at || null,
    roots: scan?.roots || previous?.roots || [],
    scan: scan?.scan || previous?.scan || null,
    scan_errors: scan?.errors || [],
    projects: current,
    missing,
    relationships: scan?.relationships || [],
    changes,
    history,
    provenance: {
      generated_at: at,
      policy: 'Read-only bounded discovery. No project file is mutated. Credential values are never stored.',
      sources: ['git status/rev-parse/log/worktree/ls-files', 'bounded README/AGENTS/manifest reads (max 16 KiB)', 'Stage A toolchain/storage/hardware probes'],
      scanner: 'cipher-first-run-discovery/1',
    },
  };
}

export function registrySummary(registry = loadRegistry()) {
  if (!registry) {
    return { commissioned: false, projects: 0, repositories: 0, dirty: 0, missing: 0, generated_at: null, roots: [] };
  }
  const projects = registry.projects || [];
  return {
    commissioned: true,
    schema: registry.schema,
    legacy: Boolean(registry.legacy),
    generated_at: registry.generated_at,
    roots: registry.roots || [],
    projects: projects.length,
    repositories: projects.filter((p) => p.git?.repo).length,
    dirty: projects.filter((p) => p.git?.dirty).length,
    ahead: projects.filter((p) => (p.git?.ahead || 0) > 0).length,
    missing: (registry.missing || []).length,
    relationships: (registry.relationships || []).length,
    scan: registry.scan || null,
    changes: registry.changes || null,
  };
}

export function findProject(registry, query) {
  if (!registry || !query) return null;
  const q = String(query).trim().toLowerCase();
  if (!q) return null;
  const projects = registry.projects || [];
  const exact = projects.find((p) =>
    p.path?.toLowerCase() === q ||
    p.name?.toLowerCase() === q ||
    (p.aliases || []).some((a) => String(a).toLowerCase() === q));
  if (exact) return exact;
  const partial = projects.filter((p) =>
    p.name?.toLowerCase().includes(q) ||
    p.path?.toLowerCase().includes(q) ||
    (p.aliases || []).some((a) => String(a).toLowerCase().includes(q)));
  return partial.length === 1 ? partial[0] : partial.length > 1 ? { ambiguous: partial } : null;
}
