# Restart through the new launcher (WS-7a acceptance, 2026-12-23 19:22-19:24)

Parent-run evidence. The daemon was stopped once and started once through
`E:\pc-manager\scripts\cipher-service.cmd` after commits `4141d9d`, `999c0fd`
and `f27c301` landed. No other daemon was started; no scheduled task was
registered.

## What was run

1. Stop: `node E:\pc-manager\src\main.mjs --stop` (the API path first, the PID
   file second; never a kill-by-name).
2. Start: `cmd.exe /c E:\pc-manager\scripts\cipher-service.cmd`, detached and
   hidden, exactly as the launcher is meant to be used.
3. Wait: `E:\cipher-platform\scratch\wait-ready.mjs` (polls `/api/engine` with
   the operator token read in-process; the token value is never printed).

## What was observed

- `/health` -> `service=cipher`, `auth=session-v1`, `build=f27c301d334d`
  (a real git read of the new HEAD, not a stale id).
- Boot security report, first line of `E:\CipherHome\state\cipher-service.log`:

  `[cipher] security: {"home":"E:\\CipherHome","host":"127.0.0.1","port":8741,"production":true,"lean_projection":true,"edition":"operator","same_device_bootstrap":"on","silent_origins":"disabled/empty (unvalidated; non-empty refused at boot)","delegation_mode":"ASK","delegation_slot":"nvidia","model_sha256_pin":"env","cert_build_id_pin":"written","cert_binary_sha256_pin":"written","build":"f27c301d334d"}`

  Names and flags only; no credential value is in this line.
- Resident: `READY gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf gemma4
  load_ms 64188`; `active_tier cipher live_tier cipher`.
- `E:\CipherHome\state\cipher-service.err.log` is 0 bytes.
- Live state before the restart: `evidence/restart-before-20261223.json`
  (5,150 files).

## What this does NOT prove

- Crash recovery is still NOT active: `scripts/register-tasks.ps1` ships in the
  repo and was not run (owner's named go).
- A custom `CIPHER_HOME` / `CIPHER_PORT` boot was proved only by the launcher's
  `--print-config` dry run; a real boot from a clean checkout is WS-7b's
  phase-10 gate.
- The NuGet junction under `C:\Users\Grey_\.nuget\packages` is still dead; the
  desktop build succeeded with `NUGET_PACKAGES=E:\nuget-packages`.
