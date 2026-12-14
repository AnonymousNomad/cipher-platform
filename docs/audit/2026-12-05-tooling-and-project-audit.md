# Tooling and project audit - 2026-12-05 (Saturday)

Author: minimax (Mavis). Projects: Cipher Platform (E:/pc-manager) and Covert Coder (E:/covert-nightshift-integration).
Status: audit only. No production code changed, no plugin or server enabled or disabled, nothing installed, nothing downloaded, no credit spent, no network call made, no key or token file opened, no commit in either repository.

## 1. What was measured, and what was not

MEASURED: the 5 configured MCP servers, 49 installed plugins, 5 Mini Apps, 11 configured Agents, 222 skill files under C:/MiniMaxData, my own memory store, both repositories, the storage stack, every running node process, and the local background-task ledger.

NOT MEASURED, named as gaps:

- The plugin skill cache. My catalogue advertises roughly 150 failure-* skills; they are not under C:/MiniMaxData and I did not locate them. I did not widen the search outside activeDataDir without your word.
- Token Plan usage. The usage endpoint failed (UI_REQUEST_FAILED against open-platform-bill, retry ceiling 1 s). I have not estimated it and will not.
- The true size of the local task ledger. The query tool caps at 100 rows per call, so every count below is a floor, not a total.

## 2. Verdict, ranked by risk

1. Every uncommitted file of both projects sits on a disk that is still generating bad-block errors - 107 new ones in two days, the latest at 05:00 this morning - and there is no second copy.
2. Three days of work is uncommitted in both repositories, including the entire cloud tier and the whole harness write and approval layer.
3. Four custom Agents are configured to default into the excluded weights path.
4. My memory holds no record of the last three days and contains four statements that measurement now contradicts.
5. The nomad-node MCP server is configured and enabled but dead.
6. Paid and third-party-egress surfaces are installed and switched on, against this project's laws.
7. Five background tasks are marked lost, one of them an interrupted scan of a directory that still exists.
8. Covert carries two stashes, neither mine, one of which touches files I changed.
9. My delegation is unreliable: three sub-agents failed on a provider concurrency limit.
10. Plan usage is unreadable.

## 3. MCP servers (5 configured, all enabled)

| Server | Transport | State | Finding |
|---|---|---|---|
| desktop-commander | stdio, node.exe | running (PID 20580) | healthy |
| worker-mesh | stdio, node.exe | running (PID 15768, --worker minimax) | healthy; gate returned ALLOWED for pc-manager |
| tripo-studio | stdio, node.exe | running (PID 26092) | 68 tools, cloud 3D generation - metered, not used |
| tinyfish | streamable-http, agent.tinyfish.ai | authorized | 47 tools on a remote third-party endpoint - egress and likely metered, not used |
| nomad-node | stdio, NomadNode.exe | NOT RUNNING | dead: NomadNode.exe is not in the process table and the server exposes zero tools |

VERIFIED: tool_search for mcp__nomad-node returns no tools. Get-Process NomadNode returns nothing. Two configured Agents (nomadic-production-worker, nomad-game-builder) reference Nomad Node by name, so the design depends on a capability that is currently absent.

## 4. Plugins (49 installed, 48 enabled, 1 disabled)

App version 3.1.24, latest 3.1.24 - up to date, so the updates you mentioned are already installed.

Enabled but outside this project's laws, and therefore not used by me:

- codex 0.2.8 - a paid cloud service.
- treg - paid, described as pay for the usage.
- superdesign - sends design context to a third party.
- tinyfish MCP - remote endpoint, above.
- tripo-studio - cloud generation, above.

These are installed and switched on. I have not called any of them and will not without your word. Whether they stay enabled is your call, not mine.

## 5. Mini Apps (5, all official, all stopped)

cq-viewer (3D Design), drawio, minimax-bot, minimax-photo, minimax-video. Every runtime is stopped, so nothing is left running. minimax-photo, minimax-video and minimax-bot are generation services and are treated as metered; not used.

## 6. Agents (11 configured)

Built-in: mavis (orchestrator, this session), explore, worker, verifier. All present and healthy.

