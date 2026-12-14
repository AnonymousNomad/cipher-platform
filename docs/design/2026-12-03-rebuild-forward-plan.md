# REBUILD FORWARD - the plan of record

Date: 2026-12-03 (local 10:05, -06:00). Actor: minimax.
Status: DRAFT FOR OPERATOR CORRECTION. No stage has been started.
Authority: Worker Mesh `assignment.check(mode=mutate)` for `E:\pc-manager` returned ALLOWED
(`ACTIVE_ASSIGNMENT_MATCH`) before this file was written.
Input: `docs/audit/2026-12-03-full-project-audit.md` (rev 3, preliminary).
Supersedes: nothing. This is the sequence the new goal points at; the goal itself holds the
destination and the laws, so this file can be revised without rewriting the goal.

---

## 1. Decisions taken by the operator (2026-12-03)

1. **Rebuild forward, keep the harness.** Not a from-scratch rewrite, and not targeted fixes only.
2. **Local model runs are AUTHORISED** - local weights already on disk, no cloud, no credits, no
   downloads. This unblocks Stage 1.
3. **A new goal will be set** from the drafted text. The sequence lives here, not in the goal.

---

## 2. The diagnosis, in one sentence

The platform is a well-built instrument with nothing plugged into it: the engine is unreachable, no
model is loaded, memory holds 0 nodes, the harness write path is unbound, the Covert terminals are
fixture shells, and every surface therefore renders empty states.

## 3. What is kept and what is replaced

KEPT, with the evidence that justifies keeping it:

- the harness kernel, the six registries, the raw-evidence format and the replay (kernel contract
  14/14; replay reproduces the call sequence with zero model calls);
- the context contract and its receipt log;
- the honesty discipline in the UI - every card names the route it read, an unreadable route is
  labelled, a gate with no recorded attempt reads NOT EVALUATED;
- the Covert shell structure, which already matches the approved reference (menubar, dock, movable
  windows, taskbar, green phosphor).

REPLACED OR REBUILT:

- the runtime wiring that leaves the engine unreachable and the Covert facade down;
- the fixture terminal providers;
- the CHAT surface, which has no model selector at all;
- the empty-state compositions on WORK and CLOUD;
- the unbound mutating bindings in the harness service seam;
- the documentation structure, which is a chronological log rather than a compartmentalised archive.

---

## 4. The sequence

Every stage has a measurable gate. No stage starts before the previous gate passes, and no gate is
satisfied by a passing test alone where a surface is involved.

### Stage 0 - make it safe

Purpose: remove the only irreversible risk the audit found.
Work: put `src/harness`, `src/cloud`, `src/plan` and `docs/design` under version control; decide the
fate of the six untracked Phase 4 files this session left on disk; create the documentation skeleton
(section 5); write an artefact index with hashes.
Gate: `git ls-files src/harness` is non-empty and those paths are clean afterwards; one file is
restored from the commit and re-hashed to the recorded value.
Authorisation needed: **git commits** - currently prohibited by the standing session constraint.
Alternative if commits are refused: a verified copy to a second volume with a hash manifest.
Reversed by: the operator preferring the backup copy over version control.

### Stage 1 - make it run

Purpose: the platform stops being a monitor of nothing.
Work: one start command for Cipher and Covert; load a real local model; CHAT answers with a receipt;
the Covert facade answers its four routes; real shells replace the fixture terminal providers.
Gate: (a) a real model turn in CHAT with a receipt naming both the requested model and the
executing identity; (b) `/api/health`, `/api/workspace`, `/api/git/status` and `/api/lsp/status` all
answered by a live Covert; (c) a real shell prompt in the Covert terminal window; (d) the engine
card reads a live state rather than UNREACHABLE.
Authorisation: local model load and run - GRANTED 2026-12-03. Nothing else.
Reversed by: the operator deciding the fixture path must remain the default.

### Stage 2 - rebuild the UI on real data

