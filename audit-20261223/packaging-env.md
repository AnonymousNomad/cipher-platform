# Audit: Packaging, clean install, environment, process hygiene (2026-12-23)

Repo: E:\pc-manager @ 7ad176c (feature/plum-circuit-r5-hands), read-only audit.
Scope: packaging, clean install, environment surface, process hygiene. Every claim below cites a file on disk or a read-only probe of this machine.

## Goal item status

**MASTER GOAL "Integration and record (repo phase-10) — clean install, acceptance, the honest record" is NOT MET as a product deliverable; it is met only as a notes-workspace source-tree instrument.**

- No artifact exists. No zip, installer, image or release build is tracked in E:\pc-manager; there is no `.github/`, no Dockerfile, no package-lock, no `BUILD.json` at the repo root. The old WinForms packaging lane (`desktop/Build-Package.ps1`, `Install-Cipher.ps1`, `dist/Cipher-1.0.7-win-x64.zip`) was deleted in commit 556ca38 ("Baseline: remove the UI face and desktop shell, rebuild from scratch"); `git ls-files` has no `desktop/` paths, only `desktop-app/`.
- The only clean-install gate is in the notes workspace: `E:\cipher-platform\scripts\phase10-clean-install.mjs` + `phase10-artifact.mjs` (hash-keyed directory-tree manifest of E:/pc-manager, copies the tree to a temp dir, boots the copy, checks health/token/senses/LIVE off, stops it). Latest recorded pass: D95, 2026-12-13/14, 6/6 checks, tree SHA-256 `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff`, 881 files / 18,893,309 bytes (DECISION_LOG.md:1445). That hash does not describe HEAD: a read-only count today finds 1,069 files / 24,423,740 bytes in E:\pc-manager (excluding .git). The gate's default manifest `evidence/phase-10-artifact-manifest.json` is from 2026-12-08 (831 files) — running the gate with defaults today stops at `ARTIFACT_HASH_MISMATCH` (phase10-clean-install.mjs:17, :43-48).
- D53 itself records the honest state: "The product has no packaging at all — no installer and nothing to hash" (DECISION_LOG.md:860). D211 STILL OPEN still lists "no installer" (DECISION_LOG.md:2885).
- README's honest record agrees: "There is no installer yet" (README.md:224), "Known gaps ... a packaged installer for the desktop app" (README.md:313). Publication note `docs/publication/05-CIPHER-INSTALL-AND-IDENTITY.md` (2026-12-05) describes the deleted packaging lane as if it existed (stale).

## What a clean install needs today (dependency table)

What a fresh machine needs that is NOT in the repo (verified by `git ls-files` and `Test-Path`):

| Dependency | In repo? | Where it comes from today | Needed for |
|---|---|---|---|
| Node.js runtime | No | E:\nodejs\node-v26.4.0-win-x64\node.exe on this machine; package.json engines ">=20" (repo scripts actually need >=22.5 for node:sqlite, see Stale claims) | daemon, TUI, tests |
| npm install / node_modules | Not needed | Repo has zero dependencies/devDependencies (package.json); "Zero runtime dependencies" README.md:22 | nothing |
| Covert Engine binary | No | E:\covert-engine-r8\covert-engine.exe (89.6 MB dir incl. llama.dll); built and maintained outside this repo (README.md:206) | model turns only; daemon boots without it |
| Resident model GGUF | No | E:\models\gemma4-e4b\...-Q4_K_M.gguf (E:\models holds 93.4 GB total) | model turns |
| Engine certification record | No | E:\covert-engine-r8\CERTIFICATION.json (src/engine/certified-identity.mjs:27-29) | certified-engine gate |
| Dossier binary + store | No | E:\covert-engine\target\debug\covert-dossier.exe (exists), E:\pc-manager\artifacts\dossier-resident-20261213\store (cipher-service.cmd:105-106) | resident dossier |
| Visual organ binary | No | default E:\covert-engine-r1-vision\target\debug\covert-vision.exe (src/config.mjs:127-128) | vision |
| Cipher home | No | default E:\CipherHome (src/config.mjs:34); 590 MB live incl. 416 MB bin\llama and 70.8 MB state | all durable state |
| git on PATH | No | Needed for /health build id (src/config.mjs:158); absent -> build "unknown" | build identity only |
| .NET 10 SDK | No | C:\Program Files\dotnet, SDK 10.0.300 (desktop-app/CipherDesktop.csproj:4 net10.0-windows) | desktop window only |
| WebView2 runtime | No | OS component; desktop-app falls back to an error label if absent (MainForm.cs:102-105) | desktop window |
| NuGet Microsoft.Web.WebView2 | No | E:\nuget-packages (57.4 MB, 90 files) on this machine; README.md:218 sets NUGET_PACKAGES=E:\nuget-packages; no NuGet.config in repo (fresh machine needs network) | desktop build |
| Built CipherDesktop.exe | No (gitignored) | E:\pc-manager\desktop-app\bin\Release\net10.0-windows\CipherDesktop.exe (2.3 MB, exists on this machine) | desktop window |
| Scheduled tasks \Cipher and \Cipher-Watchdog | No registration script | Created once by hand (command recorded only in docs/CIPHER_STAGE2_EVIDENCE_2026-10-24.md:232); tasks exist on this machine | auto-start at logon, recovery |
| Operator HTTP token | No | Self-provisioned on first boot by ensureHttpToken into `<home>/state/http-auth/operator.token` via PowerShell ACL script src/ps/protect-http-auth.ps1 (src/http-credential.mjs:45-95) | auth (not needed for same-device browser) |
| Cloud credentials | No | Read by env-var name only (README.md:60-62); not required to boot | cloud tier only |
| Screenshots referenced by README | No | README.md:24 links docs/screenshots/model-menu-open-1440x900.png; docs/screenshots does not exist in the tree | README rendering |

