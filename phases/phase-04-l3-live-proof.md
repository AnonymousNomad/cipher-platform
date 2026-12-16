# Phase 4 — L3 live observation proof

> Isolated acceptance measurement for the ORIGINAL whole Cipher Platform goal.
> No DEEP RESIDENT, production restart, model swap, download or Covert Coder work.

**Goal:** one real local mission through the product's real local route produces one valid L3 observation on disk, with exact model identity and preserved receipt hashes.

**Constraints:**
- Accepted E4B/r7 only: E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf, SHA-256 f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc.
- Isolated scratch CIPHER_HOME and isolated daemon/engine ports; never touch production 8741 or its state.
- Placement: Vulkan, ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, cpu_tensor=per_layer_token_embd.weight, no_swa_full=true.
- No writes outside the scratch home and the named evidence files. No model download, credential value output, production restart, model swap or product commit.
- MODEL lease is supplied by the controller; the worker must use it and leave no daemon, engine, listener or lease behind.

### Task 2: live mission and observation verification

**Files:**
- Create: scripts/prove-l3-live.mjs
- Create: E:/cipher-platform/evidence/l3-live-observation.json (generated report)
- Create: E:/cipher-platform/evidence/phase-04-l3-live-proof.md (human record)

**Required proof:**
1. Preflight ports and accepted model identity; start only the isolated product daemon and its accepted r7 engine using the established phase-03 launch pattern.
2. Use the product's real operator session and CSRF flow to POST /api/local/mission with model=cipher, objective="State the mission manifest", and acceptance_criteria ["the manifest names the objective"]. Use the real local provider and no file-mutating plan.
3. Require mission success and exact artifact identity. The mission must run the real engine, not a fixture provider.
4. Read the scratch-home state/longitudinal/observations.jsonl. Require exactly one observation for the run_id, source=real-mission, outcome COMPLETE, semantic_correctness=NOT_EVALUATED, eligibility_effect=NONE, correct requested/executing model ids and model_result=REAL_MODEL_RESULT. For an unconfigured scratch dossier require identity NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED and null measured revision identifiers.
5. Verify the observation id, chain, identity projection and no credential-shaped content. Preserve the mission receipt's evidence_sha256 and match it to run_evidence_sha256.
6. Verify the original artifact SHA-256 before and after, then stop the isolated daemon/engine, prove ports closed and release the supplied lease. Report any failure without converting it into a pass.

**Report:** scripts/prove-l3-live.mjs plus generated evidence/l3-live-observation.json and human evidence/phase-04-l3-live-proof.md. Include exact commands, ports, model identity, mission result, observation id, receipt hashes, teardown and all failures. No product source change or commit.

### Measured amendment — 2026-12-16

The original draft said acceptance and ALL_CALLS_COMPLETE. Attempt 1 proved the route rejects that request alias with ACCEPTANCE_CRITERIA_REQUIRED; the real route field is acceptance_criteria. Attempt 2 completed the real mission and wrote an observation, while the probe verifier wrongly assumed call.tool and identity UNBOUND. Raw product evidence uses call.tool_id and NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED; the accepted scorer vocabulary is COMPLETE. These corrections follow the product contract and raw evidence; they do not weaken mission, artifact, chain, receipt, semantic-limit or teardown requirements. Attempt records remain unchanged, and a separate stored-evidence closure records the corrected verification.
