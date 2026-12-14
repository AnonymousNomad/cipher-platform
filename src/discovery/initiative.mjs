import crypto from 'node:crypto';
import path from 'node:path';

// The Initiative Engine is deterministic and evidence-bound. It is not a model
// prompt and it never executes an action. Every finding must name the project,
// the observed evidence, and the authority a follow-up would require.

const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const BUILD_TOOL = {
  npm: 'npm',
  cargo: 'cargo',
  python: 'python',
  cmake: 'cmake',
  gradle: 'gradle',
  msbuild: 'msvc',
};

function now() { return new Date().toISOString(); }
function gb(bytes) { return Number.isFinite(bytes) ? `${(bytes / (1024 ** 3)).toFixed(1)} GB` : 'unknown size'; }

function suggestion(rule, fields) {
  const affected = fields.affected_projects || [];
  const id = crypto.createHash('sha256')
    .update(`${rule}|${affected.map((p) => p.path || p.name).sort().join('|')}`)
    .digest('hex').slice(0, 16);
  return {
    suggestion_id: id,
    rule,
    title: fields.title,
    priority: fields.priority || 'MEDIUM',
    finding: fields.finding,
    evidence: fields.evidence || [],
    affected_projects: affected.map((p) => ({ name: p.name, path: p.path, project_id: p.project_id || null })),
    why_it_matters: fields.why_it_matters,
    confidence: fields.confidence ?? 0.9,
    confidence_label: fields.confidence >= 0.9 ? 'high' : fields.confidence >= 0.7 ? 'medium' : 'low',
    proposed_action: fields.proposed_action,
    expected_benefit: fields.expected_benefit,
    risks: fields.risks,
    authority_required: fields.authority_required || 'OPERATOR_APPROVAL',
    execution_authorized: false,
    rollback: fields.rollback || 'No action was taken. Review or dismiss this suggestion; discovery is read-only.',
    observed_at: fields.observed_at || now(),
  };
}

function evidence(project, source, detail) {
  return {
    source,
    project: project?.name || null,
    path: project?.path || null,
    observed_at: project?.provenance?.observed_at || now(),
    detail,
  };
}

function volumeFor(projectPath, stageA) {
  const root = path.parse(projectPath).root.replace(/[\\/:]/g, '').toUpperCase();
  const volumes = Array.isArray(stageA?.storage?.volumes) ? stageA.storage.volumes : [];
  return volumes.find((v) => String(v.letter || '').toUpperCase() === root) || null;
}

function toolAvailability(stageA, name) {
  const entry = stageA?.toolchain?.[name];
  if (!entry) return null;
  return { availability: entry.availability, path: entry.path || null, version: entry.version || null };
}

