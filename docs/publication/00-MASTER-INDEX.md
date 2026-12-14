# MASTER INDEX — CIPHER PLATFORM AND COVERT CODER

Written 2026-12-05 by minimax. Every figure below was measured on this machine on 2026-12-05 unless the line says otherwise.

This is the first index the project has ever had. Before it, 734 documents across two repositories had no entry point.

---

## 1. What the project is

Two separate products that share one harness and never share a surface.

- **Cipher Platform** — a local-first AI development command centre. Repository E:/pc-manager, branch feature/plum-circuit-r5-hands, HEAD 18b641238b87.
- **Covert Coder** — a separate standalone IDE. Bare repository E:/aide-sovereign-workbench with 52 linked worktrees. The active working checkout is E:/covert-nightshift-integration, branch feat/cloudflare-workers-ai-glm-20261106, HEAD 7e417a12b8c6.

---

## 2. The map

### 2.1 Repository state

| Repository | Branch | HEAD | Status lines | Stashes | Remote |
|---|---|---|---|---|---|
| E:/pc-manager | feature/plum-circuit-r5-hands | 18b641238b87 | 338 | 0 | none |
| E:/covert-nightshift-integration | feat/cloudflare-workers-ai-glm-20261106 | 7e417a12b8c6 | 63 | 2 | via bare repo |
| E:/aide-sovereign-workbench (bare) | resident/marathon-h1 | n/a | 0 | n/a | github.com/AnonymousNomad/covert-coder |

Cipher has 20 local branches and **no remote of any kind**. Its entire 246 MB history existed in exactly one place until the bundle described in section 2.3 was made.

### 2.2 The Covert fleet

Covert is not one checkout. It is a bare repository with 52 linked worktrees.

- 49 worktrees on E:, 2 on C:, 1 on L:
- 50 exist; 2 are missing, their directories gone, git marking them prunable
- 14 are dirty, carrying 6025 uncommitted status entries between them
- 3 of the dirty worktrees are deliberately LOCKED and hold 5653 of those entries
- 115 local branches; **52 of them have no remote-tracking ref, or have diverged from it**

Per-worktree detail: docs/publication/covert-worktree-register-2026-12-05.json

### 2.3 The wider project fleet

The two repositories are a small part of what exists. A directory scan of E:, L:, C:, the Documents folder and C:/NomadicLabs found **186 project directories**.

| Volume | Directories |
|---|---|
| E: | 144 |
| C: | 40 |
| L: | 2 |

- 78 are git repositories or worktrees; 108 are not under git at all
- 36 carry uncommitted work, 6864 status entries in total

Directories carrying uncommitted work:

| Status entries | Path |
|---|---|
| 2132 | E:\covert-creative-runtime-lr4a-20261009 |
| 2126 | E:\covert-governed-execution-spine-luna-20261008 |
| 1395 | E:\aide-sovereign-workbench-ui-fidelity |
| 340 | E:\pc-manager |
| 141 | E:\covert-engine-s1-verify |
| 139 | E:\pc-manager-thinking-review-20261106 |
| 126 | E:\covert-workstation-ui-v2-20261004 |
| 103 | E:\covert-sovereign-workstation-shell |
| 63 | E:\covert-nightshift-integration |
| 51 | C:\NomadicLabs\CipherDiscordBridge |
| 46 | E:\CipherV1-LunaCodex |
| 36 | E:\covert-ecosystem-expansion-luna2 |
| 24 | E:\pc-manager-dailyops-candidate-20261106 |
| 22 | E:\covert-engine-first-inference |
| 16 | E:\aide-covert-operator-control |
| 12 | E:\covert-engine-post-b5 |
| 11 | E:\covert-engine |
| 10 | E:\covert-engine-north-mini-code |
| 10 | E:\covert-public-demo-readiness-20261008 |
| 9 | E:\pc-manager-security-paired-deck-20261108 |

Per-directory detail: docs/publication/project-fleet-2026-12-05.json. **Directory sizes were not measured** — the first scan that computed them was aborted before it wrote its file, and the replacement omits the size pass deliberately rather than report a partial number as if it were complete.


### 2.3 Protection — what now exists in more than one place

The Seagate disk holding E: and L: is degrading (section 2.4). Before today, nothing in this project had a second copy. A disaster-recovery copy now exists on the healthy NVMe:

Location: C:/Users/Grey_/OneDrive/Documents/MiniMax/cipher platform/dr-2026-12-05

