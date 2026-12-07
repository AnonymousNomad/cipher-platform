# 05 - CIPHER INSTALL, PACKAGING AND BUILD IDENTITY

Date: 2026-12-05
Author: minimax, Worker Mesh assignment pc-manager
Labels: VERIFIED / MEASURED / NOT VERIFIED / BLOCKED

## 1. The headline

Cipher Platform is packaged and was installed. It is not installed now. The process listening on 8741 is not the product - it is the repository source tree.

## 2. Packaging exists - MEASURED

E:/pc-manager/desktop is a .NET WinForms packaging lane, not an Electron or Tauri one. An earlier search in this project for electron-builder, tauri.conf.json, forge.config, NSIS, wxs, appxmanifest and Cargo.toml returned zero hits and was WRONG: it searched for the wrong ecosystems.

- desktop/Build-Package.ps1, 12,231 bytes
- desktop/Install-Cipher.ps1, 39,560 bytes; desktop/Install-Cipher.cmd, 420 bytes
- desktop/CipherDesktop/ - CipherDesktop.csproj, MainForm.cs (38,659 bytes), CipherSettings.cs, Native.cs, Program.cs, cipher.ico
- desktop/package/ - staging: backend, CipherDesktop, runtime, BUILD.json (4,359 bytes, 2026-11-20 18:12:57), cipher.ico, Install-Cipher.cmd, Install-Cipher.ps1, OFFLINE_GUIDE.md, README.md
- desktop/dist/ - seven packaged builds, Cipher-1.0.0-win-x64.zip (89,651,532 bytes) through Cipher-1.0.7-win-x64.zip (94,565,020 bytes, built 2026-11-20 18:14:04), plus five SUPERSEDED copies of 1.0.0

Cipher-1.0.7-win-x64.zip holds 471 entries with top level backend, BUILD.json, cipher.ico, CipherDesktop, Install-Cipher.cmd, Install-Cipher.ps1, OFFLINE_GUIDE.md, README.md and runtime. The 1.0.1 package carries CipherDesktop/Cipher.exe (389,120 bytes) and runtime/node.exe (103,230,280 bytes).

Install-Cipher.ps1 defaults InstallDir to LOCALAPPDATA/Programs/Cipher, sets the executable to InstallDir/Cipher.exe, and reports per-user, no elevation.

## 3. It is not installed - MEASURED

- Test-Path C:/Users/Grey_/AppData/Local/Programs/Cipher -> False
- Test-Path C:/Users/Grey_/AppData/Local/Programs/Cipher/Cipher.exe -> False
- Test-Path C:/Users/Grey_/AppData/Local/Programs/Cipher/runtime/node.exe -> False
- AppData/Local/Programs contains @opencode-aidesktop, @opencode-aidesktop.update-005A0F863E2EA1A9, Amazon, Antigravity IDE, Common, Microsoft VS Code, MiniMax Code and ZCode. No NomadicLabs, no Cipher.

Two orphan Start Menu shortcuts survive under Nomadic Labs:

- Cipher Partner Edition.lnk targets C:/Users/Grey_/AppData/Local/Programs/NomadicLabs/CipherPartner/CipherPartner.exe, TARGET_EXISTS False
- Uninstall Cipher Partner Edition.lnk targets powershell.exe with -File .../NomadicLabs/CipherPartner/uninstall.ps1 -Uninstall

Note the layout mismatch. The installer default is Programs/Cipher/Cipher.exe; the shortcut expects Programs/NomadicLabs/CipherPartner/CipherPartner.exe. The shortcut belongs to a different edition build.

The browser native-messaging manifest C:/Users/Grey_/AppData/Local/Cipher/integrations/cipher-native-host.json names path C:/Users/Grey_/AppData/Local/Programs/Cipher/Cipher.exe, which does not exist. The browser integration is dead too.

The launcher state C:/Users/Grey_/AppData/Local/Cipher/settings.json survives with BackendUrl http://127.0.0.1:8741, BackendDir E:/pc-manager, CipherHome E:/CipherHome, NodePath .../Programs/Cipher/runtime/node.exe, Provider covert, Edition operator, EnginePort 8788, StartBackend True, CloseToTray True, MinimizeToTray True, ModelPath E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf and a 64-character ModelSha256.

