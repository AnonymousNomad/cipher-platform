# 05 - CIPHER INSTALL, PACKAGING AND BUILD IDENTITY

Date: 2026-12-05 (original note). Status updated: 2026-12-23 (WS-7 packaging audit).

**STATUS: SUPERSEDED for sections 2-4, 6 and 8.** The WinForms packaging lane this note
described (`desktop/Build-Package.ps1`, `desktop/Install-Cipher.ps1`, `desktop/dist/Cipher-*.zip`)
was deleted in commit 556ca38 ("Baseline: remove the UI face and desktop shell, rebuild from
scratch"). None of those paths exists in the repository or in git. D53 records the honest state:
the product has no installer and nothing to hash.

## 1. Current state (2026-12-23, MEASURED)

- There is no installer, no packaged artifact and no `dist/` directory in `E:\pc-manager`. The only
  desktop source is `desktop-app/` (CipherDesktop.csproj, MainForm.cs, Program.cs, icon), which
  builds a WinForms + WebView2 source shell; it is not packaged.
- The supported way to run Cipher is a checkout of this repository:
  1. Node.js 22.5+ (developed on Node 26) and `git clone`.
  2. `npm start` (or `scripts\cipher-service.cmd` for the production launcher). On first run the
     home is derived: `E:\CipherHome` when E: is writable, else `%LOCALAPPDATA%\Cipher`; if
     neither is writable boot fails with `CIPHER_HOME_UNAVAILABLE`. Set `CIPHER_HOME` to override
     (profile roots, drive roots and system directories are refused).
  3. Optional crash recovery: run `scripts\register-tasks.ps1` to create/repair `\Cipher`
     (AtLogOn) and the 5-minute `\Cipher-Watchdog` against repo scripts. **It is not run by anyone
     else and crash recovery is NOT active until the owner runs it.** On the original machine the
     old `\Cipher-Watchdog` task was Disabled and pointed outside the repo, so only AtLogOn start
     was live.
- The live daemon on port 8741 runs from the source tree, not from an installed package. On a
  git checkout `/health` reports the git build id (HEAD, `+dirty`, `+dirty?` or `unknown`).
  `BUILD.json` is a build output, not a tracked file: `scripts/write-build-json.mjs`
  (`npm run build:stamp`) writes it at the release/install root with `schema`, `generated_at`,
  `source: { commit, dirty }`, `tree_sha256`, `node`, `engine_build_id` (the written
  `CERTIFIED_BUILD_ID` pin) and `models: { certified_sha256 }` (the written
  `CERTIFIED_MODEL_SHA256` pin). `/health` reads `source.commit` (and optional
  `source.dirty`) from `ROOT/BUILD.json` (then `ROOT/../BUILD.json`) when git cannot answer,
  which is how an installed copy names its build. `BUILD.json` is listed in `.gitignore`;
  committing it would make the tracked-tree hash self-referential.
- Desktop build: `Microsoft.Web.WebView2` is pinned to `1.0.4402.50` and
  `desktop-app/packages.lock.json` is committed. `C:\Users\Grey_\.nuget\packages` is a dangling
  junction to a missing quarantine folder; building on this machine requires
  `NUGET_PACKAGES=E:\nuget-packages`. Repair or removal of that junction needs the owner's go.
  The desktop app derives its launcher path from the checkout (or `CIPHER_ROOT`) and its port from
  `CIPHER_PORT` (default 8741); no machine path is baked in.

## 1a. Clean-install gate (repo-owned, WS-7 item 6)

The phase-10 gate lives in the repository:

- `scripts/phase10-artifact.mjs` generates the artifact manifest over TRACKED files only
  (`git ls-files -z` from the source root), so a fresh clone matches it. The deterministic tree
  hash is sha256 over rows `path \0 bytes \0 sha256 \n`, ordered by path. The manifest carries
  the file list, the tree hash, and `source.commit` / `source.dirty` read from git. Untracked
  output (`artifacts/`, desktop `bin/`/`obj/`, `BUILD.json`) never moves the hash.
- `scripts/phase10-clean-install.mjs` runs the gate. Usage:
  `node scripts/phase10-clean-install.mjs [manifest.json] [result.json] [port] [enginePort]`.
  It verifies the source still matches the manifest, copies exactly the manifest's files into a
  temp install directory, writes `BUILD.json` into that copy, and boots the copy's
  `src/main.mjs` with a temporary `CIPHER_HOME`, a free `CIPHER_PORT` and
  `COVERT_ENGINE_EXE` pointed at a path that does not exist (the model and engine are separate
  artifacts and this gate must never load a second engine). It checks `/health` (and that
  `build` is the `BUILD.json` commit, not `unknown`), the self-written operator token in the
  temporary home, `/api/senses`, and that LIVE reports off; then it stops the daemon and proves
  both ports are closed and no process is left. It records what was NOT proven (a model turn, an
  engine load, the shipping format, the operator home). The gate is run by hand because it boots
  a daemon; a pass is recorded in the evidence workspace when it is run. The npm scripts are
  `gate:artifact`, `gate:clean-install` and `build:stamp`.

The manifest covers tracked files only, so commit the tree before generating a manifest for the
gate; an untracked checkout cannot match any manifest.

## 2. Historical measurements (kept only as superseded record)

The following was measured on 2026-12-05 against the then-present `desktop/` lane. It is retained
so older references are not mistaken for current instructions; every `desktop/` path below is
deleted:

- `desktop/Build-Package.ps1`, `desktop/Install-Cipher.ps1` and seven `Cipher-1.0.0`..`1.0.7`
  zips existed on disk at that time.
- The installer defaulted to `%LOCALAPPDATA%\Programs\Cipher`, which was never installed
  (`Test-Path` False); two orphan Start Menu shortcuts and a browser native-messaging manifest
  pointed at paths that did not exist.
- The old launcher state at `%LOCALAPPDATA%\Cipher\settings.json` named Qwen3.5-4B as
  `ModelPath` while the certified resident was Gemma-4 E4B (R5/R6). Do not reinstate that state
  file; the certified default in `src/engine/supervisor.mjs` is authoritative.

## 3. Same-device silent bootstrap (still true, MEASURED 2026-12-05)

A browser document navigation to the daemon's own loopback origin receives an operator session
with no token or pairing ritual (operator law 2026-11-21; `CIPHER_SAME_DEVICE_BOOTSTRAP`, on by
default, `0` disables). `CIPHER_SILENT_ORIGINS` remains empty/disabled: its value is unvalidated
and any non-empty value would silently widen session granting, so boot now refuses a non-empty
value (`CIPHER_SILENT_ORIGINS_DISABLED`).

## 4. What a real installer would still need

A packaged artifact is a separate build and is not claimed. A real installer would have to
bundle the Node runtime, the Covert Engine binary and certification record, a model artifact, the
dossier binary/store and a built CipherDesktop, write a `BUILD.json` with tracked-tree and
artifact hashes, and be acceptance-tested from that artifact. None of that exists today.
