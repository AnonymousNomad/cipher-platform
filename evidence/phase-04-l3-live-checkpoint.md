# Phase 4 L3 live-observation checkpoint — 2026-12-16

Addressed to Nomad. Generated from evidence/l3-live-observation.json and the opened-source sweep; no result number is hand-entered.

## Verdict

L3 evidence loop: VERIFIED for one real isolated local mission and its on-disk longitudinal observation. Harness Sync remains INCOMPLETE because executable role qualification is still missing. The whole platform is not complete.

## Good — what survived measurement

- Real run harness-run-4e167224-2717-4837-aa94-73068432a925 completed through local:covert-engine with REAL_MODEL_RESULT.
- Exactly 1 read/local/ALLOW mission_manifest call completed; no file-mutating plan ran.
- Observation c8bc0a18aa4ed71117eff73491688d6ff852319460410ee2d57f476bb136b57d has a null first link and recomputes exactly.
- Run evidence and mission receipt hashes match: 8fa215eef1d1162ea75768c009b6216ae04dc3212d40aeeceb6b2237f9a88e9d.
- Outcome is COMPLETE; semantic correctness is NOT_EVALUATED and eligibility effect is NONE.
- Identity is explicitly NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED; all measured revision identifiers are null.
- Artifact bytes: 5335289696; SHA-256 before and after: f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc.
- Placement: Vulkan, ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, cpu_tensor=per_layer_token_embd.weight, no_swa_full=true.
- Both isolated ports are closed and the owned daemon exited. Both MODEL leases were separately released; resource inspection found zero active leases.
- Independent checkpoint audit checks passed: 22.

## Wrong — defects and limits preserved

- Attempt 1 failed before inference: the probe used acceptance instead of acceptance_criteria. The product route correctly refused it.
- Attempt 2 completed the real mission and wrote the observation, but the probe verifier wrongly assumed call.tool and identity UNBOUND. Actual product fields are tool_id and NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED.
- The evidence log preserves 2 failed live-attempt records. The later closure is a separate offline re-verification, not a rewritten live result and not another model run.
- This proves deterministic evidence creation and integrity, not semantic quality, coding competence, role qualification, or promotion.
- Probe scripts and the six L3 product files remain uncommitted. The full suite still has its previously recorded 68 known failures; this milestone did not rerun or change that baseline.

## Research verdict — opened sources only

- [Evaluating Large Language Models Trained on Code (arXiv:2107.03374)](https://arxiv.org/html/2107.03374v2) — HumanEval evaluates generated Python functional correctness automatically through unit tests, unlike match-based metrics that miss functionally equivalent programs.
  Implication: Require a sandboxed executable coding oracle for role qualification; plausible text or COMPLETE telemetry alone cannot establish coding correctness.
- [Let's Verify Step by Step (arXiv:2305.20050)](https://arxiv.org/html/2305.20050v1) — Outcome supervision evaluates final results and process supervision intermediate steps; process supervision outperformed outcome supervision on MATH, and correct answers can hide incorrect reasoning.
  Implication: Keep deterministic outcome, semantic correctness, and eligibility separate; require explicit oracle/gate evidence rather than deriving promotion from mission completion.

### Confirms the measurement

- The existing COMPLETE + semantic_correctness NOT_EVALUATED + eligibility_effect NONE separation avoids unsupported semantic or promotion inference.
- HumanEval supplies direct executable-evaluation precedent; the supervision paper provides analogous outcome/process support.

### Constrains the next step

- Use predeclared coding tasks with executable tests inside the existing sandbox.
- Record test evidence independently from mission outcome, then bind only measured qualification results to dossier revisions; eligibility remains unchanged until its explicit gate passes.

### Architecture relevance

- Preserve distinct evidence channels for deterministic mission outcome, oracle-derived semantic correctness, and promotion eligibility.
- These sources do not justify weight changes, process-reward training, or borrowing either paper's models.

### Literature silence

- Neither source establishes Cipher-specific role thresholds, validates the existing sandbox, evaluates longitudinal missions, or prescribes dossier/promotion mechanics.
- HumanEval concerns standalone Python functions; Let's Verify Step by Step concerns MATH reward-model supervision, so transfer to mission governance is inference, not published validation.

## Procedure and documentation map

- Project-local skill written: skills/l3-live-observation-proof/SKILL.md. No global skill or live-catalog entry was added.
- Probe: E:/pc-manager/scripts/prove-l3-live.mjs; SHA-256 5ad274f9d2fb42ac07d62b91a43aff17bc05748972431919b2466689fb59e861.
- Probe contract: E:/pc-manager/scripts/prove-l3-live.test.mjs; SHA-256 f43f13b9745d68d9fff16610695a74f9d6df4a4058a42c0d131a487ac223ed35.
- Machine evidence: evidence/l3-live-observation.json, including both failed attempts and the separate closure.
- Human attempt log: evidence/phase-04-l3-live-proof.md.
- Measured brief amendment: phases/phase-04-l3-live-proof.md.
- Opened-source record: evidence/phase-04-l3-role-gate-literature.json.

## Architecture verdict

RETAIN the existing harness architecture for this evidence milestone. The real mission produced the observation through the current local route and receipt seam; only probe assumptions needed correction. This is right for Nomad and the existing implementation on this machine because it preserves working evidence and avoids a replacement rewrite.

The case against blind retention is concrete: Harness Sync role_run still cannot serve r7 Gemma through the accepted runtime bridge. Change only that bridge and the executable role-battery path next; do not rewrite the working L3 store or claim the current architecture is finished.

No weight work was done. Sparsity, gradient training, constructed-weight attribution and accelerator-instruction questions are NOT_APPLICABLE to this software-evidence milestone and remain unchanged.

The next ladder gate is executable role qualification bound to measured revisions. Falsifiers: the canonical battery cannot execute through accepted r7; placement identities disagree; role aggregation/scorer binding fails; or coding repair cannot execute inside the existing AppContainer boundary. Any falsifier leaves the gate closed and requires an honest refusal where the sandbox is unavailable.

## Ordered next steps

1. Build the fail-closed r7 runtime bridge with pinned model, build, runtime and placement identity.
2. Make environment keys placement-consistent across role producer, builder and ledger.
3. Correct role aggregation and role-scorer binding; capped output becomes unparsed, never correct.
4. Execute the coding oracle through the existing AppContainer boundary, or record an honest refusal without running unisolated code.
5. Stage only MEASURED/PENDING evidence. Owner acceptance remains a separate ceremony; D109 remains a baseline, not a qualification bundle.

First action: inspect the current role_run boundary and write the smallest failing r7 bridge contract before implementation.
