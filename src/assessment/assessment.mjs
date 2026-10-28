import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { homePath } from '../home.mjs';
import { readJson, writeJsonAtomic } from '../store.mjs';
import { recentEvidence } from '../evidence.mjs';

// Permanent, evolving collaborator assessment.
//
// This is deliberately narrower than a personality profile: only work-relevant
// evidence observed on the authorized workstation is allowed. Every statement
// is traceable to a project, tool or accepted test/action receipt; the
// collaborator can accept, correct, reject or delete it. An assessment never
// grants Authority and never mutates a project.

export const ASSESSMENT_SCHEMA = 'cipher-collaborator-assessment/1';
export const ASSESSMENT_PATH = path.join(CIPHER_HOME, 'state', 'collaborator-assessment.json');
export const ASSESSMENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 12;

const COLORS = new Set(['RED', 'YELLOW', 'GREEN']);
const ACTIONS = new Set(['accept', 'reject', 'correct', 'delete']);

function now() { return new Date().toISOString(); }

function hashId(rule, scope = 'portfolio') {
  return crypto.createHash('sha256').update(`${rule}|${scope}`).digest('hex').slice(0, 16);
}

function edition() {
  return process.env.CIPHER_EDITION || 'operator';
}

function collaborator() {
  return process.env.CIPHER_COLLABORATOR_ID || (edition() === 'barry' ? 'barry' : 'operator');
}

function labelFor(id) {
  if (id === 'barry') return 'Barry';
  if (id === 'operator') return 'Operator';
  return 'Collaborator';
}

function projectLabel(p) {
  return p?.name || (p?.path ? path.basename(p.path) : 'project');
}

function observedAt(p) {
  return p?.provenance?.observed_at || null;
}

function staleFor(observed, generated = now()) {
  if (!observed) return { stale: true, reason: 'NO_OBSERVATION' };
  return {
    stale: Date.now() - Date.parse(observed) > ASSESSMENT_TTL_MS,
    observed_at: observed,
    ttl_s: Math.floor(ASSESSMENT_TTL_MS / 1000),
  };
}

function projectEvidence(p, source, detail) {
  return {
    source,
    project: projectLabel(p),
    path: p?.path || null,
    observed_at: observedAt(p),
    detail: String(detail || '').slice(0, 400),
  };
}

function receiptEvidence(r) {
  return {
    source: 'accepted action receipt',
    project: r?.args_summary?.repo ? path.basename(String(r.args_summary.repo)) : null,
    path: r?.args_summary?.repo || null,
    observed_at: r?.ts || null,
    detail: `${r?.capability || 'action'} ${r?.ok === true ? 'succeeded' : 'did not succeed'}${r?.timing_ms != null ? ` (${r.timing_ms} ms)` : ''}`,
  };
}

function makeItem({
  kind, rule, color, title, finding, why_it_matters = null,
  evidence = [], affected = [], confidence = 0.8,
  proposed_action = null, expected_benefit = null, risks = null,
  authority_required = 'OPERATOR_APPROVAL', rollback = 'No action was taken.',
  observed = null, hypothesis = false,
}) {
  if (!COLORS.has(color)) throw new Error(`invalid assessment color: ${color}`);
  const scope = affected.length ? affected.map((p) => p.path || projectLabel(p)).sort().join('|') : 'portfolio';
  const item = {
    id: hashId(rule, scope),
    rule,
    kind,
    color,
    title,
    finding,
    why_it_matters,
    evidence,
    affected_projects: affected.map((p) => ({ name: projectLabel(p), path: p.path || null })),
    confidence: Math.max(0, Math.min(1, Number(confidence) || 0)),
    confidence_label: confidence >= 0.9 ? 'high' : confidence >= 0.7 ? 'medium' : 'low',
    proposed_action,
    expected_benefit,
    risks,
    authority_required,
    execution_authorized: false,
    rollback,
    hypothesis,
    status: 'ACTIVE',
    observed_at: observed,
    freshness: staleFor(observed),
  };
  return item;
}

function toolAvailability(tools, name) {
  if (!tools) return null;
  if (Array.isArray(tools.available) && tools.available.some((t) => t.name === name)) return 'AVAILABLE';
  if (Array.isArray(tools.unavailable) && tools.unavailable.some((t) => t.name === name)) return 'UNAVAILABLE';
  return null;
}

