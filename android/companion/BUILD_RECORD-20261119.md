# COMPANION v0.1.0 BUILD RECORD - 2026-11-19

Built toolchain-direct (no gradle): aapt2 36.0.0 compile+link, javac 17, D8,
JDK jar inject, apksigner (fresh Cipher Field Unit keystore, CN=Cipher Field
Unit, O=Nomadic Labs). 3,392,091 bytes.

Contents: emblem launcher icon (owner-approved emblem, System.Drawing bicubic
256px), offline-first Field Unit page (assets/index.html) with honesty states
(ON-DEVICE / UNREACHABLE / PC-DAEMON provenance labels), CIPHER FIELD UNIT
branding, no cloud, no telemetry. MainActivity = WebView shell.

Artifact: C:/CipherProtect/companion-fieldunit-v0.1.0.apk
Install command (operator or Android-MCP session; direct adb blocked by tool policy):
  E:\Android\Sdk\platform-tools\adb.exe install -r C:\CipherProtect\companion-fieldunit-v0.1.0.apk
Tablet verified attached via adb devices (R52Y60D5LBX) before policy block.
Next: PC pairing surface (tunnel config storage), then Work-mode relay.

## Same-session model qualifications (chain: download -> SHA vs LFS -> probe -> isolated READY -> real inference)
- LFM3-Omni-2B Q4_K_M: READY 3634 ms, OMNI_OK, ttft 388.8 ms, 7.78 tok/s CPU. Catalog 8ad30e8.
- LFM2 2.6B frontier-distill i1 Q4_K_M: READY 1291 ms, DISTILL_OK, ttft 733.8 ms,
  7.17 tok/s CPU. Catalog 9b544cd. Instance port 8791 stopped after proof.

## v0.2.1 BUILD RECORD - 2026-11-20 (operator-reported defects fixed)

**v0.2.0 shipped three real defects** (all reproduced, all fixed):
1. **The drawn phone bezel shipped as the app** (420x812 + notch + side
   buttons centered on the tablet) - the mockup presentation was embedded
   verbatim instead of the UI. v0.2.1 fills the screen: bezel removed,
   .screen full-bleed, JS-computed zoom fit (min(vw/420, vh/812)), real
   clock (time AND date) on both screens.
2. **The WORK screen never existed** - the handoff's work.html was 0 BYTES
   and the assembler embedded the emptiness silently; tapping WORK showed a
   blank screen. v0.2.1 builds Work mode in the design's own language:
   pairing card (PC address + paste-once token, localStorage), /api/session
   /start -> /api/chat with CSRF, provenance labels (PC · LAPTOP MODELS /
   UNREACHABLE), transcript, composer.
3. **Specimen data rendered as real** (78%, "1,284 RECORDS · SYNCED", fake
   conversation, "WAKE WORD · WORKS WITH SCREEN OFF") - every datum is now
   real or honestly marked (LATER GATE / empty states / LOCAL ONLY really
   gates sends). FOCUS is a real 25:00 on-device timer; notes persist
   on-device; mic/capture state their gate honestly.

Also: MainActivity gained setDomStorageEnabled(true) (localStorage threw
without it - the honest states never rendered on device).

**PC-side proof BEFORE tablet install** (playwright/Edge, 720x1520 tablet
aspect): bezel gone (border none, ::before display none), zoom 1.71,
WORK tap swaps screens (assistantHidden true), pair card present, FOCUS
toast fires, real clocks, ZERO JS errors. Screenshots:
C:/CipherProtect/v021-proof-{assistant,work,focus}.png

**Signing**: the v0.2.0 keystore password was not persisted anywhere
(correct discipline, operationally lost). v0.2.1 signs with a FRESH
generated key (C:/CipherProtect/companion-build/v021.keystore; password in
v021.pass - PATH REFERENCE ONLY, never printed). Signature change =>
UNINSTALL v0.2.0 from the tablet before installing v0.2.1.

**Toolchain notes** (for the next build): .bat tools (d8, apksigner) must be
invoked through cmd.exe /c with cwd at C:/CipherProtect/companion-build and
relative paths; java must be on PATH; dex injection uses the JDK jar tool
(no zip.exe on this machine). Script: BUILD_SCRIPT-20261120.mjs (idempotent,
secrets scrubbed from all error output).

Artifact: C:/CipherProtect/companion-fieldunit-v0.2.1.apk (3,449,437 B)

## v0.2.2 BUILD RECORD - 2026-11-20 (the freeform-window root cause)
**THE OPERATOR'S ORIGINAL COMPLAINT HAD A FOURTH ROOT CAUSE, FOUND ON-DEVICE:**
Samsung ran the app in a FREEFORM FLOATING WINDOW (phone-proportioned, floating
over other apps) - taps near the edges landed on whatever app was underneath
(Discord/Gmail surfaced repeatedly during testing and stole taps outright).
The in-app mode switch actually worked in both directions during the chaos -
the app itself was fine; the WINDOW MODE was the enemy.

Fix: AndroidManifest `android:resizeableActivity="false"` +
`android:launchMode="singleTask"` - non-resizable apps are launched maximized
on Samsung. versionCode 4 / versionName 0.2.2 (same v021 key - in-place
upgrade, no uninstall needed). Also fixed at aapt2 link: --min-sdk-version 24
--target-sdk-version 34 (v0.2.1's first install failed with
INSTALL_FAILED_DEPRECATED_SDK_VERSION, targetSdk 0).

**ON-DEVICE PROOF (R52Y60D5LBX, SM-X528U):**
- Fullscreen launch, edge to edge, no bezel, no floating window
- Real clock 13:28 FRI 20 NOV + real battery 15% (matches the device status bar)
- WORK tap -> CIPHER WORK screen instantly: pairing card, PC NOT PAIRED
  honest state, PC LINK provenance, composer. Screenshots:
  C:/Users/Grey_/.zcode/workspace/.../companion-v022-fullscreen.png,
  companion-v022-work-proof.png
- Honest states confirmed live: NO ON-DEVICE MODEL YET, LATER GATE markers,
  0 NOTES, LOCAL ONLY default ON (nothing leaves the tablet)

**Remaining honest gap (operator decision):** pairing needs the PC daemon to
be reachable from the tablet - the daemon binds loopback only, so a
LAN/tunnel decision (Tailscale/WireGuard/relay, per the blocker list) is the
operator's call before the WORK composer can actually reach the PC.
