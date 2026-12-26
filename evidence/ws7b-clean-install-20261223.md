# WS-7b clean-install gate (WS-7 items 6 and 7) - 2026-12-23

Status: implemented and unit/regression verified. The clean-install gate itself was NOT run by
this session (it boots a daemon); the parent runs it. No commit, no daemon start/stop/restart,
no model load, no download, no deletion, no git command issued by this session, no write under
E:\CipherHome. (Importing src/config.mjs in the regression tests still runs config's
pre-existing read-only git build probe, as it always does on module load.)

## What changed (file:line)

- `E:\pc-manager\src\build-stamp.mjs:12` - extracted `readBuildStamp(root)` from the
  config.mjs fallback. Same contract: read `ROOT/BUILD.json` then `ROOT/../BUILD.json`, take
  `source.commit` sliced to 12, append `+dirty` when `source.dirty` is truthy, return null
  when neither yields a usable commit.
- `E:\pc-manager\src\config.mjs:6,254-258` - imports `readBuildStamp` and calls it only in
  the `buildId === 'unknown'` fallback. Behaviour unchanged; only the call site was touched.
- `E:\pc-manager\scripts\phase10-artifact.mjs:17,48,64,81,97,121,142` - repo-owned manifest
  over TRACKED files only (`git ls-files -z`, `GIT_OPTIONAL_LOCKS=0`), sorted normalized
  paths, deterministic tree hash `sha256(path \0 bytes \0 sha256 \n)`, and
  `source.commit` / `source.dirty` read from git (`rev-parse HEAD` / `status --porcelain`;
  failed status is never reported clean). CLI: `node scripts/phase10-artifact.mjs [sourceRoot]
  [outFile]`.
- `E:\pc-manager\scripts\write-build-json.mjs:16,19,34,38,44,57` - writes `BUILD.json` with
  `{ schema, generated_at, source: { commit, dirty }, tree_sha256, node, engine_build_id,
  models }`. `engine_build_id` comes from `CERTIFIED_BUILD_ID` and
  `models.certified_sha256` from `CERTIFIED_MODEL_SHA256` in
  `src/engine/certified-identity.mjs` (no live operator state). CLI writes `BUILD.json` at
  the repo root.
- `E:\pc-manager\scripts\phase10-clean-install.mjs:24,41,49,72,104,115,155,353` -
  repo-owned gate. Verifies the source still matches the manifest (`verifySource`), copies
  exactly the manifest's files into a temp install dir (`copyManifestFiles`, refuses path
  escape with `MANIFEST_PATH_UNSAFE`, re-hashes the copy), writes `BUILD.json` into the copy,
  boots the copy's `src/main.mjs` with a temp `CIPHER_HOME`, free `CIPHER_PORT` /
  `COVERT_PORT`, and `COVERT_ENGINE_EXE` pointed at a path that does not exist
  (`buildInstallEnv`, also clears `CIPHER_SILENT_ORIGINS`, `COVERT_CERTIFIED_BUILD_ID`,
  `COVERT_CERTIFIED_BINARY_SHA256`, `CIPHER_ALLOW_CERT_OVERRIDES`). Checks `/health` and
  that `build` equals the BUILD.json commit and not `unknown` (`checkHealth`), that the
  temporary home has its self-written `state/http-auth/operator.token` (presence only; the
  value is never recorded, printed or hashed), `/api/senses` 200, and `/api/voice/live`
  `result.on === false`. Stops the copy with `--stop`, then proves both ports closed and the
  daemon PID not alive; records `not_proven`.
- `E:\pc-manager\.gitignore:22` - ignores `BUILD.json`.
- `E:\pc-manager\package.json:33-35` - scripts `build:stamp`, `gate:artifact`,
  `gate:clean-install`.
- `E:\pc-manager\docs\publication\05-CIPHER-INSTALL-AND-IDENTITY.md:29-36,44-66` -
  documents the BUILD.json contract (gitignored build output) and the repo-owned gate procedure;
  it claims no gate pass.
