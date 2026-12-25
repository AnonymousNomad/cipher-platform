@echo off
rem Cipher - persistent daemon launcher (Stage 2 service repair; WS-7 packaging).
rem
rem Root cause of the old "\Cipher last result -1073741510" record: the task ran
rem node in the FOREGROUND of the task's own console. Closing that console (or a
rem logoff) delivers CTRL_CLOSE_EVENT and Windows records 0xC000013A; there was
rem no restart path and no duplicate protection.
rem
rem This launcher is IDEMPOTENT and DETACHES the daemon:
rem   1. if a healthy daemon already answers on the API, exit 0 (no duplicates);
rem   2. otherwise start node DETACHED with its own hidden window, so closing
rem      the launcher's console cannot reach the daemon;
rem   3. the daemon writes its own PID file; "main.mjs --stop" uses the API
rem      first and the PID file second - never a kill-by-name.
rem
rem CRASH RECOVERY IS NOT ACTIVE UNTIL THE TASKS ARE REGISTERED. The recovery
rem route is a 5-minute \Cipher-Watchdog task re-running this script; nothing
rem in the repository registers a scheduled task. scripts/register-tasks.ps1
rem creates or repairs \Cipher (AtLogOn) and \Cipher-Watchdog against repo
rem scripts - run it only with the owner's named go. On the original machine
rem \Cipher-Watchdog was Disabled, so only the AtLogOn \Cipher task was live.
rem
rem Runs as the standard user, never elevated.

setlocal

rem ---- CONFIG BLOCK ---------------------------------------------------------
rem Everything machine-specific is derived here, once.
rem APP_DIR is the repository root from this script's own location (%~dp0..).
for %%I in ("%~dp0..") do set "APP_DIR=%%~fI"

rem NODE: %CIPHER_NODE%, then node on PATH, then the known E:\nodejs path as a
rem last resort. An explicit CIPHER_NODE that does not exist is a named error.
set "NODE_EXE="
if defined CIPHER_NODE (
  if exist "%CIPHER_NODE%" (set "NODE_EXE=%CIPHER_NODE%") else (
    echo [cipher-service] NODE_NOT_FOUND: CIPHER_NODE="%CIPHER_NODE%" does not exist.
    exit /b 1
  )
)
if not defined NODE_EXE for %%N in (node.exe) do if not "%%~$PATH:N"=="" set "NODE_EXE=%%~$PATH:N"
if not defined NODE_EXE if exist "E:\nodejs\node-v26.4.0-win-x64\node.exe" set "NODE_EXE=E:\nodejs\node-v26.4.0-win-x64\node.exe"
if not defined NODE_EXE (
  echo [cipher-service] NODE_NOT_FOUND: no node.exe on PATH and CIPHER_NODE is unset; set CIPHER_NODE.
  exit /b 1
)

rem Validate the environment through src/config.mjs FIRST: the boot guards
rem (unsafe home, edition, origin/cert overrides, home derivation) name their
rem refusal before anything is created or started.
pushd "%APP_DIR%" || (echo [cipher-service] APP_DIR_NOT_FOUND: "%APP_DIR%" & exit /b 1)
"%NODE_EXE%" --input-type=module -e "import('./src/config.mjs')" >nul
if errorlevel 1 (
  popd
  echo [cipher-service] CONFIG_REFUSED: src/config.mjs refused this environment - see message above.
  exit /b 1
)
popd

rem HOME: honour CIPHER_HOME; else E:\CipherHome when E: is writable; else
rem %LOCALAPPDATA%\Cipher; else a named error. CIPHER_HOME is not exported
rem here when unset, so src/config.mjs derives the same value itself.
set "HOME_DIR=%CIPHER_HOME%"
if not defined HOME_DIR if exist "E:\" set "HOME_DIR=E:\CipherHome"
if not defined HOME_DIR if defined LOCALAPPDATA set "HOME_DIR=%LOCALAPPDATA%\Cipher"
if not defined HOME_DIR (
  echo [cipher-service] CIPHER_HOME_UNAVAILABLE: no writable Cipher home; set CIPHER_HOME.
  exit /b 1
)
set "STATE_DIR=%HOME_DIR%\state"