Procedure from bare checkout: `git clone` -> `npm start` (README.md:106-108). That is documented and works on a machine that already has Node and an E: drive; there is no script or doc that goes from a bare checkout on a fresh machine to daemon + desktop window, and nothing verifies what was installed (no hash check, no version check) except the out-of-repo phase10 gate.

## Launcher and watchdog

**cipher-service.cmd (scripts/cipher-service.cmd)** — read fully:
- Sets 20+ hard-coded values, all single-machine: `NODE_EXE=E:\nodejs\node-v26.4.0-win-x64\node.exe` (:23), `APP_DIR=E:\pc-manager` (:24), `API=http://127.0.0.1:8741/health` (:25), `CIPHER_PRODUCTION=1` (:35), `CIPHER_DELEGATION_MODE=ASK` + `CIPHER_DELEGATION_SLOT=nvidia` (:40-41), `CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS=600000` (:47), `CIPHER_RESIDENT_PROVIDER=covert` (:52), `CIPHER_MISSION_ROOT=C:/CipherMissions` (:57), `CIPHER_MODEL_SHA256=f9db...` (:65), `COVERT_ENGINE_EXE`/`_MODEL`/`_TEMPLATE`/`_LLAMA_DLL` (:70-73), SWA/BATCH/UBATCH/CPU_TENSOR/CTX (:81-96), `CIPHER_LEAN_PROJECTION=1` (:100), dossier paths (:105-106).
- Duplicate protection step 1 (:109-113): if `http://127.0.0.1:8741/health` returns 200 with service=cipher and auth=session-v1, exit 0. Real: any healthy daemon satisfies it; a different listener on 8741 fails the check and step 2 starts a second node, which then loses the bind (main.mjs:130 "the PORT is the mutex" + lock file main.mjs:107-124). So a duplicate start is prevented by the daemon, not by the launcher.
- Step 2 (:119): starts node detached/hidden via PowerShell Start-Process with WorkingDirectory %APP_DIR%, redirecting stdout/stderr to **hard-coded E:\CipherHome\state\cipher-service.log and .err.log** and creating that directory. If `CIPHER_HOME` is overridden, the launcher still logs into E:\CipherHome\state and still probes 8741. On a machine without E:, step 2 fails at New-Item/redirect and exits 1 (:126).
- CIPHER_HOME is deliberately not set (:32-34): the daemon inherits the task environment and falls back to E:\CipherHome (config.mjs:34). The boot guard refuses profile root/drive root/system dirs (home-guard.mjs:46-65), and the refusal only lands in the hard-coded err log when the home is default-valid.