function buildItems({ registry, initiative, tools, storage, evidence }) {
  const projects = registry?.projects || [];
  const repos = projects.filter((p) => p.git?.repo);
  const gitAvailable = repos.filter((p) => p.git?.availability === 'AVAILABLE');
  const items = [];
  const receipts = (evidence || []).filter((e) => e.kind === 'action_receipt');
  const testReceipts = receipts.filter((e) => e.capability === 'test_execute' && e.ok === true);

  // ---- evidence-backed strengths -----------------------------------------
  const hygienic = gitAvailable.filter((p) => p.git.remote && p.git.upstream && !p.git.dirty);
  if (hygienic.length) {
    items.push(makeItem({
      kind: 'strength', rule: 'VERIFIED_UPSTREAM_HYGIENE', color: 'GREEN',
      title: 'Maintains verified upstream hygiene',
      finding: `${hygienic.length} discovered repositor${hygienic.length === 1 ? 'y has' : 'ies have'} a remote, a configured upstream and no tracked dirty work.`,
      why_it_matters: 'These projects have a defined publishing/backup route and a clean current state.',
      evidence: hygienic.slice(0, 8).map((p) => projectEvidence(p, 'git status/remote/upstream', `${p.git.branch} · ${p.git.upstream}`)),
      affected: hygienic.slice(0, 8), confidence: 0.95, observed: registry.generated_at,
    }));
  }
  const documented = projects.filter((p) => p.readme || (p.agents) || (p.ci || []).length);
  if (documented.length) {
    items.push(makeItem({
      kind: 'strength', rule: 'DOCUMENTATION_PRESENT', color: 'GREEN',
      title: 'Keeps project documentation close to the code',
      finding: `${documented.length} project${documented.length === 1 ? '' : 's'} include README, agent instructions or CI metadata.`,
      evidence: documented.slice(0, 8).map((p) => projectEvidence(p, 'README/AGENTS/CI presence', [p.readme && 'README', p.agents && 'AGENTS', ...(p.ci || [])].filter(Boolean).join(', '))),
      affected: documented.slice(0, 8), confidence: 0.9, observed: registry.generated_at,
    }));
  }
  if (testReceipts.length) {
    items.push(makeItem({
      kind: 'strength', rule: 'VERIFIED_TEST_EVIDENCE', color: 'GREEN',
      title: 'Has accepted local test evidence',
      finding: `${testReceipts.length} successful governed test execution${testReceipts.length === 1 ? '' : 's'} recorded in the evidence ledger.`,
      evidence: testReceipts.slice(-8).map(receiptEvidence),
      affected: [], confidence: 0.95, observed: testReceipts.at(-1)?.ts,
    }));
  }
  if (tools?.available?.length) {
    const names = tools.available.map((t) => t.name).filter(Boolean).slice(0, 20);
    items.push(makeItem({
      kind: 'strength', rule: 'TOOLCHAIN_BREADTH', color: 'GREEN',
      title: 'Workstation toolchain is observable',
      finding: `Cipher verified ${names.length} available development tool${names.length === 1 ? '' : 's'} (${names.slice(0, 10).join(', ')}${names.length > 10 ? ', …' : ''}).`,
      evidence: [{ source: 'Stage A toolchain probe', observed_at: registry.generated_at, detail: names.join(', ') }],
      affected: [], confidence: 0.9, observed: registry.generated_at,
    }));
  }
  if ((registry.relationships || []).length) {
    items.push(makeItem({
      kind: 'strength', rule: 'RELATIONSHIPS_IDENTIFIED', color: 'GREEN',
      title: 'Project relationships are explicitly identified',
      finding: `${registry.relationships.length} worktree/remote relationship${registry.relationships.length === 1 ? '' : 's'} were observed and recorded.`,
      evidence: registry.relationships.slice(0, 5).map((r) => ({ source: 'git remote/worktree identity', observed_at: r.observed_at, detail: `${r.type}: ${(r.projects || []).map((p) => p.name).join(', ')}` })),
      affected: [], confidence: 0.9, observed: registry.generated_at,
    }));
  }

  // ---- risks ---------------------------------------------------------------
  for (const p of gitAvailable) {
    if (p.git.dirty) {
      items.push(makeItem({
        kind: 'risk', rule: 'DIRTY_WORKTREE', color: 'RED',
        title: `Uncommitted work in ${projectLabel(p)}`,
        finding: `${projectLabel(p)} has ${p.git.tracked_changes || 0} tracked change(s) and ${p.git.untracked || 0} untracked file(s) on ${p.git.branch || 'its current branch'}.`,
        why_it_matters: 'This work exists only in the current working copy until it is intentionally committed or backed up.',
        evidence: [projectEvidence(p, 'git status --porcelain=v1', `${p.git.tracked_changes || 0} tracked, ${p.git.untracked || 0} untracked`)],
        affected: [p], confidence: 1.0, observed: observedAt(p),
      }));
    }
    if (!p.git.remote) {
      items.push(makeItem({
        kind: 'risk', rule: 'LOCAL_ONLY_REPOSITORY', color: 'RED',
        title: `No remote for ${projectLabel(p)}`,
        finding: `${projectLabel(p)} has no Git remote configured.`,
        why_it_matters: 'There is no off-machine copy or shared upstream; the local disk is the only copy.',
        evidence: [projectEvidence(p, 'git remote get-url origin', 'no remote returned')],
        affected: [p], confidence: 1.0, observed: observedAt(p),
      }));
    } else if (!p.git.upstream) {
      items.push(makeItem({
        kind: 'risk', rule: 'NO_UPSTREAM', color: 'YELLOW',
        title: `No upstream for ${projectLabel(p)}`,
        finding: `${projectLabel(p)} has remote ${p.git.remote} but ${p.git.branch || 'its branch'} has no configured upstream.`,
        evidence: [projectEvidence(p, 'git rev-parse --abbrev-ref @{u}', 'no upstream')],
        affected: [p], confidence: 0.98, observed: observedAt(p),
      }));
    }
    if (Number(p.git.ahead) > 0) {
      items.push(makeItem({
        kind: 'risk', rule: 'UNPUSHED_COMMITS', color: 'RED',
        title: `Unpushed commits in ${projectLabel(p)}`,
        finding: `${projectLabel(p)} is ${p.git.ahead} commit(s) ahead of ${p.git.upstream || 'its upstream'}.`,
        why_it_matters: 'Those commits have no remote copy yet.',
        evidence: [projectEvidence(p, 'git rev-list --left-right --count @{u}...HEAD', `ahead=${p.git.ahead}, behind=${p.git.behind ?? 'unknown'}`)],
        affected: [p], confidence: 0.98, observed: observedAt(p),
      }));
    }
    if ((p.broken_build_refs || []).length) {
      items.push(makeItem({
        kind: 'risk', rule: 'BROKEN_BUILD_REFERENCE', color: 'RED',
        title: `Broken build reference in ${projectLabel(p)}`,
        finding: `${p.broken_build_refs.length} package script reference(s) point to missing files.`,
        why_it_matters: 'The documented build path cannot run as written.',
        evidence: p.broken_build_refs.map((r) => projectEvidence(p, `package.json scripts.${r.script}`, `${r.command} -> missing ${r.missing}`)),
        affected: [p], confidence: 0.99, observed: observedAt(p),
      }));
    }
    if ((p.git.secret_files || []).length) {
      items.push(makeItem({
        kind: 'risk', rule: 'TRACKED_CREDENTIAL_REFERENCE', color: 'RED',
        title: `Tracked credential-like file in ${projectLabel(p)}`,
        finding: `Git tracks ${p.git.secret_files.join(', ')}. The contents were not read.`,
        why_it_matters: 'If a live secret is present, it may already be in history or may leak with the repository.',
        evidence: p.git.secret_files.map((f) => projectEvidence(p, 'git ls-files', `${f}; value not read`)),
        affected: [p], confidence: 0.8, observed: observedAt(p),
      }));
    }
  }
  for (const p of repos.filter((x) => x.git?.availability && x.git.availability !== 'AVAILABLE')) {
    items.push(makeItem({
      kind: 'risk', rule: 'GIT_STATE_UNREADABLE', color: 'YELLOW',
      title: `Git state could not be read for ${projectLabel(p)}`,
      finding: `${projectLabel(p)} was detected as a project, but its Git metadata was unreadable (${p.git.error || p.git.availability}).`,
      why_it_matters: 'Branch, dirty and remote state are unknown; Cipher must not infer them.',
      evidence: [projectEvidence(p, 'git status', p.git.error || p.git.availability)],
      affected: [p], confidence: 0.95, observed: observedAt(p),
    }));
  }
  for (const p of projects) {
    const build = (p.build_systems || [])[0];
    const map = { npm: 'npm', cargo: 'cargo', python: 'python', cmake: 'cmake', gradle: 'gradle', msbuild: 'msvc' };
    const tool = map[build];
    if (!tool) continue;
    const availability = toolAvailability(tools, tool);
    if (availability === 'UNAVAILABLE') {
      items.push(makeItem({
        kind: 'risk', rule: 'TOOLCHAIN_PREREQUISITE_MISSING', color: 'YELLOW',
        title: `Missing build tool for ${projectLabel(p)}`,
        finding: `${projectLabel(p)} is detected as ${build}, but ${tool} is unavailable.`,
        evidence: [projectEvidence(p, 'Stage A toolchain probe', `${tool}: UNAVAILABLE`)],
        affected: [p], confidence: 0.9, observed: observedAt(p),
      }));
    }
  }

  // ---- observed habits (hypotheses, not personal traits) -------------------
  const dirty = gitAvailable.filter((p) => p.git.dirty);
  if (dirty.length >= 2) {
    items.push(makeItem({
      kind: 'habit', rule: 'WORK_IN_PROGRESS_ACCUMULATION', color: 'YELLOW',
      title: 'Work in progress is spread across several projects',
      finding: `${dirty.length} projects currently have uncommitted work.`,
      why_it_matters: 'This is an observed work pattern, not a judgment; it raises the cost of safe context switching and backup.',
      evidence: dirty.slice(0, 8).map((p) => projectEvidence(p, 'git status', `${(p.git.tracked_changes || 0) + (p.git.untracked || 0)} change(s)`)),
      affected: dirty.slice(0, 8), confidence: 0.75, hypothesis: true, observed: registry.generated_at,
      proposed_action: 'Confirm which work is active, then commit, stash or deliberately close the rest.',
      authority_required: 'OPERATOR_APPROVAL', rollback: 'No action taken.',
    }));
  }
  const localOnly = gitAvailable.filter((p) => !p.git.remote);
  if (localOnly.length >= 2) {
    items.push(makeItem({
      kind: 'habit', rule: 'LOCAL_ONLY_PORTFOLIO', color: 'YELLOW',
      title: 'Several projects are intentionally or unintentionally local-only',
      finding: `${localOnly.length} discovered repositories have no Git remote.`,
      why_it_matters: 'This is a work-continuity pattern; it may be deliberate for private work or an unaddressed backup risk.',
      evidence: localOnly.slice(0, 8).map((p) => projectEvidence(p, 'git remote', 'none')),
      affected: localOnly.slice(0, 8), confidence: 0.7, hypothesis: true, observed: registry.generated_at,
      proposed_action: 'Confirm which local-only repositories are intentional; add a remote only for those that need backup/sharing.',
      authority_required: 'OPERATOR_APPROVAL', rollback: 'No action taken.',
    }));
  }
  const testedProjects = new Set(testReceipts.map((r) => path.basename(String(r?.args_summary?.repo || ''))));
  if (projects.length && !testedProjects.size) {
    items.push(makeItem({
      kind: 'habit', rule: 'TEST_EVIDENCE_NOT_OBSERVED', color: 'YELLOW',
      title: 'No accepted test-run evidence has been observed yet',
      finding: `Cipher has discovered ${projects.length} projects but has no successful governed test execution in its evidence ledger.`,
      why_it_matters: 'This does not mean tests do not exist; it means Cipher has not yet verified a test run and should not claim one.',
      evidence: [{ source: 'action_receipt ledger', observed_at: registry.generated_at, detail: 'no successful test_execute receipt' }],
      affected: [], confidence: 0.65, hypothesis: true, observed: registry.generated_at,
      proposed_action: 'Run a chosen project test through the governed path and record the real result.',
      authority_required: 'OPERATOR_APPROVAL', rollback: 'No action taken.',
    }));
  }
  const worktreeGroup = (registry.relationships || []).find((r) => r.type === 'WORKTREES_SHARING_REMOTE');
  if (worktreeGroup) {
    items.push(makeItem({
      kind: 'habit', rule: 'PARALLEL_WORKTREES', color: 'YELLOW',
      title: 'Parallel worktrees are in active use',
      finding: `${worktreeGroup.projects.length} worktrees share one remote.`,
      why_it_matters: 'This can be efficient, but unmerged work can be spread across paths and is easy to lose.',
      evidence: [{ source: 'git worktree metadata', observed_at: worktreeGroup.observed_at, detail: worktreeGroup.projects.map((p) => `${p.name}:${p.branch}`).join(', ') }],
      affected: [], confidence: 0.9, hypothesis: true, observed: worktreeGroup.observed_at,
      proposed_action: 'Review each worktree before cleanup; do not delete a worktree only because it looks duplicated.',
      authority_required: 'OPERATOR_APPROVAL', rollback: 'No worktree was changed.',
    }));
  }

  // ---- collaboration recommendations from Initiative evidence -------------
  for (const s of (initiative?.suggestions || []).slice(0, 8)) {
    items.push(makeItem({
      kind: 'recommendation', rule: `RECOMMEND_${s.rule}`, color: s.priority === 'HIGH' ? 'RED' : s.priority === 'MEDIUM' ? 'YELLOW' : 'GREEN',
      title: s.title,
      finding: s.finding,
      why_it_matters: s.why_it_matters,
      proposed_action: s.proposed_action,
      expected_benefit: s.expected_benefit,
      risks: s.risks,
      evidence: (s.evidence || []).map((e) => ({ source: e.source || 'Initiative evidence', project: e.project || null, path: e.path || null, observed_at: e.observed_at || null, detail: e.detail || '' })),
      affected: (s.affected_projects || []).map((p) => ({ name: p.name, path: p.path })),
      confidence: s.confidence ?? 0.8,
      authority_required: s.authority_required || 'OPERATOR_APPROVAL',
      rollback: s.rollback || 'No action was taken.',
      observed: s.observed_at || registry.generated_at,
    }));
  }

  return { items, gitAvailable, testReceipts };
}

