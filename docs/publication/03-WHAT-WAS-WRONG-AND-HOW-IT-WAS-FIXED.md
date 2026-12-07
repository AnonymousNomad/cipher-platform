# WHAT WAS WRONG WHEN MAVIS ARRIVED, AND HOW IT WAS FIXED

Written 2026-12-05 by minimax. This is the written record the goal requires.

## Scope, stated honestly

This record covers what is verified by measurement on this machine. It does **not** cover the work done before this session's context was compacted. That evidence exists only in session snapshots and has not been written up. Section 4 says exactly what is missing rather than implying the record is complete.

---

## 1. Corrections Mavis made to its own work

These are my errors, found by measurement, and fixed. They are listed first because they are the ones I am answerable for.

### 1.1 The storage conclusion

**Wrong.** I wrote that E: and L: belong to no disk that the disk or partition layer can enumerate.

**Why it was wrong.** I asserted a conclusion from Get-Disk and Get-Partition alone. Those return only disk1 — KINGSTON RBUSNS8154P3128GJ, NVMe, GPT, Healthy, Online, 128,035,676,160 bytes.

**Corrected.** Win32_DiskDrive returns both disks: idx 0 ST1000LX015-1U7172, 1,000,202,273,280 bytes, status OK, IDE; idx 1 KINGSTON, 128,034,708,480 bytes, status OK, SCSI. Win32_DiskDriveToDiskPartition still maps PHYSICALDRIVE0 to Disk #0 Partitions #0 and #1. mountvol shows E: and L: mounted and readable. The Storage module's enumeration fails; the disk is present.

**Lesson.** A single-instrument reading is not a measurement. The same failure produced the healthy-looking Get-Volume result that cannot clear media errors.

### 1.2 The skill frontmatter false positive

**Wrong.** I reported senior-ai-systems-engineer as having unterminated frontmatter.

**Why it was wrong.** The check read only the first 30 lines. The file is 446 lines and its frontmatter closes at line 35. The instrument could never see the closing fence, so it was capable of producing a false positive and nothing else.

**Corrected.** A 40-line read finds 222 SKILL.md files under C:/MiniMaxData — 59 builtin and 163 skills — with 0 incomplete frontmatter, and exactly one named or located failure-* skill, which is healthy. The skill was never broken; the instrument was.

### 1.3 The Covert registry byte count

**Wrong.** I carried 174,038 bytes for Covert skills/registry.json.

**Corrected.** It is 174,431 bytes: 309 names, 309 unique, 309 SKILL.md on disk, 0 drift, unmodified against HEAD.

### 1.4 The cloud endpoints — the operator had to repeat himself

**Wrong.** The design listed the goal's three endpoints instead of the operator's actual connections. He had to say it again, and he was right to be annoyed.

**Corrected.** Measured from C:/MiniMaxData/config.yaml, 813 lines:

| Provider | Line | Base URL |
|---|---|---|
| nvidia | 251 | http://127.0.0.1:17865/v1 |
| nvidia-2 | 710 | http://127.0.0.1:17865/v1 |
| AMD Token Lab | 187 | https://api.tokenlab.amd.com/v1 |
| MiniMax (app service) | 4 | https://agent.minimax.io/mavis/api/v1/llm/v1 |

The NVIDIA address is a local compatibility proxy, not a direct endpoint. The app's MiniMax provider is the application's own service and is **not** his partner-program endpoint. Both facts were invisible until the file was read.

**Lesson.** Quote the operator, not the goal text. The goal is a summary; his instruction is the fact.

### 1.5 The cloud surface described as a stray tab

**Wrong.** My first design draft described desktop/cloud.html as a third surface that had been added and should be dissolved.

**Corrected.** The cloud tier behind it is built and verified: src/cloud holds eight modules, 46,338 bytes; 49 new tests green; canonical suite 1169 tests, 1164 pass, 0 fail, 5 skipped; live verifier 30 of 30; 191 of 191 across cloud, harness and surface neighbours. The recommendation did not change — the tab still goes — but its cost did: removing the tab re-homes a view and touches none of src/cloud.

### 1.6 A memory note that excluded AMD

**Wrong.** The first directive note I saved said AMD Token Lab was not part of the cloud model set.

**Corrected.** The operator replied that he has an AMD token plan as well. A second note supersedes the first and states all three endpoints with their sources.

---

### 1.7 The 401 that looked like a pairing blocker

A bare GET on /api/health returned 401 and this project recorded that the acceptance path needed the operator pairing or authorisation. Wrong. src/http-server.mjs gates every /api/ path, and the 401 fires before routing: /api/health does not exist and returns 404 once a session is present. The product grants a session silently on a top-level same-device document navigation. Measured on 2026-12-05: document-navigation GET / returns a Set-Cookie, and GET /api/session with that cookie returns authenticated true, role operator. The hard rule that Cipher authenticates silently on the operator own laptop is satisfied.

### 1.8 The packaging search that looked in the wrong ecosystems