**Watchdog and registration**:
- The comment at scripts/cipher-service.cmd:16 says "\Cipher-Watchdog re-runs this script every 5 minutes". On this machine **Cipher-Watchdog is Disabled** (State disabled, Enabled=False, TimeTrigger) and its action is not cipher-service.cmd but `powershell.exe -File "C:\NomadicLabs\control-plane\start-cipher-watchdog-hidden.ps1"` — a wrapper outside this repo (exists; 13 lines, starts cipher-service.cmd hidden and waits). The \Cipher task is Enabled, Ready, LogonTrigger (AtLogOn), action E:\pc-manager\scripts\cipher-service.cmd.
- Consequence: crash recovery today is **not active**; the only automatic start is at logon. The "5-minute recovery" claim in docs (CIPHER_STAGE2_EVIDENCE_2026-10-24.md:232, README implicit) is stale for the current machine state.
- Nothing in the repo registers either task: grep for Register-ScheduledTask/schtasks finds only docs (CIPHER_STAGE2_EVIDENCE_2026-10-24.md:232) and scripts/reload-tested-runtime.mjs:39-40, which **requires** both tasks to exist at path \ and throws UNEXPECTED_RECOVERY_TASKS otherwise (:40). scripts/reload-tested-runtime.mjs also hard-codes old artifacts (artifacts/thinking-checkpoint-20261104.json, E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe, C:/NomadicLabs/control-plane/nomadic.db) — stale.
- Reboot/logoff: AtLogOn trigger covers logon after reboot; crash after logon has no watchdog; logoff behaviour of the detached node process is not documented and not verified here.
- launch.ps1 (scripts/launch.ps1): honours CIPHER_PORT for the URL and readiness loop (:4, :12-18) but calls cipher-service.cmd, which hard-codes 8741 — if CIPHER_PORT is set the loop can time out while the daemon is up. It picks Edge/Chrome `--app=` or default browser.
- desktop-app/MainForm.cs: hard-codes `BaseUrl=http://127.0.0.1:8741` (:16), `Launcher=E:\pc-manager\scripts\cipher-service.cmd` (:19); waits 180 s (:113); WebView2 user-data on C:\Users\...\AppData\Local\CipherDesktop\WebView2 (:25-27). Program.cs: single-instance mutex with ownership takeover (2026-12-20 fix), FormClosed -> Environment.Exit (MainForm.cs:59).
- main.mjs --stop (main.mjs:28-62): POST /api/shutdown with operator token, falls back to taskkill by PID from state/cipher.pid; never kill-by-name.

## Environment surface

113 distinct env names are read under src/ (grep `process.env.`, 156 sites). Security-relevant, deployment-relevant and launcher-set names are tabled; the rest (~60) are capability/feature path knobs (CIPHER_ADB, CIPHER_GAME_*, CIPHER_KWS_*, CIPHER_DSH_*, CIPHER_TTS_*, CIPHER_STT_*, CIPHER_SEAT_READY_TIMEOUT_MS, COVERT_BUSY_GRACE_MS, COVERT_WEDGE_GRACE_MS, WORKER_HARNESS_ROOT, GODOT_EXE, etc.) with no boot-time guard. Cloud provider credentials are read by env-var name (README.md:60-62) and are not listed.

