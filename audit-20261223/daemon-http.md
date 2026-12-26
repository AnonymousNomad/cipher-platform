# Daemon, HTTP surface, auth/pairing audit

Date: 2026-12-23. Repo E:\pc-manager @ 7ad176c (feature/plum-circuit-r5-hands), working tree clean. Read-only audit; evidence is source only (no daemon probes, no tests, no credential values read). File paths relative to E:\pc-manager unless absolute.

## Verified working

- Loopback-only bind: `startServer()` in `src/server.mjs` rejects any `HOST` not in `127.0.0.1 | ::1 | localhost` with `LOOPBACK_BIND_REQUIRED`; `HOST`/`PORT` default 127.0.0.1:8741 (`src/config.mjs`).
- Single auth gate over `/api/`: `src/http-server.mjs:137` throws 401 `ACCESS_REQUIRED`; only `GET /api/session` (`:132`, returns `{authenticated:false}`) and the pairing-grant `/api/session/start` exchange (`:117-130`) run before it. Host+Origin validated by `validateOrigin` (`src/http-access.mjs`). CSRF required for cookie principals on unsafe methods (`http-access.mjs` `requireCsrf`).
- Credential hygiene: operator token is compared as SHA-256 digests with `timingSafeEqual` (`http-access.mjs` `authenticate`); session ids stored as SHA-256 hex only; `operator.token` value is only read to build an `Authorization` header in `src/main.mjs` (`--stop`) and `src/tui/client.mjs`; `ensureHttpToken` swallows details into `HTTP_AUTH_STORE_UNAVAILABLE` (`src/http-credential.mjs:96`); `assertHttpAuthToolAccess` blocks model-facing file tools from the auth dir including junctions/hardlinks; errors are scrubbed via `scrubSecretText`. No credential value log found.
- Pairing grants: single-use, 5-minute TTL, digest-only storage, one refusal code (`src/pairing.mjs`); QR payload carries the grant, never the standing token (`server.mjs:1504-1545`); `GET /api/pairing/offer` answers 405 `PAIRING_OFFER_REQUIRES_POST` (`server.mjs:1501-1502`); redemption only on `POST /api/session/start` (`http-server.mjs:117-130`) and errors re-checked against `PAIRING_REFUSALS` instead of `instanceof` (`http-server.mjs:124-128`).
- Chat modes wired end to end: `http-server.mjs:194-200` rejects unknown fields/length/delivery/mode; `server.mjs:1547-1553` re-checks mode with `normalizeChatMode`; `router.mjs:1075-1077` builds `chatModeContext(ctx, mode)` and disables deterministic shortcuts for talk/plan; `chat-mode.mjs` narrows `legalTools` to `[]` (talk) or class-0 (plan) and sets `delegationRelevant:false`; `resident.mjs:1686-1752` enforces no-tool in talk, block in plan, and injects `chatModeInstruction`. `mode` travels from desktop (`src/ui/desktop/app.js:499`) and TUI (`src/tui/main.mjs:211`).
- Steer/queue: `conversation-affordances.mjs` `deliverForTurn`; `server.mjs:1559-1575` returns 202 `{delivery,id}` for steer/queued and 409 with `delivery_modes` when a turn is live and no mode; queued messages run after the turn closes and are appended as `delivery.queued_turns` (`server.mjs:1588-1638`); TUI sends `delivery` and handles 202 (`src/tui/main.mjs:624-635`, `src/tui/commands.mjs:602-608`).
- Declarative route tables are method-exact with a handler for every id: cloud (`src/cloud/contract.mjs` 4 routes, `src/cloud/routes.mjs:127-290` handlers `cloud-state`, `cloud-provider-set`, `cloud-discover`, `cloud-mission`), local (`src/harness/local-routes.mjs` 1 route + `local-mission`), assets3d (`src/assets3d/routes.mjs` 2 routes + both handlers).
- `/api/status`, `/api/engine`, `/api/models`, `/api/models/swap` (202 accepted, `server.mjs:464-475`), `/api/turn`, `/api/pending` (projection withholds args, `server.mjs:552-560`), `/api/pending/execute` (capability+args taken from the pending record, not the request, `server.mjs:582-605`), `/api/harness/pending/execute` (routes to owning tier seam, `server.mjs:607-640`), `/api/evidence` summary projection, `/api/thinking`, `/api/operating-profile`, `/api/shutdown` (operator-authenticated; `main.mjs --stop` calls it with bearer and `{}`), `/api/session/logout` (`http-server.mjs:147-152`).
- `/api/identity/append` records author as literal `'operator'`, not a body field (`server.mjs:529-549`). `POST /api/cyber-sop/execute` always refuses with 403 (`server.mjs:483-486`).
- Certified engine gate (`src/engine/certified-gate.mjs`) distinguishes incomplete checks (`PROBE_TIMEOUT`, `LISTENER_LOOKUP_INCOMPLETE`, `identity_check_incomplete`) from mismatches and never returns `certified:true` without build id + model digest + listener binary hash.
- SSE event names claimed in HANDOFF exist: `turn` (`src/engine/turn-state.mjs:111`), `model.delta` (`src/resident.mjs:2385`), `execution.trace` (`src/execution-trace.mjs:205`); `GET /api/events` hello frame carries the turn snapshot (`server.mjs:1658-1676`).

