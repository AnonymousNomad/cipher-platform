# Threat matrix per phase

Date: 2026-12-05. Author: minimax (MiniMax Code), for nomad. Correct any line.

This is the one item from the operator's list that did not exist: what can go wrong in
each phase, what stands in the way today, and what is still open. Every control line
cites the record that holds it. A line with no record is not a control.

## How to read it

- CONTROL EXISTS - built, and a test or a measured run holds it.
- NOT VERIFIED - built, but the thing that would prove it was not run.
- OPEN - not built, or the decision is unmade.
- NEEDS HIS WORD - outside the authorised areas, or it spends something.

## Cross-cutting: the boundary battery

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| An unauthenticated, forged, cross-site or over-sized request reaches a handler | 29 checks over 149 parsed routes: every route refuses unauthenticated, a forged cookie is refused, a POST without CSRF is refused, a cross-site Origin and a foreign Host are refused, over-limit and non-JSON bodies are refused, traversal serves nothing outside the UI root | docs/audit/2026-12-05-security-boundary.md | CONTROL EXISTS |
| A test run touches production | The battery ran on an isolated daemon; production 8741/8788 contacted: no; external origins: 0 | same | CONTROL EXISTS |

## Phase C - the cloud tier becomes real

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A model enables a provider or raises a ceiling | Every slot defaults OFF; a slot cannot be enabled without a ceiling; only the operator may change either; every write is atomic and read back before it is reported | src/cloud/state.mjs, docs/design/2026-12-05-cloud-tab-dsh.md | CONTROL EXISTS |
| A key reaches a log, a receipt, a URL or the screen | A credential is reported as PRESENCE only; every returned string is redacted, so a provider that echoes the key back cannot put it in a receipt | docs/audit/2026-12-05-secret-handling.md | CONTROL EXISTS |
| A call is made with no ceiling, or a cost is invented | The meter reports MEASURED, NOT_REPORTED or PARTIAL, never a silent zero; a ceiling that cannot be evaluated refuses the call | src/cloud/meter.mjs | CONTROL EXISTS |
| The machine's context payload travels to a cloud model | The payload never travels; the model is handed the result of the tool it asked for | src/cloud/provider.mjs | CONTROL EXISTS |
| The operator reads a panel this tree does not serve | The production daemon still serves the OLD projection, so the panel shows its "no provider block" line | docs/plan/2026-12-05-finish-line.md | NEEDS HIS WORD - a production restart |
| A real call spends credits with no ceiling in force | C4, the real gate, has never run: one live discovery and one real metered call | same | NEEDS HIS WORD |
| A cloud mission overlaps a local mission and its real call is refused | The guard observes the PROCESS and the cloud adapter is fire-and-forget | docs/design/2026-12-05-phase-4-harness-egress-wiring.md | OPEN - the overlap policy must be chosen BEFORE the tier is enabled |

## Phase D - the operator's DSH plugins

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| Cipher becomes dependent on DSH, or DSH branding appears on a Cipher surface | DSH is reference material; nothing was vendored and no file was copied out of his install | docs/design/2026-12-05-phase-d-dsh-capabilities.md | CONTROL EXISTS |
| A ported capability can reach the network or write | review_mandate and challenge_mandate are read-class, local, egress none, bound in the seam; 11 laws, 202 of 202 neighbours | same, docs/plan/2026-12-05-finish-line.md | CONTROL EXISTS |
| The game preset runs against worktrees outside the authorised areas | The preset is DESIGNED, not built; its two absolute worktree lanes are named and unbuilt | same | NEEDS HIS WORD |
| His DSH install breaks silently | The preset is a pnpm `link:` into a OneDrive handoff folder; if that folder moves or is cleaned, the preset breaks with no error | same, section 5 | OPEN - it is his install, not this project's |
| A second memory store disagrees with Cipher's own | The memory pair is deferred until Cipher's memory design settles | same | OPEN - my sequencing call, not his |

