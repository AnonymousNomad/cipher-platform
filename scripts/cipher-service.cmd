@echo off
rem Cipher - persistent daemon launcher (Stage 2 service repair).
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
rem The \Cipher-Watchdog scheduled task re-runs this script every 5 minutes,
rem which is the recovery route after a crash or a kill: the next watchdog tick
rem notices the missing daemon and starts exactly one replacement.
rem
rem Runs as the standard user, never elevated.

setlocal
set NODE_EXE=E:\nodejs\node-v26.4.0-win-x64\node.exe
set APP_DIR=E:\pc-manager
set API=http://127.0.0.1:8741/api/status
rem Production actor identity: the daemon acts as 'cipher', not 'glm-zcode'.
rem Development/commissioning shells do NOT set this and default to glm-zcode.
rem ACTOR IDENTITY != MODEL IDENTITY: the Resident brain is LFM3 through Covert Engine;
rem or Qwen (certified Covert engine); 'cipher' is always the actor.
set CIPHER_PRODUCTION=1

rem Resident provider: Covert Engine in-process LFM3 runtime. No llama-server
rem process or listener is authorized. The Engine process owns model load,
rem context, sampling and lifecycle; llama.dll is an in-process library.
set CIPHER_RESIDENT_PROVIDER=covert

rem Healthy-volume mission root. Durable Cipher state stays on E:; heavy
rem verification runs in isolated workspaces on a HEALTHY volume after
rem capacity admission. Mission evidence is preserved on E: separately.
set CIPHER_MISSION_ROOT=C:/CipherMissions
set CIPHER_MISSION_MIN_FREE_BYTES=1073741824

rem Covert Engine resident model pin (R3o: Qwen3.5-4B Q4_K_M through the Covert
rem Engine). The certified gate refuses a model whose loaded SHA-256 does not
rem match this value.
set CIPHER_MODEL_SHA256=13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983

rem Keep the legal tool universe and critical argument hints inside the 8192
rem context; optional project/assessment prose is retrieved on demand.
set CIPHER_LEAN_PROJECTION=1

rem ---- 1. already healthy? -------------------------------------------------
powershell -NoProfile -NonInteractive -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri '%API%'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
  echo [cipher-service] daemon already healthy; nothing to do.
  exit /b 0
)

rem ---- 2. start detached + hidden ------------------------------------------
rem Start-Process creates a NEW process outside this console's job: the task's
rem console closing cannot deliver CTRL_CLOSE to the daemon. Output still lands
rem in the persistent log so boot failures stay visible.
powershell -NoProfile -NonInteractive -Command "try { if (-not (Test-Path 'E:\CipherHome\state')) { New-Item -ItemType Directory -Force -Path 'E:\CipherHome\state' | Out-Null }; $p = Start-Process -FilePath '%NODE_EXE%' -ArgumentList 'src/main.mjs' -WorkingDirectory '%APP_DIR%' -WindowStyle Hidden -RedirectStandardOutput 'E:\CipherHome\state\cipher-service.log' -RedirectStandardError 'E:\CipherHome\state\cipher-service.err.log' -PassThru; if ($p) { Write-Output ('[cipher-service] started pid ' + $p.Id); exit 0 } else { exit 1 } } catch { Write-Output ('[cipher-service] start failed: ' + $_.Exception.Message); exit 1 }"
if %errorlevel%==0 (
  exit /b 0
)

rem ---- 3. start failed: say so, do not fight --------------------------------
echo [cipher-service] API not healthy and start failed; inspect E:\CipherHome\state\cipher-service.err.log
exit /b 1
