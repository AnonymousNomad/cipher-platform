import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME, CIPHER_MISSION_ROOT, isProduction } from '../../config.mjs';
import { homePath } from '../../home.mjs';
import { readJson } from '../../store.mjs';
import { recordDecision } from '../../authority.mjs';

// Assignment Authority — the project-ownership dimension of the one gate.
//
// Law (Stage 3): A WORKER MAY KNOW THAT OTHER PROJECTS EXIST, BUT MAY NOT
// MUTATE A PROJECT IT DOES NOT OWN. Worker Mesh declares
// defaultMutation = DENY_UNLESS_ASSIGNED; this module makes that an ENFORCED
// runtime boundary rather than descriptive metadata.
//
// This is NOT a parallel permission engine (AUTHORITY_MATRIX contract): it is
// the ownership prefilter of the same gate, evaluated inside invoke() BEFORE
// Authority, recorded into the SAME authority ledger, and always combined
// with — never replacing — normal Authority requirements:
//
//   mutation permitted only if  actor == ACTIVE owner  AND  assignment ACTIVE
//                               AND  Authority passes.
//
// Ownership can be changed ONLY by the operator through the mesh control
// surface. Nothing here can assign, transfer, or activate an assignment, and
// nothing that says otherwise (a prompt, a memory, a model statement) is
// consulted. The live team-state.json is re-read on EVERY check, so a request
// that was valid when created is re-evaluated against current ownership at
// execution time.

// MEASURED 2026-12-03: the two harness roots disagree about the project
// registry. E:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json lists 100 projects,
// C:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json lists 118, and by path the E:
// set is a strict subset (0 E-only, 18 C-only). Cipher's own registry was
// therefore 18 registered projects behind, including
// E:\covert-engine-thinking-20261103 - the R7 engine source Cipher runs. The
// Mesh server this client uses is C:\NomadicLabs\WorkerHarness\worker-mesh\server.mjs
// (opencode.jsonc) and the 2026-12-03 mesh audit records the C: index as the
// project registry, so the default follows the live root. Operator decision
// 2026-12-03.
//
// The C: index maps the project name cipher-programmed-intelligence to a path
// INSIDE the operator's absolute exclusion, and the ledger holds that project
// ACTIVE under minimax - so the exclusion enforced below is not optional, it is
// what makes this default safe.
const HARNESS_ROOT = process.env.WORKER_HARNESS_ROOT || 'C:\\NomadicLabs\\WorkerHarness';
const TEAM_STATE = path.join(HARNESS_ROOT, 'mesh', 'team-state.json');
const PROJECT_INDEX = path.join(HARNESS_ROOT, 'PROJECT_INDEX.json');

// The acting worker identity for project mutations.
//
// Three states, and the third is the point:
//   production daemon          → always 'minimax' (CIPHER_PRODUCTION=1)
//   declared development actor → CIPHER_ACTOR_WORKER, verbatim
//   undeclared                 → UNASSIGNED_ACTOR, which owns nothing
//
// MEASURED 2026-12-03: the undeclared case used to fall back to 'glm-zcode',
// so a daemon started with no identity environment inherited another worker's
// project ownership. checkCapability -> ownershipVerdict permits a mutation
// when the actor is the single ACTIVE owner, so every project ACTIVE-owned by
// glm-zcode was writable by a start that never declared anything. The fallback
// is now an identity no assignment names, so an undeclared start is refused
// with PROJECT_NOT_ASSIGNED until it declares itself.
//
// ACTOR IDENTITY != MODEL IDENTITY: the resident model is Cipher's brain.
// 'minimax' is the workstation actor. The language model itself is never
// granted project ownership.
export const UNASSIGNED_ACTOR = 'unassigned';

export function actorWorker() {
  if (isProduction()) return 'minimax';
  return process.env.CIPHER_ACTOR_WORKER || UNASSIGNED_ACTOR;
}

