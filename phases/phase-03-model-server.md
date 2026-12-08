# Phase 3 — Model server

**Status: AUTHORISED by the owner on 2026-12-07. Entry gate MET - r7 is serving and the interim contract is `contracts/interim-r7-contract.md`, confirmed against the live binary.**

## Purpose

Make the platform its own always-on **server** that hosts the models, so that thin clients only
connect to it. This is the shape the owner asked for: the platform is the host, not a wrapper around
somebody else's runtime.

## Entry gate

Either Phase 2's exit gate is met, **or** r7 is serving with a documented interim contract that says
exactly what the server does and does not do. The second path is legitimate and honest — r7 is
certified and it works — but it must be written down rather than assumed.

**Path taken: the second.** r7 is serving again as of 2026-12-07 and the contract is
`contracts/interim-r7-contract.md`, confirmed against the live binary on 2026-12-07.

**Two findings from that confirmation change this phase's work items:**

- r7 reports `reused_tokens: 0` and `COLD_PATH` on every reply while demonstrably reusing the
  context (the same 16-token prompt prefills in 13-17 ms; a different 16-token prompt takes 207 ms).
  Work item 3 must therefore measure reuse in the platform and never take r7's count as truth.
- A cold start costs 139-244 s, not the certified 4.1 s, and no API resets the context. Work item 4's
  slot persistence cannot be a restore, and any scored run on r7 needs a fresh engine process.

## Work items

1. **Streaming completions API**, with the resolved device and the placement plan in `/v1/system`.
2. **One warm slot plus an explicit probe slot.** No general-purpose batch scheduler, and continuous
   batching **off** for the session. See `research/q03`.
3. **Telemetry on every turn**: TTFT measured from the start of the request, tokens/s, token counts,
   exit codes, receipt id, and the reused-token count. This is gap **G13**.
4. **Slot persistence across a client restart**, so a restart does not cost a full prefill — and a
   report when the slot could not be restored.
5. **Loopback plus token auth**, which the S1 daemon already has. Do not rebuild it.
6. **A loud device report.** If the resolved device is CPU while a GPU was requested, refuse.

## Exit gate

**A client killed and restarted mid-session loses no receipt**, and the warm slot is either restored
or its loss is reported. Both halves must be shown; a restart that silently re-prefills is a failure.

## What not to do

- Do not enable continuous batching for the warm session. It changes the determinism contract.
- Do not let a probe evict the warm slot.
- Do not report READY without naming the device that was actually used.
- Do not treat the S1 daemon's read-only API v0 as a completions API. It is not one.

## Risks

- **A known unknown, from r7's own record:** `CERTIFICATION.json` `known_limits` states that the
  daemon chat path (`POST /api/chat`) has **not** been exercised against the r7 build — only the
  engine's own `/v1/chat` has. Treating that as proven would be a false receipt.
- r7 has no `backend_policy` and therefore no `env_key` (see `research/q09`), so the server cannot
  describe itself to the dossier until Phase 4's identity work lands.

## Skills used

`per-turn-instrumentation`, `resumable-sessions`, `two-tier-compute-placement`,
`claim-and-evidence-discipline`