## Broken

- MEDIUM · `src/server.mjs:993,1007,1020` + `src/cloud/routes.mjs:188-194` + `src/assets3d/routes.mjs:135-142` · cloud/local/assets3d handlers return `{ok:false,error}` refusals (`OBJECTIVE_REQUIRED`, `ACCEPTANCE_CRITERIA_REQUIRED`, `PROVIDER_DISABLED`, `UNKNOWN_ASSET_MODEL`, `IMAGE_NOT_FOUND`, ...) and the route wrapper always answers HTTP 200 · fixed: map handler `ok:false` to 400/403/503 (or document the 200+`ok:false` contract) so an HTTP-status-only client cannot read a refusal as success.
- MEDIUM · `src/http-server.mjs:120` vs `:138-143` · the single-use pairing grant is redeemed before body/content-type validation on `POST /api/session/start`; a request without `Content-Type: application/json` (415 `JSON_REQUIRED`) or with a non-empty body (400 `INVALID_SESSION_REQUEST`) spends the grant · fixed: validate content-type and empty body before calling `pairingGrants.redeem`.
- LOW · `src/server.mjs:1412` · `Math.min(200, Number(q.get('limit') || 60))` yields `NaN` for a non-numeric `limit`; `slice(-NaN)` returns the whole 400-entry window (limit bypass) · fixed: `const n = Number(q.get('limit')); const limit = Number.isFinite(n) ? Math.min(200, Math.max(1, Math.trunc(n))) : 60`.
- LOW · `src/server.mjs:1658` · the `/api/events` branch has no method guard, so `POST /api/events` opens an SSE stream (after a JSON body read) · fixed: require `GET` (405 otherwise) like `/api/covert/status` (`server.mjs:237-239`).
- LOW · `src/server.mjs:1255-1260` · `/api/games/catalog` and `/api/games/adapter/<name>` accept any HTTP method and pass the adapter suffix unvalidated · fixed: require `GET` and validate the adapter name against the catalog ids.
- LOW · `src/server.mjs:774-778` · generic `GET /api/goals/<...>` decodes only the first path segment, so `GET /api/goals/<id>/stop` (or any subpath) returns 200 with the goal instead of 404 · fixed: match only a single segment after `/api/goals/`.

## Half-wired or left behind