Custom: nomadic-production-worker, nomad-game-builder, cipher-implementer, cipher-design-reviewer, cipher-measurement-auditor, cipher-verifier, bunny.

BLOCKING FINDING: the four cipher-* Agents all carry defaultWorkspaceDir and userDefaultWorkspaceDir set to
C:/Users/Grey_/OneDrive/Documents/MiniMax/Cipher program weights/CipherProgrammedIntelligence
which is the path I am forbidden to read, list, execute, edit or touch. They were created in one batch (timestamps 1796160750583 to 1796160757200). I read only their configuration out of C:/MiniMaxData, which is permitted; I did not touch the path they point at.

The consequence is a trap for future sessions: a delegation to any cipher-* Agent would drop a child into the excluded directory by default. I will not route to them for Cipher Platform or Covert work. Whether their default workspace should change is your decision.

Also present: bunny, a second orchestrator-style Agent with its own workspace (C:/MiniMaxData/bunny), its own Chinese-language operating prompt and its own toolset (send_to_user, assignment_send, context.md, a ledger, conversation_search). It is hidden from the agent list. I am not using it; noting that a second operating model exists in the same runtime.

## 7. Skills

MEASURED, full scan of every SKILL.md under C:/MiniMaxData excluding v2, logs, background-tasks, auth and sessions:

- 222 files total: 59 in .builtin-skills, 163 in skills.
- 0 with an incomplete frontmatter block. Every file starts with ---, has a closing ---, and declares both name and description.
- Exactly 1 skill is named or located failure-* (failure-numeric-coercion-absence), and it is healthy.

CORRECTION TO MY OWN EARLIER FINDING: I previously reported one bad skill, senior-ai-systems-engineer, as having unterminated frontmatter. The full 222-file scan does not reproduce that. The earlier check read only the first 30 lines, and a frontmatter block longer than that window would be reported as unterminated. That is the probable cause; see section 12 for the measurement of that file.

THE 61 failure-* CLAIM: not supported by anything under activeDataDir. There is one failure-* skill and it is healthy. The ~150 failure-* entries in my catalogue therefore resolve from a location I did not find, so the claim is NOT VERIFIED rather than disproven. Settling it needs the plugin cache path.

Covert skills/registry.json: 174,431 bytes, 309 names, 309 unique, 309 SKILL.md on disk, 0 on disk but missing from the registry. Clean, no drift. The file is committed and unmodified (worktree bytes equal the HEAD blob bytes; last commit 981c6a8, 2026-09-28). My earlier note of 174,038 bytes was a transcription error in my own carried summary.

## 8. My memory

MEASURED by retrieval:

- memories_search for stall returns only installer memories (in-stall). There is no record of the arch stall, the authority-gate fix, the route-drift fix, the 2026-12-05 evidence set, or any of the last three days of work.
- memories_search for frontmatter returns zero matches.
- The newest project entries in memory are dated 2026-12-01 to 2026-12-04.

FOUR STORED STATEMENTS THAT MEASUREMENT NOW CONTRADICTS:

1. The last full suite was 433 tests, 422 pass, 5 fail, 6 skip. Measured now: 1444 tests, 1439 pass, 0 fail, 5 skipped, exit 0.
2. The canonical continuation point is HEAD cf5d745. Measured now: 18b641238b87.
3. Covert source edits remain gated because assignment_check still identifies glm-zcode. Measured now: this session's Covert mutations were gated ALLOWED.
4. Do not claim a green full suite. That rule was correct when written and is now superseded by a measured green run.

This is the single clearest answer to your question about my memory: it is retrievable and it is honest, but it is behind the work, and it will let me repeat a stale number with full confidence.

## 9. The projects

Cipher E:/pc-manager, branch feature/plum-circuit-r5-hands, HEAD 18b641238b87: 337 status lines, 0 stashes, no index lock, no commit.

- 36 modified tracked files.
- 301 untracked entries, of which 69 are outside artifacts/: 10 docs/audit, 14 docs/design, 3 docs/plan, 14 src modules, 27 tests, and .patched-b15/.
- The entire cloud tier is untracked: src/cloud/meter.mjs, provider.mjs, providers.mjs, state.mjs, transport.mjs.
- The harness write and approval layer is untracked: src/harness/write-binding.mjs, pending-approval.mjs, mandates.mjs, counterpart.mjs, local-provider.mjs, local-routes.mjs, production-own-computer.mjs, plus src/containment.mjs and src/pairing.mjs.

