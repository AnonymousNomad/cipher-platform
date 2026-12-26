WS-1 provenance slice — evidence (2026-12-23)

1. What changed
- src/server.mjs:138 principalSubject(req) returns the authenticated principal's subject or throws 403 OPERATOR_REQUIRED; requestPrincipal imported at :56, validateChatRequest at :62.
- src/server.mjs:580-584 /api/pending/decide now uses opBody(req) and by: principalSubject(req); body.by ignored.
- src/server.mjs:484 /api/models/swap actor from principal (body.actor ignored); :921-925 /api/memory/retract now opBody + actor from principal.
- src/server.mjs:1568-1573 /api/chat uses shared validateChatRequest; INVALID_MODE keeps allowed/detail shape.
- src/http-server.mjs:57 exported validateChatRequest (single message/delivery/mode/body-key rule); :219-222 transport /api/chat gate calls it (:222).
- src/http-server.mjs:144-148 pairing branch validates content type/JSON/empty body via readJsonBody BEFORE pairingGrants.redeem; error handling still compares error.code against PAIRING_REFUSALS (no instanceof).
- Clients stop sending by: src/ui/desktop/command-centre.js:231 and :307 (delegation decide call site also sent by); src/tui/commands.mjs:412,426,436.
- New tests: tests/ws1-principal-provenance.test.mjs, tests/ws1-pairing-malformed.test.mjs, tests/ws1-chat-validator.test.mjs.

2. Validation (node E:\nodejs\node-v26.4.0-win-x64\node.exe)
- New tests BEFORE fix: 14 tests, 12 fail / 2 pass. Failures: decide recorded decided_by 'root' (native bearer and origin-trust); no-principal decide not refused; retract recorded 'root'; swap route read body.actor; pairing wrong content-type / non-empty body / malformed JSON each left outstanding()===0 (grant burned); chat validateChatRequest undefined and route kept its own rules. (Transport-already-400 HTTP cases were the 2 passes.)
- New tests AFTER fix: 14/14 pass.
- Existing suites covering the four changed files (36 files: pairing-grant-contract, pairing-port-contract, http-refusal-contract, http-method-guard-contract, http-same-device-bootstrap, http-silent-origins, pending-projection-contract, approval-endpoint, approval-single-execution-boundary, harness-pending-execute-route-contract, operator-route-approval-boundary, plan-route-boundary, plan-approval-gate, continuity-route-boundary, memory-retract-route, memory-retraction, covert-status-route, covert-work-ui, ui-pairing-state-visible, serving-model-evidence, desktop-chat-contract, chat-mode, terminal-client, tui-mode, terminal-palette, terminal-cloud-selection, stage1-reasoning, desktop-approval-execute-contract, desktop-swap-cloud-display, desktop-ecg-pulse, desktop-model-lineup, surface-route-honesty-contract, surface-b-composition-contract, desktop-work-honesty-contract, panel-source-honesty-contract, secret-handling-contract): 237/237 pass, 0 fail.
- Commands: `Set-Location E:\pc-manager; & E:\nodejs\node-v26.4.0-win-x64\node.exe --test tests/ws1-principal-provenance.test.mjs tests/ws1-pairing-malformed.test.mjs tests/ws1-chat-validator.test.mjs` and the same runner over the 36 existing test paths above.

3. Findings not fixed (one line each, outside slice)
- src/server.mjs:565 /api/identity still writes hard-coded by:'operator' instead of the principal.
- /api/pending/execute records result_by via pending.recordResult default 'operator' instead of the principal.

4. Not verified
- Swap actor end-to-end: a real swap needs a certified tier and engine reload, so swap actor provenance is locked by source contract plus principalSubject proven over HTTP via decide and retract.
- Daemon not restarted (per instructions): live daemon still serves build e620904; changes are working-tree only. Full suite not run (per instructions).