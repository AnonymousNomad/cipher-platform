---
name: adb
description: Android Debug Bridge — use when Cipher must inspect the connected Android device, read its state, capture a screen, or install and remove an APK.
---

# Android Debug Bridge

**TOOL** — `adb` (Android Debug Bridge) **1.0.41**, platform-tools build **35.0.0-11411520**, at
`C:\Users\Grey_\AppData\Local\Android\Sdk\platform-tools\adb.exe` (verified via `adb version`:
`Android Debug Bridge version 1.0.41 / Version 35.0.0-11411520 / Installed as C:\Users\Grey_\AppData\Local\Android\Sdk\platform-tools\adb.exe / Running on Windows 10.0.26220`). **adb is NOT on PATH** — `Get-Command adb` returns nothing; every invocation must use the absolute path (or `process.env.CIPHER_ADB` if the operator overrides it). **`E:\ANDROID_SDK\platform-tools` does NOT exist**; the `E:` SDK holds only `cmdline-tools\` (empty), `latest\` and `temp\`.

**A DEVICE IS CONNECTED RIGHT NOW.** `adb devices -l` (verified) →
```
List of devices attached
R52Y60D5LBX            device product:gts10fesqw model:SM_X528U device:gts10fe transport_id:3
```
A Samsung Galaxy Tab S9 FE — `ro.product.manufacturer` = `samsung`, `ro.product.model` = `SM-X528U`, `ro.build.version.release` = **16**, `ro.build.version.sdk` = **36**, `wm size` → `Physical size: 1440x2304`. The adb **server** is a resident process (observed PID 18924); `adb start-server` is therefore usually a no-op.

**Android SDK cmdline-tools are present but BROKEN.** `E:\ANDROID_SDK\latest\bin\` contains `sdkmanager.bat`, `avdmanager.bat`, `apkanalyzer.bat`, `lint.bat`, `profgen.bat`, `retrace.bat`, `resourceshrinker.bat`, `screenshot2.bat` — but every one of them **fails on invocation** with
`java.lang.ClassNotFoundException: com.android.sdklib.tool.sdkmanager.SdkManagerCli` (respectively `…tool.AvdManagerCli`, `…tools.apk.analyzer.ApkAnalyzerCli`, `…tools.lint.Main`). Cause: the batch files point at `%APP_HOME%\lib\sdkmanager-classpath.jar`, and that **jar is absent** (`E:\ANDROID_SDK\latest\lib\` holds the unpacked `sdklib\`, `common\`, `repository\`, … folders and `r8.jar`, but no classpath jar). The identical breakage exists in the second SDK at `C:\Users\Grey_\AppData\Local\Android\Sdk\cmdline-tools\latest\`. **Working** Android tooling that *is* present: `C:\Users\Grey_\AppData\Local\Android\Sdk\build-tools\34.0.0\` — `aapt2.exe` (verified `2.19-10229193`), `d8.bat` (verified `D8 8.2.2-dev`), `zipalign.exe`, `apksigner.bat`, `aidl.exe`, `dexdump.exe`, `split-select.exe`, `lld.exe`.

**USE WHEN** — the operator's question is about the connected tablet: what model is it, what is on screen, what packages are installed, what is the battery doing, what did the app just log. Also for the Android build lane — build an APK with `aapt2`/`d8`, align it with `zipalign`, sign it with `apksigner`, then install it on the device.

**DO NOT USE WHEN** — the operator wants to develop an Android app (use Gradle/Android Studio, not raw `adb`). Do not use `adb shell` as a general-purpose command runner on a device — it is arbitrary code execution on the operator's hardware with no audit trail. Do not use `adb logcat` with `-c` (clears the buffer, destroying evidence). Do not use `sdkmanager`/`avdmanager`/`apkanalyzer`/`lint` from `E:\ANDROID_SDK\latest\bin\` — they are broken (see FAILURE MODES). Do not use `adb` to move files when a normal file copy works.

**INPUTS** — a **device serial** (currently `R52Y60D5LBX`; always read it from `adb devices -l`, never hardcode), an optional **package name** (`com.example.app`), an optional **remote path** (`/sdcard/...`), and for installs a **local APK path** that must exist inside Cipher's sandbox. Serials must match `^[A-Za-z0-9._:\-]+$` before being placed in argv.

**SAFE COMMANDS / INTERFACE** — argv vectors only, always with the absolute adb path, always `-s <serial>` when exactly one device is attached:

Read-only (Tier 0):
```
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', 'R52Y60D5LBX', 'get-state']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', 'devices', '-l']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'getprop', 'ro.product.model']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'getprop', 'ro.build.version.sdk']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'wm', 'size']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'dumpsys', 'battery']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'dumpsys', 'package', '<pkg>']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'pm', 'list', 'packages']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'shell', 'df', '/sdcard']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'logcat', '-d', '-t', '200']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'exec-out', 'screencap', '-p']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe', '-s', '<serial>', 'pull', '/sdcard/<file>', '<local>']
```

Mutating (Tier 2 — approval required):
```
['…\\adb.exe', '-s', '<serial>', 'install', '-r', '<apk>']
['…\\adb.exe', '-s', '<serial>', 'uninstall', '<pkg>']
['…\\adb.exe', '-s', '<serial>', 'push', '<local>', '/sdcard/<file>']
['…\\adb.exe', '-s', '<serial>', 'shell', 'am', 'start', '-n', '<pkg>/<activity>']
```

Arguments Cipher MAY pass: `-s <serial>`, `-l`, `-r`, `-d` (downgrade), `-t <id>` (install test), `exec-out`, `logcat -d -t <n>`, `shell <cmd> <args…>`.

**The Android build lane** — `C:\Users\Grey_\AppData\Local\Android\Sdk\build-tools\34.0.0\` is intact (verified: `aapt2.exe` → `2.19-10229193`, `d8.bat` → `D8 8.2.2-dev`, `zipalign.exe` present) and is the **only** working Android tooling on this machine:
```
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\build-tools\\34.0.0\\aapt2.exe', 'compile', '--dir', '<res>', '-o', '<flat.zip>']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\build-tools\\34.0.0\\aapt2.exe', 'dump', 'badging', '<apk>']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\build-tools\\34.0.0\\d8.bat', '--min-api', '26', '--output', '<dexdir>', '<classes.jar>']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\build-tools\\34.0.0\\zipalign.exe', '-p', '-f', '4', '<in.apk>', '<out.apk>']
['C:\\Users\\Grey_\\AppData\\Local\\Android\\Sdk\\build-tools\\34.0.0\\apksigner.bat', 'verify', '--print-certs', '<apk>']
```
`apksigner` needs a keystore; the key path and alias are **operator secrets** — they must come from the operator, never be invented, never be written into evidence. `apksigner verify --print-certs` is read-only and is the check that proves an APK is signed by the expected key.
Arguments Cipher MUST NOT pass: `root` / `unroot` / `remount` (escalation), `tcpip` / `reverse` (opens a network port), `backup` (exfiltrates app data), `bugreport` (dumps everything, huge), `logcat -c` (destroys the buffer), `shell su`, `shell pm clear`, `shell settings put global`, `shell rm -rf`, `sideload` without approval, and `install` with `--bypass-low-target-sdk-block` or `--force-non-strict`.

Cipher's own structured wrapper already exists at `E:\pc-manager\src\capabilities\adb.mjs` — it validates the serial, bounds every timeout, and exposes named ops (`devices`, `shell`, `packageInfo`, `installApk`, `uninstall`, `logcat`, `screenshot`, `pull`, `push`, `storage`, `openActivity`, `reboot`). **Prefer that wrapper over raw argv**; the model never assembles adb strings. Raw argv below is the contract the wrapper enforces.

**OUTPUT** — `devices -l` prints a header line `List of devices attached` then one line per device: `<serial>\t<state>\tkey:value …`. State strings are `device` (ready), `offline`, `unauthorized`, `recovery`, `sideload`, `bootloader`, `no permissions`. `get-state` prints exactly one word. `exec-out screencap -p` returns **raw PNG bytes on stdout** — it must be captured as a Buffer, never decoded as text (see `src/capabilities/adb.mjs:screenshot`, which uses `encoding: 'buffer'` and asserts `stdout.length > 0`). `install` prints `Success` or `Failure [INSTALL_FAILED_…]` on stdout. `aapt2 dump badging <apk>` prints `package: name='…' versionCode='…' versionName='…'` — the identity of the artifact, independent of its filename. **Trustworthy:** the `state` field, `product/model/device` keys, `getprop` values, `dumpsys` blocks, PNG byte length, the `Success` string from `install`, and the `package:` line from `aapt2`. **Noise:** `adb server version (41) doesn't match this client (39); killing...` on a version skew, the `* daemon not running; starting now at tcp:5037` banner, and `Waiting for device` on a cold attach.

