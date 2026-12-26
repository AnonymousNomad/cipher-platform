# Gemma-4-26B-A4B ultra-uncensored heretic (Q3_K_M) - partial-offload admission attempts on the CERTIFIED r7 engine (2026-12-21 14:00-14:25 local)

Engine: E:\covert-engine-r7\covert-engine.exe (certified, build covert-engine-inprocess-b11946-gemma4-r7-20261117, sha 171dc6b4...), llama.dll b11946. Daemon stopped for the window; OpenCode closed (it had auto-restarted at 11:56, ~2.1 GB); MiniMax Code left running (must not be touched; it held ~3.5 GB at the time).

Model: E:/models/gemma4-26b-a4b-uncensored-heretic/gemma-4-26B-A4B-it-ultra-uncensored-heretic-Q3_K_M.gguf - 13,286,732,832 B, sha-matched publisher (D184/D186). Arch gemma4, 30 decoder layers, 128 experts/8 used, ctx 262144, hybrid attention-KV + sliding-window.

## What the engine's own admission said (verbatim from stderr)

| attempt | flags | free_ram (B) | resident cpu (B) | gpu (B) | state_estimate (B) | reserve (B) | required = resident+state+reserve | verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | --device vulkan --n-gpu-layers 11 --batch 256 --ubatch 128 --ctx 1024 | 7,766,560,768 | 8,031,817,152 | 5,254,915,680 | 230,686,720 | 536,870,912 | 8,799,374,784 | **STARTUP_FAILED: RESOURCE_ADMISSION_REFUSED** (short 1,032,814,016 B = 985 MiB) |
| 2 | same + --no-swa-full --n-gpu-layers 12 | 7,712,464,896 | 7,604,425,376 | 5,682,307,456 | 230,686,720 | 536,870,912 | 8,371,983,008 | **STARTUP_FAILED: RESOURCE_ADMISSION_REFUSED** (short 659,518,112 B = 629 MiB) |

Evidence: evidence/offload-probe-gemma26b-ngl11-long.json, evidence/offload-probe-gemma26b-ngl12-noswa.json. Scripts: scripts/gemma26b-probe-long.mjs (1,500 s deadline), scripts/gemma26b-probe-flags.mjs (PROBE_EXTRA env), scripts/gemma26b-split-exact.mjs.

## Exact byte split per N (engine's plan_placement mirror; STATE_EST = 230,686,720 measured by the engine at ctx 1024)

| N | cpu_bytes | gpu_bytes | need_ram = cpu+state+reserve | gpu+state MiB |
|---|---|---|---|---|
| 10 | 8,452,245,728 | 4,834,487,104 | 9,219,803,360 (8,793 MiB) | 4,831 |
| 11 | 8,031,817,152 | 5,254,915,680 | 8,799,374,784 (8,392 MiB) | 5,231 |
| 12 | 7,604,425,376 | 5,682,307,456 | 8,371,983,008 (7,984 MiB) | 5,639 |
| 13 | 7,183,996,800 | 6,102,736,032 | 7,951,554,432 (7,583 MiB) | 6,040 |
| 14 | 6,763,568,224 | 6,523,164,608 | 7,531,125,856 (7,182 MiB) | 6,441 |

Live window at the time: available RAM 7.71-7.91 GB (fluctuating 7,550-7,906 MiB over an 80 s sample; Win32_OperatingSystem FreePhysicalMemory agrees with the engine's sysinfo available_memory), VRAM free 5,511 MiB of 6,144.

## Two notes for a future reader
- `--no-swa-full` changed nothing at ctx 1024: state_estimate was 230,686,720 B in BOTH the N=11 run and the N=12 --no-swa-full run. At ctx 1024 the sliding-window span (window 512 min ctx = 1024) already equals ctx, so the flag is a no-op at this context; it only matters at larger ctx.
- The engine's free_ram (7,766,560,768 B = 7,406 MiB) read LOWER than Get-Counter Available MBytes (~7,870 MiB) sampled within the same minute. sysinfo's available_memory is the gate, so the real deficit sits at the high end (0.6-1.0 GiB), not the low end.

## Reading
- **Nothing about the Gemma-26B model or the engine's arch gate failed.** gemma4 is an admitted family on r7; the refusal is RESOURCE_ADMISSION_REFUSED before any allocation - the engine's fail-closed RAM gate.
- N=11 needs 8,392 MiB free; the window had 7,405-7,547 MiB free. N=12 needs 7,984 MiB; window 7,357 MiB. Both short by 0.6-1.0 GiB.
- With the daemon already stopped and OpenCode closed, the residual holders are MiniMax Code (~3.5 GB, not touched) and the OS/AV/desktop (~4 GB). A window with ~8.4 GB+ available RAM (or ~7.2 GB + N=14 with 6.4 GiB VRAM, which the 6 GB card cannot give) is needed to load this quant.
- The earlier 480 s-deadline probe (D193) ADMITTED at N=11 with free_ram=9,670,094,848 B ("admission free_ram=... resident=8031817152 gpu_bytes=5254915680 state_estimate=230686720") - the only time the window had enough. It was killed at 480 s while still reading the 13.29 GB file (~11 GB read) - load time is disk-bound, not compute-bound.
- Next window recipe: daemon stopped, OpenCode closed, MiniMax Code is the only large holder -> if available RAM is still < 8,392 MiB, no probe can pass N=11; retry when ~1 GB more is free (e.g. right after a fresh boot before browsers start) with scripts/gemma26b-probe-long.mjs and its 1,500 s deadline.

## State after: daemon restarted (pid 20428 at 14:28), /health 200, /api/engine READY lfm3-omni-2b load_ms 8703. No covert-engine stray, port 8796 closed. OpenCode still closed (owner may reopen).