Covert E:/covert-nightshift-integration, branch feat/cloudflare-workers-ai-glm-20261106, HEAD 7e417a12b8c6: 63 status lines, 2 stashes, no index lock, no commit.

- 29 modified tracked files, 34 untracked.
- Untracked source that tracked modified files depend on: browser/src/desktop/ (a whole directory), browser/src/editor/editor-status.ts, browser/src/panels/cipher-laptop.ts, browser/src/panels/terminal-session-policy.ts. Committing the tracked modifications alone would break the build.

Last full Cipher suite: 1444 tests, 1439 pass, 0 fail, 5 skipped, exit 0 (bg_d465bab8-dc03-4a98-8734-5271c984aecc).

## 10. Storage - the top finding, CORRECTED 2026-12-05 17:40

This section was wrong as first written. The correction, and the measurement behind it.

WHAT I GOT WRONG: I wrote that E and L belong to no disk the storage layer can enumerate. That was too strong, and the cause was an instrument artefact rather than the disk.

MEASURED in the foreground, outside any job:

- Get-Disk returns only disk1, the Kingston NVMe. So does Get-Partition.
- Win32_DiskDrive returns BOTH disks: idx 0 ST1000LX015-1U7172 (1,000,202,273,280 bytes, status OK, IDE) and idx 1 KINGSTON RBUSNS8154P3128GJ (128,034,708,480 bytes, status OK, SCSI).
- Win32_DiskDriveToDiskPartition still maps PHYSICALDRIVE0 to Disk #0 Partitions #0 and #1 - the same mapping the 2026-12-04 record used to prove E and L are two partitions of the Seagate.
- mountvol shows E and L mounted, and both are readable and git-functional.

So the Seagate is present, its two partitions exist, and the volumes are mounted. What fails is the Storage module's enumeration of it. E and L are the Seagate, exactly as recorded on 2026-12-04.

THE REAL FINDING, and it is worse than an instrument disagreement: the disk is still generating bad-block errors.

- Get-WinEvent System / provider disk / Id 7 hit the full 5,000-event cap, so the true total is at least 5,000.
- 107 of those are NEW since the last recorded reading of 2026-12-03 13:01:31.
- The newest is 2026-12-05 05:00:02 - this morning.
- Sample message: The device, \Device\Harddisk0\DR0, has a bad block. Harddisk0 is the Seagate.

The 2026-12-04 record already established that Get-Volume HealthStatus is a filesystem-level reading that cannot clear media errors, and that Get-PhysicalDisk and Get-Volume both reported Healthy while the event log showed 407 bad-block errors. That is unchanged. What is new is that the count has kept climbing.

CONCLUSION: the Seagate that holds E and L is actively degrading, and there is no second copy of anything on it. Filesystem repair is not authorised by the current pc-manager mission and was not attempted.

## 11. Nothing left behind

CLEAN, from my own work:

- No listeners on 4173, 4777, 4778 or 4779.
- No arch, facade, supervisor or probe process running.
- No stray state.json.*.tmp or .git/tmp_obj_* in Covert.
- No index lock in either repository.
- Evidence set intact: 15 files, 3,473,077 bytes, in docs/evidence/2026-12-05-tab-walk/arch-stall/.
- Live report intact: docs/evidence/2026-12-05-tab-walk-live.md, 32,491 bytes, SHA-256 DFA76F85755E774F4949013D3B9D2D526DDBF649EB7BC49B147CC2EC3D0F0EAE, unchanged.

LEFT BEHIND, not mine, needs your word:

- Covert stash@{0} (2026-09-28, branch nightshift/production-convergence-20260926): one untracked file, scripts/qualification/nightshift-product-ingest.mjs, 14 lines. It shows no tracked diff because it holds only an untracked file.
- Covert stash@{1} (2026-09-04, branch feat/ui-cockpit-rebuild): 11 tracked files, 397 insertions, 87 deletions - including tests/unit/test-facade.mjs and common/facade-route-map.json, both of which I modified this session. Popping it would conflict.
- E:/pc-manager/.patched-b15/: 24 files, 305,286 bytes, all dated 2026-11-22 18:07 - a patched copy of the worker-mesh source (broker, dispatcher, mesh-server, permission-engine, and a file named token.mjs). Untracked, in the repo root. The mesh I actually call is a different copy, C:/NomadicLabs/WorkerHarness/worker-mesh/server.mjs.
- PID 18336, node, src/main.mjs --token-stdin, running since 2026-12-03 13:47:42. Still alive.
- Temp probe output at $env:TEMP/arch-prof: 33 files, 3,772,335 bytes. Already copied into the repo and hash-verified, so these are duplicates - but deleting is a destructive operation and I have not done it.
- E:/lab_training_corpus: exists, last write 2026-12-04 14:19:11, attributes Directory. A scan stalled there and its process died when the runtime restarted. The path is intact; how far the scan got is unknown. I did not list its contents.

LOST BACKGROUND TASKS (5), all labelled Local runtime restarted before task completed:

- bg_68cefc13 per-endpoint reindex-trigger probe. No output recorded. Its result file was in fact complete (log EXIT=0), which is the proof that a status label can be wrong.
- bg_be096612 relaunch deletion. Recorded output ends at STALLED E:/lab_training_corpus.
- bg_9895df7d gap measurement with per-directory isolation. No output recorded.
- bg_8bf20143 E: third-pass measurement. Reached item 11 of 296 targets; 285 unmeasured.
- bg_ce0616e3 full pc-manager suite on the server-close tree. No output recorded.

Also: 100 failed, 17 canceled, 0 running, 0 queued in the local ledger, and the runtime separately reports 116 unread results. Nothing of mine is still running.

## 12. Corrections and one measurement that settles a false positive

The earlier senior-ai-systems-engineer frontmatter finding does not reproduce, and the cause is now measured rather than guessed.

MEASURED: C:/MiniMaxData/skills/senior-ai-systems-engineer/SKILL.md is 446 lines. Its frontmatter opens on line 1 and its closing fence sits at index 34, that is line 35. My earlier check read only the first 30 lines, so it could never see that fence and reported the block as unterminated. The skill was never broken; the instrument was. The corrected scan reads the first 40 lines of every file and reports 0 incomplete blocks across all 222.

## 13. What I had to build by hand this session

This is the evidence base for section 14. Each item is something I wrote from scratch or re-derived, that a tool should have given me:

- Five throwaway probe scripts and a CDP-attach CPU profiler, to root-cause the arch stall.
- A frontmatter checker, written inline in PowerShell. Its first version read only 30 lines and produced a false positive (section 7).
- A redact() function applied to every log line I returned. It exists only in session code.
- A Mesh-gate call pattern re-derived each time: mode exactly inspect or mutate, requestedAction at most 240 characters, regex on the RAW output text.
- A wait-on-log-EXIT loop, because polling task_output repeatedly did not work and a completed run can be labelled lost.

## 14. Ranked build proposals