rem PORT: honour CIPHER_PORT; default 8741. The health probe and the daemon
rem bind the same port.
if not defined CIPHER_PORT set "CIPHER_PORT=8741"
set "API=http://127.0.0.1:%CIPHER_PORT%/health"

if /I "%~1"=="--print-config" (
  echo node=%NODE_EXE%
  echo repo=%APP_DIR%
  echo home=%HOME_DIR%
  echo port=%CIPHER_PORT%
  exit /b 0
)

rem Production actor identity: with CIPHER_PRODUCTION=1 the daemon acts as 'minimax'.
rem A start that does NOT set CIPHER_PRODUCTION is UNASSIGNED (fail closed) and
rem owns nothing in the Worker Mesh; it is not silently a development actor.
rem CIPHER_HOME is deliberately NOT set here: when unset the daemon derives the
rem same home (E:\CipherHome when E: exists, else %LOCALAPPDATA%\Cipher) and
rem refuses a guarded home (profile root, drive root, system directory) at boot.
rem ACTOR IDENTITY != MODEL IDENTITY: the Resident brain is LFM3 through Covert Engine;
rem or Qwen (certified Covert engine); in production the actor is always 'minimax'.
set CIPHER_PRODUCTION=1

rem DELEGATION MODE is a DURABLE SETTING (CipherHome/state/delegation.json): off
rem by default, changed with /advisor or POST /api/delegation/settings. This
rem launcher deliberately sets NO CIPHER_DELEGATION_* variable - an environment
rem value here would override the operator's own choice on every boot.

rem CLOUD TRANSPORT DEADLINE (owner, 2026-12-22): the 60 s default killed a live
rem NVIDIA qwen/qwen4-35b-a3b thinking mission at exactly 60 s (PROVIDER_TIMEOUT,
rem 0 tokens). Reasoning models on the NVIDIA endpoint can think for minutes;
rem this deadline applies to every model called through the daemon's transport.
set CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS=600000

rem Resident provider: Covert Engine in-process LFM3 runtime. No llama-server
rem process or listener is authorized. The Engine process owns model load,
rem context, sampling and lifecycle; llama.dll is an in-process library.
set CIPHER_RESIDENT_PROVIDER=covert

rem Healthy-volume mission root. Durable Cipher state stays on E:; heavy
rem verification runs in isolated workspaces on a HEALTHY volume after
rem capacity admission. Mission evidence is preserved on E: separately.
if not defined CIPHER_MISSION_ROOT set "CIPHER_MISSION_ROOT=C:/CipherMissions"
if not defined CIPHER_MISSION_MIN_FREE_BYTES set "CIPHER_MISSION_MIN_FREE_BYTES=1073741824"

rem Covert Engine resident model pin (R5, 2026-11-16): Gemma 4 E4B Ultra
rem Uncensored Heretic Q4_K_M. The certified gate refuses a model whose loaded
rem SHA-256 does not match this value, so this pin IS the resident contract.
rem The previous Qwen3.5-4B pin (13c16f42...) is preserved by the frozen
rem recovery runtime's own certification record.
set CIPHER_MODEL_SHA256=f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc

rem The certified Gemma engine and the resident model it serves. The engine
rem renders Gemma's own turn format byte-for-byte, so NO --template is passed
rem and the model's embedded template is the one that is used. These are the
rem original machine's asset locations; set the variables in the environment
rem on another machine.
if not defined COVERT_ENGINE_EXE set "COVERT_ENGINE_EXE=E:\covert-engine-r8\covert-engine.exe"
if not defined COVERT_ENGINE_MODEL set "COVERT_ENGINE_MODEL=E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf"
if not defined COVERT_ENGINE_TEMPLATE set "COVERT_ENGINE_TEMPLATE=embedded"
if not defined COVERT_ENGINE_LLAMA_DLL set "COVERT_ENGINE_LLAMA_DLL=E:\covert-engine-r8\llama.dll"