function buildProjectSuggestions(project, stageA) {
  const out = [];
  const git = project.git;
  if (!git?.repo) return out;
  const observed = project.provenance?.observed_at || now();

  if (git.dirty) {
    out.push(suggestion('DIRTY_WORKTREE', {
      title: `Protect uncommitted work in ${project.name}`,
      priority: git.tracked_changes > 0 ? 'HIGH' : 'MEDIUM',
      finding: `${project.name} has ${git.tracked_changes || 0} tracked change(s) and ${git.untracked || 0} untracked file(s) on ${git.branch || 'its current branch'}.`,
      evidence: [evidence(project, 'git status --porcelain=v1', `${git.tracked_changes || 0} tracked, ${git.untracked || 0} untracked; HEAD ${git.head || 'unknown'}`)],
      affected_projects: [project],
      why_it_matters: 'Uncommitted work exists only in this working copy and can be lost by a reset, checkout, cleanup or disk failure.',
      confidence: 1.0,
      proposed_action: 'Review the diff and decide whether to commit, stash, or intentionally discard it. No repository action is taken by discovery.',
      expected_benefit: 'Preserves or deliberately disposes work instead of losing it accidentally.',
      risks: 'Committing incomplete work may be undesirable; stashing or discarding is destructive without review.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No mutation occurred. A reviewed commit can be reverted; a stash can be reapplied.',
      observed_at: observed,
    }));
  }

  if (!git.remote) {
    out.push(suggestion('LOCAL_ONLY_REPOSITORY', {
      title: `Local-only repository: ${project.name}`,
      // Local-only is real but often an intentional worktree/clone; keep it
      // actionable without letting many of them outrank active dirty work or
      // unpushed commits in the first briefing.
      priority: 'MEDIUM',
      finding: `${project.name} has no Git remote configured.`,
      evidence: [evidence(project, 'git remote get-url origin', 'no remote returned')],
      affected_projects: [project],
      why_it_matters: 'There is no off-machine copy or shared upstream; losing this disk loses the repository history.',
      confidence: 1.0,
      proposed_action: 'Review whether this repository should remain local. If it should be backed up, create an authorized remote and push deliberately.',
      expected_benefit: 'Adds an independent recovery copy and enables collaboration.',
      risks: 'A remote may expose private source; provider/account authorization and visibility must be chosen explicitly.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'Adding a remote is reversible with git remote remove; no push is proposed automatically.',
      observed_at: observed,
    }));
  } else if (!git.upstream) {
    out.push(suggestion('NO_UPSTREAM', {
      title: `No upstream branch for ${project.name}`,
      priority: 'MEDIUM',
      finding: `${project.name} has remote ${git.remote} but branch ${git.branch || '(detached)'} has no configured upstream.`,
      evidence: [evidence(project, 'git rev-parse --abbrev-ref @{u}', git.upstream_reason || 'no upstream returned')],
      affected_projects: [project],
      why_it_matters: 'Ahead/behind state cannot be evaluated reliably, and local commits may not be pushed anywhere.',
      confidence: 1.0,
      proposed_action: 'Review the branch and set an explicit upstream only if the remote branch is the intended destination.',
      expected_benefit: 'Makes synchronization state visible before any pull or push decision.',
      risks: 'Choosing the wrong upstream can mislead future sync decisions.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'Upstream configuration is reversible; discovery does not change it.',
      observed_at: observed,
    }));
  }

  if (Number(git.ahead) > 0) {
    out.push(suggestion('UNPUSHED_COMMITS', {
      title: `${git.ahead} local commit(s) not on upstream in ${project.name}`,
      priority: 'HIGH',
      finding: `${project.name} is ${git.ahead} commit(s) ahead of ${git.upstream || 'its upstream'}.`,
      evidence: [evidence(project, 'git rev-list --left-right --count @{u}...HEAD', `ahead=${git.ahead}, behind=${git.behind ?? 'unknown'}`)],
      affected_projects: [project],
      why_it_matters: 'Work exists only on this machine until it is intentionally published or backed up.',
      confidence: 0.98,
      proposed_action: 'Review the commits, then authorize a push or another explicit backup route.',
      expected_benefit: 'Reduces the risk of losing unique local history and lets collaborators see the work.',
      risks: 'A push may publish private or incomplete work; remote permissions and branch protection apply.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No push occurred. If later pushed, a revert is possible but history may already be visible.',
      observed_at: observed,
    }));
  }

  if (project.broken_build_refs?.length) {
    out.push(suggestion('BROKEN_BUILD_REFERENCE', {
      title: `Broken build reference in ${project.name}`,
      priority: 'HIGH',
      finding: `${project.broken_build_refs.length} package script reference(s) point to files that do not exist.`,
      evidence: project.broken_build_refs.map((r) => evidence(project, `package.json scripts.${r.script}`, `${r.command} -> missing ${r.missing}`)),
      affected_projects: [project],
      why_it_matters: 'The documented build command cannot run as written, so a clean checkout may fail before tests start.',
      confidence: 0.99,
      proposed_action: 'Review the script and the missing path. Repair the reference or remove the stale script deliberately.',
      expected_benefit: 'Makes the documented build path truthful and reproducible.',
      risks: 'The missing file may be generated by another step; verify before editing.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No file was changed. The package manifest is under version control.',
      observed_at: observed,
    }));
  }

  for (const file of git.secret_files || []) {
    out.push(suggestion('TRACKED_CREDENTIAL_REFERENCE', {
      title: `Tracked credential-like file in ${project.name}`,
      priority: 'HIGH',
      finding: `A credential-like file is tracked by Git: ${file}. Its contents were not read.`,
      evidence: [evidence(project, 'git ls-files', `filename match: ${file}; value intentionally not read`)],
      affected_projects: [project],
      why_it_matters: 'If the file contains a live secret, the secret may already be in history and may be exposed if the repository is shared.',
      confidence: 0.8,
      proposed_action: 'Inspect the file locally, rotate any real secret if needed, and remove it from tracking with an approved history/secret-handling procedure.',
      expected_benefit: 'Reduces credential exposure and prevents the secret from spreading to new clones.',
      risks: 'History rewrite is destructive and must be planned; a file may be a harmless example.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No file or Git state was changed. Any cleanup must be reviewed and backed up before execution.',
      observed_at: observed,
    }));
  }

  const build = (project.build_systems || [])[0];
  const toolName = BUILD_TOOL[build];
  if (toolName) {
    const tool = toolAvailability(stageA, toolName);
    if (tool && tool.availability === 'UNAVAILABLE') {
      out.push(suggestion('TOOLCHAIN_MISSING', {
        title: `Detected ${build} project without ${toolName} available`,
        priority: 'MEDIUM',
        finding: `${project.name} is detected as a ${build} project, but Cipher's toolchain probe reports ${toolName} unavailable.`,
        evidence: [evidence(project, 'toolchain probe', `${toolName}: UNAVAILABLE${tool.path ? `; path ${tool.path}` : ''}`)],
        affected_projects: [project],
        why_it_matters: 'The declared build system cannot be driven until the missing tool is installed or exposed on PATH.',
        confidence: 0.9,
        proposed_action: 'Review the project toolchain instructions and install/activate the missing tool only if it is actually required.',
        expected_benefit: 'Restores a verified build capability instead of assuming it exists.',
        risks: 'Installing or changing PATH affects the workstation; version conflicts are possible.',
        authority_required: 'OPERATOR_APPROVAL',
        rollback: 'No tool was installed. Installation should be reversible through the package manager.',
        observed_at: observed,
      }));
    }
  }

  const volume = volumeFor(project.path, stageA);
  if (volume && volume.classification === 'DEGRADED') {
    out.push(suggestion('STORAGE_HEALTH_RISK', {
      title: `Project is on a degraded volume: ${project.name}`,
      priority: 'HIGH',
      finding: `${project.name} is on volume ${volume.letter}:, classified DEGRADED.`,
      evidence: [evidence(project, 'storage-health projection', `volume ${volume.letter}: ${volume.classification}; ${(volume.reasons || []).join('; ') || 'no reason detail'}`)],
      affected_projects: [project],
      why_it_matters: 'A failing disk can remove both the working tree and local history.',
      confidence: 0.95,
      proposed_action: 'Back up the repository to another physical device and investigate the volume health before heavy writes.',
      expected_benefit: 'Reduces the chance of losing both source and recovery data in one failure.',
      risks: 'Backup destination may also be unhealthy or may expose private source.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'Discovery is read-only; a backup copy can be deleted after verification.',
      observed_at: observed,
    }));
  } else if (volume && Number(volume.free_bytes) > 0 && Number(volume.total_bytes) > 0 && volume.free_bytes / volume.total_bytes < 0.08) {
    out.push(suggestion('LOW_DISK_SPACE', {
      title: `Low free space for ${project.name}`,
      priority: 'MEDIUM',
      finding: `Volume ${volume.letter}: has ${gb(volume.free_bytes)} free of ${gb(volume.total_bytes)}.`,
      evidence: [evidence(project, 'storage-health projection', `${Math.round((volume.free_bytes / volume.total_bytes) * 100)}% free`)],
      affected_projects: [project],
      why_it_matters: 'Builds, checkpoints and model/runtime caches can fail or corrupt when the volume fills.',
      confidence: 0.95,
      proposed_action: 'Review large caches/artifacts and move backups to another device before the volume is exhausted.',
      expected_benefit: 'Prevents avoidable build failures and data-loss risk from a full disk.',
      risks: 'Cleanup can delete needed artifacts; do not delete without review.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No deletion is proposed automatically; review first.',
      observed_at: observed,
    }));
  }

  return out;
}

