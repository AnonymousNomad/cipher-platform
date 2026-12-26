# Gemma-4-26B-A4B uncensored (Q3_K_M) — RAM window made, admission PASSED, hash cached, load aborted by turn cancel (2026-12-22 07:30–08:00 CST)

## Before the window
- 07:32 CST: available RAM 5,070 MiB (counter) / FreePhysical 5,092 MiB; VRAM 2,217 used / 3,815 free; Cipher daemon healthy on 8741 (pid 20428, build f4a420fc31dc+dirty, its LFM3 engine child pid 2812 held 1,694 MiB private / ~1.1 GB VRAM); OpenCode reopened 12/21 17:40 (13 processes, ~2.3 GB WS, idle: 0.00 CPU over 3 s).

## What was freed (owner instruction: "make the RAM window")
1. `node src/main.mjs --stop` (graceful; daemon records its own shutdown, engine child exits) → FreePhysical 5,562 MiB.
2. OpenCode: CloseMainWindow (desktop) + Stop-Process -Force on the 2 remaining (cli, pty) → 0 processes → FreePhysical 7,775 MiB, counter 7,798, VRAM 600 used / 5,432 free.
3. EmptyWorkingSet (psapi) on non-critical user processes (MiniMax Code, MsMpEng, dwm, svchost, conhost, msedgewebview2 excluded): TextInputHost 455→15 MB, WindowsTerminal 373→0, explorer 270→0, MEGAsync 168→0, plus smaller. → FreePhysical 8,946 MiB, counter 9,116 MiB.
4. Sampled 20 s after: 9,782 / 9,795 / 9,805 / 9,804 / 9,805 / 9,804 MiB (FreePhysical ≈ counter). VRAM 5,428 free.
   Gate needed for N=11: 8,799,374,784 B = 8,392 MiB → window cleared it by ~1.4 GiB.

## Probe run
- 07:39:55 CST: `node scripts/gemma26b-probe-long.mjs E:/models/gemma4-26b-a4b-uncensored-heretic/gemma-4-26B-A4B-it-ultra-uncensored-heretic-Q3_K_M.gguf 11 1024 <out> 256 128 "Reply with one short greeting."` — certified r7 engine, port 8796, ctx 1024, batch 256/128, deadline 1,500 s. Engine pid 2460.
- Disk is the 1 TB HDD (E:): sequential read measured before the probe 86.6 MB/s (8 MB chunks, ~520 MiB / 6 s). During the probe the disk queue reached 167 and throughput fell to 0.8–5.4 MB/s; the Windows scheduled task CacheTask was Running; MiniMax Code held ~5 MB/s read IO.
- Read progress (engine ReadTransferCount): 7.98 GB at ~30 s, 9.48 GB at 3 min, 10.18 GB at 4 min, 10.26 GB at 5 min, 10.45 GB at 7 min.
- 07:50:34: `%LOCALAPPDATA%\covert-engine\model-digests.txt` gained the Gemma-26B entry (sha b50de27ea0c22d05479b79a33250e8f896b51a7d205c52714103b51c5ef94eb4 = publisher). In main.rs the digest is only computed AFTER the admission check passes (admission → print → cached_sha256_file → Model::load). So: **the admission gate PASSED** and the full 13,286,732,832-byte SHA-256 ran to completion (~10 min 39 s).
- ~07:52–07:56: the background bash task was cancelled by the host (the owner's message interrupted the turn). Engine pid 2460 and the probe node child were gone; no result JSON was written (the planned evidence file offload-probe-gemma26b-ngl11-window-20261222.json does NOT exist). The verbatim admission line was not captured.
- **Verdict: NOT LOADED. RESOURCE_ADMISSION_REFUSED is gone (admission passed), the 13.29 GB digest is now cached so the next run skips the hash, but READY was not reached and no model/arch result exists.**

## State restored
- Daemon restarted via `E:\pc-manager\scripts\cipher-service.cmd`: /health 200, build 5b152ef5f7ca (pushed HEAD), LFM3 engine child pid 3428 (private ~1.7 GB). FreePhysical 8,327 MiB; VRAM 1,731 used / 4,301 free.
- OpenCode left closed (the owner reopens it when he wants). No covert-engine on 8796; no probe node.

## Next attempt (when the owner picks it up)
- The hash is cached → the next N=11 run starts straight at load (mmap/read of 13.29 GB + graph build + warmup). Needs the daemon stopped (VRAM) and OpenCode closed; keep MiniMax Code.
- Caution from the Gemini advisory: VRAM margin at N=11 is 5,231 MiB needed vs 5,428 MiB free (~197 MiB), leaving little room for Vulkan compute scratch at batch 256/128 — consider ubatch 64 / batch 128, and expect runtime thrash while the HDD is contended.
- Alternative: N=12 needs 7,984 MiB RAM (more headroom in RAM) but 5,639 MiB VRAM (does not fit the 5,428 free).

## Files
- scripts/gemma26b-probe-long.mjs, scripts/gemma26b-split-exact.mjs
- evidence/offload-probe-gemma26b-ngl11-long.json (12/21 refusal), evidence/offload-probe-gemma26b-ngl12-noswa.json
- evidence/gemma26b-admission-attempts-20261221.md (12/21 summary)
