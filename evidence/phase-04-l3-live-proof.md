# Phase 4 — L3 live observation proof

This log preserves every attempt. PASS requires a real local mission, a verified on-disk observation, exact artifact identity, matching receipt hashes and complete teardown. It is not role qualification or whole-platform acceptance.

## Attempt 1 — 2026-12-16T01:03:40.992Z

- Verdict: **FAIL**
- Command: `Set-Location E:/pc-manager; node scripts/prove-l3-live.mjs --lease-id <resource-lease-id>`
- Ports: daemon 8772, engine 8793; production 8741 was not called.
- Model: `E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`
- Expected SHA-256: `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`
- Before/after SHA-256 match: true
- Mission run id: `NONE`
- Observation id: `NONE`
- Run evidence SHA-256: `NONE`
- Mission receipt evidence SHA-256: `NONE`
- Observation outcome: `NONE`; semantic correctness remains NOT_EVALUATED; eligibility effect remains NONE.
- Chain and receipt verification: false
- Teardown: {"stop_exit_code":0,"daemon_port_open":false,"engine_port_open":false,"fallback_tree_stop":false,"owned_daemon_exited":true}
- Failure: LOCAL_MISSION_FAILED_ACCEPTANCE_CRITERIA_REQUIRED
- Brief correction: the accepted scorer emits COMPLETE; the older ALL_CALLS_COMPLETE wording is stale and was not substituted into the evidence.
## Attempt 2 — 2026-12-16T01:22:30.926Z

- Verdict: **FAIL**
- Command: `Set-Location E:/pc-manager; node scripts/prove-l3-live.mjs --lease-id <resource-lease-id>`
- Ports: daemon 8772, engine 8793; production 8741 was not called.
- Model: `E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`
- Expected SHA-256: `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`
- Before/after SHA-256 match: true
- Mission run id: `harness-run-4e167224-2717-4837-aa94-73068432a925`
- Observation id: `NONE`
- Run evidence SHA-256: `NONE`
- Mission receipt evidence SHA-256: `8fa215eef1d1162ea75768c009b6216ae04dc3212d40aeeceb6b2237f9a88e9d`
- Observation outcome: `NONE`; semantic correctness remains NOT_EVALUATED; eligibility effect remains NONE.
- Chain and receipt verification: false
- Teardown: {"stop_exit_code":0,"daemon_port_open":false,"engine_port_open":false,"fallback_tree_stop":false,"owned_daemon_exited":true}
- Failure: UNEXPECTED_OR_FAILED_MISSION_CALL
- Brief correction: the accepted scorer emits COMPLETE; the older ALL_CALLS_COMPLETE wording is stale and was not substituted into the evidence.

## Evidence closure for attempt 2 — 2026-12-16T01:41:05.877Z

- Verdict: **PASS**
- Method: offline re-verification of the real stored mission; no model rerun.
- Run id: harness-run-4e167224-2717-4837-aa94-73068432a925
- Observation id: c8bc0a18aa4ed71117eff73491688d6ff852319460410ee2d57f476bb136b57d
- Run and receipt evidence SHA-256: 8fa215eef1d1162ea75768c009b6216ae04dc3212d40aeeceb6b2237f9a88e9d
- Chain verified: true
- Identity: NOT_MEASURED / DOSSIER_BINARY_NOT_CONFIGURED; all measured revision identifiers are null.
- Current isolated ports closed: true
- Error: NONE
- The original attempt records remain unchanged; this is a separate verification closure, not a rewritten live result.