rem KV SIZING. Gemma 4 E4B is a sliding-window model: its layers attend only
rem their trained window, and eighteen of them share another layer's cache.
rem Sizing every cache to the full context (the R5 behaviour) asked 784 MiB of
rem KV at ctx 8192 instead of the 60 MiB the model needs, and the placement
rem then overflowed the 6 GB card on any ordinary boot. false = window-sized,
rem which is llama.cpp's own default for a sliding-window model.
if not defined COVERT_ENGINE_SWA_FULL set "COVERT_ENGINE_SWA_FULL=false"

rem BATCH SIZING. The engine's default 8192/1024 asks for a ~1.9 GB Vulkan
rem compute buffer, which does not fit beside the weights on a 6 GB card and
rem gets backed into system RAM - that is what stalled the resident. At
rem 256/128 the resident cold-loads in ~4 s at 4.9 GB free.
if not defined COVERT_ENGINE_BATCH set "COVERT_ENGINE_BATCH=256"
if not defined COVERT_ENGINE_UBATCH set "COVERT_ENGINE_UBATCH=128"

rem PLACEMENT. Gemma 4 E4B carries a 262144-row per-layer embedding table of
rem 2205 MiB beside only 2290 MiB of transformer layers. Offloading everything
rem overflows the 6 GB card; pinning that one tensor to the host leaves
rem 3.02 GB in VRAM and the model fits. The admission gate charges the
rem host-resident part, so the gate and the loader cannot disagree.
if not defined COVERT_ENGINE_CPU_TENSOR set "COVERT_ENGINE_CPU_TENSOR=per_layer_token_embd.weight"
rem MEASURED 2026-12-24: 16,384 fits the card and removes the CONTEXT_EXCEEDED
rem of a search turn at 8,192; it is not adopted yet because the resident
rem answered price questions without calling the search tool at both windows.
if not defined COVERT_ENGINE_CTX set "COVERT_ENGINE_CTX=8192"

rem Keep the legal tool universe and critical argument hints inside the 8192
rem context; optional project/assessment prose is retrieved on demand.
set CIPHER_LEAN_PROJECTION=1

rem Owner-accepted resident dossier (nomad, 2026-12-13): measured evidence for
rem the exact certified artifact, not a fixture or a role qualification. This
rem binds paths only; no credential value is read, logged or stored. The store
rem is repo-relative; the binary is external like the engine.
if not defined CIPHER_DOSSIER_BIN set "CIPHER_DOSSIER_BIN=E:\covert-engine\target\debug\covert-dossier.exe"
if not defined CIPHER_DOSSIER_STORE set "CIPHER_DOSSIER_STORE=%APP_DIR%\artifacts\dossier-resident-20261213\store"

rem ---- 1. already healthy? -------------------------------------------------
powershell -NoProfile -NonInteractive -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri '%API%'; $b = $r.Content | ConvertFrom-Json; if ($r.StatusCode -eq 200 -and $b.service -eq 'cipher' -and $b.auth -eq 'session-v1') { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
  echo [cipher-service] daemon already healthy; nothing to do.
  exit /b 0
)

rem ---- 2. start detached + hidden ------------------------------------------
rem Start-Process creates a NEW process outside this console's job: the task's
rem console closing cannot deliver CTRL_CLOSE to the daemon. Output still lands
rem in the persistent log so boot failures stay visible.
powershell -NoProfile -NonInteractive -Command "try { if (-not (Test-Path '%STATE_DIR%')) { New-Item -ItemType Directory -Force -Path '%STATE_DIR%' | Out-Null }; $p = Start-Process -FilePath '%NODE_EXE%' -ArgumentList 'src/main.mjs' -WorkingDirectory '%APP_DIR%' -WindowStyle Hidden -RedirectStandardOutput '%STATE_DIR%\cipher-service.log' -RedirectStandardError '%STATE_DIR%\cipher-service.err.log' -PassThru; if ($p) { Write-Output ('[cipher-service] started pid ' + $p.Id); exit 0 } else { exit 1 } } catch { Write-Output ('[cipher-service] start failed: ' + $_.Exception.Message); exit 1 }"
if %errorlevel%==0 (
  exit /b 0
)

rem ---- 3. start failed: say so, do not fight --------------------------------
echo [cipher-service] API not healthy and start failed; inspect %STATE_DIR%\cipher-service.err.log
exit /b 1