| Name | Default | Effect / wrong value | Fails closed? |
|---|---|---|---|
| CIPHER_PRODUCTION | unset (=not production) | Only "1" is production (config.mjs:85); actor becomes CIPHER_ACTOR_WORKER or UNASSIGNED_ACTOR (assignment.mjs:71). Launcher sets 1 (:35); `npm start` does not. | Yes (fails to UNASSIGNED, not to a dev actor) |
| CIPHER_LEAN_PROJECTION | unset | Only "1" enables lean projection (config.mjs:89) | Safe default; silent wrong value just keeps full projection |
| CIPHER_SILENT_ORIGINS | "" (empty) | Comma-separated exact origins that are granted a session on any request carrying that Origin header (server.mjs:1694; http-server.mjs:109-110). Unset = off. **A wrong/over-broad value silently widens silent auth; value is not validated as loopback/same-device.** | No validation |
| CIPHER_SAME_DEVICE_BOOTSTRAP | "1" (ON) | Same-device document navigation to the daemon origin gets an operator session with no token/pairing (server.mjs:1701-1703; http-server.mjs:86). "0/false/no/off" disables. | On by default by operator law 2026-11-21 |
| CIPHER_HOST | 127.0.0.1 | Bind address (config.mjs:96); non-loopback throws LOOPBACK_BIND_REQUIRED (server.mjs:1720) | Yes |
| CIPHER_PORT | 8741 | Bind port (config.mjs:97); launcher and MainForm ignore it and probe 8741 | No (wrong value leaves launcher unable to see the daemon) |
| CIPHER_HOME | E:\CipherHome | Durable state root (config.mjs:34); profile root/drive root/system dir refused at boot (config.mjs:36-44; home-guard.mjs:46-65). Inside-profile path is accepted by design. | Yes for guarded paths |
| CIPHER_MISSION_ROOT | C:/CipherMissions | Mission workspace root (config.mjs:51) | No guard |
| CIPHER_MISSION_MIN_FREE_BYTES | 1073741824 | Min free bytes for delegation workspace (broker.mjs:38) | No |
| CIPHER_EDITION | "operator" (or state/edition.json) | Unrecognised value silently falls back to "operator" (config.mjs:92) | Silent fallback |
| CIPHER_COLLABORATOR_ID | "operator" ("barry" in barry edition) | Identity label (config.mjs:93-94) | No |
| CIPHER_DELEGATION_MODE | "OFF" | OFF/D0/0 off; ASK/D1/1 enables D1 cloud review on work turns (delegation-turn.mjs:16-20; cloud-delegation-reviewer.mjs:62-67). Unknown value is returned verbatim; workstation route requires exactly "ASK" (workstation/index.mjs:83). Launcher sets ASK (:40). | Default OFF (safe); ASK enables cloud egress |
| CIPHER_DELEGATION_SLOT / CIPHER_DELEGATION_MODEL | null | Named cloud slot/model for D1 (delegation-turn.mjs:106-108). Launcher sets slot=nvidia (:41) | A named-but-not-ready target produces a refusing reviewer, not a fixture (:100-101) |
| CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS | 60000 | Transport deadline for every cloud call (cloud/transport.mjs:221-222); launcher sets 600000 (:47) | No |
| CIPHER_COMPACTION | "auto" | Loss-aware compaction: auto runs at window checkpoint; "0" off, "1" forced (resident.mjs:2158-2169). =0 silently disables compaction (trimming still runs). | No |
| CIPHER_ACTOR_WORKER | UNASSIGNED_ACTOR | Worker name only when not production (assignment.mjs:71) | Yes in production |
| CIPHER_IGNORE_MODEL_PROFILE | unset | "1" skips applying state/model-profile.json swap at boot (boot-selection.mjs:53) | Silent skip |
| CIPHER_MODEL_SHA256 | pinned Gemma digest (certified-identity.mjs:99-104) | Expected resident model SHA-256; wrong value -> certified gate refuses to serve | Yes (refuses) |
| COVERT_CERTIFIED_BUILD_ID | 'covert-engine-inprocess-b12969-allfam-r8-20261222' | Engine build pin; env **overrides the written pin** (certified-identity.mjs:70-72) | Override bypasses pin |
| COVERT_CERTIFIED_BINARY_SHA256 | '23e249f2...' | Engine binary hash pin; env **overrides the written pin** (certified-identity.mjs:81-83) | Override bypasses pin |
| COVERT_CERTIFIED_ARTIFACT | E:\covert-engine-r8\covert-engine.exe | Certified engine path; env override (certified-identity.mjs:91-93) | Override bypasses pin |
| COVERT_CERTIFICATION_RECORD | E:\covert-engine-r8\CERTIFICATION.json | Record path; env override (certified-identity.mjs:27-29) | Override bypasses pin |
| COVERT_ENGINE_EXE | E:\covert-engine-r8\covert-engine.exe | Engine binary (supervisor.mjs:42-44) | Not fail-closed |
| COVERT_ENGINE_MODEL | E:/models/gemma4-e4b/...Q4_K_M.gguf | Resident model path (supervisor.mjs:57-59) | Not fail-closed |
| COVERT_ENGINE_TEMPLATE | "embedded" | Pass no --template; GGUF template used (supervisor.mjs:69-71) | No |
| COVERT_ENGINE_LLAMA_DLL | E:\covert-engine-r8\llama.dll | Engine dll path (supervisor.mjs:83-84) | No |
| COVERT_ENGINE_CPU_TENSOR | per_layer_token_embd.weight | Tensor pinned to host (supervisor.mjs:81-82) | No |
| COVERT_ENGINE_SWA_FULL | "false" | "true" sizes KV to full ctx and overflowed the 6 GB card in R5 (supervisor.mjs:97-98) | No |
| COVERT_ENGINE_CTX | "8192" | Context (supervisor.mjs:100) | No |
| COVERT_ENGINE_BATCH / _UBATCH | "256" / "128" | Compute buffer sizing (supervisor.mjs:114-115) | No |
| CIPHER_RESIDENT_PROVIDER | (supervisor default) | Engine provider selector; launcher sets covert (:52) | No |
| CIPHER_HOST/PORT, COVERT_HOST, COVERT_PORT | 127.0.0.1, 8788 | Engine endpoint (config.mjs:99-100) | No |
| COVERT_TOKEN_FILE | %LOCALAPPDATA%\covert-engine\token | Engine token file (config.mjs:101-103) | No |
| CIPHER_BACKEND_ROOT | repo ROOT | Backend root (config.mjs:130) | No |
| COVERT_VISION_EXE | E:\covert-engine-r1-vision\target\debug\covert-vision.exe | Vision CLI (config.mjs:127-128) | No |
| CIPHER_DOC_ROOTS | unset | Extra document roots added to containment roots (containment.mjs:104-105) | Adds trust roots silently |
| CIPHER_DISCOVERY_ROOTS | unset | Explicit discovery roots, bypassing defaults (discovery/paths.mjs:67-68) | Replaces defaults |
| CIPHER_DOSSIER_BIN / _STORE | null | Dossier binary/store; launcher sets both (:105-106) | No |
| CIPHER_LOCAL_RECEIPTS | <home>/state/local/receipts.jsonl | Local mission receipt log path (local-routes.mjs:58-59) | No |
| CIPHER_GOAL_ATTEMPT_HOOK | unset | Module spec imported at attempt boundary (goals.mjs:550-563); errors swallowed into a result object | No |
| CIPHER_APPROVAL_WAIT_TIMEOUT_MS | (harness default) | Approval wait ceiling (harness/service.mjs:271) | No |
| CIPHER_SUBAGENT_CONCURRENCY | (subagents-runtime default) | Parallel subagents (subagents-runtime.mjs:21) | No |
| CIPHER_TUI_NO_BANNER | unset | Suppresses TUI banner (tui/main.mjs:544) | No |
| CIPHER_BARRY_LETTER_PATH / _SHA256 / _MANIFEST | unset | Barry edition letter pin (edition/letter.mjs:17-19) | Pin is env-overridable |