function worktreeSuggestions(projects) {
  const groups = new Map();
  for (const p of projects) {
    if (!p.git?.repo || !p.git?.remote) continue;
    const remote = p.git.remote.replace(/\.git$/i, '').toLowerCase();
    if (!groups.has(remote)) groups.set(remote, []);
    groups.get(remote).push(p);
  }
  const out = [];
  for (const [remote, group] of groups) {
    if (group.length < 2) continue;
    const trees = [...new Set(group.flatMap((p) => (p.git.worktrees || []).map((w) => w.path)).filter(Boolean))];
    if (trees.length < 2) continue;
    out.push(suggestion('MULTIPLE_WORKTREES', {
      title: `Multiple worktrees share one remote: ${group[0].name}`,
      priority: 'MEDIUM',
      finding: `${trees.length} worktrees share ${remote}.`,
      evidence: group.flatMap((p) => [evidence(p, 'git worktree list --porcelain', `${p.path} (${p.git.branch || 'detached'})`)]),
      affected_projects: group,
      why_it_matters: 'Unmerged work can exist in more than one worktree; treating duplicate-looking folders as disposable can destroy unique changes.',
      confidence: 0.95,
      proposed_action: 'Review each worktree branch and uncommitted state. Do not delete a worktree merely because the path looks duplicated.',
      expected_benefit: 'Prevents accidental loss and clarifies which worktree holds the active work.',
      risks: 'Deleting a worktree removes its working directory; uncommitted changes would be lost.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No worktree was changed. Removal must be separate and reviewed.',
    }));
  }
  return out;
}

