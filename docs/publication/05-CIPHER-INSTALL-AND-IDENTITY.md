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
- The live daemon on port 8741 runs from the source tree, not from an installed package. There is
  no `BUILD.json` at the repository root; `/health` reports the git build id (HEAD, `+dirty`,
  `+dirty?` or `unknown`).
- Desktop build: `Microsoft.Web.WebView2` is pinned to `1.0.4402.50` and
  `desktop-app/packages.lock.json` is committed. `C:\Users\Grey_\.nuget\packages` is a dangling
  junction to a missing quarantine folder; building on this machine requires
  `NUGET_PACKAGES=E:\nuget-packages`. Repair or removal of that junction needs the owner's go.
  The desktop app derives its launcher path from the checkout (or `CIPHER_ROOT`) and its port from
  `CIPHER_PORT` (default 8741); no machine path is baked in.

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