## Storage reality

Probed today: C: 5.93 GB free, E: 24.11 GB free, L: 11.75 GB free.

- **Models live on E:** E:\models = 93.4 GB (23 files). A 5-10 GB download to E:\models leaves 14-19 GB free — fine, but the parked 26.76 GB model does not fit E: at all (24.11 GB free).
- **Cipher state on E:** E:\CipherHome = 590.2 MB (3,309 files): bin 416.6 MB (bin\llama), workbench 99.9 MB, state 70.8 MB (141 files, incl. 141 dated log files and current cipher-service.log/.err.log of 0 KB), scratchpad 1.5 MB, memory 0.9 MB.
- **Evidence on E:** E:\cipher-platform\evidence = 1,335.4 MB (6,644 files); scratch 0 MB (43 files); logs 0.7 MB. Nothing large in the notes workspace is on C:.
- **C: is the pressure point (5.93 GB free):**
  - OS temp C:\Users\Grey_\AppData\Local\Temp = 303 MB (9,253 files). phase10-clean-install.mjs puts its install copy and temporary home under os.tmpdir() (lines 52-53) — on C:. A rehearsal copies ~20-25 MB twice; does not threaten 5.93 GB, but every clean-install run leaves nothing behind only if cleanup runs; C: has no room for a 5-10 GB model or a large build output.
  - WebView2 user data for the desktop app is on C: (%LOCALAPPDATA%\CipherDesktop\WebView2, MainForm.cs:25-27).
  - reload-tested-runtime.mjs writes checkpoints under %LOCALAPPDATA%\NomadicLabs\... (C:).
  - Dotnet SDK lives on C: (C:\Program Files\dotnet, 10.0.300); NUGET cache is on E: (E:\nuget-packages 57.4 MB = C:\Users\Grey_\.nuget\packages-cipher 57.4 MB).
  - **Dangling NuGet junction:** C:\Users\Grey_\.nuget\packages is a junction to E:\C-Reclaim-Quarantine\2026-11-23-nightshift\C-nuget-packages which does not exist (Test-Path False). A `dotnet build` without NUGET_PACKAGES=E:\nuget-packages resolves the default cache through a dead junction path.
  - npm cache: empty/absent (0 files); irrelevant because there are no npm dependencies.
