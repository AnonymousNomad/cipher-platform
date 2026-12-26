# WS-3 item 9 — certified engine gate hardening (2026-12-23)

Scope: FINISH_LINE_PLAN_20261223.md WS-3 item 9, three LOW correctness fixes plus the unused certification exports. No commit (parent verifies and commits). No model load, no engine start, no daemon start/stop, no download, no git mutation, no credential read, no real engine binary hashed.

## Changes (file:line)

1. **Listener hash is no longer capped** — `E:\pc-manager\src\engine\certified-gate.mjs:49-68`
   `sha256File(file, maxBytes = 64 * 1024 * 1024)` and `fs.createReadStream(file, { start: 0, end: maxBytes - 1 })` replaced by `sha256File(file)` with `fs.createReadStream(file)`: the whole file is hashed. Chosen over a refusal-by-name because the whole file is the evidence; no `identity_check_incomplete` path was needed.

2. **Verdict cache dropped on reload** — `E:\pc-manager\src\engine\supervisor.mjs:13` (import `resetCertifiedEngineGate`), `:1199-1203` (`reloadEngine` calls `resetCertifiedEngineGate()` as its first statement, before `applyBinding`). It runs on a refused reload too (harmless: costs one re-verification, never certifies on stale evidence). `src/models/swap.mjs` was NOT changed: `reloadEngine` lives in supervisor.mjs, so the reset belongs there and covers every caller (swap, boot, API).

3. **`rosterKnowsModel` checks the selectable roster** — `E:\pc-manager\src\engine\supervisor.mjs:14` (import `ROSTER` replaces `MODEL_REGISTRY`), `:648-660`: `ROSTER.some(...)` instead of `MODEL_REGISTRY.some(...)`. A registry-only, on-disk artifact (e.g. `internvl3-2b`, `qwen4-35b-a3b`, `swift-qwen4-35b-a3b`, `inkling-2-mini`, `z-image-turbo`, `lfm25-2.6b-uncensored-q8`, `gemma4-26b-a4b-uncensored-heretic`) is now refused by the start gate.

4. **`certificationFor` / `allCertifications` REMOVED, not used** — `E:\pc-manager\src\models\certification.mjs:117, 126-131`. Reason: both had zero callers; the per-tier lookup the roster needs already exists as `verificationFromRecord()` in `roster.mjs` (which reads through `readCertificationRecord`), and the gate consumes `certifiedDigests()`. `roster.mjs` is not in this lane's owned files, so wiring the duplicates there was not appropriate; removing the second, unused way to read the record removes drift. The module exports `recordCertification`, `certifiedDigests`, `readCertificationRecord` unchanged.

5. **Tests**
   - New: `E:\pc-manager\tests\ws3-gate-hardening.test.mjs` (6 tests: 64 MiB+tail whole-file hash via fake socket + fake exec; cached verdict survives `reloadEngine` drop; `rosterKnowsModel` selectable-roster rule; dead exports gone; teardown). Uses a temporary 64 MiB boundary file and a dummy bearer token in a temp dir — no real engine binary hashed, no live token read.
   - Changed: `E:\pc-manager\tests\unknown-model-gate.test.mjs` — iterates `ROSTER` (selectable) instead of `MODEL_REGISTRY` and adds "a registry-only model is refused: the selectable roster is the gate". Reason: the gate now consults the selectable roster; the old fixture asserted the gate accepted registry-only entries. The old `missing > 0` assertion (registry entries whose files were deleted) was removed because all five selectable tiers exist on disk; the existsSync check on every entry is unchanged and no security assertion was loosened.

## Fail-before (unmodified source, `--import ./tests/isolation.mjs`)

`tests/ws3-gate-hardening.test.mjs tests/unknown-model-gate.test.mjs`: tests 10, pass 5, fail 5.
- `a registry-only model is refused`: FAIL — `rosterKnowsModel` accepted `internvl3-2b`.
- `the listener binary is hashed whole, not only its first 64 MiB`: FAIL — observed digest `dbfaca26...` (64 MiB prefix) instead of `dd246c31...` (whole file).
- `reloadEngine drops the cached gate verdict`: FAIL — `cached: true` survived `reloadEngine`.
- `rosterKnowsModel consults the selectable roster`: FAIL — accepted `internvl3-2b`.
- `certificationFor and allCertifications are no longer exported`: FAIL — functions still exported.
(First draft of the test file imported certified-gate before setting `COVERT_PORT`, so the gate probed the default port 8788 and got 401 UNAUTHORIZED; the test now binds its fake socket and sets `COVERT_PORT` before any product import. No credential was sent — only the dummy test token.)

## Pass-after

`tests/ws3-gate-hardening.test.mjs tests/unknown-model-gate.test.mjs`: tests 10, pass 10, fail 0 (exit 0).

## Regression set (after change; `--import ./tests/isolation.mjs`)

`certified-gate-classification.test.mjs`, `named-capability-gate.test.mjs`, `serving-truth-ws3.test.mjs`, `model-swap-identity.test.mjs`, `ws2-side-fork.test.mjs`, `supervisor-ownership.test.mjs`, `model-artifact-identity.test.mjs`: tests 59, pass 59, fail 0, skipped 0 (exit 0).

## NOT verified / remaining risks

- The full suite (1,800+ tests) was NOT run here — the parent runs it through the pre-push gate.
- No live engine was loaded or swapped; the cache-reset proof uses a refused `reloadEngine` (`NO_OWNED_ENGINE`, no spawn/kill) plus a fake socket. A real swap's reset is by the same single call, not measured live.
- The certified binary is 747,008 B; hashing the whole file has no measured cost consequence at that size (only the 64 MiB+1 boundary file was timed, ~1 s in test).
- Pre-existing working-tree changes in `docs/` (modified ADD-A-MODEL.md, archived docs renames) were present before this lane and were not touched.
- `unknown-model-gate.test.mjs` no longer asserts a missing-on-disk selectable tier (all five exist today); the missing-file branch of `rosterKnowsModel` is covered only by the non-existent-path case.
