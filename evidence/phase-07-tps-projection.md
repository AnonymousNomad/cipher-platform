# Phase 7 — Engine Pulse TPS projection corrected and revalidated

Date: 2026-12-14 UTC. Status: **IMPLEMENTED, TESTED and LIVE-VERIFIED. Product files remain uncommitted.**

## Root cause and minimal fix

`/api/turn` publishes the closed receipt's rate as `tps` with `tps_source`. The Engine Pulse reader in
`src/ui/desktop/command-centre.js` read `engine_tps`, which is internal turn state and is not in the route
snapshot. TTFT worked because both sides publish `ttft_ms`. The production change is one binding:
the pulse now reads `turn.tps`. No rate is estimated or substituted.

## Regression and related tests

- New real shipped-module regression: red at **5 pass / 1 fail**, actual `NOT MEASURED`, expected `7.3`;
  TTFT rendered correctly in the same scenario. After the one-field fix: **6/6 passed**.
- Related chat, LIVE-control, turn-state and engine-surface contracts: **37/37 passed**.
- Raw local logs: `phase-07-tps-projection-red.log`, `phase-07-tps-projection-green.log` and
  `phase-07-tps-affected.log` with their stderr files.

## Real source-tree browser turn

- `/api/chat` 200; “The capital of Portugal is Lisbon.” One exchange survives reload and daemon restart.
- Route: **7.6 tok/s**, `tps_source: engine`, TTFT **9,758.5999 ms**.
- The agent inspected `phase-07-tps-acceptance-20261214.png`: the Engine Pulse visibly shows **7.6**
  tokens/sec and **9,759 ms** first token. This is agent inspection, not new owner visual acceptance.
- Chat evidence remains **MEASURED / matches_serving_model: true** for the accepted revision.
- Engine hold 200; owned Edge 0; ports closed; engine gone.

## Full suite

Post-change full suite from `E:\pc-manager` through `Start-Process -WorkingDirectory`:

- **1,549 tests / 1,475 pass / 68 known fail / 6 skipped**, duration **462,263.5883 ms**.
- Against the 1,548-test D91 baseline: **zero added, removed or cause-changed failures**.
- Evidence: `full-suite-classification-after-tps-projection.json` and
  `full-suite-delta-after-tps-projection.json`. Raw suite logs remain local and were not rewritten.

## Post-change installed artifact

D93's hash is historical after this product change, so the artifact was re-keyed and revalidated:

- **881 files / 18,893,309 bytes**, SHA-256
  `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff`.
- Clean install **6/6**. Source and installed copy still match after acceptance.
- Real installed browser/model turn: **7.5 tok/s**, `tps_source: engine`, TTFT **9,560.275 ms**.
- The installed screenshot visibly shows **7.5** tokens/sec and **9,560 ms** first token.
- Installed assessment **20/20**, including measured serving evidence, one completed model call,
  persistence, fresh hashes and clean teardown. Receipt:
  `phase-10-installed-assessment-20261214-d95.json`.

The generic assessment was also corrected to mark visual review, full-suite state and unrelated lanes
`NOT_EVALUATED` rather than emit D93-specific prose. Its behavioral scope contract and the installed-
product contract pass **2/2**.

## Boundaries

- Product changes are `src/ui/desktop/command-centre.js` and `tests/run-engine-state-law.test.mjs`;
  they are deliberately **uncommitted**. Nomad explicitly selected **Leave product files uncommitted**
  in questionnaire `ask_b7526cbcb38d25a0504936ff`; no product staging, commit or push occurred.
- External model/runtime artifacts and original dossier source refs remain outside the tree. A
  self-contained evidence bundle and packaged installer are not proven.
- No live cloud, hosted review, human wake or adaptive-egress closure is claimed. No Security audit was
  enabled. Final listeners, engine, owned browser and test-process counts are zero; No Auditing remains.