- Tests:
  - `E:\pc-manager\tests\ws7b-build-stamp.test.mjs` (9 tests) - `readBuildStamp` boundaries
    and config.mjs call site in a temp non-repo tree.
  - `E:\pc-manager\tests\ws7b-artifact-manifest.test.mjs` (12 tests) - tracked-only manifest,
    deterministic tree hash, git error seams, pins, `writeBuildJson`, .gitignore and
    package.json wiring.
  - `E:\pc-manager\tests\ws7b-clean-install-gate.test.mjs` (8 tests) - verifySource,
    copyManifestFiles (exact files, no untracked, path-escape refusal), expectedBuild,
    checkHealth, buildInstallEnv, and copy + BUILD.json health expectation.

## Validation run (from E:\pc-manager, node E:\nodejs\node-v26.4.0-win-x64\node.exe)

Command for the new tests:
`node --test --import ./tests/isolation.mjs tests/ws7b-build-stamp.test.mjs tests/ws7b-artifact-manifest.test.mjs tests/ws7b-clean-install-gate.test.mjs`

- FAIL-BEFORE (unmodified tree): exit 1 - `tests 29`, `pass 0`, `fail 29` (missing
  `src/build-stamp.mjs` and the three `scripts/*`; no test passed accidentally).
- PASS-AFTER (implemented): exit 0 - `tests 29`, `pass 29`, `fail 0`, `cancelled 0`,
  `skipped 0`, duration 1501.7 ms.
- Targeted regression (config importers / launcher / isolation), same runner:
  `tests/ws7-home-derivation.test.mjs tests/ws7-env-refusals.test.mjs
  tests/cipher-home-guard.test.mjs tests/cipher-home-guard-surface.test.mjs
  tests/production-flag-contract.test.mjs tests/isolation-guard.test.mjs
  tests/dossier-launcher-binding.test.mjs`
  exit 0 - `tests 38`, `pass 38`, `fail 0`, `cancelled 0`, `skipped 0`, duration 2283.1 ms.
- `node --check` passed on `src/build-stamp.mjs`, `src/config.mjs`,
  `scripts/phase10-artifact.mjs`, `scripts/write-build-json.mjs`,
  `scripts/phase10-clean-install.mjs`.

## What is NOT verified

- The clean-install gate has NOT been run: no daemon was booted or stopped, so no gate pass/fail
  exists yet. The parent runs it and records the result.
- If the copied daemon refuses to boot with `COVERT_ENGINE_EXE` absent, the gate reports
  `INSTALLED_DAEMON_EXITED_BEFORE_HEALTH` (or `INSTALLED_DAEMON_NEVER_ANSWERED_HEALTH`) and
  `daemon_log_tail`; that must be recorded as a finding rather than starting a real engine.
- The artifact writer's real git calls (`git ls-files -z`, `rev-parse HEAD`,
  `status --porcelain`) were not executed against the repo; they are exercised through the
  injected git seam only. The `gate:artifact` and `build:stamp` CLIs were not run against the
  real repo. (The only git shells that ran came from src/config.mjs's pre-existing build probe on
  import inside regression tests.)
- `BUILD.json` does not exist in the repo yet; it appears when the parent runs
  `node scripts/write-build-json.mjs` (`npm run build:stamp`), and is ignored by git.
- Live `/health` build value, `/api/senses`, `/api/voice/live`, and operator-token creation
  in the installed copy are covered only by pure helper tests and the gate code, not by a live
  boot.
- Full suite not run (parent runs it through the pre-push gate).

## Parent notes before running the gate

- Commit first: the manifest hashes TRACKED files only (`git ls-files -z`), so the new
  `scripts/*` and `src/build-stamp.mjs` must be tracked before `gate:artifact` runs or the
  copied tree will lack them. Do NOT commit `BUILD.json` (gitignored; self-referential).
- Suggested sequence:
  1. `node scripts/phase10-artifact.mjs E:\pc-manager <manifest.json>`
  2. `node scripts/phase10-clean-install.mjs <manifest.json> <result.json> [port] [enginePort]`
     (ports optional; free loopback ports are chosen when omitted).
- Gate exit code 0 requires every check true, including ports closed and daemon PID not alive.

## Out-of-lane findings

- `tests/production-flag-contract.test.mjs:35-36` creates `C:/CipherMissions/production-flag-<stamp>` outside the isolation preload's temp `CIPHER_HOME`; ran unchanged as regression, passed.