function aiToolSuggestions(stageA) {
  const tools = Array.isArray(stageA?.ai_tools) ? stageA.ai_tools : [];
  return tools
    .filter((t) => t.available && t.tool !== 'llama-server')
    .map((t) => suggestion('AI_TOOL_UNINTEGRATED', {
      title: `AI tool detected but not connected: ${t.tool}`,
      priority: 'LOW',
      finding: `${t.tool} is installed at ${t.path}${t.version ? ` (${t.version})` : ''} but Cipher has no governed specialist-worker adapter for it.`,
      evidence: [{
        source: 'Stage A tool probe',
        observed_at: stageA.generated_at || now(),
        detail: `${t.tool}; path ${t.path}; authentication present: UNKNOWN (not inspected)`,
        path: t.path || null,
      }],
      affected_projects: [],
      why_it_matters: 'An available tool may improve a specific workflow, but Cipher must not imply access or credentials it has not verified.',
      confidence: 0.9,
      proposed_action: 'Review whether this tool should become a governed Cipher specialist worker. Connection and authentication remain explicit operator decisions.',
      expected_benefit: 'Could add a useful capability without pretending it is already integrated.',
      risks: 'Authentication, cost, privacy and data-egress policy must be reviewed before use.',
      authority_required: 'OPERATOR_APPROVAL',
      rollback: 'No integration was created. Any adapter can be disabled/removed independently.',
      observed_at: stageA.generated_at || now(),
    }));
}

export function buildInitiative({ registry, stageA = null } = {}) {
  const projects = registry?.projects || [];
  const suggestions = [];
  for (const project of projects) suggestions.push(...buildProjectSuggestions(project, stageA));
  suggestions.push(...worktreeSuggestions(projects));
  suggestions.push(...aiToolSuggestions(stageA));

  const dedup = new Map();
  for (const s of suggestions) {
    if (!dedup.has(s.suggestion_id)) dedup.set(s.suggestion_id, s);
  }
  const sorted = [...dedup.values()].sort((a, b) =>
    (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
    (b.confidence ?? 0) - (a.confidence ?? 0) ||
    a.title.localeCompare(b.title));

  const byPriority = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const s of sorted) byPriority[s.priority] = (byPriority[s.priority] || 0) + 1;
  return {
    schema: 'cipher-initiative/1',
    generated_at: now(),
    registry_generated_at: registry?.generated_at || null,
    summary: {
      total: sorted.length,
      by_priority: byPriority,
      projects_considered: projects.length,
      repositories_considered: projects.filter((p) => p.git?.repo).length,
    },
    suggestions: sorted,
    methodology: {
      mode: 'DETERMINISTIC_RULES_OVER_OBSERVED_EVIDENCE',
      note: 'Suggestions are proposals only. No project, repository, tool or credential was modified.',
      rules: [...new Set(sorted.map((s) => s.rule))],
    },
  };
}
