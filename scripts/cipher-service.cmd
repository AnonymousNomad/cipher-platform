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
set API=http://127.0.0.1:8741/health
rem Production actor identity: the daemon acts as 'cipher', not 'glm-zcode'.
rem A start that does NOT set CIPHER_PRODUCTION is UNASSIGNED (fail closed) and
rem owns nothing in the Worker Mesh; it is not silently a development actor.
rem CIPHER_HOME is deliberately NOT set here: the daemon inherits the scheduled
rem task's environment and falls back to E:\CipherHome in src/config.mjs. A
rem guarded home (profile root, drive root, system directory) is refused at boot
rem and the reason lands in E:\CipherHome\state\cipher-service.err.log.
rem ACTOR IDENTITY != MODEL IDENTITY: the Resident brain is LFM3 through Covert Engine;
rem or Qwen (certified Covert engine); 'cipher' is always the actor.
set CIPHER_PRODUCTION=1

rem DELEGATION MODE (owner confirmed 2026-12-18): D1 ASK on, cloud_ask granted;
rem delegation is aimed at the NVIDIA slot (free trial, qwen/qwen4-35b-a3b)
rem instead of the paid minimax platform key.
set CIPHER_DELEGATION_MODE=ASK
set CIPHER_DELEGATION_SLOT=nvidia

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
set CIPHER_MISSION_ROOT=C:/CipherMissions
set CIPHER_MISSION_MIN_FREE_BYTES=1073741824

rem Covert Engine resident model pin (R5, 2026-11-16): Gemma 4 E4B Ultra
rem Uncensored Heretic Q4_K_M. The certified gate refuses a model whose loaded
rem SHA-256 does not match this value, so this pin IS the resident contract.
rem The previous Qwen3.5-4B pin (13c16f42...) is preserved by the frozen
rem recovery runtime's own certification record.
set CIPHER_MODEL_SHA256=f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc

rem The certified Gemma engine and the resident model it serves. The engine
rem renders Gemma's own turn format byte-for-byte, so NO --template is passed
rem and the model's embedded template is the one that is used.
set COVERT_ENGINE_EXE=E:\covert-engine-r8\covert-engine.exe
set COVERT_ENGINE_MODEL=E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf
set COVERT_ENGINE_TEMPLATE=embedded
set COVERT_ENGINE_LLAMA_DLL=E:\covert-engine-r8\llama.dll

rem KV SIZING. Gemma 4 E4B is a sliding-window model: its layers attend only
rem their trained window, and eighteen of them share another layer's cache.
rem Sizing every cache to the full context (the R5 behaviour) asked 784 MiB of
rem KV at ctx 8192 instead of the 60 MiB the model needs, and the placement
rem then overflowed the 6 GB card on any ordinary boot. false = window-sized,
rem which is llama.cpp's own default for a sliding-window model.
set COVERT_ENGINE_SWA_FULL=false

rem BATCH SIZING. The engine's default 8192/1024 asks for a ~1.9 GB Vulkan
rem compute buffer, which does not fit beside the weights on a 6 GB card and
rem gets backed into system RAM - that is what stalled the resident. At
rem 256/128 the resident cold-loads in ~4 s at 4.9 GB free.
set COVERT_ENGINE_BATCH=256
set COVERT_ENGINE_UBATCH=128

rem PLACEMENT. Gemma 4 E4B carries a 262144-row per-layer embedding table of
rem 2205 MiB beside only 2290 MiB of transformer layers. Offloading everything
rem overflows the 6 GB card; pinning that one tensor to the host leaves
rem 3.02 GB in VRAM and the model fits. The admission gate charges the
rem host-resident part, so the gate and the loader cannot disagree.
set COVERT_ENGINE_CPU_TENSOR=per_layer_token_embd.weight
set COVERT_ENGINE_CTX=8192

rem Keep the legal tool universe and critical argument hints inside the 8192
rem context; optional project/assessment prose is retrieved on demand.
set CIPHER_LEAN_PROJECTION=1

rem Owner-accepted resident dossier (nomad, 2026-12-13): measured evidence for
rem the exact certified artifact, not a fixture or a role qualification. This
rem binds paths only; no credential value is read, logged or stored.
set CIPHER_DOSSIER_BIN=E:\covert-engine\target\debug\covert-dossier.exe
set CIPHER_DOSSIER_STORE=E:\pc-manager\artifacts\dossier-resident-20261213\store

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
powershell -NoProfile -NonInteractive -Command "try { if (-not (Test-Path 'E:\CipherHome\state')) { New-Item -ItemType Directory -Force -Path 'E:\CipherHome\state' | Out-Null }; $p = Start-Process -FilePath '%NODE_EXE%' -ArgumentList 'src/main.mjs' -WorkingDirectory '%APP_DIR%' -WindowStyle Hidden -RedirectStandardOutput 'E:\CipherHome\state\cipher-service.log' -RedirectStandardError 'E:\CipherHome\state\cipher-service.err.log' -PassThru; if ($p) { Write-Output ('[cipher-service] started pid ' + $p.Id); exit 0 } else { exit 1 } } catch { Write-Output ('[cipher-service] start failed: ' + $_.Exception.Message); exit 1 }"
if %errorlevel%==0 (
  exit /b 0
)

rem ---- 3. start failed: say so, do not fight --------------------------------
echo [cipher-service] API not healthy and start failed; inspect E:\CipherHome\state\cipher-service.err.log
exit /b 1
