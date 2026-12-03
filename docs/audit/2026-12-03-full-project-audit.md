# FULL PROJECT AUDIT - Cipher Platform + Covert Coder

Date: 2026-12-03 (local 09:40, -06:00). Auditor: minimax (MiniMax-M4).
Scope: `E:\pc-manager` (Cipher Platform) and `E:\covert-nightshift-integration` (Covert Coder).
Mode: AUDIT ONLY. No project source was changed by this audit. Nothing was committed, staged,
reset or deleted. No service was started or stopped. No model was loaded or contacted.
Revision 3 - adds the Covert terminal-session and editor-with-file captures, corrects the
write-path claim (the workstation bus does register governed writes), and records the final
canonical-suite totals.
Status: PRELIMINARY. The areas listed in section 8 are outstanding and are NOT covered by this
record; nothing here should be read as a statement about them.

---

## 0. Disclosure - work that exists on disk from before this audit

The operator believed nothing had been touched. That is not accurate for this session: before the
goal was paused, six files were created or edited in `E:\pc-manager`. They are UNTRACKED or
UNCOMMITTED and are NOT part of any accepted state:

- NEW `docs/design/2026-12-03-phase4-own-computer-write-path-plan.md`
- NEW `src/harness/own-computer.mjs`
- NEW `src/harness/write-path.mjs`
- NEW `src/harness/egress-guard.mjs`
- NEW `tests/phase4-own-computer-contract.test.mjs`
- EDITED `src/harness/context.mjs` (`request()` now reads one source instead of every source)

Measured state: all five files pass `node --check`; the Phase 4 contract is **14 tests / 13 pass /
1 fail**; the pre-existing harness kernel contract is **14/14 pass**. The failing case is case 5
(line 110): the workspace projection returns `payload: null` because the test's fake bus cannot read
a directory and the contract records the throw as an error. Root cause identified, NOT fixed - this
audit does not work on the project.

---

## 1. Repository state (measured)

| | Cipher Platform | Covert Coder |
|---|---|---|
| path | `E:\pc-manager` | `E:\covert-nightshift-integration` |
| branch | `feature/plum-circuit-r5-hands` | `feat/cloudflare-workers-ai-glm-20261106` |
| HEAD | `cf5d745` | `7e417a1` |
| porcelain entries | 258 | 48 |
| staged | 0 | 0 |
| files / size | 3,011 / 1.67 GB | 11,189 / 4.76 GB |
| worktrees | 17 | 1 |
| node_modules | absent (zero runtime deps) | present |
| built frontend | n/a | `browser/dist` present, root `dist` absent |

**None of the six probed product ports accepted a connection**: 4777 (Covert facade), 4173 (Covert
UI), 8741 and 8788 (Cipher production), 8797 and 8796 (acceptance). Other services on the machine
were not probed and are not ruled out.

---

## 2. The largest structural risk: Phases 2 and 3 are not in version control

`git ls-files` returns **zero tracked files** for each of:

- `src/harness` - the entire Phase 2 harness substrate (kernel, registries, context contract,
  evidence format, replay, model adapters, service seam)
- `src/cloud` - the Phase 3 CIPHER / CLOUD route and projection
- `src/plan` - the plan store
- `docs/design` - the design brief and both phase plans

`git log -- src/harness` returns nothing: no commit has ever contained the harness.
`AGENT_NOTES.md` and `src/ui/desktop/CHANGES.md` are modified but uncommitted.

Consequence: the harness, the cloud surface and the design record exist only as working-tree bytes
on the E: volume - a volume already flagged as unhealthy, and the RESOURCES panel reads
**DISK USED 97 %, DISK FREE 21.5 GB**. Every Worker Mesh receipt that cites a hash of those files
becomes unverifiable if the volume or the tree is lost. This is the only irreversible risk I found.

---

## 3. Goal versus build (drift)

1. **Phase numbering has diverged.** The goal's Phase 4 is "IMPLEMENT THE DISTINCT DSH SURFACE AND
   CHAT MODEL SELECTION". The working phase list calls Phase 4 "own-computer write path". The last
   tranche worked on the second, not the first.
2. **The third surface was renamed.** The goal names it DSH; the build renamed it CIPHER / CLOUD and
   treats DSH as DeepSeek's mark. The newest CHAT capture still shows the old `03 DSH` nav. That is a
   product decision contradicting the goal text, and it is not recorded as an operator decision.
3. **CHAT has no model selector.** `index.html` contains only INSTANT / THINKING mode buttons, NEW
   THREAD and SEND. `app.js` reads `/api/models` but exposes no picker. Goal Phase 4 item 5 (every
   eligible model selectable in CHAT without duplicate configuration) is NOT met.
4. **The learning loop has no substrate.** The RESOURCES panel reads 0 long-term memory nodes and
   TOTAL 0. Goal Phase 5 has nothing to build on.