## 4. The live daemon is the source tree, not the product - MEASURED

GET http://127.0.0.1:8741/health returns 200 in 131 ms with:

    {"service":"cipher","auth":"session-v1","version":"0.1.0","build":"unknown"}

The listening process is pid 11208, started 2026-12-03 13:44:12, command line (separators normalised): E:/nodejs/node-v26.4.0-win-x64/node.exe src/main.mjs

That is the repository source. There is no BUILD.json at the repository root - only desktop/dist/BUILD-superseded-*.json and desktop/package/BUILD.json. So the running daemon has no build stamp and reports build unknown.

This matters because src/http-server.mjs states the reason the field exists: BUILD identifies which bytes are answering. A health check that only says something is listening cannot distinguish a deployed build from the process that was supposed to be replaced (measured 2026-11-22). The field is present and the value is unknown, so today the health check cannot do the one job it was written for. The packaged product carries BUILD.json at its root and would not have this problem.

## 5. The silent same-device bootstrap WORKS - VERIFIED

This corrects an earlier claim in this project that the acceptance path needs operator pairing or authorisation. It does not.

Measured sequence against 127.0.0.1:8741:

1. GET /health -> 200, the identity above, unauthenticated.
2. GET /api/session with no cookie -> 200 {authenticated:false}
3. GET / with Sec-Fetch-Dest document, Sec-Fetch-Mode navigate, Sec-Fetch-Site none -> 200, 14,551 bytes, Set-Cookie present (132 characters, value not printed).
4. GET /api/session with that cookie -> 200 {authenticated:true, role:operator, csrf redacted, expires 1796560867786}

So the hard product rule - Cipher must authenticate silently and automatically on the operator own laptop, never pairing codes, QR scans or manual tokens - is satisfied by the running build. No token file was read. The browser-navigation headers were sent by this worker lane, which src/http-server.mjs places in the same trust class as a lane that reads the operator token file, which the operator own law permits.

Also measured: /api/health, /api/state and /api/routes return 404 even with a valid session. They do not exist. The 401 previously seen on /api/health was the /api/ gate firing before routing, not a missing credential.

## 6. A live model drift in the launcher state - MEASURED, NOT FIXED

src/engine/supervisor.mjs line 56 sets CERTIFIED_ENGINE_MODEL to process.env.COVERT_ENGINE_MODEL or E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf, and its comment records that the binding moved away from Qwen3.5-4B (R3o) to Gemma-4 E4B (R5/R6).

The running engine agrees: pid 2336 serves --model E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf.

But the surviving launcher state names ModelPath E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf, and that file exists on disk (3,013,027,808 bytes, modified 2026-08-08 09:11:23).

So if the desktop shell were started or reinstalled with this state, StartBackend True would launch the engine on Qwen3.5-4B instead of the certified resident. That is the silent fallback the operator directive forbids, and it is one file away from happening.

## 7. Covert Coder is installed - MEASURED

C:/Users/Grey_/AppData/Local/Covert Coder holds aide-sovereign-workbench.exe (11,902,464 bytes), uninstall.exe (89,335 bytes) and resources/, 640 files and 177,336,052 bytes within four levels, directory modified 2026-10-17 19:47:26. No acceptance run has been performed on it.

## 8. What stands between here and an acceptance run on the installed product

1. Cipher must be installed. Install-Cipher.ps1 inside desktop/dist/Cipher-1.0.7-win-x64.zip installs per-user with no elevation to LOCALAPPDATA/Programs/Cipher.
2. The launcher ModelPath must be corrected to the certified Gemma-4 E4B GGUF, or cleared so the certified default applies, before any reinstall reads it.
3. The source daemon on 8741 must be stopped first. Install-Cipher.ps1 only stops a backend it owns under its own InstallDir, and the live daemon runs from E:/nodejs against the repository, so the installer would not stop it. Both would want port 8741, which src/main.mjs treats as the mutex.
4. Only then can the installed product be acceptance-tested, and only then would GET /health report a real build instead of unknown.

Items 1, 2 and 3 each cross a boundary the goal reserves for the operator: installing the product, changing which model it runs, and restarting the production daemon. None of them was performed.