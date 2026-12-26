# COMPOSER MODEL SELECT - SHIPPED + PROVEN (2026-12-20, D180)

## What changed (8 edits, all applied)
- src/ui/desktop/index.html: cc-lineup right-rail card REMOVED; the composer gains cc-model-btn + cc-model-menu (MODEL SEAT head; LOCAL MODELS group from /api/models; CLOUD MODELS group from /api/cloud/state).
- src/ui/desktop/command-centre.js: paintLineup retargeted to #cc-model-local (active row marked; READY non-active rows get SWAP -> the proven POST /api/models/swap with x-cipher-csrf); paintCloudCatalogue + loadCloudCatalogue added (fetched once, lazily, on first menu open - the slow cloud route never blocks the composer); swapTier notes retargeted to #cc-model-note; bind() adds open/close/outside-click/Escape handling.
- src/ui/desktop/design-instrument.css: .cc-model-* rules appended in the existing face language (plates/lines/mono, violet active row, cyan cloud rows, dashed honest-empty rows).
- src/models/roster.mjs: labels retired to plain names - 'Cipher Forge' -> 'Qwen 3.5 4B', 'Cipher Forge (distill)' -> 'LFM 2.6B Distill' (ids stable; serving identity untouched).
- tests/desktop-model-lineup.test.mjs: 3rd contract retargeted to the composer ids/wiring (legitimate retarget per the D168 framework); pins cc-lineup ABSENCE, cc-model ids, LOCAL/CLOUD MODELS groups, both readJson routes, the exact swap fetch, paintLineup(lineup).

## Contract tests: pre-edit baseline vs post-edit (failure-set identity proven)
- desktop-model-lineup.test.mjs: PRE 3/3 pass -> POST 3/3 pass.
- model-lineup-closure.test.mjs: PRE 4 pass/2 fail -> POST 4 pass/2 fail. Identical failures both runs: (a) deep-seat Gemma12B file pin (file deleted in D178), (b) GGUF-scan coverage found 8 < 9 (deleted files still pinned in the registry). Pre-existing D178 consequences.
- model-swap-identity.test.mjs: PRE 2 pass/3 fail -> POST 2 pass/3 fail. The pre-edit run artifact (tool-outputs/84cf7c73...readable.v1.jsonl, failing-tests block) proves the identical three: line 31 MODEL_FILE_MISSING vs MODEL_HASH_MISMATCH; line 42 MODEL_FILE_MISSING vs IDENTITY_VERIFICATION_REQUIRED; line 50 false !== true. All are D178 deletion consequences (cipher-forge file qwen3.5-4b no longer on disk); none caused by this item.

## Live verification (after daemon restart to serve the new roster labels)
- Stop: node src/main.mjs --stop -> "Cipher stopped gracefully (recorded its own shutdown)". Start: scripts/cipher-service.cmd (detached + hidden, idempotent; \Cipher-Watchdog every 5 min as backup).
- GET /health -> 200, daemon pid 19620 (fresh start 18:01).
- GET /api/models (operator header): active_tier=cipher-omni, active_label=Cipher Omni; tiers: cipher|Cipher, gemma4-12b-hauhaucs|Cipher Deep (Gemma 12B HauhauCS), cipher-forge|Qwen 3.5 4B, cipher-forge-distill|LFM 2.6B Distill, cipher-omni|Cipher Omni.
- GET /desktop/index.html: cc-model-btn=true cc-model-menu=true cc-model-local=true cc-model-cloud=true LOCAL MODELS=true CLOUD MODELS=true cc-lineup=false (stale card gone).
- GET /desktop/design-instrument.css: .cc-model-menu rules served=true.
- GET /api/engine (operator header): reachable=true, provider=covert-engine, bind 127.0.0.1:8788, streaming=true, thinking=false. NOTE: unauthenticated /api/engine returns 401 by design; the browser face authenticates via its session.
- Process tree clean: exactly one listener on 8741; the 18:03 node set is opencode MCP servers (parent 7720), unrelated to the daemon. RAM at verification: 5.0/15.9 GB free.

## Honest states the menu now shows (by design)
- cipher-deep + cipher-forge + cipher-forge-distill rows: NOT READY - MODEL_FILE_MISSING (true since D178 deleted those files); SWAP is only offered on READY non-active rows. Roster/registry truth update is the queued follow-up item.
- Cloud rows: read-only, provider prefix + catalogue state + read date; the group note says cloud missions run from the CLOUD tab. Selection->mission wiring lands with the cloud end-to-end item (next in the approved roadmap); no fake swap affordance is shown.

## Owner action
- Press F5 in the Cipher window (or reopen the app) to load the new face.

## Verification tiers (honest, amended same evening after review)
- VERIFIED: contract tests (desktop-model-lineup 3/3 post-edit; the two pre-existing red files proven failure-set-identical to the pre-edit baseline), source pins, served HTML/CSS, live /api/models plain labels, /api/engine reachable.
- NOT OBSERVED: interactive click-through in a running browser UI. No automatable browser exists on this machine for Cipher verification (no Chrome; the only user-browser automation is MiniMax Code's own extension, which is NOT part of Cipher Platform and must not be used as Cipher's test bench - owner clarified 2026-12-20 that MiniMax Code is a REFERENCE, not a surface). A headless Edge probe (real engine, isolated temp profile) was attempted and abandoned after a timeout; stray processes cleaned. The visual click-through check is the OWNER'S F5 in the Cipher window - he is the verifier for the visual path. Cipher-native future path: the daemon's own POST /api/desktop/capture route (operator-approved).
- SCOPE (amended per the owner's verbatim ask "I want to be able to select those from the composer"): LOCAL model selection in the composer is complete and real (swap on READY tiers through /api/models/swap). CLOUD models are LISTED in the composer but NOT yet selectable - cloud selection wiring lands with the cloud mission flow (next item): only 2 cloud tiers are registered today, so a click on the other 53 discovered models would be refused; no fake affordance was shipped. This split needs the owner's confirmation.

## Environment gotcha (recorded)
- Bundling daemon stop + start + verify in one foreground call exceeded the 120s wrapper; the detached start SURVIVED by design (Start-Process runs outside the calling job). Restart procedure: stop and start in separate short calls, then verify /health.
