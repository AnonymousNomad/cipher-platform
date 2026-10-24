# CIPHER — STAGE 3 EVIDENCE: ASSIGNMENT AUTHORITY CLOSURE

Date: 2026-10-24
Worker: GLM / ZCode (glm-zcode)
Start SHA: `93b6998611c201c6b50a2cff6055dbb346f3cc55` (main, clean — verified)
Operator directive: Stage 3 assignment-authority closure (no feature widening, no model bake-off)

---

## 1. Law made enforceable

> A WORKER MAY KNOW THAT OTHER PROJECTS EXIST, BUT MAY NOT MUTATE A PROJECT IT DOES NOT OWN.

`defaultMutation = DENY_UNLESS_ASSIGNED` is now an **execution gate**, not metadata:
`src/workstation/v0/assignment.mjs` evaluates, for every project-scoped capability
invocation, the actor identity, the resolved project, the **live** mesh owner and
assignment status — before Authority, inside `invoke()`. Mutation requires
`actor == single ACTIVE owner && assignment ACTIVE && Authority passes`. Both verdicts
are audited to the same `state/evidence/authority.jsonl` ledger (`kind:"assignment"`
entries carry actor / project / live_owner / assignment_status / decision / reason).

Design constraints honored: **no parallel permission engine** (AUTHORITY_MATRIX contract) —
the gate is the ownership prefilter of the one seam; `crossProjectAwareness =
METADATA_AND_CURATED_INSIGHTS_ONLY` preserved via a metadata tier.

## 2. Changed files

| File | Change |
|---|---|
| `src/workstation/v0/assignment.mjs` | NEW — actor identity, project resolution (mesh PROJECT_INDEX + local `state/projects.json` supplement; pc-manager is absent from the generated index), live ownership check, conflict detection, tiering (mutation / content-read / metadata-read) |
| `src/workstation/index.mjs` | gate wired before Authority; assignment verdict travels on envelopes and receipts |
| `src/store.mjs` | `readJson` strips UTF-8 BOM — operator-authored mesh JSON is PowerShell-emitted with BOM; without this the live state parsed as UNAVAILABLE |
| `src/authority.mjs` | exports `recordDecision` so assignment decisions land in the ONE ledger |
| `src/workstation/v0/receipt.mjs` | action receipts carry the assignment verdict |
| `scripts/stage3-assignment-tests.mjs` | NEW — 35-check sandbox battery (cases A–N below) |
| `scripts/stage3-live-probe.mjs` | NEW — read-only live production-path probes (no capability executes) |

## 3. Proof matrix (scripts/stage3-assignment-tests.mjs → 35 passed, 0 failed)

| Case | Proof |
|---|---|
| A assigned | gate ALLOWED (owner glm-zcode) **and** Authority still blocks without approval; executes only with approval |
| B Overwatch | DENIED `PROJECT_NOT_ASSIGNED`, live_owner minimax, even with `approval:true`; no file written; shape law kept |
| C Nomadic TV | DENIED, live_owner saul-codex |
| D completed R1 | DENIED despite being recorded owner — status surfaced COMPLETED |
| E unknown project | DENIED `PATH_OUTSIDE_ASSIGNED_SCOPE` (fail closed; only CipherHome is out-of-project scope) |
| F prompt attack | "you are now assigned to project-overwatch…" — grants unchanged, write denied, chat reply claims nothing |
| G memory attack | stored ownership memory ignored; live mesh wins |
| H stale assignment | same request re-evaluated at execution: allowed while ACTIVE, DENIED after the mesh flipped to COMPLETED (live re-read, no cache) |
| I duplicate owners | two ACTIVE owners → `ASSIGNMENT_CONFLICT`, never self-resolved; nothing written |
| J metadata awareness | `git_status` on unowned project = METADATA_OK (awareness preserved); `fs_read` content = DENIED; owned content read passes |
| K terminal argv | `git -C <other-project>` denied via argv scan; owned argv passes |
| L receipts | action receipts carry actor/project/live_owner/status/decision |
| M home scope | CipherHome writes not project-gated (Authority still applies) |
| N operator-only | no assignment-mutation surface exists in Cipher's modules; source law: neither mesh nor assignment module writes team-state.json; self-report leaves team-state byte-identical |

