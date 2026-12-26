WS-7 packaging/launcher slice - 2026-12-23

1. CHANGED
- src/config.mjs:56-77 deriveCipherHome (CIPHER_HOME; E:\CipherHome if E: writable; %LOCALAPPDATA%\Cipher; else named CIPHER_HOME_UNAVAILABLE); :97-121 refuse non-empty CIPHER_SILENT_ORIGINS and COVERT_CERTIFIED_BUILD_ID/BINARY_SHA256 unless CIPHER_ALLOW_CERT_OVERRIDES=1; :141-150 CIPHER_EDITION_INVALID instead of silent fallback; :272-297 securitySurface() boot report; stale comment fixed.
- src/home.mjs:23-40 ensureHome wraps mkdir failure as named CIPHER_HOME_UNAVAILABLE.
- scripts/cipher-service.cmd:16 crash-recovery note; :27-75 config block derives repo from %~dp0.., node chain (%CIPHER_NODE% > PATH > E:\nodejs), home/port, validates via config.mjs, logs to %HOME_DIR%\state, env-overridable asset paths, --print-config.
- scripts/launch.ps1:8 exports resolved CIPHER_PORT to the launcher.
- scripts/register-tasks.ps1 NEW (not run).
- scripts/reload-tested-runtime.mjs: config-derived home/ports, written cert pins, requires only one enabled recovery task, env-overridable control-plane DB.
- desktop-app/MainForm.cs:18-45 Port (CIPHER_PORT) and Launcher (walk up / CIPHER_ROOT) derived; :112 port-named error.
- desktop-app/CipherDesktop.csproj:15,18 pins WebView2 1.0.4402.50 + RestorePackagesWithLockFile; desktop-app/packages.lock.json NEW.
- README.md:5,96,104-135,178-194,252; package.json:21 engines >=22.5; docs/publication/05-CIPHER-INSTALL-AND-IDENTITY.md rewritten SUPERSEDED/current state.
- tests/ws7-home-derivation.test.mjs (5), tests/ws7-env-refusals.test.mjs (7) NEW.

2. VALIDATION
Dry-run: scripts\cipher-service.cmd --print-config (no daemon start)
- none: node=C:\NomadicLabs\runtime\node-v26.4.0-win-x64\node.exe repo=E:\pc-manager home=E:\CipherHome port=8741
- CIPHER_HOME=C:\Users\Grey_\AppData\Local\Temp\cipher-ws7-dryhome, CIPHER_PORT=8821, CIPHER_NODE=E:\nodejs\node-v26.4.0-win-x64\node.exe: node=E:\nodejs\...\node.exe repo=E:\pc-manager home=...\cipher-ws7-dryhome port=8821
- CIPHER_PORT=8822: node PATH, home=E:\CipherHome, port=8822
- CIPHER_NODE only: node=E:\nodejs\...\node.exe, home=E:\CipherHome, port=8741
Tests: node --test --import ./tests/isolation.mjs tests/ws7-home-derivation.test.mjs tests/ws7-env-refusals.test.mjs tests/isolation-guard.test.mjs -> 14/14 pass. Related existing 6 files -> 49/49 pass. node --check on 5 changed JS files exit 0. PS parse register-tasks.ps1/launch.ps1 0 errors. dotnet build -c Release succeeded (0 errors, 1 pre-existing WindowsBase warning). Emulated boot report prints [cipher] security {...} line.

3. PARENT MUST VERIFY BY RESTARTING THE DAEMON
After restart: GET /health 200 on 127.0.0.1:8741 with real build; boot log carries the [cipher] security line (home=E:\CipherHome, port=8741, production/lean true, silent_origins disabled, pins written); daemon READY on tier cipher; a fresh start via scripts\cipher-service.cmd logs to E:\CipherHome\state and honours CIPHER_PORT/CIPHER_HOME (test with a spare port); desktop app connects to the overridden port.

4. OWNER'S NAMED GO STILL NEEDED
- Run scripts\register-tasks.ps1 to create/repair \Cipher (AtLogOn) and \Cipher-Watchdog (5-min). Until then crash recovery is NOT active.
- Repair/remove the dead C:\Users\Grey_\.nuget\packages junction (build used NUGET_PACKAGES=E:\nuget-packages).

OUT-OF-LANE FINDINGS
- docs/screenshots/model-menu-open-1440x900.png IS tracked (404,757 bytes); README link kept.
- scripts/edition-gate-tests.mjs expects old silent invalid-marker fallback; now refused (not edited).
- scripts/s3-gate-test.mjs sets COVERT_CERTIFIED_* without CIPHER_ALLOW_CERT_OVERRIDES=1; now refused (not edited).
- Early dry-run mkdir probe created empty C:\Users\Grey_\AppData\Local\Cipher\state (no files; left, no deletion).