function applyCorrections(items, previous) {
  const corrections = Array.isArray(previous?.corrections) ? previous.corrections : [];
  const latest = new Map();
  for (const c of corrections) latest.set(c.id, c);
  for (const item of items) {
    const c = latest.get(item.id);
    if (!c) continue;
    item.status = c.status;
    item.correction = {
      action: c.action,
      at: c.at,
      actor: c.actor || 'collaborator',
      note: c.note || null,
    };
    if (c.action === 'correct' && c.corrected_finding) item.finding = c.corrected_finding;
    if (c.action === 'delete') {
      item.finding = 'Deleted by the collaborator.';
      item.why_it_matters = null;
      item.proposed_action = null;
      item.expected_benefit = null;
      item.risks = null;
      item.evidence = [];
      item.deleted = true;
    }
    if (c.action === 'reject') item.rejected = true;
  }
  return corrections;
}

function summarize(items) {
  const active = items.filter((i) => i.status !== 'DELETED');
  const byKind = { strength: 0, risk: 0, habit: 0, recommendation: 0 };
  const byColor = { RED: 0, YELLOW: 0, GREEN: 0 };
  for (const i of active) {
    byKind[i.kind] = (byKind[i.kind] || 0) + 1;
    byColor[i.color] = (byColor[i.color] || 0) + 1;
  }
  const avg = active.length ? active.reduce((n, i) => n + (i.confidence || 0), 0) / active.length : 0;
  return {
    items: active.length,
    by_kind: byKind,
    by_color: byColor,
    confidence_avg: Math.round(avg * 100) / 100,
    red: byColor.RED,
    yellow: byColor.YELLOW,
    green: byColor.GREEN,
    strengths: active.filter((i) => i.kind === 'strength').length,
    risks: active.filter((i) => i.kind === 'risk').length,
    habits: active.filter((i) => i.kind === 'habit').length,
    recommendations: active.filter((i) => i.kind === 'recommendation').length,
  };
}

