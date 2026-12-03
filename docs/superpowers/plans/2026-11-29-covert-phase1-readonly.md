# Covert Phase-1 Read-Only Cohabitation Implementation Plan

**Date:** 2026-11-29  
**Specification:** `docs/superpowers/specs/2026-11-28-covert-phase1-readonly-design.md`  
**Goal:** Complete specification §9, without product commit/staging or Covert source edits.

> **Execution correction:** an initial untracked `src/covert/client.mjs` and
> `tests/covert-client.test.mjs` implemented a configured-Bearer/model-status
> contract. That contract is not the approved design. Its 9/9 result is retained
> only as rejected-approach evidence, not as Phase-1 verification. Replace that
> work with the specified existing automatic one-use-proof transport and
> `cipher.covert.status/1`; do not build on the incorrect API.

## Fixed boundaries

- Modify only the assigned Cipher checkout `E:\pc-manager`; inspect/execute but
  never edit `E:\covert-nightshift-integration`.
- Preserve all pre-existing dirty/untracked files and both Git indexes. No
  product commit, staging, dependency installation, download, production
  restart/cutover, model/provider action, generic mutation, or paid call.
- Keep automatic same-device authentication invisible. No pairing code, QR,
  manual token, prompt, or pairing recovery UI in WORK/CHAT.
- Only `GET /api/health`, `/api/workspace`, `/api/git/status`, and
  `/api/lsp/status` cross the Covert read boundary. Session establishment is
  the separate existing offer/one-use-proof exchange. `callApproved()` fails
  locally with `COVERT_MUTATIONS_DISABLED` before any network request.
- Add only the operator-facing `GET /api/covert/status`; no generic Covert
  proxy, workstation capability, resident/model tool, LSP/DAP/Monaco expansion,
  or governance unification.

## Step 1 — Rebaseline and durable evidence

1. Record Cipher and Covert branch, HEAD, and short status before edits; retain
   the pre-existing state as the preservation comparator.
2. Confirm Covert `OPERATION_POLICY` classifications directly from its current
   authority ledger and actual typed response shapes. Do not infer reads from
   HTTP verbs.
3. Record the rejected client RED/GREEN logs separately from valid evidence.
4. Create isolated evidence directories; every harness returns nonzero on a
   failed acceptance predicate and records its shell exit independently.

**Evidence:** repository baseline JSON, ledger-classification receipt, rejected
approach note, and plan self-review.

## Step 2 — Repair the existing Covert client with RED/GREEN

**Files:** `src/covert/workbench-client.mjs`,
`tests/covert-workbench-client.test.mjs`; remove only the two incorrect
untracked files created in this session.

1. Extend the existing deterministic stub tests first for exact loopback URL
   validation (`http:`/`https:`, no credentials/query/fragment/non-root path),
   facade-derived Origin, exact four-route `read()` admission, pre-network
   refusals, bounded envelopes, session reuse, and session-expiry reset.
2. Run the test file alone and record the expected failure and exit code.
3. Preserve `ensureSession()`'s automatic offer/proof/Bearer behavior. Add a
   narrow `read(path)` boundary and validate configuration before network I/O.
4. Make `callApproved()` return/throw the stable
   `COVERT_MUTATIONS_DISABLED` refusal before offer, pair, prepare, decision,
   or target-operation traffic. The generic low-level `call()` remains only as
   the specified existing compatibility surface; it is never passed to WORK,
   the daemon route, or model tools.
5. Run the focused file to GREEN, then the existing HTTP same-device/silent
   origin controls individually with independent exit codes.

**Evidence:** valid client RED and GREEN logs; sanitized stub request ledger;
zero mutation/session requests on the refusal control.

## Step 3 — Add the bounded status projection and daemon route

**Files:** new `src/covert/status.mjs`, new `tests/covert-status.test.mjs`,
`src/server.mjs`, and a focused server-route test.

1. Write projection/service tests first for the literal
   `cipher.covert.status/1` schema; facade/UI destinations; independent
   health/workspace/Git/LSP observation and error states; visible-entry and
   change counts; bounded branch/OID/LSP rows; `authority` read-only flags;
   `AVAILABLE`, `DEGRADED`, and `UNAVAILABLE`; 16 KiB/240/128/eight-row bounds;
   2,000 ms TTL; one in-flight refresh; and session-expiry behavior.
2. Include malicious sensitive fixture fields and prove absolute workspace
   paths, entry names, change paths, source text, proofs, tokens, Authorization
   values, LSP commands, and arguments never enter the serialized response.
3. Watch these tests fail for the missing projection/service; implement only
   the bounded adapter over `read()` and existing automatic session support.
4. Add `GET /api/covert/status` inside Cipher's existing authenticated operator
   router. Test 401 without a session and 200 with an isolated same-device
   session, plus non-GET rejection and unavailable-as-HTTP-200 behavior.
5. Assert no new workstation capability or resident/model tool registration.

