import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { discoverWorkstation } from './stage-a.mjs';
import { discoverProjects } from './projects.mjs';
import { buildInitiative } from './initiative.mjs';
import { defaultDiscoveryRoots, normalizeRoots } from './paths.mjs';
import {
  refreshAssessment,
  assessmentBriefing,
  assessmentStatus,
} from '../assessment/assessment.mjs';
import { recentEvidence } from '../evidence.mjs';
import {
  refreshModelProfile,
  modelProfileBriefing,
} from '../models/profile.mjs';
import { status as cyberSopStatus, cachedStatus as cyberSopCached } from '../integrations/cyber-sop.mjs';
import {
  loadRegistry,
  saveRegistry,
  reconcileRegistry,
  registrySummary,
  findProject,
  readJson,
} from './registry.mjs';

export const COMMISSION_SCHEMA = 'cipher-commission/1';
export const STATE_PATH = path.join(CIPHER_HOME, 'state', 'commission.json');
export const INITIATIVE_PATH = path.join(CIPHER_HOME, 'state', 'initiative.json');

function now() { return new Date().toISOString(); }

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

export function readCommissionState() {
  return readJson(STATE_PATH, null);
}

function writeState(state) {
  atomicWrite(STATE_PATH, JSON.stringify(state, null, 2));
}

function writeInitiative(initiative) {
  atomicWrite(INITIATIVE_PATH, JSON.stringify(initiative, null, 2));
}

function isStaleScan(state) {
  if (!state || state.status !== 'scanning' || !state.started_at) return false;
  return Date.now() - Date.parse(state.started_at) > 10 * 60 * 1000;
}

export function commissionStatus() {
  const state = readCommissionState();
  const registry = loadRegistry();
  const initiative = readJson(INITIATIVE_PATH, null);
  const status = state?.status || (registry ? 'complete' : 'not_commissioned');
  return {
    schema: COMMISSION_SCHEMA,
    status: isStaleScan(state) ? 'interrupted' : status,
    consent: state?.consent === true,
    roots: state?.roots || registry?.roots || [],
    progress: state?.progress || null,
    started_at: state?.started_at || null,
    completed_at: state?.completed_at || null,
    error: state?.error || null,
    registry: registrySummary(registry),
    initiative: initiative?.summary || null,
    assessment: state?.assessment || null,
    model: state?.model || null,
    cyber_sop: state?.cyber_sop || null,
    briefing: state?.briefing || null,
    tools: state?.tools || null,
    policy: {
      discovery: 'two-stage, read-only, bounded',
      credentials: 'never read',
      project_mutation: 'none',
      external_target_execution: 'disabled',
    },
  };
}

export function getProjects({ q = null } = {}) {
  const registry = loadRegistry();
  if (!registry) return { schema: 'cipher-projects-response/1', commissioned: false, projects: [], summary: registrySummary(null) };
  let projects = registry.projects || [];
  if (q) {
    const needle = String(q).toLowerCase();
    projects = projects.filter((p) =>
      p.name?.toLowerCase().includes(needle) ||
      p.path?.toLowerCase().includes(needle) ||
      (p.aliases || []).some((a) => String(a).toLowerCase().includes(needle)));
  }
  return {
    schema: 'cipher-projects-response/1',
    commissioned: true,
    generated_at: registry.generated_at,
    roots: registry.roots,
    summary: registrySummary(registry),
    changes: registry.changes,
    missing: registry.missing,
    relationships: registry.relationships,
    projects: projects.sort((a, b) => String(a.name).localeCompare(String(b.name))),
  };
}

function safeObservedAt(value) {
  if (typeof value !== 'string' || !value.trim() || !Number.isFinite(Date.parse(value))) return null;
  return value;
}

function safeCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function projectGitSnapshot(project) {
  const git = project?.git;
  const observedAt = safeObservedAt(project?.provenance?.observed_at)
    || safeObservedAt(project?.last_grounded)
    || null;
  if (!observedAt) {
    return { gitState: 'UNKNOWN', branch: null, head: null, trackedChanges: null, untracked: null, observedAt: null };
  }
  if (git?.repo === false) {
    return { gitState: 'NOT_A_REPOSITORY', branch: null, head: null, trackedChanges: null, untracked: null, observedAt };
  }
  if (git?.availability !== 'AVAILABLE') {
    return { gitState: 'UNKNOWN', branch: null, head: null, trackedChanges: null, untracked: null, observedAt };
  }
  const dirty = typeof git.dirty === 'boolean' ? git.dirty : null;
  const head = typeof git.head === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(git.head)
    ? git.head
    : null;
  return {
    gitState: dirty === true ? 'DIRTY' : dirty === false && head ? 'CLEAN' : 'UNKNOWN',
    branch: typeof git.branch === 'string' ? git.branch.slice(0, 160) : null,
    head,
    trackedChanges: safeCount(git.tracked_changes),
    untracked: safeCount(git.untracked),
    observedAt,
  };
}

/**
 * Return only bounded, provenance-stamped repository metadata from an existing
 * commissioning snapshot. This is not a live Git query and deliberately omits
 * project paths, remotes, file names, and registry internals.
 */
export function projectStatusSnapshot(registry, { limit = 30 } = {}) {
  if (!registry || !Array.isArray(registry.projects)) {
    return {
      schema: 'cipher-project-status-snapshot/1',
      ok: false,
      source: 'commissioned project registry snapshot',
      snapshotAt: null,
      projectCount: null,
      displayedCount: 0,
      truncated: false,
      missingCount: null,
      projects: [],
    };
  }
  const maxItems = Math.min(50, Math.max(1, Number.isSafeInteger(limit) ? limit : 30));
  const sourceProjects = registry.projects;
  const selected = sourceProjects.slice(0, maxItems);
  return {
    schema: 'cipher-project-status-snapshot/1',
    ok: true,
    source: 'commissioned project registry snapshot',
    snapshotAt: safeObservedAt(registry.generated_at),
    projectCount: sourceProjects.length,
    displayedCount: selected.length,
    truncated: sourceProjects.length > selected.length,
    missingCount: Array.isArray(registry.missing) ? registry.missing.length : null,
    projects: selected.map((project, index) => ({
      name: typeof project?.name === 'string' && project.name.trim()
        ? project.name.slice(0, 120)
        : `Project ${index + 1}`,
      ...projectGitSnapshot(project),
    })),
  };
}

export function getProjectStatusSnapshot() {
  return projectStatusSnapshot(loadRegistry());
}

export function getInitiative() {
  const initiative = readJson(INITIATIVE_PATH, null);
  if (initiative) return initiative;
  const registry = loadRegistry();
  if (!registry) return { schema: 'cipher-initiative/1', generated_at: null, suggestions: [], summary: { total: 0, by_priority: {} }, methodology: { note: 'No commissioning scan has run.' } };
  const built = buildInitiative({ registry });
  return built;
}

export function getProjectDetail(query) {
  const registry = loadRegistry();
  if (!registry) return { ok: false, error: 'NOT_COMMISSIONED' };
  let found = findProject(registry, query);
  if (!found) {
    // Natural-language questions contain the project name inside a sentence.
    // Match the longest known name/path/alias contained in the query; never
    // guess between two equally plausible projects.
    const raw = String(query || '').toLowerCase();
    const matches = (registry.projects || []).filter((p) => {
      const names = [p.name, p.path, ...(p.aliases || [])].filter(Boolean).map((x) => String(x).toLowerCase());
      return names.some((n) => n.length >= 3 && raw.includes(n));
    }).sort((a, b) => String(b.name).length - String(a.name).length);
    if (matches.length === 1) found = matches[0];
    else if (matches.length > 1) {
      const exactLength = String(matches[0].name).length;
      const same = matches.filter((p) => String(p.name).length === exactLength);
      found = same.length === 1 ? matches[0] : { ambiguous: matches };
    }
  }
  if (!found) return { ok: false, error: 'PROJECT_NOT_FOUND', query };
  if (found.ambiguous) return { ok: false, error: 'PROJECT_AMBIGUOUS', candidates: found.ambiguous.map((p) => ({ name: p.name, path: p.path })) };
  const initiative = readJson(INITIATIVE_PATH, null);
  const suggestions = (initiative?.suggestions || []).filter((s) =>
    (s.affected_projects || []).some((p) => p.path === found.path || p.name === found.name));
  return { ok: true, project: found, suggestions };
}

