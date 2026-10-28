# CIPHER — FIRST-RUN, DESKTOP AND WORKSTATION ACCEPTANCE

Date: 2026-10-28
Worker: DeepSeek (Cipher, `E:\pc-manager`)
Pre-checkpoint base: `5eac914` (plus this acceptance worktree)
Final checkpoint: `57a2591` (acceptance commit `390f373`; packaging/zip and provider-shutdown fixes follow)
Verdict: **CIPHER_FIRST_RUN_COMMISSIONING_ACCEPTED** for the software/first-run gate.
`CIPHER_BARRY_RC1` is **not issued**: Barry's edition has not been packaged, and a physically
separate Windows user/hostname clean-machine run remains to be done before distribution.

The operator's real identity and memory in `E:\CipherHome` were preserved. No project was mutated by
discovery. The KOTOR II/game work was explicitly out of scope for this pass.

## 1. What was tested

### 1.1 Source and regressions (all on current files)

| Battery | Result | Evidence |
|---|---|---|
| Resident loop | **61 passed, 0 failed** | `scripts/resident-loop-tests.mjs` |
| Resident projection | **15 passed, 0 failed** | `scripts/resident-projection-tests.mjs` |
| Assignment / Authority gate | **35 passed, 0 failed** | `scripts/stage3-assignment-tests.mjs` |
| Grounding / live-vs-memory | **12 passed, 0 failed** | `scripts/stage4-grounding-tests.mjs` |
| Desktop/UIA | **14 passed, 0 failed** | `scripts/desktop-tests.mjs` |
| S3 non-regression with certified LFM3 | **72 passed, 0 failed** | `CIPHER_RESIDENT_PROVIDER=llama CIPHER_LLAMA_API_KEY_FILE=E:\CipherHome\state\llama-api-key node scripts/s3-regression.mjs` |
| Seeded discovery/Initiative | **PASS** | `C:\Users\Grey_\AppData\Local\Temp\cipher-discovery-test.mjs`; 7 fixture projects, 6 findings, 2.987 s, no mutation, no secret value |

The seeded fixtures covered: dirty work, no upstream, multiple worktrees sharing one remote, a broken
package-script file reference, a clean project that must not warn, and a tracked `.env` whose filename
may be reported but whose value is never read. The registry/initiative JSON was searched for the fake
secret; it was absent. `git status` for every fixture was byte-identical before/after.

### 1.2 Clean-user installation

- Install: `CipherClean`/`CipherClean2`, **new identity** `e39aa43d-6277-4866-8927-6281c88f0817`,
  isolated home `C:\Users\Grey_\AppData\Local\Temp\cipher-home-clean-app`, isolated port 8748,
  discovery roots limited to the fixture workspace.
- Result: **7 projects, 7 repositories, 1 dirty, 7 findings**; no operator identity, memory or
  project registry was accessible to this home. Missing model/runtime is reported, not invented
  (the test backend reported `UNREACHABLE` / `SPAWN_FAILED`, and the host status bar showed
  `llama-server · UNREACHABLE`).
- First-run screenshot (current UI source): `desktop/evidence/commission-briefing-clean-final6.png`.
- First-run consent copy is rendered before a scan; after completion the card changes to
  “I've looked around this workstation.” and the briefing. The fixture scan was triggered during the
  clean run and completed; an explicit fresh-home consent-click test is still recommended on the
  release artifact.
- The clean run used the same Windows user with an isolated install/home/port, not a separate Windows
  profile. A different username/hostname remains unexecuted.

### 1.3 Operator workstation (real home)

- Live backend: `E:\CipherHome`, identity `97288b21-a1d6-420a-8388-db097cba1846`, actor `cipher`,
  LFM3 certified/ready.
- Registry: **30 projects, 28 Git repositories, 6 dirty worktrees, 1 ahead, 0 missing,
  3 relationships, 34 evidence-backed findings**.