export function buildAssessment({ registry, initiative = null, tools = null, evidence = null } = {}) {
  const generated = registry?.generated_at || now();
  const collab = collaborator();
  if (!registry || !Array.isArray(registry.projects)) {
    return {
      schema: ASSESSMENT_SCHEMA,
      status: 'NOT_READY',
      reason: 'NO_COMMISSIONED_REGISTRY',
      subject: { kind: 'collaborator', id: collab, label: labelFor(collab), edition: edition() },
      generated_at: generated,
      items: [],
      corrections: [],
      summary: summarize([]),
      policy: policy(),
    };
  }
  const projects = registry.projects || [];
  const repos = projects.filter((p) => p.git?.repo);
  const gitAvailable = repos.filter((p) => p.git?.availability === 'AVAILABLE');
  if (!projects.length) {
    return {
      schema: ASSESSMENT_SCHEMA,
      status: 'INSUFFICIENT_EVIDENCE',
      reason: 'NO_PROJECTS',
      subject: { kind: 'collaborator', id: collab, label: labelFor(collab), edition: edition() },
      generated_at: generated,
      items: [],
      corrections: [],
      summary: summarize([]),
      policy: policy(),
    };
  }
  if (repos.length && !gitAvailable.length) {
    return {
      schema: ASSESSMENT_SCHEMA,
      status: 'INSUFFICIENT_EVIDENCE',
      reason: 'NO_READABLE_GIT',
      subject: { kind: 'collaborator', id: collab, label: labelFor(collab), edition: edition() },
      generated_at: generated,
      items: [],
      corrections: [],
      summary: summarize([]),
      policy: policy(),
      note: 'Projects were found, but no Git state could be read. Cipher will not infer branch, dirty or remote state.',
    };
  }

  const { items } = buildItems({ registry, initiative, tools, evidence });
  const previous = loadAssessment();
  const corrections = applyCorrections(items, previous);
  for (const item of items) {
    const before = previous?.items?.find((p) => p.id === item.id);
    item.provenance = {
      rule: item.rule,
      registry_generated_at: generated,
      evidence_ids: (item.evidence || []).map((e) => e.source).slice(0, 12),
      first_seen: before?.provenance?.first_seen || item.observed_at || generated,
      updated_at: generated,
      revision: previous?.revision ? previous.revision + 1 : 1,
      source: 'bounded project/tool/test evidence',
    };
    item.freshness = {
      ...staleFor(item.observed_at || generated),
      registry_generated_at: generated,
    };
    if (item.freshness.stale && item.status === 'ACTIVE') item.status = 'STALE';
  }
  const activeItems = items.filter((i) => i.status !== 'DELETED');
  const summary = summarize(activeItems);
  const history = Array.isArray(previous?.history) ? previous.history.slice(-HISTORY_LIMIT + 1) : [];
  history.push({ generated_at: generated, revision: (previous?.revision || 0) + 1, counts: summary });
  return {
    schema: ASSESSMENT_SCHEMA,
    status: 'COMPLETE',
    subject: { kind: 'collaborator', id: collab, label: labelFor(collab), edition: edition() },
    generated_at: generated,
    revision: (previous?.revision || 0) + 1,
    registry_generated_at: registry.generated_at,
    items,
    corrections,
    summary,
    history,
    policy: policy(),
    evidence_basis: {
      projects: projects.length,
      readable_git_repositories: gitAvailable.length,
      unreadable_git_repositories: repos.length - gitAvailable.length,
      tools_available: tools?.available?.length ?? null,
      initiative_suggestions: initiative?.suggestions?.length ?? null,
    },
  };
}

