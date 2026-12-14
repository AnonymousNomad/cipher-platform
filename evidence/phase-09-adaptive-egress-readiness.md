# Phase 9 — adaptive-egress readiness and declined audit renewal

Date: 2026-12-13. Status: TESTED instrumentation; adaptive no-network verdict remains **NOT VERIFIED**.

## Evidence boundary

The unresolved adaptive file-seam run is `phase-09-wake-listener-wake.json`, started
`2026-12-12T05:57:14.528Z`, with `security_audit_requested: false`. Its CAPTURE stage reports
`source_end`, duration `3.17325 s`, and the adaptive `max_s: 8 / silence_ms: 900` settings. Its
analysis leaves external route `2603:1030:807:3::1f` unresolved as ETW context. The candidate owner
is not accepted because source and destination addresses do not establish requester ownership.

The approved Security-audited run was a different, earlier measurement started at
`2026-12-12T02:33:54.8426500Z`. It does not supply requester evidence for the later adaptive run.
The older `v4` `resolved-by-exact-source-and-destination` analysis is not used; D79 and the strict
analysis reject that attribution rule.

Artifact SHA-256:

- adaptive run: `0d8feca215e8d143c3cbfafc18887c67820044983cebf8da0c349d0c78c71016`
- adaptive analysis: `e8a8bc8fd9de2000f3a8c1259864a4fe329f766a6f0cf164055fc272cdde4e87`
- earlier audit wrapper receipt: `774a8870645193c397455725870f155f5b9b78ba448fe86f4cf532a64716ada5`

## Instrument verification

- Existing adaptive and spoken-turn contracts: **11/11 passed**. Raw local logs:
  `phase-09-adaptive-preflight-contracts.log` and `.stderr.log`.
- `phase09-with-requester-audit.ps1` now binds optional `RunRecord` and `ReceiptPath` parameters,
  passes `RunRecord` to the real wake runner, and records the derived `-egress.json` path. Existing
  defaults are unchanged.
- New isolated routing contract: red on the missing parameter, then **1/1 passed** with host commands
  mocked. It proves explicit run/receipt routing and a restore receipt without enabling auditing,
  reading real Security events, starting an engine or opening a microphone.
- The first unguarded red test ignored the unbound parameters and wrote a mock receipt to the default
  path. The historical receipt was restored from its clean committed version; a guarded red rerun and
  the green run both confirmed its SHA-256 unchanged. This overwrite was a test-instrument defect, not
  a real audit run.

## Owner decision and host state

Questionnaire `ask_06359de75d6359881b289910` asked for one temporary host-wide Filtering Platform
Connection audit run with restoration. Nomad selected **Leave No Auditing unchanged**. No privileged
adaptive run was started and no new requester-bearing evidence exists.

After that decision, `auditpol` reported **No Auditing**, instrument ports 8766/8798 had no listeners,
the named voice/engine process count was zero, and `netsh trace show status` reported no active trace.
The command's nonzero exit is the no-active-trace status result, not a failed cleanup.

**Verdict:** D82 remains bounded to the adaptive file-seam feature and its timing. The adaptive run's
NO NETWORK CALL condition is **NOT VERIFIED**. The earlier TCP/UDP Security proof remains limited to
its own run; other protocols and human-voice wake remain unverified.
