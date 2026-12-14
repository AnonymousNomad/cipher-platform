# Audit rev 5 - D: drive, AIDE identity and Worker Mesh state

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code).
Status: corrections and new evidence. Rev 3, rev 4 and the first-pass inventory are preserved unchanged.

## 1. CORRECTION - D: is now mounted

The first-pass inventory recorded that no D: volume was mounted. That was true when measured and is
now false. Between the two measurements the operator mounted D:. Measured now:

- Test-Path D:/ returns True.
- D: label LEXAR, HealthStatus Healthy, 2478522368 bytes free (about 2.31 GB).

D: top level: cold-storage, COVERT_HOST_ARCHIVE, CovertDesktopWindowStartupRepair-20261018,
CovertRuntimeProbe20261021, dsh ses, New folder, NOMADIC-LABS-CRITICAL-20261124,
NomadicLabs_Backups, NomadicLabs_Sightline_Scratch, ten NomadicTV-* trees, and a
.__stillwater_write_probe.txt file. Nothing below the top level was opened.

NOMADIC-LABS-CRITICAL-20261124 is dated the same day as C:/E-RESCUE-20261124 and the pc-manager
transfer to minimax, which suggests a recovery event on 2026-11-24. That link is NOT VERIFIED.

## 2. QUALIFICATION of the rev 4 E: health correction

Rev 4 recorded that Get-Volume reports HealthStatus Healthy for E:, C:, L: and D:, and concluded
that the risk is capacity rather than media health. That conclusion is too strong. The Worker Mesh
records the opposite as operator-level fact:

- Company storagePolicy: E: remains a project/worktree volume with known health risk and must not
  become the control-plane source of truth.
- Assignment texts record E: Full Repair Needed, documented media errors, preserve failing E: data
  and stop on I/O errors, and do not read or map unhealthy E: model.

Get-Volume HealthStatus is a filesystem-level reading and does not clear recorded media errors.
The accurate statement is: filesystem health reads Healthy on all four volumes; the ledger records
media errors on E:; neither reading was cross-checked against SMART.

## 3. AIDE identity - operator statement and ledger record

The operator states that AIDE Sovereign Workbench was the original name of Covert Coder. The ledger
is consistent with that:

- Project aide-sovereign-workbench, path E:/aide-sovereign-workbench, owner deepseek, status PARKED.
- Its mission records: THIS LANE REMAINS PARKED AND MUTATION DENIED, and MiniMax portfolio custody
  only of frozen canonical Covert Coder workbench/PR baseline; do not mutate this parked root or
  protected b79d248 checkpoint.
- assignment.check with mode inspect returned ALLOWED, scope METADATA_ONLY, reason
  PROJECT_VISIBLE_WITH_OWNER_METADATA.

Consequence: the frozen canonical Covert Coder baseline has a protected checkpoint b79d248, and
aide-sovereign-workbench is a reference for Covert Coder, not a third product and not a tree to merge.

## 4. Worker Mesh state as read on 2026-12-03

- workerMeshVersion 0.3.2. Control plane database C:/NomadicLabs/control-plane/nomadic.db.
  Project registry C:/NomadicLabs/WorkerHarness/PROJECT_INDEX.json. Worker context
  C:/NomadicLabs/WorkerHarness/WORKER_CONTEXT.md. Ledger C:/NomadicLabs/WorkerHarness/mesh/team-state.json.
- Policy: humanFinalAuthority true, defaultMutation DENY_UNLESS_ASSIGNED, crossProjectAwareness
  METADATA_AND_CURATED_INSIGHTS_ONLY, promptDoesNotReassign true, noAutonomousAiReplyLoops true,
  onePrimaryBuilderPerRepo true, verifyRepoBeforeMutation true.
- Only minimax reports meshOnline true. glm-zcode, luna, deepseek, chatgpt, saul-codex, pulse-alpha,
  gemini-antigravity and dsh all report meshOnline false.
- minimax ACTIVE: pc-manager, covert-nightshift-integration, cipher-programmed-intelligence,
  nomadic-labs-cloudflare-preview, workstation-storage-cleanup. PARKED: project-overwatch,
  nomadic-creed-founding-unity, NomadicCreedGodotRPG.
- glm-zcode ACTIVE: covert-engine, covert-engine-lfm3-convergence, covert-engine-north-mini-code,
  covert-engine-r7-source, alaska-retreat-web, cipher-discord-bridge, dragon-rider-alagaesia.