- **Clean-install rehearsal on this machine is storage-safe** (E: copy 24 MB + temp ~50 MB), but the old packaging zips (~90 MB each) are gone, so there is nothing to install from except the source tree copy.

## Verified working

- Launcher is genuinely idempotent in the healthy case and detaches the daemon so a console close cannot deliver CTRL_CLOSE (cipher-service.cmd:109-120); daemon has an independent single-instance lock + port mutex (main.mjs:107-133) and graceful `--stop` with PID fallback, never kill-by-name (main.mjs:28-62).
- CIPHER_HOME guard refuses drive root, profile root, system dirs and their ancestors at boot and throws CIPHER_HOME_UNSAFE (config.mjs:36-44; home-guard.mjs:46-80); homePath() re-checks at call time (home.mjs:37).
- CIPHER_HOST is enforced loopback (server.mjs:1720) and every /api caller is authenticated; token self-provisioned with ACL hardening and a retry on slow PowerShell (http-credential.mjs:45-95).
- Model SHA-256 pin defaults to the certified Gemma digest (certified-identity.mjs:99-104) and engine binary hash pin is written down, not derived (certified-identity.mjs:81-83; gate re-hashes the live binary).
- /health reports a build id that distinguishes clean HEAD, dirty, dirty-or-unknown and unknown; a failed git status reads +dirty? rather than claiming clean (config.mjs:158-162); falls back to BUILD.json for non-git installs (config.mjs:168-181); reports build at server.mjs:271.
- Fresh-machine daemon start needs no npm install: package.json declares zero dependencies; tests run with plain node (verified context: 1,766/1,766 with daemon ready).
- desktop-app builds today on this machine (bin\Release\net10.0-windows\CipherDesktop.exe exists, 2.3 MB; .NET SDK 10.0.300 present; E:\nuget-packages populated).
- The out-of-repo clean-install gate is real and passed 6/6 at D95 (source hash == manifest, copy hash == manifest, /health, self-written token, /api/senses, LIVE off honest) and it stops cleanly via `main.mjs --stop` and waits for both ports to close (phase10-clean-install.mjs:35-60, :99-127).

## Broken

- HIGH · E:\pc-manager\README.md:106-108 + src/config.mjs:34 + src/home.mjs:24 · README quick start is `npm start` with no CIPHER_HOME; default home is E:\CipherHome and ensureHome does mkdirSync(recursive) which throws ENOENT on a Windows machine with no E: drive, so the documented quick start cannot work on a fresh machine without E:. Fixed: default CIPHER_HOME to a home-derived or %LOCALAPPDATA% path when E: is absent, or document CIPHER_HOME as a mandatory first-run step and have boot fail with a named message.
- HIGH · scripts/cipher-service.cmd:16 vs machine scheduled tasks · The 5-minute crash-recovery watchdog the launcher comment and docs describe is Disabled on this machine, and its action points to a wrapper outside the repo (C:\NomadicLabs\control-plane\start-cipher-watchdog-hidden.ps1); only AtLogOn start is live, so a crashed daemon stays down until logoff/logon. Fixed: ship a task-registration script in the repo that creates/repairs \Cipher and \Cipher-Watchdog pointing at repo scripts, and report task state honestly in the record.
- HIGH · src/config.mjs:34 + scripts/cipher-service.cmd:119 + desktop-app/MainForm.cs:19 · Single-machine assumptions are hard-coded in four places (E:\CipherHome, E:\pc-manager, E:\nodejs\node-v26.4.0-win-x64\node.exe, 127.0.0.1:8741) and the launcher logs into E:\CipherHome\state even when CIPHER_HOME is overridden. Fixed: derive paths from the script location (%~dp0..) and from a single config block, and use %CIPHER_HOME% in the launcher.
- MEDIUM · scripts/launch.ps1:4,12-18 vs scripts/cipher-service.cmd:25 · launch.ps1 honours CIPHER_PORT but cipher-service.cmd hard-codes the health probe to 8741, so with a non-default port launch.ps1 blocks 30 s and opens the browser anyway. Fixed: pass the port through (or read the same env var in both).
- MEDIUM · desktop-app/CipherDesktop.csproj:17 · PackageReference Microsoft.Web.WebView2 Version="1.0.*" is a floating version with no packages.lock.json and no NuGet.config; a clean offline build only works if the cache already holds the resolved package (E:\nuget-packages on this machine), and a hosted restore is non-reproducible. Fixed: pin an exact version and commit packages.lock.json / a NuGet.config pointing at a local folder.
- MEDIUM · E:\cipher-platform\scripts\phase10-artifact.mjs:14,16-27 · The clean-install hash covers every non-skipped file in E:/pc-manager including untracked artifacts/, desktop-app/bin, obj (SKIP_DIRS only node_modules/.git/.venv/venv/__pycache__), so the "artifact hash" depends on local run output and cannot match a fresh clone. Fixed: hash tracked files only (git ls-files) or build a staging tree first.
- MEDIUM · E:\cipher-platform\scripts\phase10-clean-install.mjs:17-19 · Default manifest is the 2026-12-08 831-file manifest, not any current manifest (latest is 20261214-d95, 881 files at 18.9 MB; repo today is 1,069 files at 24.4 MB); running with defaults fails ARTIFACT_HASH_MISMATCH before installing anything. Fixed: regenerate manifest for the HEAD under test and name it in the gate's invocation/record.
- LOW · docs/publication/05-CIPHER-INSTALL-AND-IDENTITY.md:15-23 · Describes desktop/Build-Package.ps1, Install-Cipher.ps1 and seven dist zips as present; desktop/ was deleted in 556ca38 and none of those paths exist in git. Fixed: mark the note superseded and point at D53.
- LOW · scripts/offline-build-proof.mjs:113-114 · Uses `path.join` without importing node:path (imports at :4-7); the error is swallowed into the scratch step's catch. Fixed: import path or drop the dead scratch branch.
- LOW · scripts/reload-tested-runtime.mjs:26-30,39-40 · Requires artifacts/thinking-checkpoint-20261104.json and E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe (superseded runtime) and both scheduled tasks; will throw on the current machine. Fixed: retire or repoint at the r8 runtime and current task definitions.