## Phase 4 - containment

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A path escapes its scope because the root came from the request | Roots never come from a request and a caller-supplied root list is ignored BY CONTRACT; one mechanism, one refusal vocabulary; 31 laws | docs/design/2026-12-05-phase-4-containment.md | CONTROL EXISTS |
| The two listPresets call sites regress to a 500 | They were changed and read back, but no contract drives them | same | NOT VERIFIED |
| The static-serve sibling case is reachable | The URL parser makes it unreachable; the policy-level law covers the policy, no end-to-end HTTP proof was run | same | NOT VERIFIED |

## Phase 4 - pairing

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A QR code carries the operator's standing credential | The grant is single-use, five-minute, digest-only, of the same 64-hex shape; it is redeemed once, on POST /api/session/start alone, and opens no other route | docs/design/2026-12-05-phase-4-pairing-grant.md | CONTROL EXISTS |
| A page can fetch the offer with a GET | The offer is a CSRF-protected POST that reads no file; a GET is refused 405 | same | CONTROL EXISTS |
| The grant survives a restart | No grant is persisted; a daemon restart kills every live grant and the operator reloads the page. Deliberate | same | CONTROL EXISTS |
| The tablet path is broken by the change | The request shape is preserved by construction and by contract, but NO real tablet scanned a real code, and no QR was rendered in a test because the route needs a live adb forward | same | NOT VERIFIED |

## Phase 4 - egress

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A page POSTs to a foreign origin | `form-action 'self'` was added; `connect-src 'self'` already closed fetch; the one `target="_blank"` link is loopback-gated | docs/design/2026-12-05-phase-4-browser-egress.md | CONTROL EXISTS |
| A page navigates away to a foreign origin | No shipping CSP directive governs top-level navigation, so the law is the SOURCE law: no UI file may construct an outbound URL | same | CONTROL EXISTS - by source law, not by header |
| The CSP's effect in a live browser is unobserved | The header was read from a real response on a scratch daemon | same | NOT VERIFIED |
| A mission leaves the machine | A LOCAL mission runs inside the guard; the report travels as `run.egress`; 13 laws | docs/design/2026-12-05-phase-4-harness-egress-wiring.md | CONTROL EXISTS |
| A child process escapes the guard | `terminal_execute` can reach the network from a process the guard cannot see | same | OPEN - a capability-class question |
| A mission that throws loses its receipt | No run is built, so no egress record exists; the guard is still uninstalled by its `finally` | same | OPEN |
| Two overlapping local missions record each other's attempts | Fail-closed by design; `scope: 'HARNESS_PROCESS'` is the field that makes the reading correct | same | CONTROL EXISTS - and the reason the scope field exists |

## Phase 4 - refusals and secrets

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A client mistake is answered 500 instead of a typed refusal | `/api/pending/decide` now answers its module's typed code; the droid vocabulary is declared once; the supervisor refusal is no longer a 200; godot presets answer a typed 403 | docs/design/2026-12-05-phase-4-refusals.md | CONTROL EXISTS |
| Another route hides an untyped refusal | 149 branches were scanned; no other route was re-audited beyond that scan | same | OPEN |
| A credential in a blocked tool call's arguments reaches disk or the screen | The projection withholds the arguments on all three routes; the ledger's text fields and stored results are scrubbed at the sink; the arguments stay byte-exact in the ledger because an approved action must run exactly what was proposed | docs/audit/2026-12-05-pending-projection.md | CONTROL EXISTS |
| The withheld-argument change is proven in a browser | The two UI panels were not rendered for this change; the proof script was not run against a live daemon; no pending record was opened by the resident inside a live turn | same | NOT VERIFIED |
| A secret reaches a persisted turn, a memory record or a world-readable file | 15-case contract, RED then GREEN; the scrubber's shapes, the persistence paths, a real temp directory's ACL after the real function ran, and a masked input are all verified | docs/audit/2026-12-05-secret-handling.md | CONTROL EXISTS |
| The engine's `/v1/events` accepts an Authorization header instead of a query token | `subscribe()` has NO importer anywhere in src; the certified engine was not started; production 8788 was not contacted | same | NOT VERIFIED |
| The production engine token directory's ACL | The hardening runs; the production directory was not inspected | same | NOT VERIFIED |