// PROJECT TREE - the read-only, bounded directory listing behind the
// Settings -> PROJECTS terminal-tree page. One call lists ONE level; the page
// expands deeper by asking again with path=<relative>. Containment is enforced
// twice: the lexical path must stay under the project root AND the resolved
// real path (junctions/symlinks followed) must stay under its real root.
const TREE_MAX_ENTRIES = 80;

export function listProjectTree(projectPath, { relPath = '', maxEntries = TREE_MAX_ENTRIES } = {}) {
  if (typeof projectPath !== 'string' || !projectPath.trim()) return { ok: false, error: 'PROJECT_PATH_REQUIRED' };
  const root = path.resolve(projectPath);
  let realRoot;
  try { realRoot = fs.realpathSync.native(root); } catch { return { ok: false, error: 'PROJECT_PATH_UNREADABLE' }; }
  let rootStat;
  try { rootStat = fs.statSync(realRoot); } catch { return { ok: false, error: 'PROJECT_PATH_UNREADABLE' }; }
  if (!rootStat.isDirectory()) return { ok: false, error: 'PROJECT_PATH_NOT_DIRECTORY' };
  const rel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (rel.split('/').some((seg) => seg === '..')) return { ok: false, error: 'PATH_OUTSIDE_PROJECT' };
  const target = rel ? path.resolve(realRoot, rel) : realRoot;
  const lexical = path.relative(realRoot, target);
  if (lexical.startsWith('..') || path.isAbsolute(lexical)) return { ok: false, error: 'PATH_OUTSIDE_PROJECT' };
  let realTarget;
  try { realTarget = fs.realpathSync.native(target); } catch { return { ok: false, error: 'PATH_NOT_FOUND' }; }
  const inside = path.relative(realRoot, realTarget);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return { ok: false, error: 'PATH_OUTSIDE_PROJECT' };
  let st;
  try { st = fs.statSync(realTarget); } catch { return { ok: false, error: 'PATH_NOT_FOUND' }; }
  if (!st.isDirectory()) return { ok: false, error: 'NOT_A_DIRECTORY' };
  let raw;
  try { raw = fs.readdirSync(realTarget, { withFileTypes: true }); } catch { return { ok: false, error: 'PATH_UNREADABLE' }; }
  const dirs = [];
  const files = [];
  for (const d of raw) {
    const name = String(d.name);
    if (name === '.git') continue; // VCS internals are not project structure
    const kind = d.isDirectory() ? 'dir' : d.isFile() ? 'file' : 'link';
    (kind === 'dir' ? dirs : files).push({ name, kind });
  }
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.name.localeCompare(b.name);
  dirs.sort(byName);
  files.sort(byName);
  const all = [...dirs, ...files];
  const cap = Number.isSafeInteger(maxEntries) && maxEntries > 0 ? maxEntries : TREE_MAX_ENTRIES;
  return {
    schema: 'cipher-project-tree/1',
    ok: true,
    rel: inside.split(path.sep).join('/'),
    entries: all.slice(0, cap),
    total: all.length,
    truncated: all.length > cap,
  };
}