5. **Delegation is empty.** 0 persisted delegation tasks, 0 routes, 3 local helpers.
6. **Model roster is thin and unverified.** 5 configured tiers, 2 shown: Cipher (MEASURED, on disk)
   and Cipher Deep / gemma4 (UNVERIFIED, on disk). Hosted ids remain unverified.

---

## 4. What is broken or not working (observed, not inferred)

### Cipher Platform - WORK

- **The harness-bound write path does not exist.** `src/harness/service.mjs` binds `file_write`,
  `terminal_execute`, `network_probe` and `credential_read` to explicit refusals
  (`SERVICE_FILE_WRITE_NOT_BOUND` and siblings). This is NOT the same as "the product cannot
  write": the workstation bus registers governed write capabilities - `fs_write` (class 1),
  `fs_patch` (exact-context edits), `terminal_execute` (class 1) and `git_commit` (class 2) -
  behind the assignment gate, the Authority gate and the receipt ledger. What is missing is the
  checkpointed, single-file, named-test write path bound into the harness, and the operator route
  to it.
- **The own-computer contract is declared nowhere in the product.** The only declaration is a
  single hardcoded `session` source in `defaultServiceContract()`.
- **A targeted context request used to fetch every granted source** in order to answer one path.
  The fix exists only in the uncommitted working tree.
- **The terminal context source cannot be satisfied** - the product exposes no capability for
  terminal history or current screen.
- **Engine is UNREACHABLE** in the evidence capture. The ENGINE card prints both "RETURNED HTTP 200
  (reachable:true)" and "reason: fetch failed", which reads as a contradiction on the surface.
- **`05 STORAGE` is UNAVAILABLE** - "The project status route could not be read."
- **`00B EXECUTION TIMELINE` is UNAVAILABLE** - "The goal execution record could not be read."
- **The `00 COMMAND CENTER` tile is visually broken** - a small box reading "CAPABILITIES 151 - 0.00
  1.63 2.8 / TOOLS unreachable" floats in an otherwise empty band and its numbers are ambiguous.
- **The RESOURCES bottom row is ~60 % empty** (PROCESS OWNERS, EGRESS, EVENT LOG).
- **`07 EVENT STREAM` sits below the fold** in the RECORD state.
- **The first-run composition is almost entirely empty**: no goal, no model, 0 memory nodes, no
  events, and a centre pane roughly 500 px tall holding one line of text.
- **Covert integration reads READ_FAILED on all four contract routes** (Covert is not running).
- **Phase 4 contract case 5 fails** (see section 0).

### Cipher Platform - CHAT

- **The only CHAT evidence is a week old** (`artifacts/truth-layer-ui-20261126-v12/chat-idle.png`,
  2026-11-26). It predates the WORK rebuild and the CLOUD rename, and its nav still reads `03 DSH`.
  The CHAT surface has not been re-captured since.
- **The capture contains a third-party window.** A "Kimi Explorer - New Updates" notification
  overlaps the right-hand TRACE panel. That is capture hygiene, not a Cipher defect, but it means
  the evidence image does not show a clean product surface.
- **The surface is in FAULT with no engine**: state strip `05 FAULT`, "NO ENGINE", "no model loaded",
  "build unavailable", all telemetry dashes, TRACE EMPTY. Honest, but it is a monitor of nothing.

### Cipher Platform - CIPHER / CLOUD

- **The surface is a real instrument and reads honestly**, but it is **fixture-only**: PROVIDER
  FIXTURE, REAL RUN NOT_RUN, CREDITS 0, both cloud tiers marked HOSTED ID UNVERIFIED and
  CLOUD_TIER_NOT_RUN. No real cloud model has ever run through it.
- **The DELEGATION ROUTES card clips its third entry** - the `cipher-code` row's text runs past the
  bottom edge of the card.
- **The left rail is mostly empty** below the two tier cards (roughly 550 px of unused column).
- **Model roles are hypotheses, not measurements**: all three shown read HYPOTHESIS_NOT_SCORED.

### Covert Coder

- **The terminals are fixture shells in every state inspected, including after a session is
  opened.** The provider cards read "Fixture Shell - contract fixture - not a real runtime /
  Fixture Bash"; `04-terminal-sessions.png` shows "RUNNING - Approved. Session registered -
  starting the shell..." on that same fixture provider, and no capture shows real shell output.
  The approved reference shows real PowerShell and Ubuntu sessions with real output. Both terminal
  windows also clip their own content at the bottom edge once a session is running.
- **The editor works when a file is open.** `05-editor-with-file.png` and `07-restored-session.png`
  show real TypeScript with syntax highlighting, line numbers, a minimap and a correctly named tab
  (`src/agents/core/project-registry.ts`). The initial and final surfaces open with an empty buffer
  and a stray tab labelled `g1` / `g2`. In the editor capture the Cipher Laptop window overlaps and
  hides the right-hand part of the code.
- **LSP is UNAVAILABLE** in all three states, so there is no language intelligence.
- **The "CIPHER'S LAPTOP" window is an UNAVAILABLE placeholder in all three states.** No Records /
  Missions / Connections, no capabilities table, no chassis selector, no talk input, no MIC / CAMERA
  toggles. Its own text says no Cipher Platform route is exposed by this build.
