# Phase 4 role-coding-v2 real-battery checkpoint — 2026-12-16

Addressed to Nomad. Generated from the raw r7 report, qualification bundle, isolated staging store, completion receipt and opened literature; result numbers are not hand-entered.

## Verdict

The real E4B/r7 result is UNPARSED / PATCH_INVALID and is staged MEASURED/PENDING, accepted=false. It is not role-qualified and establishes neither general coding capability nor general incapability. Harness Sync and the whole platform remain incomplete.

## Good — what survived measurement

- Exact model SHA-256: f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc; unchanged before and after the case.
- Artifact profile: 797fed830f2cab30de28a4bf36b3d98b7590ead0b8b0651506e9b7bc17928d78.
- Environment key: 95d64c7dc3ff9c80245af3cceea7a608f87355ac2eb3699e674ae1bf266147a7.
- Battery digest: 1238d02ac11da50fb523340af0040831336f2e1a03d2226e370b3e4c92d52820; exactly one repair_clamp case.
- Runtime identity and placement were verified before the case: loopback-only r7, Vulkan, ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, pinned cpu_tensor and no_swa_full=true.
- The answer completed without a cap: 58 completion tokens, 146 prompt tokens, 26.26 tokens/s reported by r7.
- The oracle refused the patch and applied nothing. Qualification aggregate: correct=0, unparsed=1, total=1.
- Both evidence references match their source bytes and immutable archived copies.
- Staged revision 94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306 recomputes exactly and has accepted parent 0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d.
- current.json remains at the accepted D91 base; the new role entry is MEASURED/PENDING with acceptance_receipt=null.
- Independent read-only audit: PASS with zero discrepancies; deterministic verifier checks: 104.
- The owned engine was stopped, ports 8794/8741 have zero listeners in the completion receipt, no covert-engine process remains, and the MODEL lease was released.

## Wrong — defects, failed attempts and limits preserved

- The model output was literal SEARCH:/REPLACE: syntax, not the required <<<<<<< search marker grammar. The intended min/max correction in prose does not count as a patch or a test pass.
- Oracle outcome: PATCH_INVALID; patch.applied=false; pre/post-fix results are null. No executable repair verification succeeded.
- Launch attempt 1 failed before engine start because PowerShell HOME is a read-only automatic variable.
- Battery attempt 1 failed before harness main with STATUS_DLL_NOT_FOUND because the recorded ref-probe DLL directory was absent from PATH.
- Launch attempt 2 reached READY but used backslashes in the model path while pinned settings use forward slashes; pre-case identity verification correctly refused it.
- The successful battery used the corrected launch environment and exact settings path. Earlier failed attempts remain separate records, not rewritten passes.
- One UNPARSED case is exploratory evidence only. It cannot set a role threshold or support a promotion decision.
- Teardown and model immutability are recorded and independently hash/record audited; the independent reviewer did not rerun inference or witness live teardown.

## Research verdict — opened sources only

- [Grammar-Constrained Decoding for Structured NLP Tasks without Finetuning (arXiv:2305.13971)](https://arxiv.org/abs/2305.13971) — Grammar-constrained decoding can guarantee structured outputs without finetuning; the experiments concern structured NLP, not coding-repair qualification.
  Implication: Keep weights fixed and measure exact SEARCH/REPLACE contract compliance separately from semantic repair.
- [Measuring Coding Challenge Competence With APPS (arXiv:2105.09938)](https://arxiv.org/abs/2105.09938) — APPS evaluates generated Python with tests across 10,000 problems and distinguishes syntax errors from test-case passing.
  Implication: Track format validity, patch applicability and functional outcomes separately; format success alone is not coding competence.
- [SWE-bench: Can Language Models Resolve Real-World GitHub Issues? (arXiv:2310.06770)](https://arxiv.org/abs/2310.06770) — SWE-bench evaluates edits on 2,294 real GitHub issues across 12 repositories using execution environments and long contexts.
  Implication: One executable prompt cannot represent repair capability; use a predefined case set before any qualification claim.

### Confirms the measurement

- A complete, uncapped answer can still fail its exact executable contract; format and semantic outcomes must remain separate.

### Constrains the next step

- Use an exploratory, pre-registered, weights-frozen format/oracle control with separate parse, apply and functional-test endpoints. Do not treat a later format success as qualification.

### Architecture relevance

- Retain the existing r7 bridge and AppContainer oracle. Any constrained-format intervention belongs at the input/output contract layer and requires its own measured control, not weight work.

### Literature silence

- The sources do not test E4B/r7, AppContainer or this patch grammar; they give no local sample size, acceptance threshold, latency or semantic-preservation guarantee.
- They do not prescribe pre-registration or this precise milestone; that is a programme-design inference.

### Discovery-only provenance

- Search snippets were discovery-only. arXiv abstract pages were opened. HTML/ar5iv full-text attempts returned only figure alt text and are not relied on.

## Procedure and documentation map

- Project-local procedure: skills/r7-role-battery-proof/SKILL.md. No global skill or live-catalog entry was added.
- Deterministic verifier/generator: scripts/phase04-role-coding-v2-checkpoint.mjs.
- Failing-first and tamper contracts: scripts/phase04-role-coding-v2-checkpoint.test.mjs.
- Raw real-run evidence: E:/pc-manager/artifacts/role-coding-v2-20261216T015826Z.
- Opened-literature record: evidence/phase-04-role-coding-v2-literature.json.
- Machine checkpoint: evidence/phase-04-role-coding-v2-checkpoint.json.
- Independent review task: bg_c527232d-1b33-42a1-8dc5-c7d5d202ce7c; PASS, read-only, no inference or ingest.

## Architecture verdict

RETAIN the existing r7 bridge and AppContainer oracle. The real request, identity verification, scoring, archive and non-accept ingest worked. The observed defect is the model output failing the declared grammar, not evidence for replacing the harness, runtime or weights.

This recommendation is right for Nomad and the existing implementation because it preserves the working evidence path and the fail-closed boundary. The tradeoff is that the harness still cannot infer semantic competence from a format-only failure, and a future format intervention may improve parseability without improving repair correctness.

Sparsity and constructed-weight attribution are NOT_APPLICABLE to this software-evidence milestone. No weight work occurred. The GTX 1060 is Pascal compute 6.1 and has no 2:4 structured-sparsity acceleration; sparsity is not doing work here.

The next ladder gate is Harness Sync serving from appropriately accepted measured revisions. Falsifiers: a PENDING or unmeasured entry is served as qualified, role identity differs at read time, or adapter behaviour does not change with dossier evidence.

## Ordered next steps

1. Finish the remaining Harness Sync permission/read-path and placement-aware serving contracts; do not serve this PENDING coding entry as qualified.
2. Keep revision 94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306 unaccepted unless Nomad separately chooses the owner ceremony.
3. Only after Harness Sync closure, if an exploratory format control is authorised, pre-register unchanged weights, prompts and cases with baseline/intervention arms and separate parse/apply/functional endpoints.
4. Continue the ordered whole-platform phases after Harness Sync; do not substitute another model battery for the unfinished harness, memory, cloud, client, environment, LIVE and integration gates.

First action: Finish the remaining Harness Sync permission/read-path and placement-aware serving contracts; do not serve this PENDING coding entry as qualified.