## Supply chain

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A third-party package ships inside Cipher | Cipher ships no third-party npm code and no vendored library | docs/audit/2026-12-05-supply-chain.md | CONTROL EXISTS |
| The product cannot start on a machine without an outside checkout | The boot path depended on a module OUTSIDE the repository; fixed with a failing-first contract | same, docs/plan/2026-12-04-release-readiness.md | CONTROL EXISTS |
| A known advisory sits in a dependency tree | No registry advisory scan of EITHER product was run: it needs outbound registry access, which was not authorised | docs/audit/2026-12-05-supply-chain.md | NEEDS HIS WORD |
| Covert Coder's tree carries a native module risk | Covert declares 8 runtime dependencies including native `node-pty`, with a lockfile and an installed tree; it was NOT audited | same | OPEN - Covert is a separate product with its own mission |

## Phase 2 - the walkthrough

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| A green gate is read as visual acceptance | The walkthrough's own verdict is not the acceptance; the desktop-chat offline state was found by READING THE SCREENSHOT, not by any contract | docs/plan/2026-12-04-release-readiness.md | CONTROL EXISTS - by rule |
| The instrument asserts a negative its evidence cannot support | D1 fixed: the negative is computed over the full text and the body-level fact is recorded; the falsifier found 0 offending rows in 104 | docs/audit/2026-12-05-fault-injection-cancelled-run.md | CONTROL EXISTS |
| A partial run is mistaken for a full measurement | The cancelled run's report carries `verdict: null` and `controls: null`; its record says so in section 0 | same | CONTROL EXISTS |
| The probe scope is narrowed to make a number look better | Scope KEPT by decision: 13 of 39 views make no request of their own, and those probes are the only measurement of the shared strip's honesty | docs/audit/2026-12-05-phase2-review-judgement.md | CONTROL EXISTS |
| The 121 reviews are closed by a run that never finished | They are not. A completed walkthrough is still required | docs/audit/2026-12-05-fault-injection-cancelled-run.md | OPEN |

## Phase 5, Covert, Phase 6, Phase 7

| Threat | What stands in the way | Evidence | State |
| --- | --- | --- | --- |
| The IDE writes without a checkpointed path | G2 is CLOSED: the seam's file_write is bound to the proven scoped write path, which takes a checkpoint before the write and refuses without an operator approval. The IDE still has no write control of its own, so the threat cannot occur | docs/design/2026-12-05-harness-write-binding.md | CONTROL EXISTS |
| The remaining gaps are judged from the plan rather than the product | G11 to G15 of the 2026-12-05 refresh were judged against the built product; two changed status and three did not. The SAME ids mean different gaps in the 2026-12-01 register, so every reference must name the register | docs/audit/2026-12-05-gap-judgement-g11-g15.md | CONTROL EXISTS |
| A Covert fix is committed by habit | The Covert mission forbids commits; ten defects are open and several need a product decision | same | CONTROL EXISTS - by mission |
| Design and investigation are presented as installed proof | No installation or acceptance run has happened | same | OPEN |
| Release notes are written from memory | They are planned to be written from evidence | same | OPEN |

## Standing risks that are not phases

| Risk | What it means | State |
| --- | --- | --- |
| E: and L: share one failing physical disk with no second copy | Every write to a suspect volume is read back | OPEN - no repair authorised |
| RAM headroom is about 4.4 to 7.3 GB free of 16 GB | A real local model run competes with everything else | OPEN |
| Two weights are reported broken and not repaired | The local lineup is smaller than it looks | OPEN |
| In-process vision on the certified runtime is BLOCKED | `mtmd.h` is absent and the ABI mismatches | OPEN |
| An orphaned node process from 2026-12-03 is alive | PID 18336, parent gone, listening on nothing, one outbound TLS connection; a Cipher daemon shape | NEEDS HIS WORD - it is not this worker's process |

## What this document does not claim

It does not claim the product is secure. It claims which threats have a control, which
control is verified, and which is not. No line here was written from memory: every
control cites a record, and every OPEN line names what would close it.