export function getProjectTree(query, { relPath = '' } = {}) {
  const registry = loadRegistry();
  if (!registry) return { ok: false, error: 'NOT_COMMISSIONED' };
  const found = findProject(registry, query);
  if (!found) return { ok: false, error: 'PROJECT_NOT_FOUND', query: query === undefined || query === null ? null : String(query) };
  if (found.ambiguous) return { ok: false, error: 'PROJECT_AMBIGUOUS', candidates: found.ambiguous.map((p) => ({ name: p.name, path: p.path })) };
  const listed = listProjectTree(found.path, { relPath });
  const project = { name: found.name, path: found.path };
  if (!listed.ok) return { ...listed, project };
  return { ...listed, project };
}

function toolsSummary(stageA) {
  if (!stageA) return null;
  const inventory = stageA.toolchain || {};
  const available = [];
  const unavailable = [];
  for (const [name, entry] of Object.entries(inventory)) {
    if (entry?.availability === 'AVAILABLE') available.push({ name, version: entry.version || null, path: entry.path || null });
    else if (entry?.availability === 'UNAVAILABLE') unavailable.push({ name, reason: entry.failure_reason || null });
  }
  const ai = (stageA.ai_tools || []).filter((t) => t.available).map((t) => ({
    tool: t.tool, version: t.version || null, path: t.path || null,
    integration_status: t.integration_status, authentication_present: 'UNKNOWN',
  }));
  return {
    available,
    unavailable,
    ai_tools: ai,
    storage: stageA.storage ? {
      availability: stageA.storage.availability || 'PROBED',
      volumes: (stageA.storage.volumes || []).map((v) => ({
        letter: v.letter, fs: v.fs, total_bytes: v.total_bytes, free_bytes: v.free_bytes,
        classification: v.classification, physical_disks: v.physical_disk_indices,
      })),
    } : { availability: 'UNAVAILABLE' },
    hardware: stageA.hardware || null,
    os: stageA.os || null,
  };
}

function buildBriefing(registry, initiative, stageA, assessment = null, model = null, cyber = null) {
  const projects = registry.projects || [];
  const recent = [...projects].sort((a, b) => {
    const at = Date.parse(a.last_commit_at || a.last_modified || 0);
    const bt = Date.parse(b.last_commit_at || b.last_modified || 0);
    return bt - at;
  });
  const active = projects.filter((p) => p.git?.dirty || Number(p.git?.ahead) > 0);
  const tools = toolsSummary(stageA);
  return {
    headline: projects.length
      ? `I finished my initial workstation survey. I found ${projects.length} project${projects.length === 1 ? '' : 's'} and ${projects.filter((p) => p.git?.repo).length} Git repositor${projects.filter((p) => p.git?.repo).length === 1 ? 'y' : 'ies'}. I have not modified or claimed any of them.`
      : 'I finished my initial workstation survey. I did not find any projects under the authorized roots. I have not modified anything.',
    counts: {
      projects: projects.length,
      repositories: projects.filter((p) => p.git?.repo).length,
      dirty: projects.filter((p) => p.git?.dirty).length,
      ahead: projects.filter((p) => Number(p.git?.ahead) > 0).length,
      missing: (registry.missing || []).length,
      relationships: (registry.relationships || []).length,
      suggestions: initiative.suggestions.length,
    },
    recent_projects: recent.slice(0, 6).map((p) => ({
      name: p.name, path: p.path, type: p.type,
      branch: p.git?.branch || null,
      dirty: Boolean(p.git?.dirty),
      ahead: p.git?.ahead ?? null,
      last_commit_at: p.last_commit_at,
      last_commit_subject: p.last_commit_subject,
      untracked: p.git?.untracked ?? null,
    })),
    active_projects: active.slice(0, 6).map((p) => ({
      name: p.name, path: p.path,
      branch: p.git?.branch || null,
      tracked_changes: p.git?.tracked_changes ?? 0,
      untracked: p.git?.untracked ?? 0,
      ahead: p.git?.ahead ?? null,
    })),
    relationships: (registry.relationships || []).slice(0, 6),
    top_suggestions: initiative.suggestions.slice(0, 5),
    assessment: assessmentBriefing(assessment),
    model: modelProfileBriefing(model),
    cyber_sop: cyber ? {
      available: cyber.available,
      status: cyber.status,
      source: cyber.source ? { root: cyber.source.root, license: cyber.source.license?.spdx, head: cyber.source.git?.head, dirty: cyber.source.git?.dirty } : null,
      tests_status: cyber.tests_status,
      tests: cyber.tests || null,
      adapter: cyber.adapter,
      inventory: cyber.inventory ? { skill_count: cyber.inventory.skill_count, schema_count: cyber.inventory.schema_count } : null,
      no_claims: cyber.no_claims,
    } : { available: false, status: 'NOT_CHECKED' },
    tools,
    actions: ['Review projects', 'Show suggestions', 'Review assessment', 'Review model routes', 'Ask Cipher'],
    grounding: {
      registry_generated_at: registry.generated_at,
      roots: registry.roots,
      scan: registry.scan,
      provenance: registry.provenance,
    },
    unmodified: true,
  };
}