## Half-wired or left behind

- MEDIUM · scripts/cipher-service.cmd:105-106 + src/harness/dossier.mjs:38-39 · CIPHER_DOSSIER_BIN and CIPHER_DOSSIER_STORE are set by the launcher to E:\covert-engine\target\debug\covert-dossier.exe and artifacts\dossier-resident-20261213\store (both exist), but nothing in the repo builds or provisions them; a clean install loses the dossier silently (defaults null). Fixed: document them as external dependencies with their own hash pins or omit from the launcher.
- LOW · scripts/cipher-service.cmd.pre-12b-20261117 · Stale backup of the launcher left in scripts/ (not tracked? present on disk). Fixed: delete with a named go.
- LOW · src/engine/certified-identity.mjs.pre-12b-20261117 · Stale backup of the certified-identity module left in src/; it is the only file that still contains the old env names and confuses grep/audits. Fixed: delete with named go.
- LOW · src/config.mjs:70-73 · Comment says the desktop face is "desktop/CipherDesktop/MainForm.cs"; the real path is desktop-app/MainForm.cs and that file does not set CIPHER_PRODUCTION or CIPHER_LEAN_PROJECTION (it only launches cipher-service.cmd). Comment is stale.
- LOW · scripts/cipher-service.cmd:32-34 vs :119 · Launcher says CIPHER_HOME is "deliberately NOT set" so a custom home is honoured, yet the log redirection and state-dir creation hard-code E:\CipherHome\state; a correctly configured non-E: home still creates and writes E:\CipherHome\state logs.
- LOW · src/engine/supervisor.mjs:117-129 · The "live binding" comment says model/placement are not baked in, yet defaults for EXE/model/dll/placement are compiled in (lines 42-115) duplicating the launcher's 15 variables; two sources of truth for the same binding.

## Stale claims