Purpose: the surfaces stop rendering empty states.
Work: CHAT first (it has no model selector), then WORK, then CLOUD, then the Covert shell. Each is
built against the approved reference, each card names the route it reads, and no reading is invented.
Gate per surface: a complete full-frame capture read by eye; no truncated or contradictory text; no
placeholder presented as live; and the operator's acceptance.
Authorisation: none beyond Stage 1.
Reversed by: the operator choosing a different surface order.

### Stage 3 - the harness and the tools

Purpose: the harness can act, not only observe.
Work: bind the checkpointed single-file write path; declare the own-computer context contract
against the real workstation bus; wire the tool registry and MCP; make delegation real in both
directions with lineage.
Gate: a scoped edit writes exactly one named file, passes a named test, emits a receipt carrying the
before and after hashes, and a restore returns the before hash; a context request for an undeclared
path is refused with UNKNOWN and the refusal is receipted.
Authorisation: write-path mutations against a named file - separate.
Reversed by: the operator deciding the write path should be broader first.

### Stage 4 - memory and the learning loop

Purpose: the platform remembers.
Work: explicit, auditable, reversible persistence; skills that create, observe, correct, save,
reload and reuse; a clean negative control.
Gate: a capability survives a process restart and a reload, and the negative control - where nothing
is wrong - reports that nothing is wrong.
Authorisation: memory writes into the Cipher home - separate.
Reversed by: the operator choosing a different persistence scope.

### Stage 5 - acceptance, install and the partner package

Purpose: ship it and show it.
Work: the full suite green or honestly dispositioned; a clean install; acceptance against the
installed products; the compartmentalised showcase; upload to the site.
Gate: a clean install with zero unexplained skips; acceptance run against the installed products;
the public record excludes our prompts, secrets and the excluded path.
Authorisation: installation and publication - separate, and publication is a public action.
Reversed by: the operator deferring publication.

---

## 5. The documentation structure (built in Stage 0, maintained every stage)

- `docs/audit/` - one file per audit, dated.
- `docs/design/` - plans and design briefs, one per stage.
- `docs/decisions/` - one file per decision: date, actor, evidence, and what would reverse it.
- `docs/failures/` - one file per failure: what broke, the root cause, the fix, and how the fix was
  proved.
- `docs/evidence/` - an index mapping each claim to its artefact and hash.
- `artifacts/` - evidence directories, with an explicit SUPERSEDED marker for anything replaced.

Every file carries a date, an actor, a status (DRAFT / ACTIVE / SUPERSEDED) and the stage it belongs
to. This is what makes the partner package cheap at the end instead of an excavation.

---

## 6. Laws that bind every stage

- No product conflation: Cipher Platform, Covert Coder and the cloud surface stay distinct products.
- No placeholder UI presented as finished art.
- A green gate is never visual acceptance; the image is read by eye against the approved reference.
- No completion claim from passing tests, receipts, compilation or generated screenshots alone.
- No paid or subscription services; no downloads without separate authorisation.
- No network egress, credential change, production restart, model swap, destructive operation or git
  history rewrite without separate authorisation.
- Never touch the excluded weights path.
- Our own prompts are excluded from any public record; secrets and personal data are excluded.
- No gradient training: memory and skill acquisition are explicit, auditable and reversible.

---

## 7. Explicitly NOT in this plan

- A credentialed cloud path to a hosted model. Egress is policy-DENY, hosted ids are unverified, and
  nothing has ever run through the cloud tier. This needs its own decision and its own stage.
- Any paid service, subscription or download.
- Anything under the excluded weights path.
- Gradient training of any kind.

---

## 8. Open items for the operator

1. **Set the new goal.** The agent cannot create a goal; the drafted text was supplied in the
   conversation and the sequence lives in this file.
2. **Authorise git commits for Stage 0**, or choose the verified-backup alternative.
3. Correct any line of this plan. The plan is written to be corrected, not to be defended.
