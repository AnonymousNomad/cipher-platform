---
name: l3-live-observation-proof
description: Prove one Cipher local mission wrote a valid longitudinal observation, preserve failed attempts, and close by stored-evidence re-verification when only the probe verifier was wrong.
---

# L3 live observation proof

Use only inside the Cipher Platform Harness Sync lane. The product repository is E:/pc-manager; planning evidence is E:/cipher-platform. This is a project-local procedure, not a globally registered skill.

## Non-negotiables

- Use the accepted local artifact and runtime named by the phase brief. Never swap models, download artifacts, restart production, or touch production port 8741/state.
- Obtain a fresh MODEL lease immediately before inference. Use isolated CIPHER_HOME and ports 8772/8793. Release the lease when the attempt exits and prove both ports closed.
- Credentials are never printed, stored in evidence, hashed, or exported. Use the product's real session internally; evidence records only the CSRF refusal status and error name.
- Do not modify the six L3 product files for probe-only corrections. Do not commit product files without explicit owner approval.
- Preserve every attempt. A lost task handle is not a result; inspect the real evidence file, processes, ports, and lease before deciding whether to rerun.

## Live procedure

1. Read AGENT_NOTES.md and DECISION_LOG.md, the live brief, repository state, and Worker Mesh authority. Confirm no active heavy lease and free the isolated ports.
2. Run the probe contract tests. They must include the real route request field acceptance_criteria, the raw run call field tool_id, and explicit non-measured identity semantics.
3. Verify model SHA-256 before launch. Start only scripts/prove-l3-live.mjs under the admitted lease:

   Set-Location E:/pc-manager
   node scripts/prove-l3-live.mjs --lease-id <MODEL_LEASE_ID>

4. The probe uses the real operator cookie/CSRF flow, proves a missing-CSRF request gets 403 CSRF_REQUIRED, then posts model=cipher, objective=State the mission manifest, and acceptance_criteria=[the manifest names the objective].
5. Require mission COMPLETE and REAL_MODEL_RESULT through local:covert-engine. The only permitted tool plan is mission_manifest with capability_class=read, execution=local, policy_decision=ALLOW, and ok=true.
6. Read state/longitudinal/observations.jsonl under the scratch home. Require exactly one observation for the run: source=real-mission, outcome.class=COMPLETE, semantic_correctness=NOT_EVALUATED, eligibility_effect=NONE, requested/executing model cipher.
7. Recompute the canonical observation id and run evidence hash. Match receipt.evidence_sha256 to observation.run_evidence_sha256. For an unconfigured dossier require identity.state=NOT_MEASURED, reason=DOSSIER_BINARY_NOT_CONFIGURED, and all measured revision ids null.
8. Verify artifact SHA-256 after the mission, stop through the isolated CIPHER_HOME, prove both ports closed and the owned daemon exited, then release the MODEL lease.

## Stored-evidence closure

If a real mission and observation succeeded but the probe verifier alone used the wrong schema, do not rerun the model and do not rewrite the failed attempt. Correct the verifier test-first, then run:

  Set-Location E:/pc-manager
  node scripts/prove-l3-live.mjs --reverify-home <PRESERVED_SCRATCH_HOME>

This adds a separate closure while leaving the original failed attempts unchanged. The closure is valid only when the original attempt proves exact before/after model identity and teardown, current ports are closed, and the real receipt/observation pass every check.

## Measured traps

- acceptance is rejected by the real route; acceptance_criteria is required.
- Raw harness calls name the tool tool_id, not tool.
- An unconfigured dossier yields NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED, not a fabricated measured revision.
- The accepted outcome vocabulary is COMPLETE, not the older ALL_CALLS_COMPLETE label.
- A mission may be COMPLETE while semantic correctness remains NOT_EVALUATED. This procedure never establishes role qualification or promotion.
