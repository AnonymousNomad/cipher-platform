# Cipher Platform — Monday morning evaluation

Date: 2026-12-14. Status: **SUPERSEDED AS INCOMPLETE by `FULL_PROJECT_AUDIT_20261214.md`. The local-preview/install distinctions below remain useful, but this is not the complete audit Nomad required.**

## Executive verdict

Cipher is a real running local system, not a plan or a blockout. On Nomad's laptop, with the existing
external model and runtime artifacts, it can be installed as a hash-keyed directory tree, answer a real
browser/model turn, persist that turn, and prove measured serving evidence. It is useful for supervised
local engineering and operator evaluation now.

It is **not ready for a general public installer, redistribution or production release**. The verified
artifact is a directory tree, not a packaged installer. External model/engine/voice/dossier dependencies
are not bundled; the copied dossier still resolves five original source refs and zero archive refs; no
product licence has been chosen; live cloud, human wake and the adaptive/all-protocol network boundary
remain open. No percentage-complete estimate is given because the remaining work is gate-based, not linear.

## What is done and proven

| Area | Verified state | Evidence boundary |
|---|---|---|
| Public backup | Public repo with clean `main` 54ccc204 and `planning`; no tags or legacy secret history | Source backup only; no open-source licence or CI claimed |
| Product source | Clean product commit `c79b5f14ff6f1cef2031858e1677f6895bca2346` | External engine/model/runtime source and artifacts are separate |
| Current artifact | **881 files / 18,893,309 bytes**, SHA-256 `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff` | Hash-keyed tree plus external dependencies, not a packaged installer |
| Clean install | **6/6**; source and installed copy still match after acceptance | Temporary directory/home on the same host, not a new-machine proof |
| Installed real turn | **20/20** assessment; /api/chat 200, “The capital of Portugal is Lisbon.”, persistence across reload and daemon restart | Agent inspection, not new owner visual acceptance |
| Measured serving | **MEASURED / matches_serving_model: true**, accepted revision `0ff07297…`, authority `nomad` | Role qualification count 0; copied evidence chain has 5 source refs / 0 archive refs |
| Latest installed timings | **2,048 prompt / 7 completion**, **7.5 tok/s**, TTFT **9,560.275 ms**, one completed model call | Hardware/run specific, not a benchmark promise |
| Full suite | **1,549 / 1,475 / 68 known fail / 6 skipped**, zero failure-set delta against 1,548 | **Not an all-green suite**; the 68 remain classified known failures |
| Approval durability | Two real server processes; second execution refused; one durable claim | Fixture records UNKNOWN_TOOL, not a real tool side effect |
| Credential handling | Adversarial redaction/home/receipt tests; publication scans masked values | No live provider credential has been used by the agent |
| Client | Base face owner-accepted D61; regional drift measured; TPS defect fixed and rendered | LIVE card needs separate owner acceptance; TALK/PLAN/BUILD remain inert |
| LIVE file seam | Real KWS/STT/model/TTS spoken turn with complete stage timings | Not a physical human wake |
| Security proof | Restored immutable run: **637 events / 58 relevant**, named TCP/UDP controls, zero external tree attempts, **3/3 KWS**, No Auditing restored | **TCP/UDP only, that run only**; other protocols not verified |
| Delegation | Exact triggers, full durable conversation and transcript-free fixture receipts verified | Hosted reviewer not proven; needs operator credential and ceiling |
| Compaction | Mechanisms, persistence and inline-tool protections implemented/tested | Semantic summary unaccepted; current reduction unverified; rejected variants must not repeat |

## What is not finished or not verified

1. **General install/package boundary.** The repository does not contain the external engine, model,
   voice runtimes or dossier binary. A fresh-machine dependency manifest/package and a self-contained
   evidence bundle are not proven. Engine working-tree changes remain outside this product backup.
2. **Licence/provenance.** No product LICENSE is selected. External FFmpeg is not bundled and its GPLv3
   text was read. Wake-model Apache-2.0 declaration does not clear training-data/en.phone provenance.
   No redistribution or commercial packaging is cleared.
3. **Owner-facing acceptance.** The LIVE card has not been separately accepted. TALK / PLAN / BUILD only
   move a highlight; Nomad must give them real product meaning or remove them.
4. **LIVE boundary.** No human voice has woken Cipher; noisy-room human accuracy is unmeasured. The
   adaptive run has an unresolved external route context, so its NO NETWORK CALL condition is NOT
   VERIFIED. Other protocols are NOT VERIFIED. D92's declined audit renewal is not re-asked.
5. **Cloud.** No live provider mission, same-UI live parity, observed cost or hosted delegation review is
   proven. These need operator-held credentials and ceilings.
6. **Compaction.** Semantic Compact is not accepted and the current reduction is not verified. The D86
   24-token reduction is historical only; four extractive-index variants were rejected.
7. **Sandbox.** The sandboxed process inherits the host environment. D49 forbids a fourth attempt at the
   same environment-override method.
8. **Known failures and telemetry.** The classified 68 test failures remain. Engine KV bytes are
   NOT_MEASURED; no estimate may be substituted.
9. **Storage cleanup.** Exactly **86 C: temp directories / 1,812,134,612 bytes** are measured candidates,
   not deleted. No blanket deletion is claimed.

## Readiness by audience

- **Nomad, supervised local use on this laptop:** usable now as an operator/engineering preview.
- **Nomad, clean install from the named tree on this laptop:** verified, with external dependencies present.
- **Another machine or an unattended operator:** not yet; dependencies, installer, evidence portability and
  acceptance gates are incomplete.
- **Public download / redistribution / commercial packaging:** not ready and not licensed for that purpose.

## Ordered next work

1. Define the actual operator-install package and dependency/evidence manifest without silently bundling
   unlicensed artifacts. Prove a fresh-home install from that package.
2. Close the LIVE-card and composer-mode product decisions, then measure a real human wake if Nomad speaks
   at the machine. Keep network claims bounded to their actual protocol/run evidence.
3. Run live cloud and hosted review only with the operator's own credential and ceiling; compare the same
   evidence schema in the same UI.
4. Keep semantic-Compact tuning stopped unless a genuinely different method is chosen. Do not repeat D49's
   rejected sandbox method or the four failed extractive-index variants.
5. Re-run the full suite and hash-keyed installed acceptance after every subsequent product change.

**Bottom line:** the local platform is useful and demonstrably working. The next meaningful milestone is a
repeatable operator-install package with explicit dependencies and acceptance boundaries, not a claim that
the whole platform is finished.
