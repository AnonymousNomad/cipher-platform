// ROUTE REFUSALS ARE HTTP STATUSES A CLIENT CAN TRUST.
//
// WS-1 item 3 (2026-12-23): the cloud, local and asset3d route wrappers used
// to answer 200 for every handler payload, so a client that decides on HTTP
// status read every { ok:false, error } refusal as a success.
//
// ONE mapping from an error code to a status, enumerated from the handlers
// and the services they call:
//   400 validation
//   403 disabled / authority / ceiling
//   404 missing
//   503 unavailable (no credential, no discovery receipt, engine or provider
//       down/failed, timeout)
// An unmapped code answers 500 with the body kept and a detail naming the
// code, so a gap is visible rather than disguised as a client error.

export const REFUSAL_STATUS = Object.freeze({
  // ---- 400 validation ----
  SLOT_REQUIRED: 400,
  NOTHING_TO_CHANGE: 400,
  OBJECTIVE_REQUIRED: 400,
  ACCEPTANCE_CRITERIA_REQUIRED: 400,
  MODEL_REQUIRED: 400,
  PROVIDER_REQUIRED: 400,
  MODEL_ID_REQUIRED: 400,
  CEILING_REQUIRED: 400,
  MESSAGES_REQUIRED: 400,
  LOCAL_TIER_MODEL_REQUIRED: 400,
  MISSION_APPROVAL_NOT_ACCEPTED: 400,
  IMAGE_REQUIRED: 400,
  MC_RESOLUTION_VRAM_INSUFFICIENT: 400,
  // ---- 403 disabled / authority / ceiling ----
  PROVIDER_DISABLED: 403,
  OPERATOR_ONLY: 403,
  CEILING_EXCEEDED: 403,
  OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION: 403,
  // ---- 404 missing ----
  UNKNOWN_PROVIDER_SLOT: 404,
  MODEL_NOT_REGISTERED: 404,
  UNKNOWN_ASSET_MODEL: 404,
  IMAGE_NOT_FOUND: 404,
  LOCAL_MODEL_NOT_REGISTERED: 404,
  // ---- 503 unavailable ----
  PROVIDER_CREDENTIAL_ABSENT: 503,
  MODEL_NOT_DISCOVERED: 503,
  PROVIDER_BASE_URL_INVALID: 503,
  PROVIDER_TIMEOUT: 503,
  PROVIDER_TRANSPORT_FAILED: 503,
  PROVIDER_RESPONSE_UNREADABLE: 503,
  PROVIDER_UNAUTHORIZED: 503,
  PROVIDER_HTTP_ERROR: 503,
  PROVIDER_RESPONSE_NOT_JSON: 503,
  PROVIDER_ERROR_ENVELOPE: 503,
  PROVIDER_RATE_LIMITED: 503,
  PROVIDER_USAGE_LIMIT_REACHED: 503,
  PROVIDER_INSUFFICIENT_BALANCE: 503,
  PROVIDER_MODEL_UNAVAILABLE: 503,
  PROVIDER_NO_CHOICES: 503,
  CEILING_NOT_EVALUABLE: 503,
  MISSION_FAILED: 503,
  MISSION_TIER_OVERLAP_REFUSED: 503,
  MISSION_REGISTRATION_FAILED: 503,
  MISSION_CONTEXT_UNAVAILABLE: 503,
  MISSION_CONTEXT_MISMATCH: 503,
  STATE_WRITE_NOT_VERIFIED: 503,
  LOCAL_ENGINE_NOT_LOOPBACK: 503,
  LOCAL_ENGINE_NOT_CERTIFIED: 503,
  LOCAL_ENGINE_REFUSED: 503,
  LOCAL_MODEL_MISMATCH: 503,
  ENGINE_GATE_REFUSED: 503,
  NO_TOKEN: 503,
  UNAUTHORIZED: 503,
  PROBE_TIMEOUT: 503,
  ENGINE_UNREACHABLE: 503,
  BUILD_ID_MISMATCH: 503,
  MODEL_IDENTITY_UNAVAILABLE: 503,
  MODEL_HASH_MISMATCH: 503,
  LISTENER_LOOKUP_INCOMPLETE: 503,
  LISTENER_UNRESOLVED: 503,
  BINARY_HASH_MISMATCH: 503,
  MALFORMED_RESPONSE: 503,
  CANCELLED: 503,
  ENGINE_ERROR: 503,
  INVALID_THINKING_PARAMETER: 503,
  THINKING_RUNTIME_UNAVAILABLE: 503,
  INVALID_MESSAGES: 503,
  THINKING_INCOMPLETE: 503,
  EMPTY_MODEL_REPLY: 503,
  TIMEOUT: 503,
  UNREACHABLE: 503,
  INTENT_MALFORMED: 503,
  INTENT_INCOMPLETE: 503,
  MULTIPLE_TOOL_INTENTS: 503,
  TOOL_ARGUMENTS_NOT_JSON: 503,
  TOOL_CALL_WITHOUT_NAME: 503,
  REPO_MISSING: 503,
  WEIGHTS_MISSING: 503,
  PYTHON_MISSING: 503,
  SPAWN_FAILED: 503,
  RUN_FAILED: 503,
  OUTPUT_MISSING: 503,
});

// The local engine client names an HTTP failure HTTP_<status> (for example
// HTTP_502) when its response body carries no error code. That family is an
// unavailable engine, like every other engine failure.
const ENGINE_HTTP_STATUS = /^HTTP_[0-9]{3}$/;

// Returns the mapped status, or null when the code is not in the table.
export function refusalStatusFor(code) {
  if (typeof code !== 'string') return null;
  if (Object.prototype.hasOwnProperty.call(REFUSAL_STATUS, code)) return REFUSAL_STATUS[code];
  if (ENGINE_HTTP_STATUS.test(code)) return 503;
  return null;
}

// The whole wrapper decision: a refusal payload (ok === false) answers its
// mapped status and keeps the handler's body; a success payload stays 200
// with the body untouched. An unmapped code answers 500 with the body kept
// and a detail naming the unmapped code.
export function routeReplyFor(payload) {
  if (!payload || typeof payload !== 'object' || payload.ok !== false) {
    return { status: 200, body: payload };
  }
  const code = payload.error === undefined || payload.error === null ? 'UNSPECIFIED_REFUSAL_CODE' : String(payload.error);
  const status = refusalStatusFor(code);
  if (status !== null) return { status, body: payload };
  const existing = payload.detail === undefined || payload.detail === null
    ? ''
    : (typeof payload.detail === 'string' ? payload.detail : JSON.stringify(payload.detail));
  const detail = 'UNMAPPED_REFUSAL_ERROR:' + code + (existing ? ' - ' + existing : '');
  return { status: 500, body: { ...payload, detail } };
}