A search of E:/pc-manager for electron-builder, tauri.conf.json, forge.config, NSIS, wxs, appxmanifest and Cargo.toml returned zero hits, and that was reported as proof there is no packaging lane. Wrong. The lane is .NET WinForms: desktop/CipherDesktop, desktop/Build-Package.ps1, desktop/Install-Cipher.ps1 and seven packaged builds under desktop/dist. A negative search result is only evidence about the patterns searched.

## 2. What was already wrong in the project, and what was done about it

The full register is 00-MASTER-INDEX.md section 5, 23 items. These are the ones with a fix applied.

1. **Nothing in the project had a second copy.** Both repositories, their histories and every uncommitted file sat on one degrading disk. Fixed: dr-2026-12-05 on C:, re-measured 2026-12-06 at 6,347 files and 3,719,032,744 bytes excluding the manifest — both histories as git bundles that verify as complete, plus uncommitted work from Cipher and from all 36 dirty directories on E: and L:, under a SHA-256 manifest with one line per file. The figures previously printed here (2,471 files, 286,918,573 bytes, 14 dirty worktrees) described the first pass only and were wrong: the first count came from one bare repository worktree list.
2. **734 documents across two repositories had no index.** Fixed: 00-MASTER-INDEX.md, a hashed document inventory, and a worktree register for all 52 Covert worktrees.
3. **The corpus had never been checked for publication safety.** Fixed: 02-REDACTION-REPORT.md. No credential-shaped strings exist in it; 44 files leak the operator's username and 251 carry absolute machine paths, so a redaction pass is required before anything is published.
4. **The three cloud endpoints were not identified.** Fixed: measured from the app's own configuration and recorded in the design, section 9.
5. **The NVIDIA compatibility proxy was dead and nothing restarts it.** Both nvidia providers point at http://127.0.0.1:17865/v1 and nothing listened there; the last proxy log line was 2026-12-03T17:37:20Z. Fixed: started the deployed v7 proxy with the identical node binary, pid 17816, verified the listener and healthz, and a real NVIDIA-hosted model answered. Full record in 04-CLOUD-PATH-AND-RATES.md. Not fixed: there is still no scheduled task or supervisor, so it can die again silently.

---

## 3. What was measured and found, and is not fixed

Stated plainly, because a record that only lists victories is not a record.

- **The Seagate holding E: and L: is still generating bad-block errors.** At least 5000 events; 107 new since 2026-12-03; newest 2026-12-05 05:00:02.
- **Cipher has no git remote at all.** 20 branches, 246 MB, now bundled to C: but still nothing off this machine.
- **52 of Covert's 115 branches were never pushed.** The GitHub remote does not hold them.
- **Nothing supervises the NVIDIA compatibility proxy.** It is running now (pid 17816) but no scheduled task or watchdog restarts it, so the next silent death is a matter of time. Registering a logon task is a persistence change to the operator machine and is his decision.
- **No real model has ever answered the cloud surface.** real_model_gate is NOT_RUN.
- **The rate table is still empty, deliberately.** A metered call would report cost as NOT_REPORTED. The meter keys rates by model id, and the id set is only knowable from a provider own discovered catalogue, so writing it now would mean inventing ids. See 04-CLOUD-PATH-AND-RATES.md.
- **The arch stall is not fixed.** Mechanism measured and reproduced — a synchronous reindex on the arch's event loop. Trigger not established. Fix designed, not implemented. A second unexplained slowness also exists.
- **Cipher is packaged but not installed, and no acceptance run has happened.** Seven packaged builds exist under desktop/dist, newest Cipher-1.0.7-win-x64.zip. LOCALAPPDATA/Programs/Cipher does not exist, both Start Menu shortcuts are orphans, and the browser native-messaging manifest points at a missing executable. The process on 8741 is the repository source, not the product, which is why GET /health reports build unknown. Covert Coder is installed. Full evidence in 05-CIPHER-INSTALL-AND-IDENTITY.md.

---

## 4. What this record does not cover

1. **The work done before this session's context was compacted.** The raw evidence exists in the session snapshots under C:/MiniMaxData/v2/sessions. Nobody has written it up, and I have not reconstructed it here.
2. **The per-directory fleet inventory.** The first run was aborted before it wrote its file. A faster run without the size scan completed and wrote docs/publication/project-fleet-2026-12-05.json, 33,354 bytes, 186 directories.
3. **The contents of the 36 clean Covert worktrees**, beyond their existence and their branch names.
4. **The five lost background tasks**, whose outputs were never read.

---

## 5. How to verify this record

- Every figure in section 1 names the instrument that produced it and the file or line it came from.
- The corrections in 1.1, 1.2 and 1.3 can be re-run directly: the four storage instruments, the 40-line frontmatter read, and Get-Item on the Covert registry.
- The bundles in section 2 verify with git bundle verify.
- 04-CLOUD-PATH-AND-RATES.md can be re-verified by checking that 127.0.0.1:17865 answers healthz and that a child agent on custom_provider:nvidia/minimaxai/minimax-m3.1-flash returns.

Labels used throughout: RESEARCHED, WRITTEN, IMPLEMENTED, TESTED, VERIFIED, OWNER-ACCEPTED, BLOCKED, plus NOT VERIFIED, NOT_TESTED, PRELIMINARY, MEASURED.