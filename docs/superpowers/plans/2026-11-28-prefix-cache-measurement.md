# Prefix Cache Measurement Plan

> **For agentic workers:** execute inline with a granted MODEL lease, one engine at a time, on isolated ports only.

**Goal:** Establish the real prefix-reuse behavior of the current R7 and preserved state-store engine, including whether a growing conversation can reuse its prefix.

**Architecture:** Run the exact LFM2 2.6B distill artifact on the certified R7 and the preserved thinking-tree build. Send two identical requests, then append an assistant reply and a new user turn. Record the actual state block, usage, wall time, build identity, and cleanup. R7 is the disabled negative control; the state-store build tests identical-turn and growing-suffix reuse.

## Global Constraints

- Production `8741`, `8788`, and `E:\CipherHome` are untouched. Isolated ports are `8797` and `8798`, with fresh scratch homes on healthy L:.
- One granted MODEL lease and one engine at a time. Release only after owned processes are stopped and ports are closed.
- Use only request fields accepted by both builds: `messages` and `max_tokens`. No `temperature`, custom probe header, or unsupported sampler fields.
- Do not print/store the bearer token. Logs and reports contain no credentials.
- Do not call the 96.9% result an R7 hit rate or a general multi-turn hit rate. Every conclusion names its build, model, placement, and prompt shape.
- No production model/provider switch, download, engine-source edit, or commit.

## Measurement matrix

1. **R7 disabled control:** no `--state-store`; expect `enabled:false`, `COLD_PATH`, `reused_tokens:0` on every turn.
2. **Thinking-tree state-store enabled:** `--state-store <scratch>/state --state-min-prompt-tokens 64`; identical turn 2 should prove whether restoration works.
3. **Growing suffix:** append the prior assistant reply and a new user message. If reused tokens are zero, whole-prompt identity is confirmed; if positive, prefix reuse is confirmed and measured.

## Harness requirements

- `scripts/verify-prefix-cache-live.mjs` exports `buildChatBody`, `summarizeTurn`, `analyzeBuild`, and starts only with a lease file whose `granted:true` and `lease_id` are present.
- `tests/prefix-cache-probe.test.mjs` verifies the exact request shape, state extraction, and whole-prompt-vs-prefix classification using synthetic responses.
- Readiness uses bounded polling up to 360 seconds. Failure includes the sanitized log tail and never becomes a pass.
- Shutdown targets only the owned child. Verify both isolated ports close before releasing the lease.
- Report is written to `artifacts/prefix-cache-measurement-<timestamp>.json` with `verdict`, per-build turns, analysis, cleanup, and lease metadata (non-secret only).

## Acceptance

The run produces one report for both builds or an honest failure with no surviving engine. The report answers: does R7 reuse anything, does the state-store build restore identical turns, and does it reuse a growing conversation prefix? Any optimization after this measurement requires a new plan and RED-before/GREEN-after evidence.