- MEDIUM · `src/http-server.mjs:153-185`, `src/http-access.mjs` `issueGuestSession`, `src/server.mjs` `createServer` · the guest branch is unreachable in the shipped daemon: no HTTP route issues a guest session (the method's own comment says "Not an HTTP endpoint") and `createServer` never supplies `guestChat`, so a guest principal would only ever get 503 `GUEST_SERVICE_NOT_CONFIGURED` · fixed: either add the bounded issuance + `guestChat` wiring and document it, or delete the dead guest branch and keep only the tested contract.
- MEDIUM · `src/server.mjs:1501-1545` · `POST /api/pairing/offer` has no caller in `src/ui/**` or `src/tui/**` (the UI file list has no pairing page; `src/covert/workbench-client.mjs:88` calls a different facade); the PC-side QR rendering described in the 25-line comment does not exist in the shipped face · fixed: ship the PC-side pairing screen (or an operator script) that POSTs this route, or document the route as API-only.
- LOW · `src/http-server.mjs:188-205` vs `src/server.mjs:1547-1553` · the `/api/chat` body/mode/delivery contract is validated twice; http-server throws plain `{error:'INVALID_MODE'}` while server returns `{error, allowed, detail}`, and any new body key must be added in both files · fixed: export one validator from `src/chat-mode.mjs` (or a shared request module) and call it from both.
- LOW · `src/server.mjs:509-520` · `POST /api/identity` still writes `identity.json` in place with no receipt/version (comment says carried intentionally) alongside the receipted `/api/identity/append`; arbitrary body keys are merged · fixed: route identity writes through the chain or explicitly deprecate the route in docs with a key whitelist.
- LOW · `src/server.mjs:359-373` · `POST /api/delegation/local` demands a client-supplied `approved: true` field even though `opBody` already proves the caller is the authenticated operator, then strips it and still calls `invokeOperatorApproved` · fixed: drop the meaningless body flag (or make it a non-authoritative echo) so operator confirmation is not represented as a client field.

## Security / honesty violations

- HIGH · `src/server.mjs:566` · `POST /api/pending/decide` passes `by: body?.by || 'operator'` into `pending.decidePending`, so the approval/denial provenance is whatever the caller types in the body; this contradicts the law stated at `server.mjs:529-533` for `/api/identity/append` ("The author is the AUTHENTICATED principal, never a field in the body") and the UI itself sends `by:'operator'` (`src/ui/desktop/command-centre.js:231`, `src/tui/commands.mjs:411,425,435`) · fixed: derive `by` from `requestPrincipal(req)` (`subject`/`role`) and reject or ignore `body.by`.
- MEDIUM · `src/server.mjs:466`, `:905` · same class of client-nominated actor: `/api/models/swap` writes `body.actor` into `state/model-roster.json` history (`src/models/swap.mjs` `swapToTier`) and `/api/memory/retract` records `body.actor` · fixed: write `'operator'` (or the principal subject) server-side; do not read `actor`/`by` from the body on operator routes.
- LOW · `src/server.mjs:265-282` · `GET /api/status` returns `home: CIPHER_HOME` (absolute local path) to any operator session including a browser cookie session · fixed: omit or shorten the path, or expose a boolean/relative name only.
- NOTE (documented residual risk, not a violation) · `src/http-server.mjs:117-130` and `src/http-access.mjs` `originSession` / `sameDeviceSession` · silent same-device bootstrap grants an operator cookie to any local process that forges `Sec-Fetch-Dest/Mode/Site` on a `GET /` (acknowledged in code as same trust class as reading the token file), and `CIPHER_SILENT_ORIGINS` principals have `via:'origin-trust'`, which `requireCsrf` exempts (it only checks `via === 'cookie'`) · fixed-looking shape: keep `CIPHER_SILENT_ORIGINS` unset (default empty) or require CSRF for origin-trust too; do not broaden the list.

## Stale claims

- LOW · `README.md:137-138` vs `src/tui/commands.mjs:33` · README says `/help` lists every command and omits `/mode` (and `/asset3d`, listed only later in the README); the TUI palette registers `/mode [talk|plan|build]` and `docs/HANDOFF_FOR_M4.md` section 2 includes both · fixed: add `/mode` (and `/asset3d`) to the README `/help` list.
- LOW · `docs/HANDOFF_FOR_M4.md:154` vs `src/http-server.mjs:194-197` / `src/server.mjs:1547-1575` · HANDOFF documents `POST /api/chat {message, mode?}` but the code also accepts (and gates) `delivery: 'steer'|'queued'` and returns 202; line 156 lists pending decisions `'approved'|'denied'` while `src/pending.mjs:129,201` also accept `'answered'` · fixed: document `delivery` and the `answered` decision (or point HANDOFF at the code table).
- LOW · `README.md:15` vs `README.md:202` / `docs/HANDOFF_FOR_M4.md` section 3 · status line says "Four model tiers are certified on the r8 engine" while the roster table in the same README and HANDOFF list five (gemma4-26b-a4b added 2026-12-23) · fixed: say five.
- LOW · `README.md:4,14,246,257` vs verified context (1,766 tests / 249 test files; git log now says 1,735 at an earlier commit) · README still claims 1,744 tests across 246 test files · fixed: update badge, status, repo layout and tests section to the current verified count.
- LOW · README "Design rules" table row 1 ("The daemon binds loopback only and authenticates every `/api/` caller") vs `src/http-server.mjs:132-136` · `GET /api/session` is answered before the 401 gate and returns `{authenticated:false}`; `POST /api/session/start` also accepts a pairing grant (`http-server.mjs:117`) · fixed: word the rule as "every `/api/` route except `GET /api/session` and the pairing-grant session exchange".

## Traps for the executor

- Pair that must change together: `src/http-server.mjs:188-205` (operator `/api/chat` gate) and `src/server.mjs:1547-1575` (handler). A new `/api/chat` body key or mode that is added to only one file is rejected by the other with 400 `INVALID_MESSAGE` / `INVALID_MODE` before the handler runs; error body shapes also differ between the two.
- Strict body-key whitelists: `/api/chat` accepts only `message|delivery|mode` (`http-server.mjs:194`, guest: only `message`, `:157`); `/api/thinking` requires exactly one key `enabled` boolean (`server.mjs:245-249`); `/api/operating-profile` exactly one key `mode` (`:254-260`); `/api/authority/grant` allows only `name|scope|note` and class-2 is refused (`:1461-1468`); `/api/authority/revoke` only `name|scope`; `/api/delegation/local` has a 9-key allow-list (`:363`); `/api/plan/*` forbids `operatorApproved/approval/args/provider/model/endpoint/endpoint_url/authority` via `rejectPlanOverrides` (`server.mjs` `rejectPlanOverrides`). Adding a field usually needs the whitelist edited too.
- Every non-GET/HEAD request is pre-read as JSON at `http-server.mjs:140`: requires `Content-Type: application/json` (else 415 `JSON_REQUIRED`), rejects >1 MB with 413 (streams discarded up to 2 MB) and times out at 15 s (408, `Connection: close`). Even an empty POST must send `{}` plus the header; the body is cached on `req` via a Symbol so re-reading in `server.mjs` is safe (`http-access.mjs` `readJsonBody`).
- CSRF/auth mechanics: cookie sessions need `x-cipher-csrf` from `GET /api/session`; native bearer and pairing-grant principals are exempt; an `Authorization` header present but invalid returns null and never falls back to the cookie (`http-access.mjs` `authenticate`) - a stale bearer breaks a working cookie session. A plain scripted `GET /` gets no cookie (no `Sec-Fetch-*`); use `operator.token` as bearer for scripts.
- `/api/models/swap` is POST-only and answers **202** on success (`server.mjs:464-475`), 400 with `{ok:false,error,detail}` on refusal (including rollback); do not gate on 200. `swapToTier` awaits admit + reload; README's "answers at once" refers to the engine reload being async.
- HTTP 200 is not success on cloud/local/assets3d routes: always check `body.ok` / `body.error` (see Broken #1). TUI does this (`src/tui/main.mjs:205`).
- `/api/chat` concurrency: capacity 8 operator chats (`OPERATOR_TURN_CAPACITY`, `http-server.mjs:202-205` -> 429 `TURN_CAPACITY`, `Retry-After: 2`). Busy-turn messages without `delivery` get 409; queued replies arrive inside the same 200 body under `delivery.queued_turns` - a client not reading `delivery` silently loses them (`src/tui/main.mjs:295`).
- Queued turns run in the **originating request's** `mode` (`server.mjs:1588-1620`), and the TUI's `/steer` and `/queue` posts send no `mode` (`src/tui/main.mjs:630`, `src/tui/commands.mjs:605`), so queued replies always run as default `build`. Add `mode` to those posts if mode is meant to persist per message.
- Tests/multiple module copies: `http-server.mjs:124-128` deliberately avoids `instanceof` for pairing errors because a test may load a second copy; compare `error.code` against `PAIRING_REFUSALS` values instead. `PAIRING_GRANTS` is per-server; a custom `operatorApi` gets no `/api/pairing/offer` grants and the route answers `{available:false, reason:'PAIRING_GRANTS_NOT_CONFIGURED'}` (`server.mjs` `createServer`).
- `/api/session/start` must send a JSON empty object and will spend a pairing grant before validating it (Broken #2), so a malformed tablet request burns the one-shot code.
- Windows: `CIPHER_HOME` guard (`src/home-guard.mjs`, `config.mjs`) throws `CIPHER_HOME_UNSAFE` for profile root, drive root, Windows dirs or their ancestors; first token provisioning shells Windows PowerShell (`src/ps/protect-http-auth.ps1`) with a 20 s then 60 s timeout (`http-credential.mjs` `privateDirectory`), so the first boot can take up to ~80 s before the daemon serves.
- `/api/events` has no method guard and keeps 20 s keepalive timers; close the connection or expire/logout the session to end the observer (`http-access.mjs` `observeSession`).
- `GET /api/evidence` `limit` is unvalidated (Broken #3): a non-numeric `limit` returns the full 400-entry recent window.

## Route inventory

Transport-level routes (`src/http-server.mjs`), no route table:

| method | path | body keys | codes | note |
|---|---|---|---|---|
| GET | `/health` | - | 200 | `IDENTITY` (service, auth, version, build); unauthenticated (http-server:~101) |
| GET | `/` and non-`/api/*` | - | 200/404 | static UI via `serveStatic` + containment `SCOPES.STATIC_UI`; `/` maps to `desktop/index.html`; same-device document nav sets session cookie |
| GET | `/api/session` | - | 200 | `{authenticated, role, csrf, expires}` or `{authenticated:false}`; pre-auth |
| POST | `/api/session/start` | `{}` only | 200, 400 `INVALID_SESSION_REQUEST`, 401, 403 `NATIVE_BOOTSTRAP_REQUIRED`, 415 | native-bearer or pairing-grant only; issues operator cookie+csrf; grant redeemed before body check |
| POST | `/api/session/logout` | `{}` | 200 | revokes session + clears cookie; CSRF for cookie principal |
| GET | `/api/chat/history` | - | 200 | guest: in-memory session history; operator: `recentChatTurns(limit)` |
| POST | `/api/chat` (guest) | `message` (<=4000) | 200, 400 `INVALID_MESSAGE`, 401, 403 `GUEST_ROUTE_DENIED`/`OPERATOR_REQUIRED`, 429, 499, 503, 504 | dead in shipped daemon (`guestChat` null -> 503 `GUEST_SERVICE_NOT_CONFIGURED`) |
| POST | `/api/chat` (operator gate) | `message` (<=32000), `delivery?`, `mode?` | 400 `INVALID_MESSAGE`/`INVALID_DELIVERY_MODE`/`INVALID_MODE`, 429 `TURN_CAPACITY`, then handler | rejects any other key; capacity 8 |

`src/server.mjs` route table (`api()`), in file order:

| method | path | body keys | codes | note |
|---|---|---|---|---|
| GET | `/api/covert/status` | - | 200, 405 | covert status service |
| GET/POST | `/api/thinking` | POST `{enabled:boolean}` | 200, 400 `INVALID_THINKING_PREFERENCE`, 405, 409 `THINKING_RUNTIME_UNAVAILABLE` | GET calls engine health for `available` |
| GET/POST | `/api/operating-profile` | POST `{mode}` | 200, 400 `INVALID_PROFILE_REQUEST`/`OPERATING_PROFILE_INVALID`, 405 | |
| GET | `/api/status` | - | 200 | includes `home` path (LOW disclosure) |
| GET | `/api/commission` | - | 200 | |
| POST | `/api/commission/start` | `{roots?, consent, reason?}` | 200, 400 | consent must be `true` |
| POST | `/api/commission/refresh` | `{roots?}` | 200, 400 | |
| GET | `/api/commission/briefing` | - | 200 | |
| GET | `/api/projects` | `?q=` | 200 | |
| GET | `/api/projects/detail` | `?q=` | 200 | |
| GET | `/api/initiative` | - | 200 | |
| GET | `/api/seats` | - | 200 | read-only seat projection |
| GET | `/api/delegation` | - | 200 | |
| GET | `/api/delegation/list` | - | 200 | |
| GET | `/api/delegation/local` | - | 200 | recent 12 helpers |
| GET | `/api/delegation/local/<id>` | - | 200, 400 `INVALID_LOCAL_HELPER_ID`, 404 | id regex `child-<uuid>` |
| GET | `/api/delegation/continuity` | - | 200 | |
| GET | `/api/delegation/<id>` | - | 200 | catch-all; must stay after `/local`, `/list`, `/continuity` |
| POST | `/api/delegation` | arbitrary (opBody) | 200 | `invokeOperatorApproved('delegate_create')` |
| POST | `/api/delegation/local` | `{role,objective,context?,project_root?,evidence_paths?,acceptance_criteria?,constraints?,seat?,job?, approved:true}` | 200, 400 `INVALID_LOCAL_HELPER_REQUEST`, 403 `OPERATOR_CONFIRMATION_REQUIRED` | key allow-list; `approved` flag redundant with operator auth |
| POST | `/api/delegation/local/cancel` | `{id}` | 200, 400 `INVALID_LOCAL_HELPER_CANCEL`, 404 `LOCAL_HELPER_NOT_FOUND` | |
| POST | `/api/delegation/cancel` | opBody | 200 | |
| GET | `/api/assessment` | - | 200 | |
| GET | `/api/assessment/briefing` | - | 200 | |
| POST | `/api/assessment/refresh` | `{}` (opBody) | 200 | |
| POST | `/api/assessment/action` | `{id, action, note?, corrected_finding?}` | 200, 400 | actor forced `'collaborator'` |
| GET | `/api/model/profile` | - | 200 | |
| GET | `/api/model/briefing` | - | 200 | |
| POST | `/api/model/refresh` | `{}` (opBody) | 200, 500 | |
| POST | `/api/model/select` | `{route_id, confirm, acknowledge_license}` | 200, 400 | |
| POST | `/api/model/verify` | `{route_id, confirm}` | 200, 400 | |
| GET | `/api/models` | - | 200 | `modelRosterStatus()` |
| POST | `/api/models/swap` | `{tier_id|id, actor?}` | 202, 400 | `actor` from body (finding); publishes `model` bus event |
| GET | `/api/cyber-sop` | `?fresh=1` | 200 | |
| GET | `/api/cyber-sop/status` | `?fresh=1` | 200 | alias of above |
| POST | `/api/cyber-sop/execute` | any JSON | 403 | deliberate refusal; body read then ignored |
| GET | `/api/edition/letter` | - | 200 | status only |
| POST | `/api/edition/letter/read` | `{}` (opBody) | 200, 403, 409 | body never cached/logged |
| GET/POST | `/api/identity` | POST any (readBody) | 200, 405 | unreceipted legacy writer (half-wired) |
| GET | `/api/identity/chain` | - | 200, 503 `IDENTITY_CHAIN_UNBOUND` | `requireOperator` |
| POST | `/api/identity/append` | `{reason, payload|seed_from_persona}` | 200, 400, 409, 503 | author fixed `'operator'` |
| GET | `/api/pending` | - | 200 | args withheld |
| POST | `/api/pending/decide` | `{id, decision, by?, reason?, answer?}` | 200, 400 `INVALID_DECISION`, 404, 409 | decisions `approved|denied|answered|expired`; `by` from body (finding) |
| POST | `/api/pending/execute` | `{id}` | 200, 400 `NOT_AN_APPROVAL`, 404, 409 `NOT_APPROVED` | capability+args from record |
| POST | `/api/harness/pending/execute` | `{id}` | 200, 404, status from seam | executes via `localService` or `cloudService` by `rec.context.tier` |
| GET/POST | `/api/goals` | GET `?status&limit`; POST opBody `{objective, acceptance, workspace?, budget?, title?, commands?, verify?, storage_approval?}` | 200, 201, 400 | `operator_requested:true`; other methods fall through to 404 |
| GET | `/api/plan/current` | `?goal_id` | 200 | |
| POST | `/api/goals/<id>/plan/draft` | `{instructions?}` (rejects overrides) | 201, 400, 404, 409, 503 | |
| GET | `/api/goals/<id>/plan` | - | 200, 404 | |
| POST | `/api/goals/<id>/plan/approve` | `{plan_id?, expected_version}` | 200, 400, 404, 409 | |
| POST | `/api/goals/<id>/plan/modify` | `{expected_version, steps}` | 201, 400, 404, 409 | |
| POST | `/api/goals/<id>/plan/reject` | `{expected_version, reason?}` | 200, 400, 404, 409 | |
| GET | `/api/goals/<id>` | - | 200, 404 | matches subpaths too (Broken) |
| POST | `/api/goals/<id>/stop` | none read | 200, 404 | no opBody/requireOperator call (operator gate still applies) |
| POST | `/api/goals/<id>/run` | `{}` (opBody) | 202, 200 `already_running`, 404, 409 `PLAN_APPROVAL_REQUIRED` | background loop |
| GET | `/api/plugins` | - | 200 | |
| POST | `/api/plugins/install` | `{id}` | 200, 400 | |
| POST | `/api/plugins/scaffold` | `{id}` | 200, 400 | |
| POST | `/api/plugins/trust` | `{id, trusted}` | 200, 400 | |
| POST | `/api/plugins/execute` | `{id, payload?, workspace?}` | 200, 400 | |
| POST | `/api/godot/export` | opBody, spread + `approval:true` forced | 200, 400 | |
| GET | `/api/godot/presets` | `?project` | 200, 403 `PATH_REFUSED` | |
| GET/POST | `/api/memory` | GET `?form&q`; POST any (readBody) | 200, 405 | |
| POST | `/api/memory/retract` | `{memory_id|id, form?, reason?, actor?}` | 200, 404, 400 | `actor` from body (finding) |
| GET | `/api/memory/helix` | - | 200 | |
| GET | `/api/memory/helix/recall` | `?q&k&budget_tokens` | 200 | |
| POST | `/api/memory/helix/sync` | opBody | 200 | |
| GET | `/api/journal` | - | 200 | recent 14, 200 entries |
| GET | `/api/scratchpad` | - | 200 | |
| GET | `/api/scratchpad/read` | `?name&maxChars` | 200 | |
| POST | `/api/scratchpad/write` | opBody | 200 | |
| POST | `/api/scratchpad/append` | opBody | 200 | |
| POST | `/api/scratchpad/clear` | opBody | 200 | |
| GET/POST | `/api/tasks` | POST any (readBody) | 200, 405 | |
| GET | `/api/device` | `?fresh=1` | 200 | unwraps `.result` |
| GET | `/api/capabilities` | - | 200 | |
| GET | `/api/turn` | - | 200 | always has `live` |
| GET | `/api/dsh/state` | - | 200 | hardcoded session id `ds-41` in `sessionFor('ds-41')` |
| GET | `/api/cloud/state` | - | 200 | table route (`cloud/contract.mjs`); wrapper returns 200 even on `{ok:false}` |
| POST | `/api/cloud/mission` | opBody `{provider?, model, objective, acceptance_criteria[], delegations?}` | 200 | refusals as 200 `{ok:false,error}` |
| POST | `/api/cloud/provider` | opBody `{slot, ceiling?, enabled?}` | 200 | refusals as 200 `{ok:false,error}`; actor fixed `'operator'` in handler |
| POST | `/api/cloud/discover` | opBody `{slot}` | 200 | refusals as 200 `{ok:false,error}` |
| POST | `/api/local/mission` | opBody `{model, objective, acceptance_criteria[], delegations?}` | 200 | local-tier model only; refusals as 200 `{ok:false,error}` |
| GET | `/api/assets3d/state` | - | 200 | |
| POST | `/api/assets3d/generate` | opBody `{model?, image, output_name?, mc_resolution?, chunk_size?, bake_texture?, texture_resolution?, no_remove_bg?, timeout_ms?}` | 200 | refusals as 200 `{ok:false,error}`; records `asset3d.generate` receipt |

| GET | `/api/subagents` | - | 200 | `requireOperator` |
| POST | `/api/subagents/spawn` | `{role, objective, ...}` opBody | 200 | passes body straight to service |
| GET | `/api/subagents/status` | `?id` | 200 | `requireOperator` |
| GET | `/api/subagents/output` | `?id` | 200 | `requireOperator` |
| GET | `/api/subagents/wait` | `?id&timeout_ms` | 200 | timeout clamped 1..120000 |
| POST | `/api/subagents/stop` | `{id}` | 200 | |
| POST | `/api/subagents/send` | `{id, message}` | 200 | |
| GET | `/api/engine` | - | 200 | health + dossier + supervisor + turns |
| POST | `/api/engine/restart` | `{}` opBody | 200 | stop+start supervisor |
| POST | `/api/engine/hold` | `{}` opBody | 200 | parked |
| POST | `/api/engine/release` | `{}` opBody | 200 | |
| GET | `/api/droid/state` | - | 200 | |
| POST | `/api/droid/action` | none; `?action=` | 200, 400 `DROID_ACTION_REFUSED`/`UNKNOWN_ACTION` | action via query |
| GET | `/api/droid/supervisor` | - | 200 | |
| POST | `/api/droid/supervisor` | `{action}|?action=` start|stop | 200, 400 `UNKNOWN_ACTION` | two sources for same value |
| GET | `/api/workshop/registry` | - | 200 | cached background snapshot, may be `stale`/`building` |
| GET | `/api/workshop/telemetry` | - | 200 | |
| GET | `/api/workshop/project-status` | - | 200 | |
| GET | `/api/workshop/processes` | `?limit` | 200 | |
| POST | `/api/workshop/resolve` | `{task, repo?}` (readBody) | 200 | |
| GET | `/api/workshop/recipes` | - | 200 | |
| GET | `/api/workshop/manuals` | `?task` | 200 | |
| GET | `/api/senses` | - | 200 | |
| GET | `/api/workstation/contract` | `?fresh=1` | 200 | |
| GET | `/api/workstation/toolchain` | `?fresh=1` | 200 | |
| GET | `/api/workstation/toolbus` | - | 200 | |
| GET | `/api/mesh/state` | - | 200 | |
| POST | `/api/mesh/report` | opBody | 200 | |
| POST | `/api/shutdown` | `{}` opBody | 200 then exit | forced exit after 120 s if shutdown stalls |
| GET/POST | `/api/vision/mode` | POST `{mode}` | 200, 405 | GET `requireOperator` |
| POST | `/api/vision/capture` | `{window?}` opBody | 200 | |
| POST | `/api/vision/inspect` | `{path?, question}` (readBody) | 200 | not operator-approved wrapper |
| GET | `/api/games/catalog` | `?android=1` | 200 | any method accepted |
| GET | `/api/games/adapter/<name>` | - | 200 | any method, name unvalidated |
| GET | `/api/desktop/status` | - | 200 | |
| GET | `/api/desktop/apps` | - | 200 | |
| POST | `/api/desktop/inspect`, `/find`, `/read`, `/wait`, `/invoke`, `/setValue`, `/capture` | opBody | 200 | `invokeOperatorApproved` |
| GET/POST | `/api/voice/profile` | opBody | 200, 405 | GET `requireOperator` |
| POST | `/api/voice/speak` | `{text}` opBody | 200 | |
| POST | `/api/voice/stop` | `{}` | 200 | plain `invoke` |
| GET/POST | `/api/voice/live` | POST `{on:boolean}` | 200, 405 | GET `requireOperator` |
| POST | `/api/voice/turn` | opBody | 200 | |
| GET | `/api/audio/status` | - | 200 | |
| POST | `/api/audio/mode` | opBody | 200 | |
| GET | `/api/audio/devices` | - | 200 | |
| POST | `/api/audio/device` | opBody | 200 | |
| POST | `/api/audio/listen` | opBody | 200 | |
| POST | `/api/audio/cancel` | `{}` | 200 | plain `invoke` |
| GET | `/api/camera/status` | - | 200 | |
| POST | `/api/camera/enable` | `{}` opBody | 200 | |
| POST | `/api/camera/disable` | `{}` | 200 | plain `invoke` |
| GET | `/api/adb/status`, `/api/adb/devices` | - | 200 | |
| POST | `/api/adb/logcat`, `/screenshot`, `/install`, `/uninstall`, `/shell`, `/pull`, `/push`, `/open`, `/reboot` | opBody | 200 | `invokeOperatorApproved` |
| POST | `/api/adb/package` | readBody | 200 | plain `invoke('adb_package_info')` |
| GET | `/api/adb/storage` | - | 200 | |
| GET | `/api/browser/status` | - | 200 | |
| POST | `/api/browser/open`, `/search` | opBody | 200 | `invokeOperatorApproved` |
| POST | `/api/browser/fetch`, `/links` | readBody | 200 | plain `invoke` |
| POST | `/api/doc/find`, `/read` | readBody | 200 | plain `invoke` |
| POST | `/api/doc/create` | opBody | 200 | `invokeOperatorApproved` |
| GET | `/api/authority` | - | 200, 405 | grants + recent decisions |
| GET | `/api/evidence` | `?limit` | 200 | limit NaN bug; only mission/action receipts, summary fields |
| GET | `/api/dossier/permissions` | - | 200 | `requireOperator` |
| POST | `/api/dossier/permission` | `{artifact_profile_id, env_key, battery_digest?, scope?, ttl_ms?}` | 200, 400 `PERMISSION_KEY_INVALID`/`PERMISSION_BATTERY_DIGEST_INVALID` | 64-hex validation |
| POST | `/api/dossier/permission/revoke` | `{key}` | 200 | returns `ok: removed` |
| POST | `/api/authority/grant` | `{name, scope?, note?}` | 200, 400 `INVALID_GRANT`/`INVALID_GRANT_SCOPE` | standing grants only; class 2 refused |
| POST | `/api/authority/revoke` | `{name, scope?}` | 200, 400 `INVALID_REVOKE` | |
| GET | `/api/chat/history` | `?limit` | 200 | operator path |
| GET | `/api/pairing/offer` | - | 405 `PAIRING_OFFER_REQUIRES_POST` | deliberate |
| POST | `/api/pairing/offer` | `{}` (query `?usb=1`) | 200 `{available, reason?}` / `{available:true, address, forwarded, expires, qr}` | no client in repo (half-wired); QR lib loaded by absolute path under `E:/nodejs/.../openclaw/node_modules/qrcode`, missing -> `QR_LIB_UNAVAILABLE` |
| POST | `/api/chat` | `{message, delivery?, mode?}` | 200, 202, 400, 409, 429, 401/403/415 preread | see Verified working / Traps |
| GET | `/api/session/affordances` | - | 200 | `conversation_affordances` capability |
| POST | `/api/session/side-chat` | `{text?}` opBody | 200 | |
| POST | `/api/session/compact` | `{requestedBy?}` opBody | 200 | `requestedBy` body field forwarded |
| POST | `/api/session/fork` | `{at?, id?}` opBody | 200 | |
| * | `/api/events` | - | 200 SSE | no method guard; hello frame + bus events, 20 s keepalive |
| any | unmatched `/api/*` | - | 404 `NOT_FOUND` | returns `{error, path}` |

Auth middleware errors applicable to every `/api/*` route above (thrown as `HttpError`, rendered by `http-server.mjs` dispatch): 401 `ACCESS_REQUIRED`, 403 `HOST_DENIED`/`ORIGIN_DENIED`/`CSRF_REQUIRED`/`OPERATOR_REQUIRED`, 413 `BODY_TOO_LARGE`, 415 `JSON_REQUIRED`, 408 `REQUEST_TIMEOUT`, 400 `INVALID_JSON`/`REQUEST_ABORTED`/`REQUEST_FAILED`, 500 `INTERNAL_ERROR` (generic body; real reason not leaked).
