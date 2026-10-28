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
rem ACTOR IDENTITY != MODEL IDENTITY: the Resident brain is either LFM3 (llama.cpp)
rem or Qwen (certified Covert engine); 'cipher' is always the actor.
set CIPHER_PRODUCTION=1

rem Resident provider: llama.cpp LFM3-1.7B primary, production-certified 2026-10-28.
rem The separately certified provider gate pins the llama-server binary, model,
rem template, ctx, device and local API-key boundary.
rem Rollback: set this to 'covert'; the certified Covert engine + Qwen starts on
rem 8788 with the artifact pin below, then LFM2.5 remains the recovery baseline.
set CIPHER_RESIDENT_PROVIDER=llama

rem Covert fallback artifact pin (Qwen2.5-Coder-3B, qualified 2026-10-28). The
rem certified gate refuses a model whose loaded SHA-256 does not match this value.
rem LFM2.5 recovery: change this to
rem f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a
rem and point COVERT_ENGINE_MODEL/COVERT_ENGINE_TOKENIZER at the LFM2.5 paths.
set CIPHER_MODEL_SHA256=3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460

rem The Covert CPU fallback has a hard inference-event budget. Lean projection
rem keeps the legal tool universe and critical argument hints while dropping
rem optional context. The llama.cpp provider uses the full grounded projection.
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