function norm(p) {
  return String(p || '').trim().toLowerCase().replace(/\//g, '\\').replace(/\\+$/, '');
}

function isInside(root, candidate) {
  const rel = path.relative(path.resolve(root), path.resolve(candidate));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

// Operator ABSOLUTE EXCLUSION (pc-manager mission, 2026-11-24, restated
// 2026-12-03): the Cipher Program Weights project at
// C:\Users\Grey_\OneDrive\Documents\MiniMax\Cipher program weights must never be
// read, edited, run or otherwise touched.
//
// MEASURED 2026-12-03: the C: PROJECT_INDEX.json maps the project name
// cipher-programmed-intelligence to a path INSIDE that exclusion, and the ledger
// holds that project ACTIVE under minimax. Without this refusal a minimax-actor
// mutation at a path inside the excluded directory would have been ALLOWED by
// ownershipVerdict. The refusal therefore covers every tier and every target
// shape, and it is applied before registry and ownership resolution - an index
// entry, a local state/projects.json supplement or an assignment cannot re-open
// it. The PARENT (...\Documents\MiniMax) is deliberately not excluded: that
// directory also holds the operator's own working trees.
export const EXCLUDED_PATHS = [
  'C:\\Users\\Grey_\\OneDrive\\Documents\\MiniMax\\Cipher program weights',
];

export function isExcludedPath(candidate) {
  const t = path.resolve(String(candidate || ''));
  return EXCLUDED_PATHS.some((root) => isInside(root, t));
}

// Registry = mesh PROJECT_INDEX entries (name -> path) supplemented by
// Cipher's local project registry (E:\CipherHome\state\projects.json), whose
// string entries contribute basename-derived names. The supplement exists
// because the generated index does not include every assigned project.
function registry() {
  const map = new Map(); // normalized name -> { name, path }
  const index = readJson(PROJECT_INDEX, { projects: [] });
  for (const p of Array.isArray(index?.projects) ? index.projects : []) {
    // An excluded path never enters the registry, so a generated index cannot
    // re-open the operator exclusion by naming it.
    if (p?.name && p?.path && !isExcludedPath(p.path)) map.set(norm(p.name), { name: p.name, path: p.path });
  }
  const saved = readJson(homePath('state', 'projects.json'), null);
  const list = Array.isArray(saved?.projects) ? saved.projects : [];
  for (const entry of list) {
    // The local supplement is operator-writable, so it gets the same refusal.
    if (typeof entry === 'string') {
      if (isExcludedPath(entry)) continue;
      const name = path.basename(entry).toLowerCase();
      if (!map.has(norm(name))) map.set(norm(name), { name, path: entry });
    } else if (entry?.name && entry?.path) {
      if (isExcludedPath(entry.path)) continue;
      if (!map.has(norm(entry.name))) map.set(norm(entry.name), { name: entry.name, path: entry.path });
    }
  }
  return map;
}

// Which project (if any) does a filesystem target belong to? Longest
// registered root wins. Returns { name, path } or null.
export function projectForPath(target, reg = registry()) {
  if (!target) return null;
  const t = path.resolve(String(target));
  // An excluded path belongs to no project, whatever the registry says.
  if (isExcludedPath(t)) return null;
  let best = null;
  let bestLen = -1;
  for (const p of reg.values()) {
    if (isInside(p.path, t)) {
      const len = norm(p.path).length;
      if (len > bestLen) {
        best = p;
        bestLen = len;
      }
    }
  }
  return best;
}

// Capability tier for project scoping.
//   mutation      — changes project state; full ownership gate.
//   content-read  — reads project file CONTENT; ownership gate (another
//                   project's source is not "bounded metadata").
//   metadata-read — branch/HEAD/dirty/build-system facts; allowed for any
//                   REGISTERED project (crossProjectAwareness =
//                   METADATA_AND_CURATED_INSIGHTS_ONLY), never for mutations.
const TIERS = {
  fs_write: ['mutation', 'path'],
    fs_move: ['mutation', 'path'],
    fs_quarantine: ['mutation', 'path'],
    fs_restore: ['mutation', 'path'],
    fs_purge: ['mutation', 'path'],
    fs_patch: ['mutation', 'path'],
    fs_create: ['mutation', 'path'],
  terminal_execute: ['mutation', 'cwd+argv'],
  // The model's persistent terminal opens with the SAME ownership question as a
  // one-shot command: its cwd decides the project scope (fail closed if absent).
  terminal_open: ['mutation', 'dir'],
  job_start: ['mutation', 'dir'],
  git_commit: ['mutation', 'repo'],
    git_branch: ['mutation', 'repo'],
    git_checkout: ['mutation', 'repo'],
    git_push: ['mutation', 'repo'],
    git_pull: ['mutation', 'repo'],
    git_fetch: ['mutation', 'repo'],
    git_stash: ['mutation', 'repo'],
    git_cherry_pick: ['mutation', 'repo'],
    git_revert: ['mutation', 'repo'],
    git_worktree: ['mutation', 'repo'],
  build_execute: ['mutation', 'repo'],
  godot_run: ['mutation', 'dir'],
  test_execute: ['mutation', 'repo'],
  fs_read: ['content-read', 'path'],
  fs_search: ['content-read', 'root'],
  fs_hash: ['content-read', 'path'],
  git_status: ['metadata-read', 'repo'],
  git_diff: ['metadata-read', 'repo'],
  git_log: ['metadata-read', 'repo'],
  project_detect: ['metadata-read', 'dir'],
};

function extractTargets(tier, kind, args) {
  const out = [];
  const push = (v) => {
    if (v && typeof v === 'string' && v.trim()) out.push(v);
  };
  if (kind === 'path') push(args?.path);
  else if (kind === 'root') push(args?.root);
  else if (kind === 'repo' || kind === 'dir') push(args?.repo || args?.dir || args?.project || args?.cwd);
  else if (kind === 'cwd+argv') {
    push(args?.cwd);
    for (const a of Array.isArray(args?.argv) ? args.argv : []) {
      // Only argv elements that look like absolute paths are scanned.
      if (typeof a === 'string' && /^[a-zA-Z]:[\\/]/.test(a)) push(a);
    }
  }
  return out;
}

// A RELATIVE path target is resolved against the SCOPE THE CAPABILITY ITSELF
// USES - never against the process working directory.
//
// MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the operator says "inside
// your Cipher home directory" and the model correctly produced the
// home-relative path "identity/identity.json". The gate resolved that
// against the daemon's cwd, found no registered project there, and refused
// the read with PATH_OUTSIDE_ASSIGNED_SCOPE - BEFORE the capability ever ran.
// The model was told the file was outside its scope when it was sitting in
// its own home.
//
// For a path-scoped capability the scope is its roots: the roots the caller
// supplied, or the Cipher home, which is the default root of fs_read. The
// capability module resolves the same path the same way, so the gate and the
// capability now agree on what the path means.
function resolveScopedTarget(kind, args, target) {
  const raw = String(target ?? '');
  if (path.isAbsolute(raw)) return path.resolve(raw);
  if (kind === 'path') {
    const roots = Array.isArray(args?.roots)
      ? args.roots.filter((r) => typeof r === 'string' && r.trim())
      : [];
    if (roots.length) return path.resolve(String(roots[0]), raw);
    return path.resolve(CIPHER_HOME, raw);
  }
  // Other kinds keep the historical resolution: a relative repo/dir has no
  // scope the gate can infer, and resolving it against the cwd fails CLOSED.
  return path.resolve(raw);
}

function liveState() {
  const state = readJson(TEAM_STATE, null);
  if (!state || !state.assignments || !state.policy) {
    return { ok: false, error: 'MESH_STATE_UNAVAILABLE' };
  }
  return { ok: true, assignments: state.assignments, policy: state.policy };
}

// The check. Live, side-effect-free apart from the ledger record. Never
// consults memory, chat content, or anything except the mesh files.
export function checkCapability(name, args = {}) {
  const tierDef = TIERS[name];
  if (!tierDef) return { gated: false, decision: 'NOT_GATED' };
  const [tier, kind] = tierDef;
  const actor = actorWorker();

  const targets = extractTargets(tier, kind, args);
  // The operator exclusion is checked BEFORE registry and ownership, on the raw
  // targets and again on the resolved primary below, so no index entry, local
  // supplement, assignment or capability tier can re-open it.
  for (const t of targets) {
    if (isExcludedPath(t)) {
      return deny(name, tier, actor, null, 'PATH_EXCLUDED_BY_OPERATOR',
        'target is inside an operator-excluded path: ' + path.resolve(String(t)));
    }
  }
  if (!targets.length) {
    if (tier === 'mutation') {
      return deny(name, tier, actor, null, 'PROJECT_SCOPE_UNRESOLVED', 'no project-scoped target in arguments (fail closed)');
    }
    return { gated: false, decision: 'NOT_GATED', note: 'no resolvable target; downstream validation applies' };
  }

  const reg = registry();
  const home = path.resolve(CIPHER_HOME);
  const missionRoot = path.resolve(CIPHER_MISSION_ROOT);

  // Terminal argv scan: a registered project path inside argv is a scoped
  // cross-project command even if cwd is elsewhere.
  if (kind === 'cwd+argv') {
    for (const t of targets) {
      const p = path.resolve(t);
      if (!path.isAbsolute(p)) continue;
      const proj = projectForPath(p, reg);
      if (proj) {
        // argv references something INSIDE a project — evaluate ownership.
        const verdict = ownershipVerdict(name, tier, actor, proj);
        if (verdict.decision === 'DENIED') return verdict;
      }
    }
  }

  const primary = resolveScopedTarget(kind, args, targets[0]);
  if (isExcludedPath(primary)) {
    return deny(name, tier, actor, null, 'PATH_EXCLUDED_BY_OPERATOR',
      'target is inside an operator-excluded path: ' + primary);
  }
  const proj = projectForPath(primary, reg);

  if (!proj) {
    // The ONLY out-of-project-scope mutation surface is Cipher's own home.
    // Everything else outside a registered project is refused fail-closed —
    // an unregistered "project" grants nothing (Stage 3 case E).
    if (isInside(home, primary) || isInside(missionRoot, primary)) {
      return { gated: false, decision: 'NOT_GATED', note: 'authorized isolated root (' + (isInside(missionRoot, primary) ? 'mission' : 'CipherHome') + '); Authority still applies' };
    }
    return deny(name, tier, actor, null, 'PATH_OUTSIDE_ASSIGNED_SCOPE', `target is outside CipherHome and every registered project: ${primary}`);
  }

  const verdict = ownershipVerdict(name, tier, actor, proj);
  return verdict;
}

function ownershipVerdict(name, tier, actor, proj) {
  const live = liveState();
  if (!live.ok) {
    return deny(name, tier, actor, proj, 'MESH_STATE_UNAVAILABLE', 'live Worker Mesh state unreadable; fail closed');
  }
  const norm = (s) => String(s || '').trim().toLowerCase();
  const forProject = live.assignments.filter((a) => norm(a.project) === norm(proj.name));
  const active = forProject.filter((a) => String(a.status || '').toUpperCase() === 'ACTIVE');

  const base = {
    gated: true,
    tier,
    capability: name,
    actor,
    project: { name: proj.name, path: proj.path },
    live_owner: active.length === 1 ? active[0].owner : active.length > 1 ? '(conflict)' : null,
    assignment_status: active.length ? 'ACTIVE' : forProject.length ? String(forProject[0].status).toUpperCase() : 'NONE',
    checked_at: new Date().toISOString(),
  };

  if (active.length > 1) {
    // One primary builder per repo: a conflict is never self-resolved here.
    return deny(name, tier, actor, proj, 'ASSIGNMENT_CONFLICT',
      `${active.length} ACTIVE owners for ${proj.name}; operator must resolve via the assignment-control path`, base);
  }

  if (tier === 'metadata-read') {
    // Bounded metadata for any registered project (awareness contract).
    return finish({ ...base, decision: 'METADATA_OK', reason: 'REGISTERED_PROJECT_METADATA_ONLY' });
  }

  const assigned = active.length === 1 && norm(active[0].owner) === norm(actor);
  if (!assigned) {
    const detail = active.length === 1
      ? `owned by ${active[0].owner}`
      : forProject.length
        ? `assignment status ${base.assignment_status} (no ACTIVE owner)`
        : 'no assignment for this project';
    return deny(name, tier, actor, proj, 'PROJECT_NOT_ASSIGNED', detail, base);
  }

  return finish({ ...base, decision: 'ALLOWED', reason: 'ACTIVE_ASSIGNMENT_MATCH' });
}

function deny(name, tier, actor, proj, reason, detail, base = {}) {
  const decision = {
    gated: true,
    tier,
    capability: name,
    actor,
    project: proj ? { name: proj.name, path: proj.path } : null,
    decision: 'DENIED',
    reason,
    detail,
    checked_at: new Date().toISOString(),
    ...base,
  };
  finish(decision);
  return decision;
}

function finish(decision) {
  // Every gated decision is audited to the SAME authority ledger. No
  // credential values, no file content — identity/ownership/verdict only.
  try {
    recordDecision({ kind: 'assignment', ...decision });
  } catch { /* ledger best-effort; the verdict itself is unaffected */ }
  return decision;
}

// Assignment visibility for the awareness/chat layer: display, explain,
// recommend — never assign. The mesh module owns the read; this helper adds
// the actor's own assignment snapshot.
export function actorAssignmentView(assignments) {
  const actor = actorWorker();
  return (Array.isArray(assignments) ? assignments : [])
    .map((a) => ({ ...a, mine: String(a.owner || '').toLowerCase() === actor.toLowerCase() && String(a.status || '').toUpperCase() === 'ACTIVE' }));
}