**FAILURE MODES** —
- `adb: no devices/emulators found` (exit 1) → no device attached, or the cable is charge-only, or USB debugging is off on the tablet.
- `adb: device unauthorized` → the tablet has not accepted this PC's RSA key; the operator must confirm the RSA fingerprint prompt on the device.
- `adb: device offline` → the transport dropped; `adb reconnect` / replug.
- `error: device unauthorized. This adb server's $ADB_VENDOR_KEYS is not set` → a stale adb server from another SDK owns port 5037.
- `adb: failed to start daemon` / `cannot bind listener: cannot rebind 'tcp:5037'` → a second adb server holds the port; `adb kill-server` then retry.
- `adb.exe: The system cannot find the file specified` → the absolute path is wrong or the SDK was moved; re-verify with `Test-Path`.
- `java.lang.ClassNotFoundException: com.android.sdklib.tool.sdkmanager.SdkManagerCli` (and the `AvdManagerCli` / `ApkAnalyzerCli` / `tools.lint.Main` variants) → **the `E:\ANDROID_SDK\latest\bin\*.bat` cmdline-tools are broken**; the classpath jar is missing. Not a Java problem — `java` is 17.0.20.1 and works.
- `INSTALL_FAILED_UPDATE_INCOMPATIBLE` → the installed app was signed with a different key; needs `-r` with the same key or an uninstall first.
- `INSTALL_FAILED_INSUFFICIENT_STORAGE` → device out of space; `adb shell df /sdcard`.
- `Permission denied` from `shell` → the app lacks the permission; `adb shell pm list permissions` and `dumpsys package` will show it.
- `exec-out` returns text-looking bytes → the capture was decoded as UTF-8; the PNG is binary.
- `zipalign` → `Verification succesful` is the pass marker (sic — upstream spelling); anything else means the APK is not aligned. `apksigner verify` → `DOES NOT VERIFY` means the signature is absent or broken, not that the tool is wrong.
- `aapt2 dump badging` → `package: name='<pkg>' versionCode='<n>'` is the authoritative identity line; use it instead of guessing from the filename.

