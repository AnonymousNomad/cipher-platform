# Phase 9 — Security evidence restored under immutable names

Date: 2026-12-14 UTC. Status: **VERIFIED historical evidence; no new audit or network run.**

## Root cause and correction

D80's wrapper and the later adaptive run reused `phase-09-wake-listener-wake.json` and
`phase-09-wake-listener-wake-egress.json`. The adaptive files correctly describe the later run, but the
wrapper's pointer no longer resolved to the Security-audited evidence. D92 prevents future collisions;
this increment restores the original pair without changing either adaptive receipt.

The original pair comes from planning commit `70306f3`:

- `phase-09-requester-audit-wake.json` — exact Git blob
  `96b144fe236f917d61e024dcc65237739dae4d8b`.
- `phase-09-requester-audit-egress.json` — exact Git blob
  `ab0a2844bd6bd76da59f8399f4a19c6da0957303`.

`git hash-object` confirms both restored files match those blobs byte-for-byte. The larger analysis
was restored through raw Git output after a text-output restoration failed the blob check; the failed
copy was not accepted.

`phase-09-requester-audit-run.json` now points to both immutable filenames. Its measurements and
restore receipt are unchanged.

## Evidence boundary

- Run started `2026-12-12T02:33:59.310Z`; `security_audit_requested: true`.
- Analysis read **637** Security events, **58** relevant events; named TCP and UDP controls detected.
- Zero external tree attempts; **3/3** KWS children covered while alive.
- Verdict: **ZERO EXTERNAL TCP/UDP CONNECTION ATTEMPTS OBSERVED IN DAEMON TREE**.
- **Other protocols are NOT VERIFIED.** This is a file-seam spoken turn, not a human wake.
- The adaptive run at `2026-12-12T05:57:14.528Z` has `security_audit_requested: false`, a different
  ETL file, and one unresolved external route. Its NO NETWORK CALL condition remains **NOT VERIFIED**.
- Wrapper restoration remains `No Auditing`; no new audit-policy change, engine, microphone or trace
  was started by this restoration.

Contract: `scripts/phase09-security-evidence-contract.test.mjs`, **1/1 passed** after a red missing-
artifact run. It checks the restored Security pair, wrapper pointers, and separation from the adaptive pair.
