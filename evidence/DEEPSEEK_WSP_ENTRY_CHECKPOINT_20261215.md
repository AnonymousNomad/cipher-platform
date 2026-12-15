# D109 → DeepSeek WSP entry checkpoint

**Created:** 2026-12-15T13:19:06.481Z
**Status:** SAVED / RESUMABLE
**Goal:** tg_tg6ew1p33vmxeph0k1

## Exact resume point

D109 is the active E4B resident role-baseline deliverable. D108 is complete at b436a8e1356b54e897cb677720164b10bc9490b3. DeepSeek WSP is PARKED_DISCUSSION_ONLY: no artifact acquisition, weight edit, gradient training, research-repository modification or research-session contact has occurred.

## Good and wrong

- GOOD: D108 isolated device-selection revision b436a8e1356b54e897cb677720164b10bc9490b3 is committed and independently reviewed PASS
- GOOD: D109 identical post-restart E4B probe reached PASS_PLACEMENT_PROBE with exact model identity and four answered prompts
- GOOD: The earlier failed D109 control is preserved separately rather than generalized into a model defect
- GOOD: All model/compile leases are released and no selected engine/listener remains
- WRONG / UNVERIFIED: The first D109 run failed before READY with 0xC0000409 / GGML_ASSERT(ctx->mem_buffer != NULL); its root cause is not established
- WRONG / UNVERIFIED: D109 AGENT reached its 384-token cap before complete verification; role qualification is not established
- WRONG / UNVERIFIED: D108 HauhauCS hybrid-10 is NOT_ROLE_QUALIFIED and NOT_OPERATIONALLY_ACCEPTED after free RAM fell below 1 GiB
- WRONG / UNVERIFIED: No DeepSeek-Coder-V2-Lite artifact, WSP edit, renderer bridge or qualification exists

## D109 measured state

- Placement: Vulkan ngl=99, ctx=8192, threads=8, batch=256, ubatch=128, host-pinned per_layer_token_embd.weight, --no-swa-full.
- Verdict: PASS_PLACEMENT_PROBE; READY after 65465 ms; reported load 59758 ms; identity_match=true.
- Roles: 4/4 answered; 4/4 static checks passed; capped=AGENT; executable repair verification=0; role qualification=false.
- Failed control: FAIL_PLACEMENT_PROBE with 0xC0000409 / GGML_ASSERT(ctx->mem_buffer != NULL), zero turns and port_closed_after=true. Its cause is NOT established.
- Resources at READY: {"ram":{"total_gb":15.92,"free_gb":5.59},"vram":{"used_mib":3652,"total_mib":6144,"util_pct":4}}; after: {"ram":{"total_gb":15.92,"free_gb":5.75},"vram":{"used_mib":3673,"total_mib":6144,"util_pct":94}}.

## Frozen evidence map

| Evidence | SHA-256 |
|---|---|
| d109_success: E:/pc-manager/artifacts/placement-series-2026-12-15T12-25-28-532Z.json | 8b720ded009d334da8396687127aded3b94fa64717a2fcb4b7f55ddb3bc3e490 |
| d109_failure: E:/pc-manager/artifacts/placement-series-2026-12-15T11-36-19-428Z.json | 7f12fa826a2bf841c160a6994a53fa8692a75f156597e67bfc1564646c328594 |
| d109_replies: E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/report.json | d0436a495bfee23776157f992c1bd1628b7a4dea348e5881d1540bdedc6ad625 |
| d109_engine_log: E:/pc-manager/artifacts/placement-e4b-resident-role-8192-2026-12-15T12-25-30-117Z/engine-raw.log | 2ec6852cd7b2d8388580e0adc776426a9d1ff610b484ef938ad55e5f23e07c13 |
| d109_spec: E:/pc-manager/artifacts/d109-e4b-role-baseline-series.json | 9957fa387ef4a3b500390051654dcf2b51c50d51a3afc6a593ff0939dda9fcae |
| d109_probe: E:/pc-manager/artifacts/d109-probe-model-placements-full-log.mjs | be49e390770d9692790e01a50ea7ab778facc32de7db75da90106137678a7d14 |
| d108_record: E:/cipher-platform/evidence/phase-03-d108-gpu-placement.md | 4e8fe6f34cdcb691d3f537df5cab0fb47e04ac43cbea1b2f7b6f4ac1c5583e44 |
| d108_baseline: E:/cipher-platform/evidence/d108-hauhaucs-baseline.json | 6d82c1ec64cb794ceed221ff89b37d1479b0f9c33b08f0e0dccfaf31978765e3 |

The machine-readable custody record is evidence/d109-resume-checkpoint.json. It includes every repository status list, role reply hash, resource observation and next action.

## Repository custody

- planning: E:/cipher-platform @ e0bcaff8ddac806eed0427ccfdc2a8d2fed7dfdf; dirty/untracked entries=99
- product: E:/pc-manager @ 9e421978aac5173b411c0a5a782b309c725e50a7; dirty/untracked entries=19
- isolated_engine: E:/covert-engine-gpu-placement @ b436a8e1356b54e897cb677720164b10bc9490b3; dirty/untracked entries=0
- original_engine: E:/covert-engine @ 59b3f76b75d9849e9edd706ca092255375df4712; dirty/untracked entries=17
- research: C:/Users/Grey_/OneDrive/Documents/MiniMax/Cipher program weights/CipherProgrammedIntelligence @ 19a12f3c88d49b8953f3f159e659faced5feb37f; dirty/untracked entries=0; remotes=0

Pre-existing phase-10 install WIP and every raw generated log remain untouched and unstaged. The original dirty E:/covert-engine lanes are not reset or bundled. The separate research repository and its current WIP are read-only.

## Research and architecture verdict

Bounded constructed circuits and first-party certificate/control methods are demonstrated. Open-ended language and Developer’s Way judgement are not. DeepSeek WSP must begin as a separate owner-directed, frozen-baseline experiment, not as momentum from D109.

- Use sparsity for attribution and verifiability, not assumed speed on the GTX 1060 (compute capability 6.1).
- A weight edit must beat its unedited, prompt-only, mechanical/scrambled-direction and plain-harness controls on held-out evidence without coding-regression or universal refusal.
- No new global skill was added; this generator and checkpoint preserve the procedure under the owner’s live-catalog rule.

Useful first-party research: CERT-1 certifies one exact construction on 2,400 points but fails the cost axis; CAP-1 is a plain-code tie and not a capability; open-domain language and engineering judgement remain unproven.

## Return instructions

1. Return to this checkpoint and read E:/cipher-platform/AGENT_NOTES.md and decisions/DECISION_LOG.md first.
2. Classify and preserve D109 as a measured E4B baseline with the failed control and AGENT cap; do not call it role qualification.
3. Only in a separate owner-directed DeepSeek WSP lane: freeze the exact artifact, preregister uncertainty/correction/coding-retention batteries and controls before any analytic edit.
4. Never edit the original model in place, never use gradients, and leave weights unchanged if validation does not earn an edit.
