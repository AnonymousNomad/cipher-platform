# Worker Mesh amendment receipt - 2026-12-03

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code).
Status: EXECUTED and VERIFIED in both stores and through the live MCP server.
Label: VERIFIED for the ledger write. The local-model authorisation it records is NOT YET EXERCISED.

## 1. What was executed

One command, run only after a no-mutation preflight on the same inputs returned
PREFLIGHT_OK_NO_MUTATION with a matching state hash:

    node C:/NomadicLabs/WorkerHarness/mesh/operator-amend-assignment.mjs C:/NomadicLabs/WorkerHarness/mesh/operator-minimax-mesh-control-20261203.json --execute

Outcome: AMENDMENT_VERIFIED_IN_JSON_AND_SQLITE at 2026-12-03T16:49:56.243Z.
Source recorded in the ledger: operator-explicit-20261203-minimax-mesh-control.

## 2. Authority basis, stated honestly

The operator instructed this session to change the Worker Mesh. That instruction is the authority used.

The Mesh cannot authorise work on its own control plane: assignment.check for
C:/NomadicLabs/WorkerHarness with mode mutate returns DENIED, reason NOT_FOUND, because the harness
is not a registered project. With promptDoesNotReassign true, a chat statement alone does not move
ownership. The amendment therefore used the only sanctioned mechanism - an operator script writing
team-state.json and the SQLite control plane in one transaction - and it used the existing schema only.

## 3. Exactly what changed

| Item | Before | After |
|---|---|---|
| sightline-sitka-creek-qa (owner chatgpt) | ACTIVE | PARKED |
| pc-manager (owner minimax) | ACTIVE | ACTIVE, mission amended |
| worker role text: chatgpt | no removal notice | removal notice appended |
| worker role text: minimax | no Mesh-control notice | Mesh-control notice appended |

- assignmentsChanged 2, otherAssignmentsPreserved 33, policyBlockPreserved true.
- No owner was transferred. No other worker's project was touched.

## 4. What was NOT authorised and NOT done

- No code mutation, no production or model action, no server restart, no MCP tool added.
- The cloud tier is NOT authorised: endpoint, model ids and spend ceiling are undecided, and the
  assignment plus the operator's standing rule forbid paid calls.
- The game lane is NOT authorised: unnamed, held by other workers, several lanes under the
  2026-11-06 operator game-development freeze.
- The Mesh schema has no worker status for "removed", so ChatGPT's removal is recorded in role text
  and by parking its only assignment. It is not a deletion and no worker record was erased.

## 5. Evidence

- Ledger before: e7bb33ef5f74d589b94867c5eaaca0f5d394b999316f062f4cd43010236f666c (82,101 bytes)
- Ledger after: b0d941418f93c8fc55b94a1624215c45eb4cf66fba6af79cd063d5113c79a28d (83,904 bytes)
- State backup: operator-amend-2026-12-03T16-49-56-243Z.state.bak, SHA256 equal to the before hash
- DB backup: operator-amend-2026-12-03T16-49-56-243Z.db.bak,
  SHA256 d0fae5c9ae694d74dcd026ac54a70c0eb9a50e1ac1f5bd3b73a36f1b17abdf3e
- Receipt: C:/NomadicLabs/WorkerHarness/mesh/operator-amend-2026-12-03T16-49-56-243Z.receipt.json
- Audit ids: ca6c22aa-dcb6-42e5-9f00-13b09bc0132e, b28390aa-24d1-4005-b747-d0e1585ec187
- Live MCP verification after the write:
  - assignment.check(pc-manager, mutate, local model load and run) returned ALLOWED,
    ACTIVE_ASSIGNMENT_MATCH, with the 2026-12-03 directive present in the mission text.
  - assignment.check(sightline-sitka-creek-qa, mutate) returned DENIED, ASSIGNMENT_PARKED.

## 6. Consequence for the rebuild sequence

Stage 1 was blocked because the pc-manager assignment forbade model or weight load. That clause is
now superseded for this project only. Local model load and run are authorised for weights already
present on this machine. Nothing has been loaded yet: NOT_TESTED.