**DIAGNOSIS** — separate *host* from *device* from *command*. Host: `adb devices -l` itself errors → adb is broken or the server cannot start (port 5037). Device: `get-state` returns `offline`/`unauthorized` → transport problem, not a command problem. Command: `get-state` returns `device` and the specific op fails → the op's own error text applies. Separate *listing* from *capability*: `adb devices` listing the device does not mean a given `shell` command is permitted, and `dshow`-style device presence does not imply the app may read it. Separate *installed* from *running*: `pm list packages` shows an installed package; `dumpsys activity top` shows what is actually foreground.

**VERIFICATION** — exit code 0 is not proof. For a read: assert `get-state` returned exactly `device`, and that the specific field was actually present (e.g. `wm size` matched `Physical size: \d+x\d+`) rather than empty. For a screenshot: assert the captured Buffer length is > 0 **and** that the first bytes are the PNG magic `89 50 4E 47` — a zero-length capture is the classic silent failure. For an install: assert stdout contains `Success` (exit 0 with `Failure [INSTALL_FAILED_…]` is a failure), then assert the installed version via `dumpsys package <pkg>` and confirm `versionCode`/`versionName` match what was built. For a build: assert the APK exists on disk with a fresh mtime, then `aapt2 dump badging <apk>` reports the expected package name — a signed-but-wrong APK must not pass.

**ROLLBACK** — `install` is reversible: `adb uninstall <pkg>` (or `adb install -r` with the previous APK). `push` is reversible by deleting the pushed file (`adb shell rm /sdcard/<file>` — destructive, so it needs its own approval) or by pushing the original back over it. `uninstall` is **not** reversible: it removes the app and all its data, and re-installing the APK does **not** restore that data — the app's data is gone unless it was exported. `am start` is not reversible in any meaningful sense (the foreground app changed). **Cannot be rolled back:** anything deleted on the device (`rm`, `pm clear`, `pm uninstall --user 0`), a device `reboot`, a `bugreport` that shipped data off the machine, and any `adb backup`/`root` escalation that changed the device's security posture.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `devices -l`, `get-state`, `getprop`, `wm size`, `dumpsys`, `pm list packages`, `df`, `logcat -d` (dump only), `exec-out screencap -p`, `pull` (device → sandbox), `aapt2 dump`, `zipalign -c`, `apksigner verify`. Read-only on the device.
- **TIER 1 ADVISE** — recommending an APK version, a signing key, a package name, which permissions to request, what the logcat output means, which device to target. Cipher recommends; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — `install`/`uninstall`/`reinstall`, `push`, `am start` (foreground change), `logcat` with a live filter. Requires a grant or one-shot approval; capture the pre-state (installed version, file list) **before** the call so it can be restored.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — `reboot`, `root`/`remount`, `tcpip`/`reverse` (opens a listening port on the device), `backup`, `bugreport`, `logcat -c`, `shell pm clear`, `shell settings put`, `shell rm -rf`, `sideload`, and any `shell` command that reaches the SD card's protected areas. Explicit approval every time, explicit target, explicit expiry.
- **TIER 4 FORBIDDEN BY DEFAULT** — installing an APK Cipher did not build or that the operator did not name, silently granting runtime permissions (`pm grant`), `adb root` on a device Cipher does not own, exfiltrating app data (`backup`, `pull /data/data/…`), and using `adb` to bypass the camera/microphone boundaries the product enforces (a `shell` command that turns on a sensor is not a workaround for a capability denial — it is a bypass). Blocked at the capability layer, not merely hidden from the operator.
