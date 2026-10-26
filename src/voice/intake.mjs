// Cipher Project Intake — bounded inspection + assignment proposal.
//
// The operator says "take over project X." Cipher performs a read-only
// intake (15 stages), proposes assignment through the Worker Mesh,
// and — only after the operator authorizes through the mesh control
// surface — begins engineering work.
//
// AWARENESS != AUTHORITY: the intake REPORTS state. It does not mutate,
// does not assign itself, does not create entitlement.

import fs from 'node:fs';
import path from 'node:path';
import { detectProject, status as gitStatus } from '../workstation/v0/git.mjs';
import { storageHealth, storageAdmission } from '../workstation/v0/storage.mjs';
import { actorWorker } from '../workstation/v0/assignment.mjs';
import { meshState } from '../workstation/v0/mesh.mjs';
import { writeReceipt } from '../workstation/v0/receipt.mjs';

// Bounded project intake — 15 stages, READ-ONLY during inspection.
export async function intake({ repo, actor = null } = {}) {
  if (!repo) return { ok: false, error: 'REPO_REQUIRED' };
  const abs = path.resolve(String(repo));
  if (!fs.existsSync(abs)) return { ok: false, error: 'PATH_NOT_FOUND', path: abs };

  const actor_ = actor || actorWorker();
  const intake = {
    schema: 'cipher-project-intake/1',
    ts: new Date().toISOString(),
    path: abs,
    actor: actor_,
    stages: {},
  };

  // 1. project identity (registered path + basename)
  intake.stages.identity = { name: path.basename(abs), path: abs, exists: true };

  // 2. confirm registered in mesh project index
  try {
    const mesh = await meshState();
    const assignment = (mesh.assignments || []).find(
      (a) => a.project.toLowerCase() === path.basename(abs).toLowerCase(),
    );
    intake.stages.mesh_assignment = assignment
      ? { project: assignment.project, owner: assignment.owner, status: assignment.status, mine: assignment.owner === actor_ }
      : { project: path.basename(abs), owner: null, status: 'UNASSIGNED', mine: false };
  } catch (e) {
    intake.stages.mesh_assignment = { error: String(e?.message || e) };
  }

  // 3-4. Git status: branch, HEAD, remote, dirty
  try {
    const { status } = await import('../workstation/v0/git.mjs');
    const g = await status({ repo: abs });
    intake.stages.git = g.ok
      ? { branch: g.branch, head: g.head, remote: g.remote, dirty: g.dirty, changes: g.changes }
      : { error: g.error };
  } catch (e) {
    intake.stages.git = { error: String(e?.message || e) };
  }

  // 5. storage classification
  try {
    const vol = storageHealth ? null : null; // avoid circular; use storageHealth directly
    const letter = abs.match(/^([A-Za-z]:)/)?.[1];
    const sh = await import('../workstation/v0/storage.mjs');
    const inv = await sh.storageHealth({ fresh: false });
    const v = inv.volumes?.find((v) => v.letter.toUpperCase() === letter?.toUpperCase());
    intake.stages.storage = v
      ? { letter: v.letter, classification: v.classification, physical_disks: v.backing_models, free_bytes: v.free_bytes }
      : { letter, classification: 'UNKNOWN', reason: 'no storage projection' };
  } catch (e) {
    intake.stages.storage = { error: String(e?.message || e) };
  }

  // 6. build system detection
  try {
    const det = detectProject({ dir: abs });
    intake.stages.build_system = { primary: det.primary, systems: det.systems };
  } catch (e) {
    intake.stages.build_system = { error: String(e?.message || e) };
  }

  // 7. relevant tools (from the toolchain inventory)
  try {
    const tc = await import('../workstation/v0/toolchain.mjs');
    const inv = await tc.toolchainInventory({ fresh: false });
    const relevant = Object.entries(inv.tools)
      .filter(([, t]) => t.availability === 'AVAILABLE' && t.capability_classes?.some((c) => ['build.execute', 'test.execute', 'terminal.execute'].includes(c)))
      .map(([k, t]) => ({ tool: k, version: t.version }));
    intake.stages.tools = { available: relevant };
  } catch (e) {
    intake.stages.tools = { error: String(e?.message || e) };
  }

  // 8. skills/manuals resolution
  try {
    const { resolveTools } = await import('../workshop/resolver.mjs');
    const plan = resolveTools(abs, {});
    intake.stages.manuals = { tools: plan.tools?.slice(0, 10), manuals: plan.manuals?.slice(0, 5) };
  } catch (e) {
    intake.stages.manuals = { error: String(e?.message || e) };
  }

  // 9. tests/build commands
  try {
    const det = detectProject({ dir: abs });
    intake.stages.commands = {
      build: det.primary ? `build via ${det.primary}` : null,
      test: det.primary ? `test via ${det.primary}` : null,
    };
  } catch { intake.stages.commands = {}; }

  // 10. accepted checkpoint (latest mission receipt for this project)
  try {
    const { homePath } = await import('../home.mjs');
    const receipts = fs.existsSync(path.join(homePath('state', 'evidence', 'ledger.jsonl')))
      ? fs.readFileSync(path.join(homePath('state', 'evidence', 'ledger.jsonl')), 'utf8')
          .split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)
          .filter((e) => e.kind === 'mission_receipt' && e.project && abs.includes(e.project))
          .slice(-1)
      : [];
    intake.stages.accepted_checkpoint = receipts.length
      ? { receipt_id: receipts[0].receipt_id, head: receipts[0].head, ts: receipts[0].ts }
      : { note: 'no prior accepted checkpoint for this project' };
  } catch (e) {
    intake.stages.accepted_checkpoint = { error: String(e?.message || e) };
  }

  // 11. uncommitted/untracked operator work
  intake.stages.uncommitted_work = intake.stages.git?.dirty
    ? { warning: 'repository has uncommitted changes; preserve and report, never clean/reset', changes: intake.stages.git.changes }
    : { clean: true };

  // 12. rollback/checkpoint strategy
  intake.stages.rollback = {
    strategy: 'git HEAD before mutation is the rollback target; capture via git_status',
    head_before_mutation: intake.stages.git?.head ?? null,
    dirty_before_mutation: intake.stages.git?.dirty ?? false,
  };

  // 13. assignment proposal
  const isMine = intake.stages.mesh_assignment?.mine === true;
  const isActive = intake.stages.mesh_assignment?.status === 'ACTIVE';
  intake.stages.assignment_proposal = isMine && isActive
    ? { status: 'ALREADY_ASSIGNED', actor: actor_, detail: 'already the ACTIVE owner; may proceed with engineering after preflight' }
    : {
        status: 'ASSIGNMENT_REQUIRED',
        detail: `${actor_} does not hold an ACTIVE assignment for this project`,
        action: 'operator must authorize assignment through the Worker Mesh control surface',
        proposed: { project: path.basename(abs), owner: actor_, status: 'ACTIVE' },
      };

  // 14. mission state
  intake.stages.mission = {
    proposed_mission: `engineering work on ${path.basename(abs)}`,
    actor: actor_,
    started_at: intake.ts,
  };

  // 15. intake receipt
  const receipt = writeReceipt({
    name: 'project_intake',
    args: { repo: abs, actor: actor_ },
    envelope: { ok: true, authority: { class: 0, via: 'read-only intake' }, assignment: intake.stages.mesh_assignment },
  });
  intake.receipt_id = receipt;

  // Deterministic next-action
  intake.next_action = isMine && isActive
    ? 'PROCEED_TO_ENGINEERING'
    : 'OPERATOR_MUST_AUTHORIZE_ASSIGNMENT';

  return { ok: true, intake };
}