| Item | Bytes | Verification |
|---|---|---|
| cipher-history.bundle | 45,299,114 | git bundle verify: the bundle records a complete history |
| covert-history.bundle | 63,368,392 | git bundle verify: the bundle records a complete history |
| cipher-uncommitted/ | 1,756,574 | 129 files |
| covert-uncommitted/ | 12,986,528 | 150 files |
| 13 further dirty-worktree copies | 163,331,375 | 2,184 files |
| MANIFEST.sha256 | 36,161+ | SHA-256 of every file in the copy |

Total after the fleet extension, re-measured 2026-12-06: **6,347 files, 3,719,032,744 bytes**, excluding MANIFEST.sha256 (1,095,565 bytes, 6,347 lines, one line per file). The figure 3,719,032,160 previously printed here was wrong by 584 bytes. The first pass covered 2,465 files and 286,659,579 bytes; the extension added 19 further dirty directories that the first pass had not seen, because the first count came from one bare repository's worktrees only.

What this does and does not protect: it protects every commit in both repositories and every uncommitted file in every dirty directory on E: and L: — 36 directories carrying 6,864 status entries. It does **not** protect the working trees of clean directories, which are recoverable from history, nor the artifacts/ directories, which were deliberately excluded as regenerable test evidence.

**Cost, stated plainly:** the extension consumed 3.43 GB of C: and left 3,153,825,792 bytes free when measured on 2026-12-06. One directory, E:/covert-engine-s1-verify, accounts for 3,027,837,394 of those bytes across 1,374 files. If that set turns out to be regenerable binaries rather than authored work, it can be dropped from the copy and 3 GB returned.

### 2.4 Storage — the standing risk

E: and L: sit on one physical disk, a Seagate ST1000LX015-1U7172.

- Bad-block events (System log, provider disk, event id 7): the query hit its 5000-event cap, so the true total is at least 5000
- Newest event: 2026-12-05 05:00:02
- Oldest event: 2026-11-11 18:54:37
- New since the previous recorded reading of 2026-12-03 13:01:31: **107**

Get-Volume reports C:, E: and L: all Healthy. That is a filesystem-level reading and cannot clear media errors. The disk is present and readable; Win32_DiskDrive enumerates both physical disks and the partition mapping still resolves. The Storage module's Get-Disk and Get-Partition enumerate only the Kingston NVMe, which is an enumeration gap in that module and not evidence that the Seagate is missing.

---

## 3. Document inventory

734 files, 20,475,643 bytes.

| Repository | Files | Bytes |
|---|---|---|
| pc-manager (Cipher) | 189 | 2,523,427 |
| covert-nightshift-integration (Covert) | 545 | 17,952,216 |

By extension:

| Extension | Files | Bytes |
|---|---|---|
| .md | 451 | 5,511,118 |
| .json | 172 | 3,266,134 |
| .png | 53 | 5,888,396 |
| .txt | 18 | 34,993 |
| .mjs | 15 | 109,356 |
| .jpg | 7 | 1,824,932 |
| .cpuprofile | 4 | 3,397,828 |
| .csv | 3 | 400,198 |
| .jsonl | 3 | 39,529 |
| .sha256 | 3 | 2,644 |

Every file carries its path, size, modification time and SHA-256 in docs/publication/document-inventory-2026-12-05.json. That file is the proof that nothing was missed: any document that exists and is not in it can be detected by re-running the generator. The 734-file figure is a dated snapshot taken 2026-12-05. One document was added after it: docs/publication/04-CLOUD-PATH-AND-RATES.md, 6,822 bytes, SHA-256 DBCDB861E7990897979E043E5D8CD8923B94530307C89740159914A613C0A651. Re-run the generator before publishing so the inventory covers it.

---

## 4. Publication map

### 4.1 Publishes

- Design records, plans, audits, research and evidence under docs/ in both repositories
- Source code, tests and the harness
- The document inventory, the worktree register and this index

### 4.2 Does not publish

- Operator-agent prompts — excluded by standing instruction
- The excluded weights directory
- Memory files — continuity context, not evidence
- The disaster-recovery copy — it contains full history and belongs off-site, not on a public site
- artifacts/ — 989 MB of regenerable test evidence

### 4.3 Must be fixed before publishing

See docs/publication/02-REDACTION-REPORT.md. In short: one file contains a Bearer-shaped string that must be inspected and removed, and the corpus leaks the operator's Windows username (44 files) and absolute machine paths (251 files).

---

## 5. Gap register — what is missing, forgotten or at risk

This is the honest list. Every line is a real gap, not a placeholder.

### 5.1 Documents that do not exist yet

