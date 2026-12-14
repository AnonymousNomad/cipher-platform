# CIPHER DESKTOP 1.0.0 — RELEASE RECEIPT

Date: 2026-10-28
Status: **CIPHER_FIRST_RUN_COMMISSIONING_ACCEPTED** (software/first-run gate).
`CIPHER_BARRY_RC1` is **not issued**.

## Artifact

| Field | Value |
|---|---|
| Package | `E:\pc-manager\desktop\dist\Cipher-1.0.0-win-x64.zip` |
| Bytes | `89,291,456` |
| SHA-256 | `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c` |
| Source commit | `57a2591510f5d9c5d16cc669d4de501fffd62c2d` |
| Build state | tracked source clean (`dirty=false`); 22 untracked operator records/evidence files excluded from the package |
| Host product version | `1.0.0+57a2591510f5d9c5d16cc669d4de501fffd62c2d` |
| Host file version | `1.0.0.0` |
| Zip entries | 388, forward-slash portable entries |
| Bundled backend | 99/99 files match committed `src`; 0 missing, 0 mismatched |
| Bundled Node | portable `runtime/node.exe` |
| Model/runtime | external; LFM3 `3793e1e6…c93c4`, llama.cpp `b11946`, server `054b6b35…00db0` |

## First-run gate evidence

- Clean-home install from the packaged artifact: new identity
  `05e5120f-1e5e-466c-bba0-77e74830602a`, isolated home
  `C:\Users\Grey_\AppData\Local\Temp\CipherHome-ReleaseTest`, port 8752,
  empty operator/working memory; **7 projects, 7 repositories, 1 dirty,
  7 findings**; no operator registry/identity/memory. Screenshot:
  `desktop/evidence/release-clean-first-run.png` (from the immediately
  preceding packaging build `f649f92`; the final artifact differs only by
  provider-shutdown and ZIP-normalization fixes).
- Operator real workstation: identity `97288b21-a1d6-420a-8388-db097cba1846`,
  home `E:\CipherHome`; **30 projects, 28 Git repositories, 6 dirty, 1 ahead,
  0 missing, 3 relationships, 34 evidence-backed findings**.
  Screenshot: `desktop/evidence/operator-final-release.png`
  (build `57a2591`). The scan records its 45-second budget truncation.
- Grounded questions answered from registry/Initiative evidence:
  `artifacts/operator-grounded-20261028.json`.
- Registry/Initiative evidence: `artifacts/operator-commission-20261028.json`;
  release clean registry: `artifacts/release-clean-commission-20261028.json`.
- Start-menu launch: `desktop/evidence/operator-start-menu-cipher.png`;
  stable Start-menu-launched window:
  `desktop/evidence/operator-startmenu-launch-final.png`.
- Identity preservation: pre/post-install and pre/post-upgrade identity hash
  match `302c80646bff69057ca68919da4d54ffe88151447fd974cdad0f72d64286bf1e`;
  upgrade changed 0 existing files, removed 0, added 0. The only later memory
  change was the authorized grounded conversation (`working.jsonl`).
- Installer upgrade/repair: real operator install upgraded and repaired; the
  external `E:\pc-manager` backend was explicitly not stopped. Normal uninstall
  preserved `CipherHome`/settings/operator shortcut/HKCU entry; explicit
  `-DeleteUserData` deleted only the disposable test home and preserved shared
  operator state.
- Lifecycle: single instance, close-to-tray, minimize-to-tray, reopen and
  `--exit` passed on the test host. Final shutdown test:
  `LEFTOVER_PROVIDER=False`, no backend processes.
- One-provider check: final live state had exactly one llama listener (PID
  19900) and `ready/certified=true`.
- Model crash recovery: killed PID 7616; supervisor started 19524; ready in
  ~24 s; real chat returned `2 + 2 = 4`
  (`artifacts/model-crash-recovery-20261028.json`). An orphaned old test script
  that spawned a second provider was identified and stopped.
- Tests: Resident loop 61/61; projection 15/15; assignment 35/35; grounding
  12/12; desktop/UIA 14/14; S3 with certified LFM3 72/72; seeded discovery
  PASS (7 projects, expected rules, no secret, no mutation).

## Known limitations

- Not a separate Windows user/profile/hostname; clean test used the same
  Windows user with isolated install/home/port. Barry RC requires a separate
  clean-profile acceptance.
- Clean first-run screenshot is from build `f649f92`; final `57a2591` source
  delta is lifecycle/packaging only and the final operator build is captured.
- Model weights and llama-server are external; a machine without them can
  discover and brief but not run inference (honest `UNREACHABLE`).
- Operator scan hit its 45-second budget (`truncated=true`); it is not an
  exhaustive disk inventory.
- Projects/Suggestions panel APIs exist and the footer is present; the
  automated UIA pass could not expose WebView2 buttons. Workbench panel only was
  visually confirmed. Manual panel review remains for full UI-signoff.
- Native Covert LFM3 is not implemented; see
  `docs/CIPHER_COVERT_LFM3_RECONCILIATION_2026-10-28.md`. Qwen on Covert remains
  the fallback; LFM2.5 recovery remains.
- Android/tablet not connected/tested. No game/KOTOR work is included.
- Barry's edition has not been built and must not copy this operator's
  identity, memory, projects or paths.

## Launch / rollback

1. Install from the zip with `Install-Cipher.cmd` (per-user, no elevation).
2. Start **Cipher** from the Start menu.
3. Roll back by installing the previous package over it; data is preserved.
4. To use the certified Qwen fallback, set `Provider` to `covert` in
   `%LOCALAPPDATA%\Cipher\settings.json` and restart with the certified engine.
5. Keep `E:\CipherHome`; a normal uninstall preserves it.
