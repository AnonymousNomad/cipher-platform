# TOOLING, SKILLS, MCP SERVERS AND MEMORY — WHAT I ACTUALLY NEED

Written 2026-12-05 by minimax. Answering the operator's question: in three days on this project, what tools would have helped, given that we can build an MCP server for anything.

---

## 1. The diagnosis

The problem is not that I lacked capability. It is that **nothing I build accumulates.**

In three days I hand-wrote, inline inside tool calls, at least nine instruments:

1. A storage-integrity probe that cross-checks four different Windows storage APIs, because Get-Volume reports a failing disk as Healthy and Get-Disk fails to enumerate it at all.
2. A disaster-recovery copy with a SHA-256 manifest over every file.
3. A project-fleet inventory using robocopy in list-only mode plus a per-directory git status.
4. A worktree register for 52 linked worktrees.
5. A hashed document inventory over 734 files.
6. A redaction scanner over 651 files.
7. A skill-frontmatter auditor — which I got wrong twice before it worked, because my first version read 30 lines of a file whose frontmatter closes at line 35.
8. A Mesh gate wrapper so that no mutation happens without assignment_check.
9. An Electron asar header parser — which I abandoned, because the running application rewrites the header underneath the reader.

Every one of those was written, used, and then lost with the tool call that created it. The next session starts from zero. That is the single largest cost on this project, and it is a tooling problem, not a model problem.

---

## 2. The principle

**Any instrument I build by hand more than once becomes a tool with tests, living in the repository, not in a conversation.**

The operator's offer was that we can build an MCP server for literally anything. Taken seriously, that means the project should end up owning its own instruments — and they become part of what gets published, which is exactly the workflow he wants to show the MiniMax team.

---

## 3. Ranked build list

Decisions are made below. The operator should correct lines, not have to invent them.

### Rank 1 — dr-copy: disaster recovery

Evidence: the disk holding both repositories is generating bad-block errors (107 new since 2026-12-03, newest 05:00 today, total at least 5000). Cipher had no git remote at all. 52 of Covert's 115 branches were never pushed. Nothing in the project had a second copy until I built one by hand today.

This is the highest-value tool because it is the only one that protects against an unrecoverable loss.

Tools:

- dr_snapshot — take a full snapshot: git bundle of all refs plus every uncommitted file across every dirty checkout, excluding declared regenerable paths.
- dr_manifest — write and verify a SHA-256 manifest of the snapshot.
- dr_verify — re-verify an existing snapshot against its manifest and report drift.
- dr_status — report, per repository and per worktree, what is uncommitted, what is unpushed, and what has no second copy.

Behaviour: never deletes, never rewrites history, never commits. Refuses to run without an explicit destination. Reports the exposure it did not cover.

### Rank 2 — project-fleet: the inventory

Evidence: this project is not two directories. It is at least 120 project directories, a bare repository with 52 worktrees, 14 of them dirty, 3 of them locked. I only discovered the fleet because a single git command printed a path I did not expect. A project this shape cannot be reasoned about without an inventory.

Tools:

- fleet_list — every project directory with volume, size, file count, last write, git status.
- fleet_worktrees — the worktree register with dirty counts and lock state.
- fleet_exposure — what is uncommitted or unpushed, and where the only copy lives.

### Rank 3 — redaction: publication readiness

Evidence: measured today. The corpus leaks the operator's Windows username in 44 files and absolute machine paths in 251 files, and one file contains a Bearer-shaped string.

Tools:

- redact_scan — pattern scan with counts per file, never printing values.
- redact_apply — rewrite a copy with paths made repository-relative and the username replaced, leaving the original untouched.
- redact_report — the publication-readiness verdict.

### Rank 4 — doc-index: the master index

Evidence: 734 documents, no index, until today. The index I wrote is a static file; the moment a document is added it is stale.

Tools:

- docs_inventory — regenerate the hashed inventory.
- docs_index — regenerate the master index from the inventory plus the gap register.
- docs_drift — report documents that exist but are not in the inventory, and inventory entries that no longer exist.

### Rank 5 — storage-health

Evidence: I reached a wrong conclusion about this machine's storage and had to correct it publicly. Get-Disk and Get-Partition enumerate only the NVMe; Win32_DiskDrive sees both disks. A single-instrument reading is not a measurement.

Tools:

- storage_cross_check — the four instruments side by side, with an explicit statement of which one disagrees.
- storage_badblocks — bad-block event count, oldest, newest, and the delta since a given timestamp.
- storage_verdict — filesystem health and media health reported separately, never merged.

### Rank 6 — mesh-gate skill

Evidence: the Worker Mesh requires assignment_check before every project mutation, and the decision must be matched on the raw output text. I have re-implemented that wrapper repeatedly.

A skill that wraps the check, refuses to continue on anything other than ALLOWED, and records the decision.

### Rank 7 — nomad-node: fix or disable

Evidence: configured, enabled, exposing zero tools, not in the process table. The binary exists at C:/NomadicLabs/NomadNodeRuntime/NomadNode.exe and verifies clean against its own manifest — SHA-256 d2edd90cce76f8aa7712487c6561f338b34b374f2bbc6ca4251141997563d3fa, release v0.1.0-cloud-verified, source commit 42e449deca0a7bc58b0dc0faf5390f9baa0ff0d5. So this is a launch failure, not corruption.

Its own manifest records physical status NOMAD_NODE_V1_PHYSICAL_ACCEPTANCE_PENDING. Two configured Agents reference Nomad Node by name, so any delegation to them currently fails.

Decision: diagnose the launch failure first — the application log should carry the spawn error. If it cannot be started, disable the server rather than leave a dead entry that silently fails delegation.

### Rank 8 — memory-currency skill

Evidence in section 4.

---

## 4. Memory — what is actually wrong

Measured today:

- Searching memory for stall returns only installer memories; the word hides inside the word install.
- Searching memory for frontmatter returns zero results.
- No memory record exists of the arch stall, the authority-gate fix, the route-drift fix, or any of today's evidence.
- The newest project entries are dated 2026-12-01 to 2026-12-04.
- Four stored statements are contradicted by measurement.

So memory is not wrong in a dramatic way. It is **quietly stale**, and a stale memory is more dangerous than a missing one because it is trusted.

Design:

1. **Store measurements, not conclusions.** A memory entry should carry the instrument, the value and the date, so a later session can re-run it rather than believe it.
2. **Run a currency check before trusting.** A skill that, for a given claim, re-measures and reports whether the stored statement still holds.
3. **Keep persistence reversible.** The operator requires memory and skills to persist explicitly and reversibly; every write must be undoable and attributable.
4. **Index by the word a person would actually search.** The stall failure is invisible to a search for stall because it is filed under installer vocabulary. That is a retrieval defect, not a storage defect.

---

## 5. What I do not need

- No paid tool, no subscription, no cloud service. Nothing above requires network egress or a metered call.
- No new MCP server for anything the existing harness already does — the write path, the approval layer, the Mesh gate and the task ledger already exist.
- No new model. The gap is instrumentation, not inference.

---

## 6. Where these should live

All of the above belong in the Cipher repository under src/, with tests, so that they ship as part of the published project rather than as private scaffolding. That also makes them the answer to the operator's question about what the workflow is: the workflow is the instruments.