1. STORAGE INTEGRITY PROBE. One command that reads Win32_DiskDrive and Win32_DiskDriveToDiskPartition for the real volume-to-disk mapping, counts disk Id 7 bad-block events from the System log and reports the DELTA since the last reading, and treats Get-Volume HealthStatus as a filesystem reading that cannot clear media errors. Evidence: the Storage module failed to enumerate the Seagate while WMI saw it, and the decisive number - 107 new bad blocks in two days - exists only in the event log.
2. MEMORY CURRENCY CHECK. For every memory claim that names a number, a hash or a path, re-measure it and print MATCH, CONTRADICTED or UNVERIFIABLE. Evidence: zero records of the last three days, and four contradicted statements (section 8). This is the single change that would most reduce parrot behaviour.
3. LIVE-PROCESS STALL INSTRUMENT. Attach a CPU profiler to a running node process, drive a named endpoint set, emit a latency histogram plus top self-time frames; and a correlator that records watcher events against reindex start and stop. Evidence: the arch stall mechanism is measured and reproduced, but the trigger is still not established because no instrument records the correlation.
4. TASK LEDGER THAT VERIFIES BY ARTIFACT. Record task id, command, exit code, output path and a SHA-256 of the result; report DONE only when the artifact exists and hashes, never from the status label. Evidence: a completed run labelled lost, five lost tasks now, 116 unread results, and a query tool that caps at 100 rows.
5. SHARED SECRETS REDACTOR WITH TESTS. One module, must-fire and must-not-fire cases, imported by every instrument. Evidence: I hand-wrote one this session and it will not survive the session.
6. MESH GATE WRAPPER. Validate and truncate requestedAction to 240 characters, call the gate, return a fail-closed verdict. Evidence: the constraints are easy to get wrong and a wrong regex fails silently.
7. DIRTY-TREE LEDGER FOR BOTH REPOS. Group dirty files by area, list untracked files that tracked modifications depend on, and produce a reversible staging plan without staging anything. Evidence: 337 and 63 status lines, no commits permitted, and untracked source that tracked files import.
8. FIX OR DISABLE nomad-node. It is configured, enabled, not running, exposes no tools, and two Agents reference it by name.
9. SUB-AGENT ROUTING CHECK. Evidence: three sub-agents failed with 429 from the local NVIDIA compatibility proxy for too many concurrent requests. Check that a child's provider can carry the concurrency before fan-out, and do not let a rate limit silently become a failed child.

## 15. Decisions that need your word

Nothing below is blocked; I am simply not authorised to decide any of it.

- A second copy of the uncommitted work. The operator authorised this on 2026-12-05 after the bad-block measurement in section 10. The first attempt was refused by the desktop permission gate and created nothing; a destination the gate accepts is still needed.
- The index-fix direction: async-yield (my recommendation, because it preserves the injectable embed seam), worker thread, or watcher off. Designed, not implemented.
- The two Covert stashes: keep, or drop. stash@{1} touches files I changed.
- E:/pc-manager/.patched-b15/: leave, move out, or remove.
- PID 18336.
- The temp probe output at $env:TEMP/arch-prof.
- The four cipher-* Agents defaulting into the excluded weights path.
- Whether the paid and egress surfaces (codex, treg, superdesign, tinyfish, tripo-studio, minimax-photo, minimax-video, minimax-bot) stay enabled.
- The plugin skill cache location, so the failure-* frontmatter claim can be settled.
- Carried forward and still open: which Covert checkout is canonical; the actor and assignment question (D18); whether a cloud mission may write to this machine after operator approval; whether the harness should select a project per mission; the live gate (C4); Phase D part 2's game lanes; and the proposed goal v2, which is written but not set.

## 16. Evidence index

Repos: E:/pc-manager (feature/plum-circuit-r5-hands, 18b641238b87, 337 status lines, 0 stashes); E:/covert-nightshift-integration (feat/cloudflare-workers-ai-glm-20261106, 7e417a12b8c6, 63 status lines, 2 stashes).

Evidence set: docs/evidence/2026-12-05-tab-walk/arch-stall/ - 15 files, 3,473,077 bytes, all SHA-256 MATCH on copy.

Live report: docs/evidence/2026-12-05-tab-walk-live.md - 32,491 bytes, SHA-256 DFA76F85755E774F4949013D3B9D2D526DDBF649EB7BC49B147CC2EC3D0F0EAE.

Plan documents: docs/plan/2026-12-05-finish-line.md (28,009 bytes), docs/plan/2026-12-05-goal-v2.md (4,955), docs/plan/2026-12-05-threat-matrix.md (13,750), docs/plan/2026-12-04-release-readiness.md (12,199).

Skills scan: 222 SKILL.md under C:/MiniMaxData (59 builtin, 163 skills), 0 incomplete frontmatter, 1 failure-* skill, healthy.

Covert registry: skills/registry.json, 174,431 bytes, 309 names, 309 on disk, 0 drift, unmodified against HEAD.

Mesh gate for this write: project pc-manager, mode mutate, decision ALLOWED, reason ACTIVE_ASSIGNMENT_MATCH, owner minimax, status ACTIVE. The current mission states that the cloud tier is NOT authorised: the endpoint, the model ids and a spend ceiling are undecided.