1. **The narrative record is only partly written.** docs/publication/03-WHAT-WAS-WRONG-AND-HOW-IT-WAS-FIXED.md now records every correction verified by measurement on 2026-12-05, and states what it does not cover. Still missing: the work done before this session's context was compacted. That evidence exists only in session snapshots and has not been reconstructed.
2. **The code-flow document.** The request is to publish the workflow and the code flow. There is no document describing how a request moves through the harness, the write path, the approval layer and the surfaces.
3. **The consolidated workflow.** Plans exist per phase but there is no single description of the development workflow.
4. **The skill and failure-lesson catalogue.** Roughly 150 failure-* skills are advertised by the catalogue but resolve from somewhere outside C:/MiniMaxData. That location was never found, so the claim that 61 of them lack frontmatter remains NOT VERIFIED.

### 5.2 Work at risk

5. **Cipher has no remote.** 20 branches, 246 MB, one copy. Now bundled to C:, still nothing off this machine.
6. **52 Covert branches were never pushed.** The GitHub remote does not hold them.
7. **The working trees of 36 clean worktrees have no second copy.** Recoverable from history, but only if the bundle survives.
8. **Two worktrees are missing entirely** — their directories are gone and git marks them prunable.

### 5.3 Defects that are known and open

9. **The arch stall.** Mechanism measured and reproduced — a synchronous reindex on the arch's event loop. Trigger not established. Fix designed, not implemented. A second unexplained slowness also exists.
10. **nomad-node MCP server is dead.** Configured, enabled, exposing zero tools. The binary is present and verifies clean against its own manifest (SHA-256 d2edd90c...63d3fa, release v0.1.0-cloud-verified), so this is a launch failure, not corruption. The cause was not established.
11. **Five background tasks are lost**, including one whose output ends STALLED on a directory that has since been deleted on the operator's word.
12. **PID 18336 is an orphan** — parent gone, still running a token-stdin main.mjs.
13. **.patched-b15/ sits untracked** in the Cipher root: 24 files, 305,286 bytes, a patched copy of the worker-mesh source including token.mjs.
14. **Two Covert stashes**, one of which overlaps files modified this session.
15. **The plan document's unread-task count is stale** — it says 108, the runtime reports 116.
16. **Nothing is installed and no acceptance run has happened.** The project is not release-ready and must not be published as if it were.

### 5.4 Design debt

17. **Five parallel UI generations exist under src/ui** — root, circuit, constellation, desktop and nextgen. The served route points at desktop/index.html. The owner-accepted design of 2026-11-19 lives in nextgen. Nothing reconciles them.
18. **Three surfaces exist, and the accepted record rejects a third switch.** The nav reads 01 CHAT / 02 WORK / 03 CLOUD (read from desktop/index.html lines 76-80). The accepted design of 2026-11-19 rejected a modes tab for exactly this reason. A design resolving the conflict now exists: docs/design/2026-12-05-local-cloud-surface.md. Nothing in it is implemented.
19. **D18 is the only unchecked box** in the finish-line plan: the installed daemon's actor is designed, not built.
20. **No real model has ever answered the cloud surface.** real_model_gate is NOT_RUN, the provider behind the surface was a FIXTURE, and hosted model ids are UNVERIFIED. The cloud tier is built and its tests are green, but it has never been driven by a real model.
21. **The rate table is empty.** A real metered call would record its tokens and report cost as NOT_REPORTED until verified rates are supplied. The goal requires the cost of every metered call to be measured, so this is a goal-level gap, not a detail.
22. **A metered call was already made without a measured cost.** The DS-41 delegation adapter routed a live consult to a points-metered provider on 2026-11-28 and the record shows cost NOT_REPORTED.
23. **The surface breadcrumb is inconsistent.** index.html reads CHAT / LOCAL, cloud.html reads CLOUD / HARNESS, work.html has no breadcrumb at all. The state slot exists but has no control behind it.

---

## 6. How to verify this document

- Re-run the document inventory generator and diff against document-inventory-2026-12-05.json.
- Run git bundle verify on both bundles in the disaster-recovery folder.
- Run git -C E:/aide-sovereign-workbench worktree list --porcelain and diff against the register.
- Re-run the redaction scan and confirm the counts in 02-REDACTION-REPORT.md.

Labels used throughout the project: RESEARCHED, WRITTEN, IMPLEMENTED, TESTED, VERIFIED, OWNER-ACCEPTED, BLOCKED, plus NOT VERIFIED, NOT_TESTED, PRELIMINARY, MEASURED.