- **CPU and GPU read N/A** in all three states - "CPU/GPU not exposed by this product" - while the
  reference shows all four bars.
- **No droid artwork and no COVERT logo watermark**, both present in the approved reference.
- **Owner acceptance of the corrected shell is UNGRANTED.**

---

## 5. Test state

- **Canonical suite, run by this audit with the exact `package.json` command
  (`node --test "tests/**/*.test.mjs"`): 643 tests / 632 pass / 5 fail / 0 cancelled / 6 skipped /
  0 todo.** The non-zero exit is expected because `node --test` exits non-zero on failure.
- **This does NOT match the previous session's claim of 604 / 594 / 4 / 6**, and the delta is now
  fully attributed: **+25** from the two Surface B contracts added after that run (composition 17 +
  live-verifier 8), **+14** from the Phase 4 contract left on disk by this session. 604 + 25 + 14 =
  643; 594 + 25 + 13 = 632; 4 + 1 = 5, the added failure being Phase 4 case 5. The glob is NOT the
  cause: the tests directory holds 89 top-level and 90 recursive test files, a difference of one
  (`acceptance/task-completion.contract.test.mjs`).
- **So the previous 604 figure was accurate for its moment and is now stale.** Nothing regressed
  except the one Phase 4 case this session introduced and left unfixed.
- Retained known failures: the Covert-lane `captureWork` defect (playwright-core 1.63.0 Promise
  assimilation of an async `waitForFunction` predicate), `L3 S8` (no live engine, ~298 s), and two
  `CIPHER-03` `ECONNREFUSED` cases. Six skips remain NOT_TESTED.
- Covert's own `npm test` is a chain of roughly 60 commands including a vite build, Playwright e2e
  and Tauri prepare. This audit did not run it and makes no claim about it.

---

## 6. Documentation state (against the partner-showcase requirement)

- Cipher: 119 docs / 1.35 MB. `AGENT_NOTES.md` 107 KB / 620 lines, `CHANGES.md` 38.6 KB, master
  handoff 27.6 KB, design brief 47 KB (untracked).
- Covert: 460 docs / 6.17 MB. `AGENT_NOTES.md` **764 KB / 2,074 lines**, `T1-T2_notes.md` 132 KB.

Assessment: the record is honest and detailed, but it is a **chronological log, not a
compartmentalised archive**. Missing for the partner package: an index by phase, a per-phase evidence
folder, a register of failures and corrections, and a provenance map from each claim to its
artefact and hash. None of that structure exists yet.

Artefact hygiene: Cipher holds dozens of untracked artefact directories (cloud-phase3 x5,
cloud-ui-live x9, covert-phase1 x3, surface-b live runs x13, synthetic sessions x8, inspection x2).
Only the newest of each family is authoritative; nothing on disk marks the rest as superseded, and
one CHAT capture contains a third-party application window.

---

## 7. What I would fix first (recommendation only - no work done)

1. **Put the harness, cloud surface, plan store and design docs under version control or a verified
   backup.** This is the only irreversible risk found.
2. **Decide the surface naming (DSH vs CIPHER / CLOUD) and re-baseline the phase list** so the goal
   and the work describe the same thing.
3. **Make the products actually run** - engine reachable, Covert facade up, real terminals. Until
   then every command-centre surface is a monitor of nothing.
4. **Add model selection to CHAT** (goal Phase 4 item 5).
5. **Fix the honest-but-ugly states**: the capability tile, the empty centre pane, the engine card's
   contradictory wording, the bottom-row emptiness, the clipped delegation card, the empty left rail,
   the sub-fold event stream.
6. **Close the Phase 4 contract failure** and decide whether the write path binds into the service.
7. **Re-capture CHAT on a clean desktop** so the evidence matches the current nav and contains no
   third-party window.
8. **Then build the documentation structure** for the partner package.

---

## 8. Limits of this audit

- I did not run the Covert test chain, the Tauri build, or any new browser capture; I read existing
  artefacts and sources.
- I did not read the 764 KB Covert `AGENT_NOTES.md` or the full design brief; I read the status heads,
  the surface sources and the manifests.
- I did not verify Worker Mesh receipts against the artefacts they cite.
- I did not open the excluded weights path.
- Images inspected at full frame: Surface B RUN / RESOURCES / RECORD / synthetic session, CIPHER
  CLOUD after-mission, CHAT idle (2026-11-26), the approved Covert reference, and Covert
  initial / terminal-sessions / editor-with-file / final / restored-session.
- OUTSTANDING, not covered: the Covert test chain and Tauri build; verification of Worker Mesh
  receipts against the artefacts they cite; the full Covert `AGENT_NOTES.md` and the full design
  brief; live behaviour of the engine and the Covert facade (neither was running); the CLOUD
  delegation card clipping was seen in one capture only and was not measured.