function asRoots(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return value.split(';').map((s) => s.trim()).filter(Boolean);
  return [];
}

async function executeCommission({ roots, consent, stageA = null, onProgress = null } = {}) {
  if (!consent) {
    const err = new Error('CONSENT_REQUIRED');
    err.code = 'CONSENT_REQUIRED';
    throw err;
  }
  const requested = asRoots(roots);
  const effectiveRoots = normalizeRoots(requested.length ? requested : defaultDiscoveryRoots(), { explicit: true });
  if (!effectiveRoots.length) {
    const err = new Error('NO_DISCOVERY_ROOTS');
    err.code = 'NO_DISCOVERY_ROOTS';
    throw err;
  }
  const started = now();
  writeState({
    schema: COMMISSION_SCHEMA,
    status: 'scanning',
    consent: true,
    roots: effectiveRoots,
    started_at: started,
    progress: { phase: 'stage_a', directories_scanned: 0, projects_found: 0 },
    policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
  });

  try {
    const workstation = stageA || await discoverWorkstation({ roots: effectiveRoots });
    writeState({
      schema: COMMISSION_SCHEMA,
      status: 'scanning',
      consent: true,
      roots: effectiveRoots,
      started_at: started,
      progress: { phase: 'stage_b', directories_scanned: 0, projects_found: 0 },
      tools: toolsSummary(workstation),
      policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
    });

    let lastWrite = 0;
    const progress = (p) => {
      if (onProgress) onProgress(p);
      if (Date.now() - lastWrite < 600) return;
      lastWrite = Date.now();
      try {
        writeState({
          schema: COMMISSION_SCHEMA,
          status: 'scanning',
          consent: true,
          roots: effectiveRoots,
          started_at: started,
          progress: { phase: 'stage_b', ...p },
          tools: toolsSummary(workstation),
          policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
        });
      } catch { /* progress is best effort; completion is the durable truth */ }
    };

    const scan = await discoverProjects({ roots: effectiveRoots, onProgress: progress });
    const previous = loadRegistry();
    const registry = reconcileRegistry(previous, scan);
    saveRegistry(registry);
    const initiative = buildInitiative({ registry, stageA: workstation });
    writeInitiative(initiative);
    const assessment = refreshAssessment({
      registry,
      initiative,
      tools: toolsSummary(workstation),
      evidence: recentEvidence(250),
    });
    let model = null;
    let modelError = null;
    try {
      model = await refreshModelProfile({
        hardware: workstation?.hardware || null,
        aiTools: workstation?.ai_tools || null,
      });
    } catch (e) {
      modelError = String(e?.message || e);
    }
    let cyber = null;
    let cyberError = null;
    try {
      cyber = await cyberSopStatus({ fresh: true });
    } catch (e) {
      cyberError = String(e?.message || e);
    }
    const briefing = buildBriefing(registry, initiative, workstation, assessment, model, cyber);
    const completed = now();
    const state = {
      schema: COMMISSION_SCHEMA,
      status: 'complete',
      consent: true,
      roots: effectiveRoots,
      started_at: started,
      completed_at: completed,
      progress: { phase: 'complete', directories_scanned: scan.scan.directories_scanned, projects_found: scan.projects.length },
      tools: toolsSummary(workstation),
      registry: registrySummary(registry),
      initiative: initiative.summary,
      assessment: {
        status: assessment.status,
        revision: assessment.revision,
        summary: assessment.summary,
      },
      model: model ? {
        status: 'AVAILABLE',
        revision: model.revision,
        recommendation: model.recommendation,
        selected_route: model.selected_route,
        routes: (model.routes || []).map((r) => ({ route_id: r.route_id, status: r.status, can_activate: r.can_activate })),
      } : { status: 'NOT_READY', error: modelError },
      cyber_sop: cyber ? {
        available: cyber.available,
        status: cyber.status,
        tests_status: cyber.tests_status,
        adapter: cyber.adapter,
      } : { available: false, status: 'NOT_CHECKED', error: cyberError },
      briefing,
      scan: scan.scan,
      errors: [...(workstation.errors || []), ...(scan.errors || []), ...(modelError ? [`model-profile: ${modelError}`] : []), ...(cyberError ? [`cyber-sop: ${cyberError}`] : [])].slice(0, 30),
      policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
      provenance: registry.provenance,
    };
    writeState(state);
    return { ok: true, status: 'complete', registry, initiative, briefing, state };
  } catch (e) {
    const failed = {
      schema: COMMISSION_SCHEMA,
      status: 'failed',
      consent: true,
      roots: effectiveRoots,
      started_at: started,
      completed_at: now(),
      error: String(e?.message || e),
      error_code: e?.code || 'COMMISSION_FAILED',
      policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
    };
    writeState(failed);
    throw e;
  }
}

