# Phase 10 revalidation — D89-era artifact and real acceptance

**Date:** 2026-12-13 · **Status: MEASURED / VERIFIED for the named artifact and source-tree acceptance loop. Owner acceptance is NOT given and Phase 10 does not close.**

## Artifact and clean install

- Manifest: **859 files**, **18,529,909 bytes**, tree SHA-256 **e5f19a3d04b1bf55b858101c07c7b88d67136012b53d91bbbf977c8825f2dd8e**.
- The source matches the manifest, the copied install matches it byte-for-byte, and all six clean-install checks pass.
- Installed daemon `/health`: **2,917 ms**. Operator token created only in the temporary home. Senses: HTTP 200. LIVE: HTTP 200, `on: false`, `qualified: true`, `missing: []`.
- The first run failed because the instrument allowed 60 seconds for LIVE status while KWS and STT probes can each take 60 seconds sequentially. The instrument now allows 180 seconds; production criteria were not changed. The failed receipt is retained as `phase-10-clean-install-20261213.json`; the passing receipt is v2.

## Real source-tree acceptance

- The shipped composer accepted the question and `/api/chat` returned **200** with **“The capital of Portugal is Lisbon.”**
- Prompt **2,047**, completion **7**. Turn wait **25,368 ms**. One model call; no cold count was attempted because raw **3,099** was below the checkpoint.
- The transcript contains one operator/model exchange. The answer survives client reload and daemon restart.
- Engine pulse initially read `REPLYING`, then naturally settled to `IDLE / The engine is ready.` in **4,792 ms**. This is polling lag, not a persistent stuck state; the final PNG was captured after settlement.
- `/api/engine/hold`: HTTP 200. Owned Edge processes: **0**. Daemon/engine ports: closed. Engine process: gone.

The acceptance assessment passes **13/13** checks (`phase-10-revalidation-assessment-20261213.json`).

## Boundaries and non-claims

- The acceptance model turn runs from `E:/pc-manager` (the source tree). The clean-install gate separately boots the copied artifact. **A model turn from the installed artifact is NOT PROVEN.**
- The full product source was not changed in this lane; only the two measurement scripts were corrected or extended.
- The D89 full-suite receipt remains **1,547 / 1,473 / 68 known failures / 6 skipped**, with zero failure-set delta.
- No live cloud turn, hosted reviewer, human wake, semantic-Compact acceptance or owner acceptance is claimed.

## Evidence

- `phase-10-artifact-manifest-20261213.json`
- `phase-10-clean-install-20261213.json` (initial instrument timeout)
- `phase-10-clean-install-20261213-v2.json` (passing clean install)
- `phase-10-acceptance-run-20261213.json` and `phase-10-acceptance-client-20261213.png` (initial pulse)
- `phase-10-acceptance-run-20261213-v2.json` and `phase-10-acceptance-client-20261213-v2.png` (settled pulse)
- `phase-10-revalidation-assessment-20261213.json`
