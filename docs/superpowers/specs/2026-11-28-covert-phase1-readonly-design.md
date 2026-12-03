# Covert Phase 1 Read-Only Cohabitation Design

**Date:** 2026-11-28
**Status:** APPROVED BY OPERATOR QUESTIONNAIRE `ask_c13968eb28b73a297b4f7341`
**Owner:** minimax
**Goal:** `tg_x0kewx80fimwy7z0np`

## 1. Decision and scope

Build the first controlled connection between Cipher and Covert Coder through
Covert's existing loopback facade. Covert remains an independent workstation.
Cipher remains the primary intelligence, orchestration, memory, and product
authority. This is Phase 1 of the operator-approved sequence:

1. Desktop work-surface cohabitation (this design).
2. Selective LSP/DAP and Monaco capabilities (a later design).
3. Any governance unification (a separate operator decision only).

The implementation is confined to `E:\pc-manager`. Covert source is inspected
and executed, not edited. The existing Covert checkout is:

- path: `E:\covert-nightshift-integration`
- branch: `feat/cloudflare-workers-ai-glm-20261106`
- HEAD: `7e417a12b8c6732b5d4b4f4a0a4b7eca8b6815f4`
- pre-existing untracked evidence preserved exactly

No current Covert services are running. The only previous live client proof is
`C:\CipherProtect\covert-client-live-proof.json`, dated 2026-11-20. It is
historical evidence, not current-runtime certification.

## 2. Existing components to preserve and complete

- `src/covert/workbench-client.mjs` already discovers a facade, performs an
  automatic loopback session exchange (offer -> internal one-use proof ->
  Bearer session), and calls routes with Covert's envelope contract. This is
  invisible transport behavior, never a user pairing ritual.
- `tests/covert-workbench-client.test.mjs` already provides deterministic stub
  coverage for discovery, automatic session establishment, session reuse, and
  unavailability.

**Hard authentication rule (nomad, 2026-11-28):** no pairing codes, QR scans,
manual token entry, `window.prompt`, or any other pairing ritual on the owner
laptop. Authentication must be automatic and silent. Failure returns an honest
unavailable state instead of pairing UI. Cipher's existing WORK `08 PAIRING`
section and QR probe are removed by this phase, not reskinned. Dormant CHAT
recovery-token input/button code and its `/api/session/start` and
`/api/pairing/offer` browser callers are removed as well; the honest no-session
failure panel remains without any manual recovery action.
- `src/covert/veritas-bridge.mjs` remains a separate, read-only advisory bridge.
  This design does not replace it or create a second Veritas authority.
- WORK already has an established panel grammar, same-origin operator session,
  periodic probes, and honest unavailable states.

The existing `callApproved()` helper is not an acceptable Phase-1 execution
path: it prepares and approves an exact Covert operation itself. It will be
made fail-closed with `COVERT_MUTATIONS_DISABLED`, with a regression proving
that it cannot emit pairing, prepare, decision, or target-operation requests.
A later mutation design must bind any such operation to Cipher PLAN approval;
it must never silently self-approve.

## 3. Non-goals

- No Covert source, branch, configuration, dependency, or asset edits.
- No iframe, second IDE, Monaco host, LSP/DAP start, or raw JSON-RPC proxy.
- No generic facade proxy exposed to a model, browser, tool, or workflow.
- No Covert write, terminal, task execution, Git mutation, model start, provider
  call, download, deployment, production restart, or production model swap.
- No automatic launch or restart of a production Covert instance by Cipher.
- No pairing code, QR scan, manual token entry, pairing prompt, or pairing panel.
- No storage of full workspace trees, file contents, pairing proofs, Bearer
  tokens, Authorization values, or private repository inventories in reports.
- No product commit, product Git-index mutation, staging, or handoff. A local
  fixture commit inside the disposable acceptance workspace is permitted only
  to verify Covert's read-only Git projection.

## 4. Architecture

```text
Cipher WORK panel
  -> same-origin authenticated GET /api/covert/status
     -> pc-manager read-only Covert status service
        -> bounded read-operation allowlist
           -> existing workbench-client session support
              -> Covert facade on its configured loopback port
                 -> Covert typed backend
```

The status service is the only new daemon integration point. It is not a
workstation capability and is not included in the model's legal tool universe.
It exists for the operator-facing WORK surface and deterministic verification.

The client derives its `Origin` from the configured loopback façade origin, not
from a hard-coded production port. It presents that same origin for the internal
one-use-proof exchange and every subsequent read, because Covert binds both the
proof and the actor credential to it. `COVERT_FACADE_URL` and `COVERT_UI_URL`
accept only `http:` or `https:` on `127.0.0.1`/`localhost`, with no credentials,
query, fragment, or non-root path. Any other configuration fails before network
I/O.

The client gains a read-operation boundary with an exact method/path allowlist:

- `GET /api/health`
- `GET /api/workspace`
- `GET /api/git/status`
- `GET /api/lsp/status`

Other methods and paths are refused locally before any network request. The
existing low-level `call()` remains available for current deterministic tests,
but no server route, model tool, or WORK code receives a generic call capability.
The new status service uses only the allowlisted boundary.

## 5. Status contract

`GET /api/covert/status` requires the same authenticated operator session as
other Cipher API reads. It returns a bounded `cipher.covert.status/1` projection:

```json
{
  "schema": "cipher.covert.status/1",
  "at": "2026-11-28T00:00:00.000Z",
  "available": true,
  "reason": null,
  "facade": "http://127.0.0.1:4780",
  "ui": "http://127.0.0.1:4174",
  "health": { "observed": true },
  "workspace": { "observed": true, "entry_count": 2 },
  "git": { "observed": true, "git_repo": true, "branch": "fixture", "oid": "0123456789abcdef0123456789abcdef01234567" },
  "lsp": { "observed": true, "servers": [{ "language_id": "typescript", "status": "available" }] },
  "authority": {
    "session_established": true,
    "read_only": true,
    "mutation": "DISABLED"
  }
}
```

The exact inner shapes are normalized from observed Covert responses; missing
fields remain null. The serialized response is at most 16 KiB. Reasons are at
most 240 characters, branch names at most 128, and a Git OID is either null or
the observed full 40-character lowercase hexadecimal identity. Covert health's
absolute `workspace`, workspace `entries[].name`, and Git `changes[]` file paths
are dropped during projection; they never reach the response, logs, or report.
Workspace returns only the visible-entry count, and Git returns only branch,
OID, and a change count. Workspace counts
are non-negative integers describing the returned visible entries, which Covert
caps at 200; they are not represented as a whole-workspace total. LSP preserves
at most eight bounded `{language_id, status}` rows using Covert's actual states
`available`, `starting`, `running`, `stopped`, `error`, and `not_found`. Server
commands and arguments are never returned. A valid stopped, available, or
non-Git response is observed, not an error.

The contract never infers readiness from HTTP 200 alone. Each subsystem has its
own `observed` flag and bounded error state. WORK derives `UNAVAILABLE` when the
facade cannot be reached or its health state is `UNHEALTHY`, `AVAILABLE` only
when all four reads return valid responses and health is `HEALTHY`, and
`DEGRADED` when the facade answers but health is degraded/unknown or any
subsystem read fails or is malformed. A healthy facade with a failed workspace
or LSP read therefore remains `available: true` with that subsystem explicitly
unavailable, never a fabricated fully-ready result.

When the facade cannot be reached, the response is HTTP 200 with
`available: false`, a bounded `reason`, configured loopback `facade` and `ui`,
and `observed: false` subsystem projections. This lets WORK distinguish an
inactive optional integration from a Cipher daemon failure. Invalid configured
URLs, non-loopback URLs, malformed envelopes, and unexpected route errors are
bounded failures; they never trigger a fallback provider or a second backend.

A 2,000 ms TTL with at most one in-flight status request per daemon prevents
overlapping WORK refreshes from minting concurrent sessions or repeating a slow
workspace read. Expiry or an authentication refusal clears the cached session
and produces an honest state; it does not retry into an approval flow.

## 6. WORK cohabitation panel

Add `00C COVERT WORKBENCH` after the execution timeline and before `01 SYSTEM`.
Remove the legacy `08 PAIRING` section, its `/api/pairing/offer?usb=1` probe, and
its QR rendering from the owner-laptop WORK surface. No replacement pairing UI
is allowed. The Covert panel follows the existing fluid panel grammar and shows:

- `AVAILABLE`, `UNAVAILABLE`, or `DEGRADED`, based on observed subsystem state.
- Configured loopback facade and UI destinations.
- Workspace entry count when observed.
- Git repository state, branch, and bounded OID when observed.
- Bounded per-language LSP states when observed, with no implication that a
  server was started.
- `READ ONLY / MUTATIONS DISABLED` and the route provenance.
- An **Open Covert** anchor only when `available: true`, targeting the configured
  loopback UI with `target="_blank"` and `rel="noreferrer"`.

The anchor is navigation only. It does not launch a process, grant authority,
or call a mutation route. When Covert is unavailable, the panel displays the
reason and disables the anchor. The panel has no hidden specimen data and no
independent animation.

## 7. Isolated live acceptance

Use a fresh `HEAVY_CPU` Worker Mesh lease, not a MODEL lease. No model is loaded.
Run one owned Covert stack and one owned Cipher daemon at a time with:

- Covert UI/facade/arch/legacy on non-production loopback ports.
- Cipher on isolated port 8799 with fresh `CIPHER_HOME` on L:.
- `COVERT_FACADE_URL` pointing only to the isolated Covert facade.
- `AIDE_WORKSPACE` pointing to a fresh scratch workspace on L:.
- `AIDE_CLOSED_LOOP=0` and `AIDE_SELFIMPROVE_ROOT` redirected to that workspace.
- Existing typed `browser/dist` and installed dependencies; no build or download.

Covert's current browser `initializeAuthority()` automatically exchanges the
one-use proof on loopback, but its failure path falls back to `window.prompt`.
That fallback is not acceptable for installation. This phase does not edit
Covert source, so production installation remains blocked until a later
owner-assigned Covert hardening change removes the prompt fallback and
recertifies the installed UI. Nomad authorized installation once both products
are ready; that authorization does not waive this acceptance requirement.

Create a small scratch Git fixture with local-only identity and one fixture
commit. This is not a product commit and leaves both product repositories and
their Git indexes untouched.

The live verifier must:

1. Record exact Cipher and Covert branch/HEAD/dirty state before and after.
2. Start the owned Covert stack and wait for bounded readiness.
3. Exercise automatic silent session establishment and only the four allowlisted
   GET routes, with no code, QR, token entry, or dialog.
4. Confirm the scratch workspace count and scratch Git identity.
5. Confirm LSP status without starting a language server.
6. Assert that `callApproved()` fails before any network request.
7. Record the complete request method/path ledger, excluding proofs and tokens.
8. Keep two ledgers. The Cipher adapter ledger permits only session establishment
   and the four allowlisted GET routes. The Covert UI ledger permits public
   health/session establishment, `/ws`, and operations whose recorded authority
   `kind` resolves to `read` through Covert's `OPERATION_POLICY`. Read-only model
   or provider status is not a model start or provider chat. Any write, prepare,
   decision, terminal/task execution, model start, provider chat, or unclassified
   route fails the run. Unclassified calls are not accepted as reads merely by
   HTTP method; they must match Covert's authority `task_id` and recorded `kind`,
   with a `consumed` receipt for `POST /api/tasks/run` or `POST /api/models/import`.
   `POST /api/lsp/completion`, `/api/lsp/hover`, `/api/lsp/definition`,
   `/api/rg/search`, and `/api/problems/parse` are the expected route-owned
   `capability.read` cases. Any other unclassified call fails closed.
9. Capture WORK connected and unavailable states and the Covert UI's automatic
   session state with no console/page errors and no dialog. Any prompt, QR,
   pairing-code input, or request for manual token entry fails the run; the
   verifier dismisses it only to continue teardown, never to authenticate.
10. Stop every owned process, verify all isolated ports close, remove generated
    session-token artifacts if any, release the lease, and preserve a sanitized
    report with exact code/content identities.

Production 8741, 8788, 4173, 4777, 4778, and 4779 remain untouched. The
Covert worktree and its pre-existing untracked files must be byte/state-equivalent
before and after the run.

## 8. Deterministic tests and negative controls

Add focused tests for:

- Exact read-operation allowlist and pre-network refusal of other operations.
- Automatic one-use-proof session behavior remaining intact with no visible
  pairing code, QR, token field, prompt, or WORK `08 PAIRING` section.
- `COVERT_MUTATIONS_DISABLED` before any network request from `callApproved()`.
- Unavailable, degraded, malformed-envelope, and non-loopback states.
- Status projection bounds and omission of full trees, source text, proofs, and
  Authorization values.
- WORK connected/unavailable markup, disabled anchor behavior, and provenance.
- No generic Covert capability registration in the model's legal tool universe.
- Single-flight refresh and session-expiry behavior without an approval retry.

Follow RED-before/GREEN-after for each behavior change. Existing Veritas,
PLAN MODE, DSH, and delegation tests are compatibility controls, not replacements
for the new live proof.

## 9. Evidence and acceptance

Phase 1 is accepted only when all are true:

- Focused new and existing Covert client/server/WORK tests pass.
- The complete Cipher suite finishes with exact totals and no new failure.
- A real isolated Covert stack serves the bounded read contract through its
  actual facade, and WORK renders it without browser errors.
- The request ledger proves read-only behavior and no self-approval path.
- Unavailable and degraded states remain honest.
- No pairing code, QR, token field, prompt, or pairing panel appears; the old
  WORK QR panel and probe are gone.
- Exact Covert and Cipher source states are preserved.
- Every owned process is stopped, every isolated port is verified closed, and
  the resource lease is released.
- The sanitized JSON report, request ledger, and connected/unavailable captures
  are retained under `E:\pc-manager\artifacts`.

That acceptance establishes Phase-1 controlled cohabitation only. It does not
certify Covert's whole capability matrix, selective LSP/DAP/Monaco integration,
governance unification, production cutover, installation readiness, or the larger
real-project loop. Installation additionally requires the separate Covert
prompt-fallback hardening described above.