function policy() {
  return {
    work_evidence_only: true,
    personal_traits: false,
    health_family_finance_excluded: true,
    unverifiable_profiling: false,
    execution_authorized: false,
    grants_authority: false,
    mutates_projects: false,
    correction_supported: true,
    deletion_supported: true,
  };
}

export function loadAssessment() {
  const raw = readJson(ASSESSMENT_PATH, null);
  if (!raw || raw.schema !== ASSESSMENT_SCHEMA) return null;
  return raw;
}

export function saveAssessment(assessment) {
  writeJsonAtomic(ASSESSMENT_PATH, assessment);
  return ASSESSMENT_PATH;
}

export function refreshAssessment({ registry = null, initiative = null, tools = null, evidence = null } = {}) {
  const assessment = buildAssessment({ registry, initiative, tools, evidence });
  saveAssessment(assessment);
  return assessment;
}

export function assessmentStatus() {
  const assessment = loadAssessment();
  if (!assessment) return { schema: ASSESSMENT_SCHEMA, status: 'NOT_READY', reason: 'NOT_GENERATED' };
  return assessment;
}

export function assessmentBriefing(assessment) {
  if (!assessment || assessment.status !== 'COMPLETE') {
    return {
      available: false,
      status: assessment?.status || 'NOT_READY',
      reason: assessment?.reason || 'NO_ASSESSMENT',
      summary: assessment?.summary || summarize([]),
    };
  }
  return {
    available: true,
    status: assessment.status,
    generated_at: assessment.generated_at,
    revision: assessment.revision,
    summary: assessment.summary,
    strengths: assessment.items.filter((i) => i.kind === 'strength' && i.status !== 'DELETED').slice(0, 3),
    risks: assessment.items.filter((i) => i.kind === 'risk' && i.status !== 'DELETED' && i.status !== 'REJECTED').slice(0, 3),
    habits: assessment.items.filter((i) => i.kind === 'habit' && i.status !== 'DELETED' && i.status !== 'REJECTED').slice(0, 2),
    recommendations: assessment.items.filter((i) => i.kind === 'recommendation' && i.status !== 'DELETED' && i.status !== 'REJECTED').slice(0, 3),
    policy: assessment.policy,
  };
}