- chatgpt holds exactly one assignment: sightline-sitka-creek-qa, ACTIVE.
- aide-sovereign-workbench is PARKED under deepseek; covert-engine-qwen35-4b-resident and
  covert-engine-qwen35-candidate are PARKED under luna; covert-engine-r1-vision is COMPLETED under luna.

## 5. Authority finding

assignment.check for C:/NomadicLabs/WorkerHarness with mode mutate returned DENIED, reason NOT_FOUND,
no matches. The harness is not a registered project, so the Mesh grants no authority over its own
control plane. Combined with promptDoesNotReassign true, an operator statement in chat does not by
itself move ownership; only a ledger write does. The sanctioned pattern is an operator script in
C:/NomadicLabs/WorkerHarness/mesh that backs up team-state.json and the SQLite database, verifies
hashes, writes both in one transaction, appends an audit line and emits a receipt. The most recent
example is operator-assign-covert-nightshift-to-minimax-20261130.mjs.

## 6. Operator statements of 2026-12-03 and their ledger conflicts

- ChatGPT has been removed by the operator. Its only assignment, sightline-sitka-creek-qa, is still
  ACTIVE in the ledger.
- The operator places minimax in control of the Worker Mesh. The ledger does not record this.
- Local model runs are authorised. The pc-manager assignment still forbids model or weight load.
- The cloud tier is to use MiniMax endpoints with the operator API key. The pc-manager assignment
  still forbids paid or subscription services and paid provider calls. The endpoint, the model ids
  and a spend ceiling are all unknown.
- The operator wants game work. The game lanes are held by saul-codex, glm-zcode, dsh and cipher, and
  several carry an operator game-development freeze dated 2026-11-06.

## 7. Not done / open

- No ledger write was performed. No operator script was executed.
- Nothing below the top level of E:, L:, C: or D: was opened.
- The top-level git inventory across the four drives is recorded separately in this session.
- Whether D: holds material that exists nowhere else is NOT VERIFIED.

## 8. ADDENDUM - the ledger write described as not done in section 7 was executed later the same day

Section 7 is preserved as written because it was true when measured. It is now false. The ledger
write was executed at 2026-12-03T16:49:56.243Z and is recorded in
docs/audit/2026-12-03-mesh-amendment-receipt.md. Two assignments changed (sightline-sitka-creek-qa
ACTIVE to PARKED; pc-manager mission amended, status unchanged), 33 assignments and the policy block
were preserved, and the result was verified in team-state.json, in the SQLite control plane and
through the live MCP assignment.check. The section 6 conflicts about ChatGPT removal, minimax Mesh
control and local model authorisation are therefore resolved in the ledger. The cloud tier and the
game lane remain unauthorised.

## 9. ADDENDUM - the project-registry root, and a correction to a claim made earlier today

An earlier statement in this session claimed the live Worker Mesh "resolves the C: index" on the
strength of two assignment.check probes (covert-engine-r7-source, tabletclaw). That claim was NOT
established by those probes: both projects have ACTIVE assignments in mesh/team-state.json, which is
byte-identical in both roots, so the Mesh could resolve them from the ledger alone. The claim is
withdrawn as proof. What IS established:

- E:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json lists 100 projects;
  C:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json lists 118; by path the E: set is a strict subset
  (0 E-only, 18 C-only).
- The Mesh server this client uses is C:\NomadicLabs\WorkerHarness\worker-mesh\server.mjs
  (opencode.jsonc), and section 4 above records the C: index as the project registry.
- The C: index maps the project name cipher-programmed-intelligence to
  C:\Users\Grey_\OneDrive\Documents\MiniMax\Cipher program weights\CipherProgrammedIntelligence,
  while the ledger mission for that project names C:\NomadicLabs\CipherProgrammedIntelligence. The
  index path is inside the operator's ABSOLUTE EXCLUSION, and that project is ACTIVE under minimax
  in the ledger - so a minimax-actor mutation there would have been ALLOWED by ownershipVerdict.

Operator decision 2026-12-03: Cipher's default harness root becomes C:\NomadicLabs\WorkerHarness, and
the exclusion is enforced in code at the assignment gate - registry, project resolution, every
capability tier and both raw and resolved targets - not only in worker discipline.

scripts/adopt-project.mjs still defaults to the E: root for its ledger WRITE. That is a separate
decision: the two ledgers are byte-identical today, and changing where a governance write lands was
not part of this approval.