- HIGH · package.json:20-22 ("engines": node ">=20") + README.md:94 · Repo scripts import node:sqlite (Node >= 22.5) in scripts/reload-tested-runtime.mjs and scripts/verify-live-cipher-acceptance.mjs; only Node 26 is measured. Fixed: set engines to >=22.5 (or >=24) or state the tested version explicitly.
- MEDIUM · README.md:4,14,88,246,257 · Claims 1,744 tests / 1,744 passing; verified context today is 1,766/1,766 and D211/D212 already recorded changes after that README badge. Fixed: update counts or remove hard numbers from the badge/status.
- MEDIUM · README.md:24 · Embeds docs/screenshots/model-menu-open-1440x900.png; docs/screenshots does not exist in the working tree (git ls-files shows no screenshots). Fixed: restore the asset or drop the embed.
- MEDIUM · README.md:224,313 ("There is no installer yet") vs docs/publication/05-CIPHER-INSTALL-AND-IDENTITY.md:15-23 ("packaged and was installed") — two in-repo docs disagree and the installer doc describes deleted files. Fixed: one status statement, with the deleted packaging lane marked superseded.
- MEDIUM · README.md:108-112 + src/config.mjs:34 · "npm start ... On first boot Cipher creates its home directory" is stated without saying that the default home is E:\CipherHome and that boot fails on a machine without E:. Fixed: document the default and the required CIPHER_HOME override for other machines.
- LOW · scripts/cipher-service.cmd:16 · Says the watchdog re-runs the script every 5 minutes; on this machine the task is Disabled and runs a different script (see Broken).
- LOW · src/config.mjs:72 · Says the desktop face sets CIPHER_PRODUCTION and CIPHER_LEAN_PROJECTION; desktop-app/MainForm.cs does not (the launcher does).
- LOW · README.md:175-177 · Says read cipher-service.cmd for the "full set" of engine variables: it also sets CIPHER_DELEGATION_MODE=ASK/slot nvidia, cloud transport timeout 600s, MISSION root/min-free, LEAN_PROJECTION and DOSSIER paths not named in the README config table (README.md:160-168), which omits CIPHER_PRODUCTION, CIPHER_DELEGATION_MODE, CIPHER_COMPACTION, CIPHER_SILENT_ORIGINS, CIPHER_SAME_DEVICE_BOOTSTRAP entirely.

## Traps for the executor

- Never run `dotnet build` for desktop-app without `$env:NUGET_PACKAGES='E:\nuget-packages'`: C:\Users\Grey_\.nuget\packages is a junction to a deleted quarantine folder (E:\C-Reclaim-Quarantine\2026-11-23-nightshift\C-nuget-packages, False).
- Do not expect crash recovery: \Cipher-Watchdog is Disabled right now; a taskkill of the daemon leaves 8741 dead until logon or a manual `scripts\cipher-service.cmd`. Starting the watchdog would be a state change on the machine, not a repo change.
- Do not start a second daemon with `npm start` while the service daemon is READY on 8741: `npm start` has no CIPHER_PRODUCTION and binds the same port (main.mjs:130); it will fail the bind but may do so after touching E:\CipherHome. Use `node src/main.mjs --stop` or leave the daemon alone.
- Running the clean-install gate with defaults will fail immediately (stale 2026-12-08 manifest) and it writes its output to E:\cipher-platform\evidence\phase-10-clean-install.json unless you pass an explicit out file; it copies into C:\...\Temp (C: has 5.93 GB free).
- C: has 5.93 GB free: do not download a 5-10 GB model to C:, do not build outputs on C:; E: has 24.11 GB free and models already use 93.4 GB, so a 26.76 GB model cannot be staged on E: without freeing space.
- CIPHER_SAME_DEVICE_BOOTSTRAP defaults ON: any same-device browser navigation to 127.0.0.1:8741 obtains an operator session with no token; CIPHER_SILENT_ORIGINS if set to a wrong origin list silently grants sessions to requests carrying that Origin (no validation, no error). **The single most dangerous environment variable is CIPHER_SILENT_ORIGINS: its default is safe (empty), but any mis-set value silently widens session trust with no boot failure or log, whereas CIPHER_PRODUCTION defaults fail closed to UNASSIGNED and CIPHER_MODEL_SHA256/BINARY pins fail closed by refusing.** (Runner-up: COVERT_CERTIFIED_BINARY_SHA256 / COVERT_CERTIFIED_BUILD_ID / COVERT_CERTIFIED_ARTIFACT / COVERT_CERTIFICATION_RECORD override the written-down engine pins from the environment.)
- The old `desktop/` packaging scripts and dist zips are gone from git; do not cite publication/05 as current.
- Editing the repo changes the /health build id (dirty marker) because BUILD is a runtime git read (config.mjs:158-162); on a non-git copy without BUILD.json /health reports build "unknown".
- The repo has two clearly stale `.pre-12b-20261117` backups (scripts/cipher-service.cmd.pre-12b-20261117, src/engine/certified-identity.mjs.pre-12b-20261117) that grep hits and that look authoritative; ignore them.
- No process should be started for this audit; the live daemon and engine were not touched.