export function applyAssessmentAction({ id, action, note = null, corrected_finding = null, actor = 'collaborator' } = {}) {
  if (!id || !ACTIONS.has(action)) {
    const err = new Error('INVALID_ASSESSMENT_ACTION');
    err.code = 'INVALID_ASSESSMENT_ACTION';
    throw err;
  }
  const assessment = loadAssessment();
  if (!assessment) { const e = new Error('ASSESSMENT_NOT_READY'); e.code = 'ASSESSMENT_NOT_READY'; throw e; }
  const item = (assessment.items || []).find((i) => i.id === id);
  if (!item) { const e = new Error('ASSESSMENT_ITEM_NOT_FOUND'); e.code = 'ASSESSMENT_ITEM_NOT_FOUND'; throw e; }
  const status = action === 'accept' ? 'ACCEPTED' : action === 'reject' ? 'REJECTED' : action === 'correct' ? 'CORRECTED' : 'DELETED';
  item.status = status;
  if (action === 'correct') {
    if (!corrected_finding || String(corrected_finding).trim().length < 2) {
      const e = new Error('CORRECTION_REQUIRED'); e.code = 'CORRECTION_REQUIRED'; throw e;
    }
    item.finding = String(corrected_finding).trim().slice(0, 2000);
  }
  if (action === 'delete') {
    item.deleted = true;
    item.finding = 'Deleted by the collaborator.';
    item.evidence = [];
    item.proposed_action = null;
    item.expected_benefit = null;
    item.risks = null;
    item.why_it_matters = null;
  }
  const correction = { id, action, status, at: now(), actor: String(actor).slice(0, 80), note: note ? String(note).slice(0, 500) : null };
  if (action === 'correct') correction.corrected_finding = item.finding;
  assessment.corrections = [...(assessment.corrections || []), correction];
  assessment.revision = (assessment.revision || 1) + 1;
  assessment.updated_at = now();
  assessment.items = (assessment.items || []).map((i) => i.id === id ? item : i);
  assessment.summary = summarize(assessment.items.filter((i) => i.status !== 'DELETED'));
  saveAssessment(assessment);
  return { assessment, item, correction };
}

export function recordAssessmentEvent(event = {}) {
  const assessment = loadAssessment();
  if (!assessment) return null;
  const entry = {
    id: crypto.randomUUID(),
    at: now(),
    type: String(event.type || 'work_event').slice(0, 80),
    project: event.project ? String(event.project).slice(0, 200) : null,
    evidence: event.evidence ? String(event.evidence).slice(0, 500) : null,
    execution_authorized: false,
  };
  assessment.events = [...(assessment.events || []), entry].slice(-100);
  assessment.updated_at = now();
  saveAssessment(assessment);
  return entry;
}

export function assessmentForProject(assessment, projectPath) {
  return (assessment?.items || []).filter((i) => i.affected_projects?.some((p) => p.path === projectPath));
}

export function assessmentEvidence(input = null) {
  return input || recentEvidence(250).filter((e) => e.kind === 'action_receipt' || e.kind === 'mission_receipt');
}