- Scan roots: `E:\`, `C:\NomadicLabs`, `C:\Users\Grey_\source\repos`.
- Scan bounds: 31 directories / 30 projects in the 45-second budget; **TIME_BUDGET truncation is
  recorded** (`truncated: true`). The project-bearing priority pass reaches the real repositories
  before alphabetical worktrees; the result is useful, not exhaustive.
- Top findings: `covert-creative-runtime-lr4a-20261009` (2,103 tracked + 29 untracked),
  `covert-engine` (7 + 2), `covert-engine-b6-resident-runtime` (3 + 2),
  `nomad-barry-game-governance` (7), `NomadicCreedGodotRPG` (11 + 78), `pc-manager` (14 + 20), and
  `project-overwatch` (24 commits ahead of upstream).
- Relationships found: Overwatch worktrees (`project-overwatch` + canon lock), Barry game
  governance worktrees, and Covert creative-ops worktrees.
- Evidence: `artifacts/operator-commission-20261028.json`; briefing
  `desktop/evidence/operator-first-run-final.png`; Start-menu launch
  `desktop/evidence/operator-startmenu-launch-final.png`; Start-menu listing
  `desktop/evidence/operator-start-menu-cipher.png`.

### 1.4 Grounded answers (not generic model prose)

The deterministic `project_intel` router answered:
- found projects (counts and names);
- recent activity (commit subjects and dirty state);
- repositories needing attention (ranked evidence);
- non-obvious findings;
- verified tools and detected AI CLIs (Codex, OpenCode, Aider; authentication not inspected);
- recommendation/attention and change-since-last-scan;
- “Tell me what this project is: NomadicCreedGodotRPG” resolved the project and returned
  path, Git state, README presence, last commit and observation timestamp.

Evidence: `artifacts/operator-grounded-20261028.json`.

### 1.5 Installer, Start menu, lifecycle

- Fresh install, upgrade, repair, normal uninstall and explicit delete-data uninstall were exercised.
- **Upgrade** over the operator install preserved the real data: identity hash match, 0 changed,
  0 missing, 0 new files (the later memory growth came only from the authorized conversation).
- **Normal uninstall** on a disposable install preserved data and left the operator's shared
  shortcut/HKCU entry untouched. **Delete-data** on a disposable `CipherHome-DeleteTest` removed only
  that home and preserved the shared settings, shortcut, registration and live backend.
- The installer stops a backend only when the listener is that installation's own portable Node
  runtime; it explicitly left the external `E:\pc-manager` service running:
  “Backend on port 8741 is external … not stopping it.”
- Start-menu launch was tested through Explorer using the installed shortcut; it remained a visible
  native window. The shortcut is listed as “Cipher” in Start.
- Single instance, title-bar close-to-tray, minimize-to-tray, reopen and graceful `--exit` were
  exercised on the test host: one process, correct hide/show, relaunch restored the UI.
- Setup lifecycle logs are in `CipherHome\state\cipher-desktop.log`; WebView2 console/navigation
  diagnostics are forwarded into the same log.
- The installer computes model availability from certified size/name and delegates SHA-256 to the
  provider gate at startup; a full 1.1 GB hash during install was removed after it made upgrades
  unacceptably slow.

### 1.6 Model interruption recovery

- Killed only the live llama-server PID 7616.
- Supervisor detected loss and started PID 19524; `/api/engine` reached `ready:true`,
  `certified:true`, supervisor `READY` in about **24 seconds**.
- A real chat returned `2 + 2 = 4`.
- An orphaned October-27 qualification script (PID 21800) had also started a second llama server on
  8800; it was identified and stopped. One certified provider (19524) remains on 8800.
- Evidence: `artifacts/model-crash-recovery-20261028.json`.

## 2. Resource and performance evidence

- LFM3 certified provider: GPTX 1060 / Vulkan, 65–78 tok/s generation, 467–629 tok/s prompt in the
  prior production certification; ~1.85–2.04 GB VRAM; 4.3–4.5 GB free RAM during current runs.
- Cold start from the prior certification: 25.3 s; recovery after forced kill: ~24 s.
- Operator discovery: 30 projects in 31 scanned directories within the 45 s budget; scan truncates
  **by design** at the time budget and records it.
- Fixture discovery: 7 projects / 8 directories in 2.987 s.
- No claim is made for Android/tablet FPS; no device was connected (`adb devices` empty; UI says
  “Tablet not connected”).

## 3. Authority, privacy and provenance

- Discovery is read-only: no fetch, pull, push, merge, reset, checkout, commit or project write.
- Credential values are never read. `.env`-like tracked filenames may be reported as
  `CREDENTIAL_REFERENCE_PRESENT`; the value is not stored. The fixture test confirmed the fake secret
  never entered the registry.
- No cloud inference or external upload. The backend/provider are loopback-only.
- Registry facts carry observation timestamps, scan bounds and provenance; missing paths are
  reconciled as `MISSING` rather than retained as current truth.
- Recommendations are proposals with `execution_authorized:false` and an explicit
  `OPERATOR_APPROVAL` requirement.
- Authority/Admission remain outside the inference provider. The llama.cpp provider supplies tokens
  only; tool execution still passes the assignment → Authority → Admission path.

## 4. UI evidence and limitations

- Native WinForms + WebView2 window, custom icon, status strip, tray, single instance.
- Workstation pane shows real host/CPU/RAM/model/ADB/tablet/web state; tablet correctly reads
  “not connected”.
- First-run briefing leads with the strongest evidence-backed findings.
- The footer exposes **Projects** and **Suggestions**; their API loaders are implemented
  (`/api/projects`, `/api/initiative`). A visual Workbench panel was captured; the Projects/
  Suggestions surfaces were not conclusively click-verified by the automated UIA pass (WebView2
  exposed no accessible buttons to the test UIA client). This remains a UI manual-verification item,
  not a claim of full visual acceptance of every panel.

Not tested / unresolved:
- A physically separate Windows user/profile and hostname.
- Android/tablet build or acceptance; no connected device.
- Native LFM3 inference inside Covert Engine (see the reconciliation document).
- Model weights/runtime are external; a machine without them can discover and brief but cannot run
  LFM3 inference.
- The release artifact must be rebuilt after the final checkpoint and re-tested from a fresh home;
  the checkpoint hash and artifact SHA-256 are required in the final release receipt.
- Barry's edition has not been created; do not copy this operator's identity, memory, projects or
  paths into it.

## 5. Final artifact

- Installer/package: `desktop/dist/Cipher-1.0.0-win-x64.zip` (rebuilt from `57a2591`).
- SHA-256: `646c6bfc4447307cb36d8873b42bdf826208daa83243c7c44a47e870b04c590c`.
- Version/build identity: Cipher 1.0.0+`57a2591`; model/runtime pins in `BUILD.json`.
- Source checkpoint: `57a2591`; release receipt:
  `docs/CIPHER_DESKTOP_RELEASE_RECEIPT_2026-10-28.md`.
- The clean-home first-run screenshot was taken from the immediately preceding
  packaging build (`f649f92`, hash `869dd2cf…878d5`); the final `57a2591`
  artifact differs only by provider-shutdown and ZIP-normalization fixes. The
  operator final screenshot is from the final artifact.
- Rollback: restore the previous installer over this one; data is preserved. Keep Qwen/LFM2.5
  fallback and the certified llama provider gate.

## 6. Verdict boundary

`CIPHER_FIRST_RUN_COMMISSIONING_ACCEPTED` means the first-run discovery/registry/Initiative/desktop
loop is real and evidence-backed on this workstation and in an isolated home.

It does **not** mean:
- Barry RC is ready (separate clean Windows profile and independent dogfood still required);
- native Covert LFM3 exists;
- Android/tablet acceptance exists;
- every UI panel was manually exercised;
- the scan is exhaustive (the operator scan hit its 45-second budget and says so).
