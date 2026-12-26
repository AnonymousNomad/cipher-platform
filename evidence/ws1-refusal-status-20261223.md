WS-1 item 3 - route refusal statuses (2026-12-23)

1. Changes
- src/route-refusals.mjs:17 REFUSAL_STATUS table; :110 refusalStatusFor; :121 routeReplyFor. A refusal is payload.ok === false; success keeps 200 and the exact body; unmapped -> 500 with body kept and detail UNMAPPED_REFUSAL_ERROR:<code>; HTTP_<status> -> 503.
- src/server.mjs:45 import; :1032/:1047/:1061 the cloud/local/assets3d wrappers send reply.status and reply.body. Handlers in routes.mjs untouched.
Table:
400: SLOT_REQUIRED,NOTHING_TO_CHANGE,OBJECTIVE_REQUIRED,ACCEPTANCE_CRITERIA_REQUIRED,MODEL_REQUIRED,PROVIDER_REQUIRED,MODEL_ID_REQUIRED,CEILING_REQUIRED,MESSAGES_REQUIRED,LOCAL_TIER_MODEL_REQUIRED,MISSION_APPROVAL_NOT_ACCEPTED,IMAGE_REQUIRED,MC_RESOLUTION_VRAM_INSUFFICIENT
403: PROVIDER_DISABLED,OPERATOR_ONLY,CEILING_EXCEEDED,OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION
404: UNKNOWN_PROVIDER_SLOT,MODEL_NOT_REGISTERED,UNKNOWN_ASSET_MODEL,IMAGE_NOT_FOUND,LOCAL_MODEL_NOT_REGISTERED
503: PROVIDER_CREDENTIAL_ABSENT,MODEL_NOT_DISCOVERED,PROVIDER_BASE_URL_INVALID,PROVIDER_TIMEOUT,PROVIDER_TRANSPORT_FAILED,PROVIDER_RESPONSE_UNREADABLE,PROVIDER_UNAUTHORIZED,PROVIDER_HTTP_ERROR,PROVIDER_RESPONSE_NOT_JSON,PROVIDER_ERROR_ENVELOPE,PROVIDER_RATE_LIMITED,PROVIDER_USAGE_LIMIT_REACHED,PROVIDER_INSUFFICIENT_BALANCE,PROVIDER_MODEL_UNAVAILABLE,PROVIDER_NO_CHOICES,CEILING_NOT_EVALUABLE,MISSION_FAILED,MISSION_TIER_OVERLAP_REFUSED,MISSION_REGISTRATION_FAILED,MISSION_CONTEXT_UNAVAILABLE,MISSION_CONTEXT_MISMATCH,STATE_WRITE_NOT_VERIFIED,LOCAL_ENGINE_NOT_LOOPBACK,LOCAL_ENGINE_NOT_CERTIFIED,LOCAL_ENGINE_REFUSED,LOCAL_MODEL_MISMATCH,ENGINE_GATE_REFUSED,NO_TOKEN,UNAUTHORIZED,PROBE_TIMEOUT,ENGINE_UNREACHABLE,BUILD_ID_MISMATCH,MODEL_IDENTITY_UNAVAILABLE,MODEL_HASH_MISMATCH,LISTENER_LOOKUP_INCOMPLETE,LISTENER_UNRESOLVED,BINARY_HASH_MISMATCH,MALFORMED_RESPONSE,CANCELLED,ENGINE_ERROR,INVALID_THINKING_PARAMETER,THINKING_RUNTIME_UNAVAILABLE,INVALID_MESSAGES,THINKING_INCOMPLETE,EMPTY_MODEL_REPLY,TIMEOUT,UNREACHABLE,INTENT_MALFORMED,INTENT_INCOMPLETE,MULTIPLE_TOOL_INTENTS,TOOL_ARGUMENTS_NOT_JSON,TOOL_CALL_WITHOUT_NAME,REPO_MISSING,WEIGHTS_MISSING,PYTHON_MISSING,SPAWN_FAILED,RUN_FAILED,OUTPUT_MISSING; plus HTTP_<3 digits> -> 503
unmapped -> 500

2. Tests (repo root E:\pc-manager, E:\nodejs\node-v26.4.0-win-x64\node.exe)
- FAIL-BEFORE, module absent: node --test --import ./tests/isolation.mjs tests/route-refusal-status.test.mjs -> tests 1, fail 1 (ERR_MODULE_NOT_FOUND). With module added before the server edit: tests 7, pass 3, fail 4; the wrappers answered 200 where 400/404/500 were expected.
- AFTER, same command: tests 7, pass 7, fail 0.
- 28-file batch: node --test --import ./tests/isolation.mjs tests/route-refusal-status.test.mjs tests/cloud-operator-routes.test.mjs tests/cloud-delegation-gate.test.mjs tests/cloud-provider-parity.test.mjs tests/cloud-delegation-parity.test.mjs tests/cloud-real-mission.test.mjs tests/cloud-mission-provider-required.test.mjs tests/harness-local-mission-route.test.mjs tests/assets3d-bridge.test.mjs tests/assets3d-honesty.test.mjs tests/surface-route-honesty-contract.test.mjs tests/http-refusal-contract.test.mjs tests/http-method-guard-contract.test.mjs tests/cloud-surface-contract.test.mjs tests/cloud-surface-providers.test.mjs tests/terminal-cloud-selection.test.mjs tests/cloud-transport.test.mjs tests/cloud-key-never-read.test.mjs tests/cloud-provider-registry.test.mjs tests/cloud-rate-limit.test.mjs tests/cloud-task.test.mjs tests/cloud-model-identity.test.mjs tests/cloud-cache-prefix.test.mjs tests/cloud-delegation-reviewer-explicit.test.mjs tests/delegation-mode-cloud.test.mjs tests/delegation-cloud-ask.test.mjs tests/harness-local-provider.test.mjs tests/harness-own-computer-production-wiring.test.mjs -> tests 219, pass 219, fail 0.
- 4-file batch: node --test --import ./tests/isolation.mjs tests/ws4-client-receipt.test.mjs tests/stage1-reasoning.test.mjs tests/desktop-model-lineup.test.mjs tests/cloud-live-console-scope.test.mjs -> tests 43, pass 43, fail 0.

3. Test files updated
- tests/route-refusal-status.test.mjs (new, 279 lines): enumeration table test, unknown-code 500 test, success-200 test, one real-server refusal/success test per wrapper, and an unmapped GET wrapper test.
- tests/terminal-cloud-selection.test.mjs:122-128: the only old 200-with-ok:false fixture; moved to status 503 PROVIDER_TRANSPORT_FAILED with the reason and date in-file, assertions now require the refusal status and still assert the failure body/code. The named suites call handlers directly and did not assert wrapper statuses.

4. Findings not fixed
- Dynamic engine error codes from src/engine/covert-client.mjs:291,509 (j.error.code) cannot be enumerated; they reach the local route as unmapped codes and answer 500 with the code named.
- tests/ws4-client-receipt.test.mjs and tests/stage1-reasoning.test.mjs cloud fixtures still model a failed mission as HTTP 200 with top-level ok:true; they test the client mapping, not these wrappers.