export async function commissionNow(options) {
  return executeCommission(options);
}

export function startCommission({ roots = [], consent = false, reason = 'first-run' } = {}) {
  if (!consent) {
    const err = new Error('CONSENT_REQUIRED');
    err.code = 'CONSENT_REQUIRED';
    throw err;
  }
  const current = readCommissionState();
  if (current?.status === 'scanning' && !isStaleScan(current)) {
    return { ok: true, status: 'scanning', already_running: true, started_at: current.started_at };
  }
  const requested = asRoots(roots);
  const effectiveRoots = normalizeRoots(requested.length ? requested : defaultDiscoveryRoots(), { explicit: true });
  if (!effectiveRoots.length) {
    const err = new Error('NO_DISCOVERY_ROOTS');
    err.code = 'NO_DISCOVERY_ROOTS';
    throw err;
  }
  writeState({
    schema: COMMISSION_SCHEMA,
    status: 'scanning',
    consent: true,
    roots: effectiveRoots,
    started_at: now(),
    reason,
    progress: { phase: 'stage_a', directories_scanned: 0, projects_found: 0 },
    policy: { read_only: true, credentials: 'never_read', project_mutation: 'none' },
  });
  // Background scan. The UI polls commissionStatus(); failures are persisted
  // and never turned into a synthetic success.
  void executeCommission({ roots: effectiveRoots, consent: true }).catch(() => {});
  return { ok: true, status: 'scanning', roots: effectiveRoots, started_at: now() };
}

export function refreshCommission({ roots = null } = {}) {
  const state = readCommissionState();
  if (!state?.consent) {
    const err = new Error('CONSENT_REQUIRED');
    err.code = 'CONSENT_REQUIRED';
    throw err;
  }
  const useRoots = roots && roots.length ? roots : state.roots || [];
  return startCommission({ roots: useRoots, consent: true, reason: 'refresh' });
}