**Evidence:** status RED/GREEN logs, route 401/200 receipt, projection-size and
redaction checks, TTL/single-flight counters, model-tool inventory control.

## Step 4 — Implement WORK cohabitation and remove pairing rituals

**Files:** `src/ui/desktop/work.html`, `work.js`,
`design-work-ui.css` as needed; `src/ui/desktop/index.html`, `app.js`; focused
UI tests using the repository's installed browser/runtime tooling.

1. Write failing browser/DOM controls for `00C COVERT WORKBENCH` after execution
   timeline and before `01 SYSTEM`, connected/degraded/unavailable rendering,
   disabled/enabled Open Covert navigation, route provenance, bounded LSP/Git
   fields, no independent animation, and no launch/mutation action.
2. Write failing controls proving WORK `08 PAIRING`, its QR image/probe, CHAT
   recovery-token input/button, and browser `/api/session/start` and
   `/api/pairing/offer` callers are gone while the honest no-session panel
   remains. Do not remove unrelated assessment prompts or native server auth.
3. Implement the minimum markup/style/script changes; keep the existing still
   visual grammar and automatic session behavior. Do not add specimen data.
4. Run focused UI controls to GREEN and inspect connected/unavailable captures.

**Evidence:** UI RED/GREEN logs, DOM assertions, browser request/console/dialog
ledger, connected and unavailable screenshots.

## Step 5 — Real isolated Covert/Cipher acceptance

**Fixture:** owned non-production Covert UI/facade/arch/legacy ports; Cipher
8799; fresh `CIPHER_HOME` and scratch Git workspace on L:; existing typed
`browser/dist` and installed dependencies; `AIDE_CLOSED_LOOP=0`; redirected
self-improvement root; no model loaded or provider chat.

1. Acquire a fresh `HEAVY_CPU` Worker Mesh lease only after preflight proves
   the required artifacts, free isolated ports, and production ports untouched.
2. Record both repositories' exact branch/HEAD/dirty state. Start one owned
   Covert stack and one owned Cipher daemon with bounded readiness and finally
   cleanup. Never stop or restart an unowned listener.
3. Exercise automatic session establishment and exactly four reads against a
   local-only fixture commit. Verify workspace count, Git identity, and LSP
   status without starting a server. Prove `callApproved()` pre-network refusal.
4. Capture WORK connected, degraded where safely inducible, and unavailable;
   capture Covert UI automatic session state with no dialog, QR, pairing input,
   prompt, console error, or page error. Any such ritual fails acceptance.
5. Maintain two sanitized request ledgers. Cipher adapter entries permit only
   session establishment and four reads. Covert UI public health/session/`/ws`
   entries are explicit; every other operation must resolve through Covert's
   `OPERATION_POLICY` task/kind to `read`, including the named consumed-receipt
   exceptions. Unknown/unclassified routes fail closed.
6. Stop owned processes in `finally`, verify isolated ports closed, remove only
   generated session-token artifacts, release the lease, and compare repository
   state byte-for-byte. Production 8741, 8788, 4173, 4777, 4778, 4779 remain
   untouched.

**Evidence under `E:\pc-manager\artifacts`:** sanitized JSON report, two request
ledgers, exact code/content hashes, connected/degraded/unavailable captures,
console/dialog results, repository preservation, process/port/lease cleanup.

## Step 6 — Compatibility, full suite, and delivery

1. Run each verified focused Covert client/status/server/UI test separately.
2. Run existing Veritas, PLAN MODE, DSH, delegation, HTTP authentication, and
   resident/tool-universe compatibility controls individually. Skips are
   `NOT_TESTED`, never passes.
3. Run `npm test` once after all focused controls are green; capture exact
   totals, exit code, duration, failures, and skip identities. Investigate every
   failure; never weaken or hide a check to manufacture success.
4. Confirm no owned listener/process remains, leases are released, and only the
   intended Cipher source/test/plan/artifact changes exist beside all preserved
   pre-existing work. Covert must be unchanged.
5. Deliver exact evidence paths, fresh totals, explicit `NOT_TESTED` items, and
   limitations. Phase 1 is not complete unless every §9 gate is satisfied.
   Installation remains blocked on the separately assigned Covert prompt
   fallback hardening and installed-product acceptance.

## Plan self-review

- **Spec coverage:** §4 transport in Step 2; §5 route/projection in Step 3;
  §6 WORK in Step 4; §7 real acceptance in Step 5; §8 controls throughout;
  §9 evidence/cleanup in Steps 5–6.
- **No placeholder tasks:** every behavior has a failing control before its
  implementation and a real-runtime or real-browser acceptance where required.
- **No scope expansion:** no Covert edits, generic model capability, mutation,
  product Git mutation, production installation, or later-phase integration.
- **Honest completion:** the rejected 9/9 model-status client result is not
  counted; only the replacement spec-conformant evidence can close the goal.
