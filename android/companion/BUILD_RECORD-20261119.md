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
