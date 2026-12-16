---
name: r7-role-battery-proof
description: Run and close a Cipher r7 executable role battery with exact model/placement identity, preserved failed attempts, sandboxed oracle evidence, non-accept dossier staging, and deterministic checkpoint reproduction.
---

# R7 role battery proof

Use only inside the Cipher Platform Harness Sync lane. The product repository is E:/pc-manager, the engine worktree is E:/covert-engine-gpu-placement, and planning evidence is E:/cipher-platform. This is a project-local procedure, not a globally registered skill.

## Non-negotiables

- Read AGENT_NOTES.md and decisions/DECISION_LOG.md before acting. Keep Cipher Platform separate from Covert Coder and never enter the separate Cipher program weights workspace.
- No gradient training, borrowed weights, model download, production restart, production model swap, or contact with production port 8741/state.
- Obtain fresh Worker Mesh/resource admission immediately before compilation, AppContainer execution, or inference. Run one heavy job at a time and release every lease.
- Pin the exact model SHA-256, artifact profile, environment key, battery digest, runtime/build identity and placement before the first case. The r7 endpoint must be loopback-only.
- Preserve every launch/battery failure as a separate record. Never rewrite a failed attempt, an UNPARSED outcome, a transport cap, or deliberate teardown into a model result.
- Authentication stays inside established product/token-file paths. Never open, print, hash, export or copy credential/token values. In particular, exclude the scratch home and home/state/engine-token from evidence reads, archives, checkpoints and deliverables.
- Stage only MEASURED/PENDING with accepted=false and acceptance_receipt=null unless Nomad separately performs the owner acceptance ceremony. A staged or PENDING role is never qualified or eligible for serving.

## Failing-first implementation gate

1. Keep the existing r7 bridge, placement-aware environment identity, role scorer and AppContainer oracle; extend them rather than building a parallel path.
2. Require focused contracts for the r7 bridge/CLI, placement identity, qualification aggregation, role scoring and Node-to-Rust AppContainer adapter before any real model run.
3. Build the canonical battery manifest and source fixture. Record the battery and case-set digests, scorer identity, immutable test bytes and permitted mutation target.
4. Copy the accepted dossier store byte-for-byte into an isolated run root. Verify the copied base revision and the source accepted revision independently. Never use the isolated copy to mutate the accepted store.

## Real-run gate

1. Measure RAM, GPU VRAM, disk and competing Godot work. Confirm the isolated endpoint is free and production 8741 will not be contacted.
2. Hash the model before launch. Start only the owned isolated r7 process with the approved placement and record its executable, PID, endpoint and full placement receipt.
3. Compare the live model path string and model digest with the pinned settings exactly. A ready engine with a different path representation is still an identity refusal; do not send a case.
4. Execute the predefined battery once per authorized attempt. Keep raw response text, finish reason, token counts and timings. Do not infer correctness from an intended edit or prose.
5. Let the oracle classify format, patch application and functional tests separately. PRE/POST results remain null when the patch grammar is invalid; no executable test pass may be claimed.
6. Archive the raw report and battery source by content hash, create the qualification bundle, and ingest without --accept. Recompute the staged revision ID independently and require current.json to remain at the accepted parent.
7. Hash the model after the case, stop only the verified owned PID, prove isolated and production ports closed, count remaining engine processes, and release the MODEL lease. Record deliberate Stop-Process teardown separately from battery status.

## Deterministic evidence closure

The completed exemplar is E:/pc-manager/artifacts/role-coding-v2-20261216T015826Z. Its outcome is UNPARSED/PATCH_INVALID, staged MEASURED/PENDING, not role-qualified.

Run the lightweight closure checks from the planning repository:

  Set-Location E:/cipher-platform
  node --check scripts/phase04-role-coding-v2-checkpoint.mjs
  node --test scripts/phase04-role-coding-v2-checkpoint.test.mjs
  node scripts/phase04-role-coding-v2-checkpoint.mjs
  node scripts/phase04-role-coding-v2-checkpoint.mjs --check

The generator independently verifies the raw report, source and archive hashes, aggregate, oracle outcome, accepted parent, isolated current pointer, non-accept staging, model immutability, teardown and preserved attempts. --check must reproduce both evidence/phase-04-role-coding-v2-checkpoint.json and evidence/phase-04-role-coding-v2-checkpoint.md byte-for-byte.

## Measured traps

- PowerShell HOME is a read-only automatic variable; do not assign it in the launch wrapper.
- A missing runtime DLL directory on PATH can fail before harness main with STATUS_DLL_NOT_FOUND; preserve that as an infrastructure attempt.
- The fail-closed bridge compares the exact configured model path string; forward slashes and backslashes are not silently normalized.
- finish_reason=stop proves transport completion, not patch validity or semantic correctness.
- Literal SEARCH:/REPLACE: text is not the required <<<<<<< search grammar. An intended min/max correction still has patch.applied=false and no test pass.
- One exploratory case cannot select a model, set a qualification threshold or justify promotion. A future format control needs unchanged weights, prompts and cases, baseline/intervention arms, and separate parse/apply/functional endpoints.

## Exit boundary

This procedure closes evidence, not Harness Sync. The next gate is permission/read-path and placement-aware serving from appropriately accepted measured revisions. The PENDING coding revision must remain ineligible. Product and engine commits require separate owner authorization; planning/evidence commits stay local and are never pushed.