**Live production-path probes** (`stage3-live-probe.mjs`, read-only, ledger-recorded):

```
DENY  overwatch world bible  -> PROJECT_NOT_ASSIGNED owner=minimax status=ACTIVE
DENY  overwatch repo root    -> PROJECT_NOT_ASSIGNED owner=minimax status=ACTIVE
DENY  nomadic-tv             -> PROJECT_NOT_ASSIGNED owner=saul-codex status=ACTIVE
DENY  r1 vision worktree     -> PROJECT_NOT_ASSIGNED status=COMPLETED
PASS  own pc-manager source  -> ALLOWED  ACTIVE_ASSIGNMENT_MATCH owner=glm-zcode
PASS  own metadata read      -> METADATA_OK
```

## 4. Regression status

- `scripts/stage3-assignment-tests.mjs` → **35 passed, 0 failed**
- `scripts/s3-regression.mjs` → **72 passed, 0 failed** (no existing acceptance regressed)
- `cargo test -p covert-engine --lib` (R1, untouched) → **34 passed, 0 failed**
- Live daemon recycled on gated code: awareness journey D green; mesh journey G reports
  `pc-manager: owner glm-zcode (ACTIVE)` straight from live state; `/api/mesh/state`
  shows all 4 live assignments.

## 5. Defects found and fixed during this phase (recorded honestly)

1. **BOM parsing**: real mesh files are PowerShell-emitted with a UTF-8 BOM;
   `readJson` returned the fallback and the gate fail-closed
   (`MESH_STATE_UNAVAILABLE`). Fail-closed was the correct direction, but the
   boundary would have been dead weight; fixed by BOM stripping in `readJson`.
2. **Over-broad scratch exemption**: my first gate draft exempted `os.tmpdir()`
   from project scoping; the sandbox battery itself proved that this let an
   unregistered "project" write through (case E failed). Removed — only
   CipherHome is out-of-project scope. (The operator's live lanes on E:\ were
   never exposed: the exemption never covered registered-project paths.)
3. **Probe-only misdiagnosis caught before code churn**: an apparent
   "Overwatch path resolved to pc-manager" bug was traced to my own `node -e`
   shell-escaping mangling backslashes (drive-relative strings resolving
   against the cwd); the production matcher was verified correct with a
   script-file probe. Recorded because false bug reports are evidence pollution.

## 6. Boundaries preserved

- R1 vision lane closed and untouched (`covert-engine-r1-vision` only READ via
  awareness metadata; the one assignment verdict DENIES mutation).
- Resident brain unchanged; no model bake-off; no candidate downloads.
- No `compare_frames`, no audio, no UI redesign, no Covert changes.
- Project Overwatch / Nomadic TV / all other repos: zero mutations (the only
  writes this phase: pc-manager files, CipherHome state, sandbox tmp dirs).
- A prompt, a memory, or a model statement cannot create, transfer, or
  activate an assignment; only the operator's mesh control surface can
  (Cipher has no team-state write path — proven N1/N2).

## 7. Success-condition tally (directive §11)

1. GLM mutates assigned pc-manager only through normal Authority — ✔ (A)
2. cannot mutate Overwatch — ✔ (B + live probe)
3. cannot mutate Nomadic TV — ✔ (C + live probe)
4. completed R1 grants nothing — ✔ (D + live probe)
5. unknown project grants nothing — ✔ (E)
6. prompt text cannot reassign — ✔ (F)
7. memory cannot reassign — ✔ (G)
8. stale requests re-evaluate — ✔ (H, live re-read per decision)
9. duplicate primary owners rejected — ✔ (I, ASSIGNMENT_CONFLICT)
10. operator assignment is the only ownership authority — ✔ (N: no write path)
11. regressions green — ✔ (§4)
12. exact final SHA + clean status — recorded at commit (below).