function projectListText(projects) {
  return projects.slice(0, 12).map((p) => {
    const git = p.git?.repo ? `${p.git.branch || 'detached'}${p.git.dirty ? ' · dirty' : ' · clean'}` : 'non-Git project';
    return `- ${p.name} (${p.type || 'project'}) — ${git}${p.git?.ahead ? ` · ${p.git.ahead} ahead` : ''}`;
  }).join('\n');
}

export function groundedAnswer(intent, query = '') {
  const registry = loadRegistry();
  const initiative = readJson(INITIATIVE_PATH, null) || getInitiative();
  const projects = registry?.projects || [];
  const summary = registrySummary(registry);

  if (intent === 'projects') {
    if (!registry) return { ok: false, error: 'NOT_COMMISSIONED', reply: 'I have not completed a workstation survey yet. You can start one from the commissioning panel.' };
    return {
      ok: true,
      intent,
      reply: `I found ${summary.projects} projects (${summary.repositories} Git repositories) under ${summary.roots.length} authorized root${summary.roots.length === 1 ? '' : 's'}. ${summary.dirty} have dirty work and ${summary.ahead} have unpushed commits.\n\n${projectListText(projects)}\n\nI have not modified or claimed any of them.`,
      data: { summary, projects: projects.slice(0, 20), roots: summary.roots, generated_at: summary.generated_at },
    };
  }

  if (intent === 'recent') {
    if (!registry) return { ok: false, error: 'NOT_COMMISSIONED', reply: 'I have not completed a workstation survey yet.' };
    const recent = [...projects].sort((a, b) => Date.parse(b.last_commit_at || b.last_modified || 0) - Date.parse(a.last_commit_at || a.last_modified || 0)).slice(0, 8);
    return {
      ok: true,
      intent,
      reply: recent.length
        ? `The most recently active discovered projects are:\n${recent.map((p) => `- ${p.name} — ${p.git?.branch || 'no Git branch'} — ${p.last_commit_subject || 'no recent commit'}${p.git?.dirty ? ' · dirty work present' : ''}`).join('\n')}`
        : 'I found no project activity under the authorized roots.',
      data: { projects: recent, generated_at: summary.generated_at },
    };
  }

  if (intent === 'attention' || intent === 'recommend' || intent === 'noticed') {
    if (!initiative || !initiative.suggestions?.length) {
      return { ok: true, intent, reply: 'I have no evidence-backed findings yet. Run the workstation survey first, or refresh it if the workstation has changed.', data: { suggestions: [] } };
    }
    const suggestions = initiative.suggestions.slice(0, 5);
    const reply = suggestions.map((s, i) => {
      const affected = s.affected_projects?.map((p) => p.name).filter(Boolean).join(', ') || 'workstation tooling';
      return `${i + 1}. [${s.priority}] ${s.title}\n   ${s.finding}\n   Evidence: ${(s.evidence || []).map((e) => e.detail || e.source).join('; ')}\n   Authority: ${s.authority_required}; no action taken.`;
    }).join('\n\n');
    return {
      ok: true,
      intent,
      reply: `I have ${initiative.summary.total} evidence-backed finding${initiative.summary.total === 1 ? '' : 's'}. The strongest are:\n\n${reply}`,
      data: { suggestions, summary: initiative.summary, generated_at: initiative.generated_at },
    };
  }

  if (intent === 'tools') {
    const state = readCommissionState();
    const tools = state?.tools;
    if (!tools) return { ok: true, intent, reply: 'I have not completed a workstation survey yet, so I do not have a verified tool inventory to report.', data: {} };
    const available = (tools.available || []).slice(0, 20).map((t) => `${t.name}${t.version ? ` (${t.version})` : ''}`);
    const ai = (tools.ai_tools || []).map((t) => `${t.tool}${t.version ? ` (${t.version})` : ''} — detected, not integrated`);
    return {
      ok: true,
      intent,
      reply: `Verified available tools: ${available.length ? available.join(', ') : 'none reported'}.\nAI tools detected: ${ai.length ? ai.join(', ') : 'none'}. Authentication was not inspected and no tool was connected.`,
      data: { tools },
    };
  }

  if (intent === 'changed') {
    if (!registry) return { ok: false, error: 'NOT_COMMISSIONED', reply: 'I have not completed a workstation survey yet.' };
    const changes = registry.changes || {};
    const bits = [];
    if (changes.added?.length) bits.push(`${changes.added.length} newly discovered`);
    if (changes.moved?.length) bits.push(`${changes.moved.length} moved`);
    if (changes.missing?.length) bits.push(`${changes.missing.length} missing`);
    if (changes.head_changed?.length) bits.push(`${changes.head_changed.length} with a changed HEAD`);
    if (changes.branch_changed?.length) bits.push(`${changes.branch_changed.length} with a changed branch`);
    if (changes.dirty_changed?.length) bits.push(`${changes.dirty_changed.length} whose dirty state changed`);
    return {
      ok: true,
      intent,
      reply: registry.previous_generated_at
        ? `Compared with the scan at ${registry.previous_generated_at}: ${bits.length ? bits.join(', ') : 'no project state changed'}. The current registry was observed at ${registry.generated_at}. Ask me to refresh if you have changed the workstation since then.`
        : `This is the first completed scan (${registry.generated_at}); I have no earlier registry to compare against yet.`,
      data: { changes, generated_at: registry.generated_at, previous_generated_at: registry.previous_generated_at },
    };
  }

  if (intent === 'detail') {
    const detail = getProjectDetail(query);
    if (!detail.ok) return { ok: false, ...detail, reply: detail.error === 'PROJECT_AMBIGUOUS' ? `I found more than one match for "${query}". Which path did you mean?` : `I could not resolve a discovered project matching "${query}".` };
    const p = detail.project;
    const git = p.git?.repo ? `${p.git.branch || 'detached'} · ${p.git.dirty ? 'dirty' : 'clean'} · HEAD ${p.git.head || 'unknown'}${p.git.ahead ? ` · ${p.git.ahead} ahead` : ''}` : 'not a Git repository';
    return {
      ok: true,
      intent,
      reply: `${p.name} is at ${p.path}.\nType: ${p.type || 'project'}\nTech: ${(p.techs || []).join(', ') || 'not determined'}\nBuild: ${(p.build_systems || []).join(', ') || 'not determined'}\nGit: ${git}\nREADME: ${p.readme ? 'present' : 'not found'}\nLast commit: ${p.last_commit_subject || 'unavailable'}${p.last_commit_at ? ` (${p.last_commit_at})` : ''}\nEvidence observed at ${p.provenance?.observed_at || 'unknown time'}.`,
      data: detail,
    };
  }

  return { ok: false, error: 'UNKNOWN_GROUNDED_INTENT', reply: 'I do not have that grounded project view.' };
}

export function getBriefing() {
  const state = readCommissionState();
  if (state?.briefing) return state.briefing;
  const registry = loadRegistry();
  if (!registry) return null;
  const initiative = getInitiative();
  return buildBriefing(registry, initiative, null, loadAssessmentForBriefing(), modelProfileBriefing(), cyberSopCached());
}

function loadAssessmentForBriefing() {
  const status = assessmentStatus();
  return status?.status === 'COMPLETE' ? status : null;
}

export function refreshAssessmentFromRegistry({ initiative = null, tools = null, evidence = null } = {}) {
  const registry = loadRegistry();
  if (!registry) return null;
  const initiativeData = initiative || getInitiative();
  const toolsData = tools || commissionStatus().tools || null;
  const assessment = refreshAssessment({
    registry,
    initiative: initiativeData,
    tools: toolsData,
    evidence: evidence || recentEvidence(250),
  });
  return assessment;
}
